"""🧪 Unit tests ของ parser ในแพ็กเกจ `monitor` (ไม่ต้องมี DB / Docker / host จริง)

ครอบ: CPU%, meminfo, vmstat, diskstats, net/dev, TCP states, log demux, สูตร docker stats
"""
import struct
from datetime import datetime, timezone

import pytest

from monitor import logstream, procs
from monitor.collector import Collector
from monitor.docker_api import (
    DockerAPI,
    compute_cpu_pct,
    compute_cpu_pct_with_prev,
    compute_memory,
    compute_net,
    normalize_container,
    parse_system_df,
)

STAT_A = (
    "cpu  100 0 50 800 50 0 0 0 0 0\n"
    "cpu0 50 0 25 400 25 0 0 0 0 0\n"
    "cpu1 50 0 25 400 25 0 0 0 0 0\n"
)
STAT_B = (
    "cpu  200 0 100 900 100 0 0 0 0 0\n"
    "cpu0 100 0 50 450 50 0 0 0 0 0\n"
    "cpu1 100 0 50 450 50 0 0 0 0 0\n"
)


def test_cpu_percent_from_two_snapshots():
    res = procs.cpu_percent(procs.parse_cpu_times(STAT_A), procs.parse_cpu_times(STAT_B))
    assert res is not None
    # deltas: user 100, system 50, idle 100, iowait 50 → total 300
    assert res["cpu_pct"] == 50.0
    assert res["cpu_user"] == 33.33
    assert res["cpu_system"] == 16.67
    assert res["cpu_iowait"] == 16.67
    assert res["cpu_steal"] == 0.0
    assert [c["pct"] for c in res["per_core"]] == [50.0, 50.0]


def test_cpu_percent_counter_reset_returns_none():
    assert procs.cpu_percent(procs.parse_cpu_times(STAT_B), procs.parse_cpu_times(STAT_A)) is None


def test_cpu_percent_without_prev_returns_none():
    assert procs.cpu_percent(None, procs.parse_cpu_times(STAT_A)) is None


def test_meminfo_used_excludes_cache():
    text = (
        "MemTotal:       1000 kB\n"
        "MemFree:         100 kB\n"
        "MemAvailable:    400 kB\n"
        "Buffers:          50 kB\n"
        "Cached:          200 kB\n"
        "SReclaimable:     50 kB\n"
        "Shmem:            10 kB\n"
        "SwapTotal:       500 kB\n"
        "SwapFree:        100 kB\n"
    )
    mem = procs.parse_meminfo(text)
    kb = 1024
    assert mem["mem_total"] == 1000 * kb
    assert mem["mem_cache"] == (50 + 200 + 50 - 10) * kb
    assert mem["mem_used"] == 1000 * kb - 100 * kb - (290 * kb)
    assert mem["swap_used"] == 400 * kb


def test_swap_rates_from_vmstat():
    a = procs.parse_vmstat("pswpin 10\npswpout 20\noom_kill 1\n")
    b = procs.parse_vmstat("pswpin 14\npswpout 20\noom_kill 2\n")
    rates = procs.swap_rates(a, b, elapsed=2.0)
    assert rates["swap_in_bps"] == 4 * procs.PAGE_SIZE / 2.0
    assert rates["swap_out_bps"] == 0.0
    assert procs.swap_rates(None, b, 2.0) == {"swap_in_bps": None, "swap_out_bps": None}


def test_diskstats_skips_partitions_and_loop():
    text = (
        "8 0 sda 100 0 2048 0 50 0 4096 0 0 0 0\n"
        "8 1 sda1 90 0 1024 0 40 0 2048 0 0 0 0\n"
        "7 0 loop0 1 0 8 0 1 0 8 0 0 0 0\n"
        "259 0 nvme0n1 10 0 16 0 5 0 32 0 0 0 0\n"
    )
    devs = procs.parse_diskstats(text)
    assert set(devs) == {"sda", "nvme0n1"}
    assert devs["sda"]["read_bytes"] == 2048 * 512
    rates = procs.disk_rates(
        {"sda": {"read_bytes": 0, "write_bytes": 0, "read_ios": 0, "write_ios": 0}},
        devs,
        2.0,
    )
    assert rates["io_read_bps"] == devs["sda"]["read_bytes"] / 2.0
    assert rates["io_read_iops"] == 50.0


