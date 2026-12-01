"""📄 procs — parser ไฟล์ /proc ของ **host** (mount แบบ read-only ไว้ที่ /host/proc)

⚠️ ทำไมต้อง parse เอง (ไม่ใช้ psutil):
   container ของ collector อยู่คนละ PID namespace กับ host และ `/proc` ของตัวเอง
   ไม่ใช่ของ host (`pid: host` ไม่รองรับใน Swarm stack mode) ⇒ อ่านไฟล์ host
   ผ่าน bind mount `/proc:/host/proc:ro` แล้วคำนวณ rate จาก delta ของสองครั้งเอง

ทุกฟังก์ชันเป็น **pure function** (รับ text เข้ามา) เพื่อให้ unit test ได้โดยไม่ต้องมี host
"""
from __future__ import annotations

import os
import re
from typing import Optional

PAGE_SIZE = 4096  # ขนาดหน้าหน่วยความจำ Linux (swap ใน vmstat นับเป็นหน้า)

HOST_PROC = os.environ.get("MONITOR_HOST_PROC", "/host/proc")
HOST_ROOT = os.environ.get("MONITOR_HOST_ROOT", "/host/root")

# filesystem ประเภท "ของจริง" — ที่เหลือ (proc/sysfs/tmpfs/cgroup/overlayL...) ไม่นับเป็นดิสก์
REAL_FSTYPES = {
    "ext2", "ext3", "ext4", "xfs", "btrfs", "f2fs", "zfs", "vfat", "ntfs", "nfs", "nfs4",
}

_ESCAPE_MAP = {r"\040": " ", r"\011": "\t", r"\012": "\n", r"\134": "\\"}


def read_host(path: str) -> Optional[str]:
    """อ่านไฟล์ใต้ /host (คืน None ถ้าไม่มีสิทธิ์/ไม่มีไฟล์ — caller แปลงเป็น null)"""
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return None


def _unescape(s: str) -> str:
    for k, v in _ESCAPE_MAP.items():
        s = s.replace(k, v)
    return s


# ---------------------------------------------------------------------------
# CPU
# ---------------------------------------------------------------------------
def parse_cpu_times(text: Optional[str]) -> Optional[dict]:
    """แปลง /proc/stat → {total: {...8 fields}, cores: [{...}, ...]}"""
    if not text:
        return None
    total = None
    cores: list[dict] = []
    for line in text.splitlines():
        if not line.startswith("cpu"):
            continue
        parts = line.split()
        name = parts[0]
        try:
            vals = [int(x) for x in parts[1:9]]
        except ValueError:
            continue
        vals += [0] * (8 - len(vals))
        entry = dict(zip(("user", "nice", "system", "idle", "iowait", "irq", "softirq", "steal"), vals))
        if name == "cpu":
            total = entry
        else:
            entry["core"] = int(name[3:]) if name[3:].isdigit() else len(cores)
            cores.append(entry)
    if total is None:
        return None
    return {"total": total, "cores": cores}


