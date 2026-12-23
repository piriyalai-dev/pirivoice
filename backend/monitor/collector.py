"""⏱️ collector — ลูปตัวอย่างข้อมูล host + Docker ทุก 5 วินาที

- snapshot สดในหน่วยความจำ → เสิร์ฟให้ backend ผ่าน HTTP (service `monitor`)
- persistence: host ทุก 10 วิ · container ทุก 30 วิ · df/probe/host_info/retention ตามรอบ
- ตรวจ "เหตุการณ์" (state เปลี่ยน / restart / OOM) แล้วเขียน monitor_events
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import platform
from datetime import datetime, timezone
from typing import Optional

import asyncpg
import httpx

from monitor import procs
from monitor.probes import parse_targets, probe_url
from monitor.docker_api import DockerAPI, compute_cpu_pct_with_prev, normalize_container, parse_system_df
from monitor.rollups import run_retention

logger = logging.getLogger("MONITOR_COLLECTOR")

TICK_SECONDS = 5.0
HOST_PERSIST_SECONDS = 10.0
CONTAINER_PERSIST_SECONDS = 30.0
DF_SECONDS = float(os.environ.get("MONITOR_DF_SECONDS", "900.0"))  # 0 = ปิด /system/df (เช่น staging บนเครื่องเดียวกับ prod)
HOST_INFO_SECONDS = 300.0
PROBE_SECONDS = 10.0
RETENTION_SECONDS = 300.0
INSPECT_ROTATION = 8      # inspect ได้สูงสุดกี่ container ต่อ tick (round-robin)
STATS_ROTATION = 12       # เก็บ stats ได้สูงสุดกี่ container ต่อ tick

PROBE_TARGETS = parse_targets(os.environ.get("MONITOR_PROBE_TARGETS", ""))
EXTERNAL_PROBE_SECONDS = 60.0

HOST_PROC = procs.HOST_PROC
HOST_ROOT = procs.HOST_ROOT
HOST_RUN = os.environ.get("MONITOR_HOST_RUN", "/host/run")
BACKEND_HEALTH_URL = os.environ.get("MONITOR_BACKEND_HEALTH_URL", "")
DOCKER_PROXY_URL = os.environ.get("DOCKER_PROXY_URL", "http://docker_socket_proxy:2375")


def _iso(dt: Optional[datetime]) -> Optional[str]:
    return dt.astimezone(timezone.utc).isoformat() if dt else None


def _parse_docker_ts(value: Optional[str]) -> Optional[datetime]:
    """แปลง timestamp แบบ RFC3339Nano ของ Docker (เช่น 2026-12-01T10:00:00.123456789Z)"""
    if not value:
        return None
    v = value.strip().replace("Z", "+00:00")
    # ตัดเศษวินาทีให้เหลือ 6 หลัก (fromisoformat รับไม่เกิน microseconds)
    if "." in v:
        head, rest = v.split(".", 1)
        frac = ""
        i = 0
        while i < len(rest) and rest[i].isdigit():
            frac += rest[i]
            i += 1
        v = head + "." + frac[:6].ljust(6, "0") + rest[i:]
    try:
        return datetime.fromisoformat(v)
    except ValueError:
        return None


class Collector:
    def __init__(self, pool: Optional[asyncpg.Pool], docker: DockerAPI):
        self.pool = pool
        self.docker = docker
        self.started_at = datetime.now(timezone.utc)
        self.tick = 0

        self.prev_cpu: Optional[dict] = None
        self.prev_vm: Optional[dict] = None
        self.prev_disk: Optional[dict] = None
        self.prev_net: Optional[dict] = None
        self.prev_ts: Optional[datetime] = None

        self.host: dict = {}
        self.containers: dict[str, dict] = {}
        self._inspected_at: dict[str, float] = {}
        self._stats_at: dict[str, float] = {}
        self._prev_container_cpu: dict[str, tuple[int, int]] = {}
        self._persisted_terminal: set[str] = set()
        self.df: Optional[dict] = None
        self._df_task: Optional[asyncio.Task] = None
        self.host_info: dict = {}
        self.probe: dict = {}

        # -1e9 ⇒ รอบแรกทำครบทุกอย่างทันที (ไม่งั้น df/host_info/retention จะรอ 5 นาทีแรก)
        self._last_persist = {
            "host": -1e9, "containers": -1e9, "df": -1e9,
            "info": -1e9, "probe": -1e9, "retention": -1e9, "ext_probe": -1e9,
        }
        self._event_state: dict[str, tuple] = {}

        self.snapshot: dict = {"updated_at": None, "host": {}, "containers": [], "df": None, "host_info": {}, "probe": {}}

    # ------------------------------------------------------------------
    def _mono(self) -> float:
        return asyncio.get_event_loop().time()

    # ------------------------------------------------------------------
    def _sample_host(self, now: datetime) -> None:
        elapsed = (now - self.prev_ts).total_seconds() if self.prev_ts else TICK_SECONDS
        if elapsed <= 0:
            elapsed = TICK_SECONDS

        cpu_raw = procs.parse_cpu_times(procs.read_host(f"{HOST_PROC}/stat"))
        cpu = procs.cpu_percent(self.prev_cpu, cpu_raw) if self.prev_cpu else None
        self.prev_cpu = cpu_raw

        vm = procs.parse_vmstat(procs.read_host(f"{HOST_PROC}/vmstat"))
        swap = procs.swap_rates(self.prev_vm, vm, elapsed)
        self.prev_vm = vm

        mem = procs.parse_meminfo(procs.read_host(f"{HOST_PROC}/meminfo")) or {}
        load = procs.parse_loadavg(procs.read_host(f"{HOST_PROC}/loadavg")) or {}

        disk = procs.parse_diskstats(procs.read_host(f"{HOST_PROC}/diskstats"))
        io = procs.disk_rates(self.prev_disk, disk, elapsed)
        self.prev_disk = disk

        netdev = procs.parse_net_dev(procs.read_host(f"{HOST_PROC}/net/dev"))
        net = procs.net_rates(self.prev_net, netdev, elapsed)
        self.prev_net = netdev

        tcp = procs.parse_tcp_states(
            procs.read_host(f"{HOST_PROC}/net/tcp"),
            procs.read_host(f"{HOST_PROC}/net/tcp6"),
        )
        fd = procs.parse_file_nr(procs.read_host(f"{HOST_PROC}/sys/fs/file-nr")) or {}
        uptime = procs.parse_uptime(procs.read_host(f"{HOST_PROC}/uptime"))

        disks = []
        for m in procs.parse_mounts(procs.read_host(f"{HOST_PROC}/mounts")):
            usage = procs.stat_usage(HOST_ROOT, m["mount"])
            if not usage:
                continue
            disks.append({**m, **usage})

        self.host = {
            "ts": _iso(now),
            "uptime_seconds": uptime,
            "cpu_pct": (cpu or {}).get("cpu_pct"),
            "per_core": (cpu or {}).get("per_core"),
            "cpu_user": (cpu or {}).get("cpu_user"),
            "cpu_system": (cpu or {}).get("cpu_system"),
            "cpu_iowait": (cpu or {}).get("cpu_iowait"),
            "cpu_steal": (cpu or {}).get("cpu_steal"),
            **load,
            **{k: mem.get(k) for k in ("mem_total", "mem_free", "mem_available", "mem_cache", "mem_used", "swap_total", "swap_used")},
            **swap,
            "net_rx_bps": net.get("net_rx_bps"),
            "net_tx_bps": net.get("net_tx_bps"),
            **(io or {}),
            "net": net.get("net") or [],
            "tcp": tcp,
            "disks": sorted(disks, key=lambda d: d["mount"]),
            "fd_open": fd.get("fd_open"),
            "fd_max": fd.get("fd_max"),
            "oom_kills": (vm or {}).get("oom_kill"),
            "reboot_required": os.path.exists(os.path.join(HOST_RUN, "reboot-required")),
            "ntp_synced": os.path.exists(os.path.join(HOST_RUN, "systemd/timesync/synchronized")),
        }
        self.prev_ts = now

    # ------------------------------------------------------------------
    async def _sample_containers(self) -> None:
        listings = await self.docker.list_containers()
        now_mono = self._mono()
        alive = set()
        queue_inspect = []
        queue_stats = []
        for item in listings:
            cid = item.get("Id") or ""
            if not cid:
                continue
            alive.add(cid)
            if now_mono - self._inspected_at.get(cid, 0) > 25:
                queue_inspect.append(cid)
            if item.get("State") == "running" and now_mono - self._stats_at.get(cid, 0) > 8:
                queue_stats.append(cid)
        queue_inspect.sort(key=lambda c: self._inspected_at.get(c, 0))
        queue_stats.sort(key=lambda c: self._stats_at.get(c, 0))

        for cid in queue_inspect[:INSPECT_ROTATION]:
            inspect = await self.docker.inspect(cid)
            self._inspected_at[cid] = now_mono
            entry = self.containers.setdefault(cid, {})
            entry["inspect"] = inspect
        for cid in queue_stats[:STATS_ROTATION]:
            stats = await self.docker.stats(cid)
            self._stats_at[cid] = now_mono
            entry = self.containers.setdefault(cid, {})
            entry["stats"] = stats
            cpu_pct, cur_sample = compute_cpu_pct_with_prev(stats, self._prev_container_cpu.get(cid))
            if cur_sample is not None:
                self._prev_container_cpu[cid] = cur_sample
            entry["cpu_pct"] = cpu_pct

        by_id = {item.get("Id"): item for item in listings if item.get("Id")}
        # ตัด container ที่ถูกลบออกไปแล้ว
        for cid in list(self.containers):
            if cid not in alive:
                self.containers.pop(cid, None)
                self._inspected_at.pop(cid, None)
                self._stats_at.pop(cid, None)
                self._prev_container_cpu.pop(cid, None)
                self._persisted_terminal.discard(cid)

        merged = {}
        for cid, item in by_id.items():
            entry = self.containers.get(cid, {})
            merged[cid] = normalize_container(
                item, entry.get("inspect"), entry.get("stats"), cpu_pct_override=entry.get("cpu_pct")
            )
        self._merged = merged

    # ------------------------------------------------------------------
    def _detect_events(self, now: datetime) -> list[tuple]:
        events = []
        for cid, cur in (getattr(self, "_merged", {}) or {}).items():
            state = (cur.get("state"), cur.get("restart_count"), cur.get("oom_killed"))
            prev = self._event_state.get(cid)
            self._event_state[cid] = state
            if prev is None:
                continue
            prev_state, prev_restart, prev_oom = prev
            name = cur.get("name")
            if cur.get("oom_killed") and not prev_oom:
                events.append(("critical", "oom_kill", name, f"Container {name} ถูก OOM killer ฆ่า"))
            elif (cur.get("restart_count") or 0) > (prev_restart or 0):
                events.append(("warning", "restart", name,
                               f"Container {name} รีสตาร์ท (รวม {(cur.get('restart_count') or 0)} ครั้ง)"))
            elif cur.get("state") != prev_state:
                sev = "info"
                if cur.get("state") == "exited" and (cur.get("exit_code") or 0) != 0:
                    sev = "warning"
                events.append((sev, "state_change", name,
                               f"Container {name}: {prev_state} → {cur.get('state')}"))
        return events

    async def _write_events(self, events: list[tuple], now: datetime) -> None:
        if not self.pool or not events:
            return
        async with self.pool.acquire() as conn:
            for severity, kind, entity, title in events:
                await conn.execute(
                    """
                    INSERT INTO monitor_events (ts, kind, severity, entity, title, detail)
                    VALUES ($1, $2, $3, $4, $5, '{}'::jsonb)
                    """,
                    now, kind, severity, entity, title,
                )

    # ------------------------------------------------------------------
    async def _probe(self, now: datetime) -> None:
        if not BACKEND_HEALTH_URL:
            return
        ok, status, latency, error = False, None, None, None
        started = asyncio.get_event_loop().time()
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.get(BACKEND_HEALTH_URL)
            status = resp.status_code
            ok = resp.status_code == 200
        except httpx.HTTPError as e:
            error = str(e)[:200]
        finally:
            latency = round((asyncio.get_event_loop().time() - started) * 1000, 1)
        self.probe = {"target": "backend_health", "ok": ok, "status": status,
                      "latency_ms": latency, "error": error, "ts": _iso(now)}
        if self.pool:
            try:
                async with self.pool.acquire() as conn:
                    await conn.execute(
                        """
                        INSERT INTO monitor_probe_samples (ts, target, ok, status, latency_ms, error)
                        VALUES ($1, 'backend_health', $2, $3, $4, $5)
                        ON CONFLICT (ts, target) DO NOTHING
                        """,
                        now, ok, status, latency, error,
                    )
            except Exception as e:  # noqa: BLE001
                logger.warning("เขียน probe ล้มเหลว: %s", e)

    # ------------------------------------------------------------------
    async def _probe_external(self, now: datetime) -> None:
        """synthetic probes ภายนอก + SSL countdown — best-effort ต่อ target"""
        results = {}
        for name, url in PROBE_TARGETS:
            result = await probe_url(url)
            results[name] = result
            if self.pool:
                try:
                    async with self.pool.acquire() as conn:
                        await conn.execute(
                            """
                            INSERT INTO monitor_probe_samples
                                (ts, target, ok, status, latency_ms, error, ssl_days_left)
                            VALUES ($1, $2, $3, $4, $5, $6, $7)
                            ON CONFLICT (ts, target) DO NOTHING
                            """,
                            now, name, result["ok"], result["status"],
                            result["latency_ms"], result["error"], result["ssl_days_left"],
                        )
                except Exception as e:  # noqa: BLE001
                    logger.warning("เขียน probe %s ล้มเหลว: %s", name, e)
        self.snapshot["probes"] = results

    # ------------------------------------------------------------------
    async def _refresh_df(self, now: datetime) -> None:
        try:
            data = await self.docker.system_df()
        except Exception as e:  # noqa: BLE001
            logger.warning("system df ล้มเหลว: %s", e)
            return
        self.df = parse_system_df(data)
        if self.pool and self.df:
            try:
                async with self.pool.acquire() as conn:
                    await conn.execute(
                        """
                        INSERT INTO monitor_docker_df_samples (
                            ts, images_bytes, images_reclaimable, images_count,
                            containers_bytes, containers_reclaimable, containers_count,
                            volumes_bytes, volumes_reclaimable, volumes_count,
                            build_cache_bytes, build_cache_reclaimable, build_cache_count
                        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
                        ON CONFLICT (ts) DO NOTHING
                        """,
                        now,
                        self.df["images"]["bytes"], self.df["images"]["reclaimable"], self.df["images"]["count"],
                        self.df["containers"]["bytes"], self.df["containers"]["reclaimable"], self.df["containers"]["count"],
                        self.df["volumes"]["bytes"], self.df["volumes"]["reclaimable"], self.df["volumes"]["count"],
                        self.df["build_cache"]["bytes"], self.df["build_cache"]["reclaimable"], self.df["build_cache"]["count"],
                    )
            except Exception as e:  # noqa: BLE001
                logger.warning("เขียน docker df ล้มเหลว: %s", e)

    # ------------------------------------------------------------------
    async def _refresh_host_info(self, now: datetime) -> None:
        version = await self.docker.version() or {}
        info = await self.docker.info() or {}
        osr = procs.parse_os_release(procs.read_host(f"{HOST_ROOT}/etc/os-release"))
        cpuinfo = procs.read_host(f"{HOST_PROC}/cpuinfo")
        mem = procs.parse_meminfo(procs.read_host(f"{HOST_PROC}/meminfo")) or {}
        cpu_times = procs.parse_cpu_times(procs.read_host(f"{HOST_PROC}/stat")) or {}
        self.host_info = {
            **osr,
            # Docker info.Name คือชื่อเครื่องจริง ส่วน platform.node() ใน container เป็นรหัสคอนเทนเนอร์
            "hostname": (info.get("Name") or platform.node()),
            "kernel": platform.release(),
            "arch": platform.machine(),
            "cpu_model": procs.parse_cpuinfo_model(cpuinfo),
            "cpu_cores": len(cpu_times.get("cores", [])),
            "mem_total": mem.get("mem_total"),
            "docker_version": version.get("Version"),
            "docker_api": version.get("ApiVersion"),
            "docker_name": info.get("Name"),
            "container_running": info.get("ContainersRunning"),
            "container_total": info.get("Containers"),
            "server_version": info.get("ServerVersion"),
            "reboot_required": os.path.exists(os.path.join(HOST_RUN, "reboot-required")),
            "updated_at": _iso(now),
        }
        if self.pool:
            try:
                async with self.pool.acquire() as conn:
                    await conn.execute(
                        """
                        INSERT INTO monitor_host_info (id, payload, updated_at)
                        VALUES (1, $1::jsonb, $2)
                        ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at
                        """,
                        json.dumps(self.host_info, default=str), now,
                    )
            except Exception as e:  # noqa: BLE001
                logger.warning("เขียน host_info ล้มเหลว: %s", e)

    # ------------------------------------------------------------------
    async def _persist_host(self, now: datetime) -> None:
        if not self.pool:
            return
        h = self.host
        try:
            async with self.pool.acquire() as conn:
                await conn.execute(
                    """
                    INSERT INTO monitor_host_samples (
                        ts, cpu_pct, per_core, cpu_user, cpu_system, cpu_iowait, cpu_steal,
                        load1, load5, load15, mem_total, mem_used, mem_available, mem_cache,
                        swap_total, swap_used, swap_in_bps, swap_out_bps,
                        net_rx_bps, net_tx_bps, io_read_bps, io_write_bps, io_read_iops, io_write_iops,
                        disks, net, tcp, fd_open, fd_max, oom_kills, extra
                    ) VALUES (
                        $1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,
                        $19,$20,$21,$22,$23,$24,$25::jsonb,$26::jsonb,$27::jsonb,$28,$29,$30,$31::jsonb
                    ) ON CONFLICT (ts) DO NOTHING
                    """,
                    now, h.get("cpu_pct"), json.dumps(h.get("per_core")),
                    h.get("cpu_user"), h.get("cpu_system"), h.get("cpu_iowait"), h.get("cpu_steal"),
                    h.get("load1"), h.get("load5"), h.get("load15"),
                    h.get("mem_total"), h.get("mem_used"), h.get("mem_available"), h.get("mem_cache"),
                    h.get("swap_total"), h.get("swap_used"), h.get("swap_in_bps"), h.get("swap_out_bps"),
                    h.get("net_rx_bps"), h.get("net_tx_bps"),
                    h.get("io_read_bps"), h.get("io_write_bps"), h.get("io_read_iops"), h.get("io_write_iops"),
                    json.dumps(h.get("disks") or []), json.dumps(h.get("net") or []),
                    json.dumps(h.get("tcp") or {}), h.get("fd_open"), h.get("fd_max"), h.get("oom_kills"),
                    json.dumps({"uptime_seconds": h.get("uptime_seconds"),
                                "reboot_required": h.get("reboot_required"),
                                "ntp_synced": h.get("ntp_synced")}),
                )
        except Exception as e:  # noqa: BLE001
            logger.warning("เขียน host sample ล้มเหลว: %s", e)

    async def _persist_containers(self, now: datetime) -> None:
        if not self.pool:
            return
        rows = []
        active_states = {"running", "restarting", "paused", "created"}
        newly_terminal: list[str] = []
        for c in (getattr(self, "_merged", {}) or {}).values():
            cid = c["full_id"]
            state = c.get("state") or "unknown"
            if state in active_states:
                self._persisted_terminal.discard(cid)
            else:
                # container ที่หยุดทำงานแล้วบันทึกแค่ครั้งเดียว ลด bloat ของ exited history
                if cid in self._persisted_terminal:
                    continue
                newly_terminal.append(cid)
            rows.append((
                now, cid, c["name"], c.get("stack"), c.get("project"), c.get("service"),
                state, c.get("health"), c.get("exit_code"), bool(c.get("oom_killed")),
                c.get("restart_count"), c.get("image"), c.get("image_id"),
                c.get("cpu_pct"), c.get("mem_used"), c.get("mem_limit"), c.get("mem_pct"),
                c.get("net_rx"), c.get("net_tx"), c.get("blk_read"), c.get("blk_write"),
                c.get("pids"), _parse_docker_ts(c.get("started_at")),
            ))
        if not rows:
            return
        try:
            async with self.pool.acquire() as conn:
                await conn.executemany(
                    """
                    INSERT INTO monitor_container_samples (
                        ts, container_id, name, stack, project, service, state, health,
                        exit_code, oom_killed, restart_count, image, image_id,
                        cpu_pct, mem_used, mem_limit, mem_pct, net_rx, net_tx,
                        blk_read, blk_write, pids, started_at
                    ) VALUES (
                        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,
                        $14,$15,$16,$17,$18,$19,$20,$21,$22,$23
                    ) ON CONFLICT (ts, container_id) DO NOTHING
                    """,
                    rows,
                )
            self._persisted_terminal.update(newly_terminal)
        except Exception as e:  # noqa: BLE001
            logger.warning("เขียน container samples ล้มเหลว: %s", e)

    # ------------------------------------------------------------------
    async def tick_once(self) -> None:
        now = datetime.now(timezone.utc)
        self.tick += 1
        self._sample_host(now)
        try:
            await self._sample_containers()
        except Exception as e:  # noqa: BLE001 — Docker ล่มต้องไม่ฆ่า host metrics
            logger.warning("อ่าน Docker API ล้มเหลว: %s", e)
            self._merged = {}

        events = self._detect_events(now)
        if events:
            await self._write_events(events, now)

        self.snapshot = {
            "updated_at": _iso(now),
            "host": self.host,
            "containers": sorted((getattr(self, "_merged", {}) or {}).values(),
                                 key=lambda c: (c.get("stack") or "", c.get("name") or "")),
            "df": self.df,
            "host_info": self.host_info,
            "probe": self.probe,
        }

        mono = self._mono()
        if mono - self._last_persist["host"] >= HOST_PERSIST_SECONDS:
            self._last_persist["host"] = mono
            await self._persist_host(now)
        if mono - self._last_persist["containers"] >= CONTAINER_PERSIST_SECONDS:
            self._last_persist["containers"] = mono
            await self._persist_containers(now)
        # ⚠️ /system/df ใช้ ~80 วิบน host นี้ ⇒ รันเป็น background task ไม่ await
        #    (tick ต้องกลับภายใน ~5 วิเพื่อให้ host sample เดินต่อ; MONITOR_DF_SECONDS<=0 = ปิด)
        if DF_SECONDS > 0 and (
            mono - self._last_persist["df"] >= DF_SECONDS
            or (self.df is None and mono - self._last_persist["df"] >= 120)
        ) and (self._df_task is None or self._df_task.done()):
            self._last_persist["df"] = mono
            self._df_task = asyncio.create_task(self._refresh_df(now))
        if mono - self._last_persist["info"] >= HOST_INFO_SECONDS or (
            not self.host_info and mono - self._last_persist["info"] >= 60
        ):
            self._last_persist["info"] = mono
            await self._refresh_host_info(now)
        if mono - self._last_persist["probe"] >= PROBE_SECONDS:
            self._last_persist["probe"] = mono
            await self._probe(now)
        if PROBE_TARGETS and mono - self._last_persist["ext_probe"] >= EXTERNAL_PROBE_SECONDS:
            self._last_persist["ext_probe"] = mono
            await self._probe_external(now)
        if self.pool and mono - self._last_persist["retention"] >= RETENTION_SECONDS:
            self._last_persist["retention"] = mono
            await run_retention(self.pool, now)

    async def run_forever(self) -> None:
        logger.info("▶️ collector เริ่มทำงาน (tick %.1fs)", TICK_SECONDS)
        while True:
            started = self._mono()
            try:
                await self.tick_once()
            except Exception as e:  # noqa: BLE001
                logger.error("❌ tick ล้มเหลว: %s", e, exc_info=True)
            elapsed = self._mono() - started
            await asyncio.sleep(max(0.5, TICK_SECONDS - elapsed))