def test_net_dev_rates_excludes_lo():
    a = (
        "Inter-|   Receive                                                |  Transmit\n"
        " face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n"
        "  eth0: 1000 10 0 0 0 0 0 0 2000 20 0 0 0 0 0 0\n"
        "    lo: 9999 9 0 0 0 0 0 0 9999 9 0 0 0 0 0 0\n"
    )
    b = (
        "Inter-|   Receive                                                |  Transmit\n"
        " face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n"
        "  eth0: 1250 11 0 0 0 0 0 0 4000 30 0 0 0 0 0 0\n"
        "    lo: 19999 19 0 0 0 0 0 0 19999 19 0 0 0 0 0 0\n"
    )
    prev = procs.parse_net_dev(a)
    cur = procs.parse_net_dev(b)
    assert "lo" not in cur
    rates = procs.net_rates(prev, cur, 1.0)
    assert rates["net_rx_bps"] == (1250 - 1000) * 8
    assert rates["net_tx_bps"] == (4000 - 2000) * 8
    assert rates["net"][0]["iface"] == "eth0"


def test_tcp_states_counts_both_families():
    tcp = (
        "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n"
        "   0: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 1 1\n"
        "   1: 0100007F:1F90 0100007F:C350 01 00000000:00000000 00:00000000 00000000     0        0 1 1\n"
    )
    tcp6 = (
        "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n"
        "   0: ::1:1F90 ::1:C350 08 00000000:00000000 00:00000000 00000000     0        0 1 1\n"
        "   1: ::1:1F90 ::1:C351 06 00000000:00000000 00:00000000 00000000     0        0 1 1\n"
    )
    counts = procs.parse_tcp_states(tcp, tcp6)
    assert counts["listen"] == 1
    assert counts["established"] == 1
    assert counts["close_wait"] == 1
    assert counts["time_wait"] == 1
    assert counts["total"] == 4


def test_file_nr_and_mounts():
    assert procs.parse_file_nr("1024 512 200000") == {"fd_open": 1024, "fd_max": 200000}
    mounts = procs.parse_mounts(
        "/dev/sda2 / ext4 rw,relatime 0 0\n"
        "proc /proc proc rw 0 0\n"
        "/dev/sdb1 /mnt/my\\040disk xfs rw 0 0\n"
        "tmpfs /run tmpfs rw 0 0\n"
    )
    assert [(m["mount"], m["fstype"]) for m in mounts] == [("/", "ext4"), ("/mnt/my disk", "xfs")]


def _frame(stream: int, payload: bytes) -> bytes:
    return bytes([stream, 0, 0, 0]) + struct.pack(">I", len(payload)) + payload


def test_logstream_demux_stdout_stderr_and_timestamps():
    raw = _frame(1, b"2026-12-01T10:00:00.123456789Z hello\n") + _frame(
        2, b"2026-12-01T10:00:01.000000000Z \x1b[31mERROR\x1b[0m boom\n"
    )
    lines = logstream.parse_log_bytes(raw)
    assert lines[0]["ts"] == "2026-12-01T10:00:00.123456789Z"
    assert lines[0]["stream"] == "stdout"
    assert lines[0]["text"] == "hello"
    assert lines[1]["stream"] == "stderr"
    assert lines[1]["text"] == "ERROR boom"