def cpu_percent(prev: Optional[dict], cur: Optional[dict]) -> Optional[dict]:
    """คำนวณ %CPU จากสอง snapshot (None ถ้าเพิ่งเริ่ม/ตัวนับรีเซ็ต)

    cpu_pct = busy (ทุกอย่างที่ไม่ใช่ idle+iowait) — ตรงกับความรู้สึก "CPU กำลังทำงาน"
    """
    if not prev or not cur:
        return None
    p_total, c_total = prev["total"], cur["total"]
    deltas = {}
    for key in ("user", "nice", "system", "idle", "iowait", "irq", "softirq", "steal"):
        d = c_total.get(key, 0) - p_total.get(key, 0)
        deltas[key] = d
    total_delta = sum(deltas.values())
    if total_delta <= 0:
        return None
    busy = total_delta - deltas["idle"] - deltas["iowait"]
    out = {
        "cpu_pct": round(max(busy, 0) / total_delta * 100, 2),
        "cpu_user": round(max(deltas["user"] + deltas["nice"], 0) / total_delta * 100, 2),
        "cpu_system": round(max(deltas["system"] + deltas["irq"] + deltas["softirq"], 0) / total_delta * 100, 2),
        "cpu_iowait": round(max(deltas["iowait"], 0) / total_delta * 100, 2),
        "cpu_steal": round(max(deltas["steal"], 0) / total_delta * 100, 2),
        "per_core": None,
    }
    cores = []
    for p_core, c_core in zip(prev.get("cores") or [], cur.get("cores") or []):
        cd = {k: c_core.get(k, 0) - p_core.get(k, 0) for k in
              ("user", "nice", "system", "idle", "iowait", "irq", "softirq", "steal")}
        tot = sum(cd.values())
        if tot <= 0:
            cores.append({"core": c_core.get("core", 0), "pct": None})
            continue
        cores.append({
            "core": c_core.get("core", 0),
            "pct": round(max(tot - cd["idle"] - cd["iowait"], 0) / tot * 100, 2),
        })
    out["per_core"] = cores or None
    return out


# ---------------------------------------------------------------------------
# Memory / swap / OOM
# ---------------------------------------------------------------------------
def parse_meminfo(text: Optional[str]) -> Optional[dict]:
    """RAM จริง (ไม่มี page cache) + cache + swap — หน่วยไบต์"""
    if not text:
        return None
    kv = {}
    for line in text.splitlines():
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        parts = v.split()
        if parts and parts[0].isdigit():
            kv[k.strip()] = int(parts[0]) * 1024
    total = kv.get("MemTotal")
    if not total:
        return None
    free = kv.get("MemFree", 0)
    buffers = kv.get("Buffers", 0)
    cached = kv.get("Cached", 0)
    sreclaim = kv.get("SReclaimable", 0)
    shmem = kv.get("Shmem", 0)
    available = kv.get("MemAvailable")
    cache = max(buffers + cached + sreclaim - shmem, 0)
    used = max(total - free - cache, 0)
    if available is None:
        available = free + cache
    swap_total = kv.get("SwapTotal", 0)
    swap_free = kv.get("SwapFree", 0)
    return {
        "mem_total": total,
        "mem_free": max(free, 0),
        "mem_available": available,
        "mem_cache": cache,
        "mem_used": used,
        "swap_total": swap_total,
        "swap_used": max(swap_total - swap_free, 0),
    }


def parse_vmstat(text: Optional[str]) -> Optional[dict]:
    """ตัวนับจาก /proc/vmstat — pswp in/out (หน้า), oom_kill"""
    if not text:
        return None
    out = {}
    for line in text.splitlines():
        parts = line.split()
        if len(parts) == 2 and parts[1].isdigit():
            out[parts[0]] = int(parts[1])
    return {
        "pswpin": out.get("pswpin", 0),
        "pswpout": out.get("pswpout", 0),
        "oom_kill": out.get("oom_kill", 0),
    }


def swap_rates(prev: Optional[dict], cur: Optional[dict], elapsed: float) -> dict:
    if not prev or not cur or elapsed <= 0:
        return {"swap_in_bps": None, "swap_out_bps": None}
    return {
        "swap_in_bps": round(max(cur["pswpin"] - prev["pswpin"], 0) * PAGE_SIZE / elapsed, 1),
        "swap_out_bps": round(max(cur["pswpout"] - prev["pswpout"], 0) * PAGE_SIZE / elapsed, 1),
    }


# ---------------------------------------------------------------------------
# Load / disk I/O / network / TCP / FD / misc
# ---------------------------------------------------------------------------
def parse_loadavg(text: Optional[str]) -> Optional[dict]:
    if not text:
        return None
    try:
        vals = [float(x) for x in text.split()[:3]]
    except ValueError:
        return None
    if len(vals) < 3:
        return None
    return {"load1": vals[0], "load5": vals[1], "load15": vals[2]}