def test_logstream_partial_frame_and_tty_raw():
    payload = b"line without header\n"
    raw = _frame(1, payload)
    partial = raw[:-4]  # ตัด frame กลางทาง
    lines = logstream.parse_log_bytes(partial)
    assert lines and lines[0]["text"].startswith("line without")

    tty = logstream.parse_log_bytes(b"raw tty output\nsecond line\n")
    assert [ln["text"] for ln in tty] == ["raw tty output", "second line"]


def test_docker_cpu_formula():
    stats = {
        "cpu_stats": {"cpu_usage": {"total_usage": 3000}, "system_cpu_usage": 20000, "online_cpus": 4},
        "precpu_stats": {"cpu_usage": {"total_usage": 1000}, "system_cpu_usage": 10000},
    }
    assert compute_cpu_pct(stats) == 80.0
    assert compute_cpu_pct({"cpu_stats": {}, "precpu_stats": {}}) is None


def test_docker_memory_and_net():
    stats = {
        "memory_stats": {"usage": 1000, "limit": 2000, "stats": {"inactive_file": 200}},
        "networks": {"eth0": {"rx_bytes": 10, "tx_bytes": 20}, "eth1": {"rx_bytes": 1, "tx_bytes": 2}},
    }
    used, limit, pct = compute_memory(stats)
    assert (used, limit, pct) == (800, 2000, 40.0)
    assert compute_net(stats) == (11, 22)
    huge = {"memory_stats": {"usage": 1000, "limit": 1 << 62, "stats": {}}}
    assert compute_memory(huge)[2] is None


def test_system_df_legacy_and_usage():
    legacy = {
        "Images": [
            {"Size": 100, "Containers": 1},
            {"Size": 50, "Containers": -1},
        ],
        "Containers": [{"SizeRw": 10, "State": "running"}, {"SizeRw": 5, "State": "exited"}],
        "Volumes": [{"UsageData": {"Size": 7, "RefCount": 0}}, {"UsageData": {"Size": 3, "RefCount": 2}}],
        "BuildCache": [{"Size": 20, "InUse": False}, {"Size": 4, "InUse": True}],
    }
    out = parse_system_df(legacy)
    assert out["images"] == {"bytes": 150, "reclaimable": 50, "count": 2}
    assert out["containers"] == {"bytes": 15, "reclaimable": 5, "count": 2}
    assert out["volumes"] == {"bytes": 10, "reclaimable": 7, "count": 2}
    assert out["build_cache"] == {"bytes": 24, "reclaimable": 20, "count": 2}

    modern = {
        "ImagesUsage": {"TotalSize": 500, "Reclaimable": 400, "TotalCount": 9},
        "ContainersUsage": {"TotalSize": 5, "Reclaimable": 1, "TotalCount": 2},
        "VolumesUsage": {"TotalSize": 3, "Reclaimable": 0, "TotalCount": 1},
        "BuildCacheUsage": {"TotalSize": 50, "Reclaimable": 50, "TotalCount": 4},
    }
    out2 = parse_system_df(modern)
    assert out2["images"]["bytes"] == 500
    assert out2["build_cache"]["reclaimable"] == 50


def test_exited_container_does_not_report_stale_health():
    """container ที่หยุดแล้วยังพก Health.Status ล่าสุด — ห้ามเอามารายงานว่าตอนนี้ผิดปกติ"""
    listing = {
        "Id": "a" * 64,
        "Names": ["/old"],
        "Image": "img:tag",
        "ImageID": "sha256:x",
        "State": "exited",
        "Status": "Exited (137) 5 minutes ago",
        "Labels": {},
    }
    inspect = {
        "State": {"Status": "exited", "ExitCode": 137, "OOMKilled": True, "Health": {"Status": "unhealthy"}},
        "RestartCount": 2,
    }
    c = normalize_container(listing, inspect, None)
    assert c["health"] is None
    assert c["exit_code"] == 137
    assert c["oom_killed"] is True