_PARTITION_RE = re.compile(r"^(sd[a-z]+|vd[a-z]+|xvd[a-z]+|hd[a-z]+|nvme\d+n\d+|mmcblk\d+)p?\d+$")


def parse_diskstats(text: Optional[str]) -> Optional[dict]:
    """iop/byte สะสมต่อ device — ตัด partition (นับซ้ำกับดิสก์ลูก) และ loop/ram ออก"""
    if not text:
        return None
    out = {}
    for line in text.splitlines():
        parts = line.split()
        if len(parts) < 10:
            continue
        name = parts[2]
        if name.startswith(("loop", "ram")):
            continue
        if _PARTITION_RE.match(name):
            continue
        try:
            reads = int(parts[3])
            sectors_read = int(parts[5])
            writes = int(parts[7])
            sectors_written = int(parts[9])
        except ValueError:
            continue
        out[name] = {
            "read_bytes": sectors_read * 512,
            "write_bytes": sectors_written * 512,
            "read_ios": reads,
            "write_ios": writes,
        }
    return out or None


def disk_rates(prev: Optional[dict], cur: Optional[dict], elapsed: float) -> Optional[dict]:
    if not prev or not cur or elapsed <= 0:
        return None
    rb = wb = ri = wi = 0
    seen = set()
    for name, c in cur.items():
        p = prev.get(name)
        if not p:
            continue
        seen.add(name)
        rb += max(c["read_bytes"] - p["read_bytes"], 0)
        wb += max(c["write_bytes"] - p["write_bytes"], 0)
        ri += max(c["read_ios"] - p["read_ios"], 0)
        wi += max(c["write_ios"] - p["write_ios"], 0)
    return {
        "io_read_bps": round(rb / elapsed, 1),
        "io_write_bps": round(wb / elapsed, 1),
        "io_read_iops": round(ri / elapsed, 1),
        "io_write_iops": round(wi / elapsed, 1),
        "devices": sorted(seen),
    }


def parse_net_dev(text: Optional[str]) -> Optional[dict]:
    if not text:
        return None
    out = {}
    for line in text.splitlines():
        if ":" not in line:
            continue
        name, rest = line.split(":", 1)
        name = name.strip()
        if name == "lo":
            continue
        parts = rest.split()
        if len(parts) < 16:
            continue
        try:
            out[name] = {
                "rx_bytes": int(parts[0]),
                "rx_packets": int(parts[1]),
                "rx_errs": int(parts[2]),
                "rx_drops": int(parts[3]),
                "tx_bytes": int(parts[8]),
                "tx_packets": int(parts[9]),
                "tx_errs": int(parts[10]),
                "tx_drops": int(parts[11]),
            }
        except ValueError:
            continue
    return out or None


def net_rates(prev: Optional[dict], cur: Optional[dict], elapsed: float) -> dict:
    """bps ต่อ iface + ผลรวม — คืน rx_total/tx_total สะสมด้วย"""
    if not cur:
        return {"net": [], "net_rx_bps": None, "net_tx_bps": None}
    items = []
    total_rx = total_tx = 0.0
    any_rate = False
    for name, c in cur.items():
        p = (prev or {}).get(name)
        rx = round(max(c["rx_bytes"] - p["rx_bytes"], 0) / elapsed * 8, 1) if p and elapsed > 0 else None
        tx = round(max(c["tx_bytes"] - p["tx_bytes"], 0) / elapsed * 8, 1) if p and elapsed > 0 else None
        if rx is not None:
            any_rate = True
            total_rx += rx
            total_tx += tx or 0
        items.append({
            "iface": name,
            "rx_bps": rx,
            "tx_bps": tx,
            "rx_total": c["rx_bytes"],
            "tx_total": c["tx_bytes"],
            "rx_drops": c["rx_drops"],
            "tx_drops": c["tx_drops"],
            "rx_errs": c["rx_errs"],
            "tx_errs": c["tx_errs"],
        })
    return {
        "net": sorted(items, key=lambda x: x["iface"]),
        "net_rx_bps": round(total_rx, 1) if any_rate else None,
        "net_tx_bps": round(total_tx, 1) if any_rate else None,
    }