def test_system_df_docker29_singular_usage_keys():
    """ของจริงจาก Docker 29: ImageUsage (เอกพจน์) + LayersSize — ห้ามบวก Size ทุก image เอง"""
    data = {
        "LayersSize": 47_029_830_153,
        "ImageUsage": {"ActiveCount": 66, "Reclaimable": 29_701_966_942,
                       "TotalCount": 520, "TotalSize": 47_029_830_153},
        "ContainerUsage": {"ActiveCount": 40, "Reclaimable": 5_357_568,
                           "TotalCount": 176, "TotalSize": 289_681_408},
        "VolumeUsage": {"ActiveCount": 16, "Reclaimable": 117_264_099,
                        "TotalCount": 22, "TotalSize": 570_630_194},
        "BuildCacheUsage": {"Reclaimable": 34_445_125_918,
                            "TotalCount": 490, "TotalSize": 36_107_086_240},
        "Images": [{"Size": 1_010_652_530, "Containers": 6}],
    }
    out = parse_system_df(data)
    assert out["images"] == {"bytes": 47_029_830_153, "reclaimable": 29_701_966_942, "count": 520}
    assert out["build_cache"]["bytes"] == 36_107_086_240
    assert out["containers"]["count"] == 176


def test_docker_cpu_from_previous_one_shot_sample():
    """one-shot=true คืน precpu_stats=0 ⇒ ต้องคำนวณ delta จาก tick ก่อนหน้าได้"""
    s1 = {
        "cpu_stats": {"cpu_usage": {"total_usage": 1000}, "system_cpu_usage": 10000, "online_cpus": 4},
        "precpu_stats": {"cpu_usage": {"total_usage": 0}, "system_cpu_usage": 0},
    }
    s2 = {
        "cpu_stats": {"cpu_usage": {"total_usage": 3000}, "system_cpu_usage": 20000, "online_cpus": 4},
        "precpu_stats": {"cpu_usage": {"total_usage": 0}, "system_cpu_usage": 0},
    }
    pct1, cur1 = compute_cpu_pct_with_prev(s1, None)
    assert pct1 is None
    assert cur1 == (1000, 10000)

    pct2, cur2 = compute_cpu_pct_with_prev(s2, cur1)
    assert pct2 == 80.0
    assert cur2 == (3000, 20000)


@pytest.mark.asyncio
async def test_collector_skips_repeating_exited_containers():
    """container ที่ exited แล้วบันทึกแค่รอบเดียว ไม่บันทึกซ้ำทุก 30 วิ (ลด bloat 77%)"""
    import pytest

    class _FakeConn:
        def __init__(self, calls):
            self._calls = calls

        async def executemany(self, sql, rows):
            self._calls.append([r[2] for r in rows])

    class _FakeAcquire:
        def __init__(self, calls):
            self._calls = calls

        async def __aenter__(self):
            return _FakeConn(self._calls)

        async def __aexit__(self, *args):
            return False

    class _FakePool:
        def __init__(self):
            self.calls = []

        def acquire(self):
            return _FakeAcquire(self.calls)

    pool = _FakePool()
    col = Collector(pool, DockerAPI("http://unused"))
    col._merged = {
        "r1": {"full_id": "r" * 64, "name": "web", "state": "running"},
        "e1": {"full_id": "e" * 64, "name": "old", "state": "exited"},
    }
    now = datetime(2026, 12, 4, 3, 0, tzinfo=timezone.utc)
    await col._persist_containers(now)
    await col._persist_containers(now)
    assert pool.calls[0] == ["web", "old"]
    assert pool.calls[1] == ["web"]

    # ถ้ากลับมา running แล้ว exited อีกรอบ ต้องบันทึกตอนเปลี่ยนกลับได้
    col._merged["e1"]["state"] = "running"
    await col._persist_containers(now)
    assert pool.calls[2] == ["web", "old"]
    col._merged["e1"]["state"] = "exited"
    await col._persist_containers(now)
    assert pool.calls[3] == ["web", "old"]
    await col._persist_containers(now)
    assert pool.calls[4] == ["web"]
    await col.docker.close()