_TCP_STATE_NAMES = {
    "01": "established",
    "02": "syn_sent",
    "03": "syn_recv",
    "04": "fin_wait1",
    "05": "fin_wait2",
    "06": "time_wait",
    "07": "close",
    "08": "close_wait",
    "09": "last_ack",
    "0A": "listen",
    "0B": "closing",
}


def parse_tcp_states(*texts: Optional[str]) -> dict:
    """นับสถานะ TCP จาก /proc/net/tcp + tcp6 (คอลัมน์ st เป็น hex)"""
    counts = {v: 0 for v in _TCP_STATE_NAMES.values()}
    for text in texts:
        if not text:
            continue
        for line in text.splitlines()[1:]:
            parts = line.split()
            if len(parts) < 4:
                continue
            state = _TCP_STATE_NAMES.get(parts[3].upper())
            if state:
                counts[state] += 1
    counts["total"] = sum(v for k, v in counts.items() if k != "total")
    return counts


def parse_file_nr(text: Optional[str]) -> Optional[dict]:
    """/proc/sys/fs/file-nr = allocated, unused, max"""
    if not text:
        return None
    parts = text.split()
    if len(parts) < 3:
        return None
    try:
        return {"fd_open": int(parts[0]), "fd_max": int(parts[2])}
    except ValueError:
        return None


def parse_uptime(text: Optional[str]) -> Optional[float]:
    if not text:
        return None
    try:
        return float(text.split()[0])
    except (ValueError, IndexError):
        return None


def parse_os_release(text: Optional[str]) -> dict:
    out = {}
    for line in (text or "").splitlines():
        if "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = _unescape(v.strip().strip('"'))
    return {
        "os_name": out.get("PRETTY_NAME") or out.get("NAME") or None,
        "os_id": out.get("ID"),
        "os_version": out.get("VERSION_ID"),
    }


def parse_cpuinfo_model(text: Optional[str]) -> Optional[str]:
    for line in (text or "").splitlines():
        if line.lower().startswith("model name"):
            return line.split(":", 1)[1].strip()
    return None


def parse_mounts(text: Optional[str]) -> list[dict]:
    """รายการ mount ที่เป็นดิสก์จริง (ตัด pseudo fs + overlay ออก)"""
    out = []
    seen = set()
    for line in (text or "").splitlines():
        parts = line.split()
        if len(parts) < 3:
            continue
        source, mount = _unescape(parts[0]), _unescape(parts[1])
        fstype = parts[2]
        if fstype not in REAL_FSTYPES or mount in seen:
            continue
        seen.add(mount)
        out.append({"source": source, "mount": mount, "fstype": fstype})
    return out


def stat_usage(host_root: str, mountpoint: str) -> Optional[dict]:
    """พื้นที่/Inode ของ mount ผ่าน statvfs บน path ที่ mount ไว้ใต้ host root"""
    path = os.path.join(host_root, mountpoint.lstrip("/")) if mountpoint != "/" else host_root
    try:
        st = os.statvfs(path)
    except OSError:
        return None
    total = st.f_blocks * st.f_frsize
    free = st.f_bavail * st.f_frsize
    used = total - st.f_bfree * st.f_frsize
    used_pct = round(used / total * 100, 2) if total else None
    inodes_total = st.f_files
    inodes_used = st.f_files - st.f_ffree
    inode_pct = round(inodes_used / inodes_total * 100, 2) if inodes_total else None
    return {
        "total_bytes": total,
        "used_bytes": used,
        "free_bytes": free,
        "used_pct": used_pct,
        "inode_pct": inode_pct,
    }
