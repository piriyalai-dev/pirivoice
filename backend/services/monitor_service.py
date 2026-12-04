"""🖥️ monitor_service — อ่านข้อมูล monitoring ให้หน้า /app/system (admin-only)

สองแหล่งข้อมูล:
1. **collector สด** (service `monitor`) — snapshot ปัจจุบัน + log/inspect/df
2. **PostgreSQL** (`monitor_*`) — ประวัติ + fallback เมื่อ collector ตาย

⚠️ collector ตายต้องไม่ทำให้หน้าเว็บพัง: คืนข้อมูลล่าสุดจาก DB พร้อม `stale=True`
   (frontend โชว์แบนเนอร์ "ข้อมูลอาจไม่เป็นปัจจุบัน" + จางลง — ไม่ใช่ 0%)
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import asyncpg
import httpx

from core import telemetry
from core.config import settings
from core.exceptions import ForbiddenError, NotFoundError, ServiceUnavailableError

_WINDOWS: dict[str, tuple] = {
    # window: (kind, resolution_min_or_seconds, seconds_back)
    "15m": ("raw", 10, 15 * 60),
    "1h": ("raw", 10, 3600),
    "24h": ("rollup", 1, 24 * 3600),
    "7d": ("rollup", 15, 7 * 86400),
    "30d": ("rollup30", 15, 30 * 86400),
}

_CONTAINER_ID_RE = re.compile(r"^[0-9a-f]{6,64}$")


def _jload(value: Any) -> Any:
    """asyncpg คืน JSON/JSONB เป็น str ⇒ แปลงกลับเป็น object"""
    if value is None:
        return None
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return None


def _iso(value: Optional[datetime]) -> Optional[str]:
    return value.isoformat() if value else None


def _f(value: Any) -> Optional[float]:
    return float(value) if value is not None else None


def _i(value: Any) -> Optional[int]:
    return int(value) if value is not None else None


async def _collector_get(client: Optional[httpx.AsyncClient], path: str) -> Optional[Any]:
    if client is None:
        return None
    try:
        resp = await client.get(path)
        if resp.status_code != 200:
            return None
        return resp.json()
    except (httpx.HTTPError, ValueError):
        return None


# ---------------------------------------------------------------------------
# อ่านจาก DB (fallback + ประวัติ)
# ---------------------------------------------------------------------------
def _host_row_to_live(row: asyncpg.Record) -> dict:
    extra = _jload(row["extra"]) or {}
    return {
        "ts": _iso(row["ts"]),
        "uptime_seconds": extra.get("uptime_seconds"),
        "cpu_pct": row["cpu_pct"],
        "per_core": _jload(row["per_core"]),
        "cpu_user": row["cpu_user"],
        "cpu_system": row["cpu_system"],
        "cpu_iowait": row["cpu_iowait"],
        "cpu_steal": row["cpu_steal"],
        "load1": row["load1"],
        "load5": row["load5"],
        "load15": row["load15"],
        "mem_total": row["mem_total"],
        "mem_used": row["mem_used"],
        "mem_available": row["mem_available"],
        "mem_cache": row["mem_cache"],
        "swap_total": row["swap_total"],
        "swap_used": row["swap_used"],
        "swap_in_bps": row["swap_in_bps"],
        "swap_out_bps": row["swap_out_bps"],
        "net_rx_bps": row["net_rx_bps"],
        "net_tx_bps": row["net_tx_bps"],
        "io_read_bps": row["io_read_bps"],
        "io_write_bps": row["io_write_bps"],
        "io_read_iops": row["io_read_iops"],
        "io_write_iops": row["io_write_iops"],
        "disks": _jload(row["disks"]) or [],
        "net": _jload(row["net"]) or [],
        "tcp": _jload(row["tcp"]) or {},
        "fd_open": row["fd_open"],
        "fd_max": row["fd_max"],
        "oom_kills": row["oom_kills"],
        "reboot_required": extra.get("reboot_required"),
        "ntp_synced": extra.get("ntp_synced"),
    }


def _container_row_to_item(row: asyncpg.Record, restarts: dict[str, int]) -> dict:
    return {
        "id": (row["container_id"] or "")[:12],
        "full_id": row["container_id"],
        "name": row["name"],
        "image": row["image"],
        "image_id": row["image_id"],
        "state": row["state"],
        "status_text": None,
        "health": row["health"],
        "exit_code": row["exit_code"],
        "oom_killed": bool(row["oom_killed"]),
        "restart_count": row["restart_count"],
        "started_at": _iso(row["started_at"]),
        "finished_at": None,
        "stack": row["stack"],
        "project": row["project"],
        "service": row["service"],
        "cpu_pct": row["cpu_pct"],
        "mem_used": row["mem_used"],
        "mem_limit": row["mem_limit"],
        "mem_pct": row["mem_pct"],
        "net_rx": row["net_rx"],
        "net_tx": row["net_tx"],
        "blk_read": row["blk_read"],
        "blk_write": row["blk_write"],
        "pids": row["pids"],
        "restarts_24h": restarts.get(row["name"]),
    }


def _df_row_to_out(row: asyncpg.Record) -> dict:
    return {
        "images": {"bytes": row["images_bytes"], "reclaimable": row["images_reclaimable"], "count": row["images_count"]},
        "containers": {"bytes": row["containers_bytes"], "reclaimable": row["containers_reclaimable"], "count": row["containers_count"]},
        "volumes": {"bytes": row["volumes_bytes"], "reclaimable": row["volumes_reclaimable"], "count": row["volumes_count"]},
        "build_cache": {"bytes": row["build_cache_bytes"], "reclaimable": row["build_cache_reclaimable"], "count": row["build_cache_count"]},
    }


async def _restart_counts(conn: asyncpg.Connection) -> dict[str, int]:
    rows = await conn.fetch(
        """
        SELECT entity, COUNT(*) AS n
        FROM monitor_events
        WHERE kind = 'restart' AND ts >= now() - interval '24 hours'
        GROUP BY entity
        """
    )
    return {r["entity"]: r["n"] for r in rows}


async def _latest_host(conn: asyncpg.Connection) -> Optional[dict]:
    row = await conn.fetchrow("SELECT * FROM monitor_host_samples ORDER BY ts DESC LIMIT 1")
    return _host_row_to_live(row) if row else None


async def _container_samples_cutoff(conn: asyncpg.Connection) -> Optional[datetime]:
    """คืนขอบล่างของช่วง snapshot ล่าสุด (max_ts - 10 นาที) ด้วย O(1) index probe บน ts DESC"""
    max_ts = await conn.fetchval("SELECT MAX(ts) FROM monitor_container_samples")
    if max_ts is None:
        return None
    return max_ts - timedelta(minutes=10)


async def _container_state_counts(conn: asyncpg.Connection) -> list[asyncpg.Record]:
    cutoff = await _container_samples_cutoff(conn)
    if cutoff is None:
        return []
    return await conn.fetch(
        "SELECT state, COUNT(*) AS n FROM ("
        "  SELECT DISTINCT ON (container_id) state FROM monitor_container_samples"
        "  WHERE ts >= $1 ORDER BY container_id, ts DESC"
        ") t GROUP BY state",
        cutoff,
    )


async def _latest_containers(conn: asyncpg.Connection, restarts: dict[str, int]) -> list[dict]:
    cutoff = await _container_samples_cutoff(conn)
    if cutoff is None:
        return []
    rows = await conn.fetch(
        """
        SELECT DISTINCT ON (container_id) *
        FROM monitor_container_samples
        WHERE ts >= $1
        ORDER BY container_id, ts DESC
        """,
        cutoff,
    )
    return [_container_row_to_item(r, restarts) for r in rows]


async def _latest_df(conn: asyncpg.Connection) -> Optional[dict]:
    row = await conn.fetchrow("SELECT * FROM monitor_docker_df_samples ORDER BY ts DESC LIMIT 1")
    return _df_row_to_out(row) if row else None


async def _host_info(conn: asyncpg.Connection) -> dict:
    row = await conn.fetchrow("SELECT payload, updated_at FROM monitor_host_info WHERE id = 1")
    if not row:
        return {"payload": {}, "updated_at": None}
    return {"payload": _jload(row["payload"]) or {}, "updated_at": _iso(row["updated_at"])}


# ---------------------------------------------------------------------------
# Public API ของ service
# ---------------------------------------------------------------------------
async def get_snapshot(pool: asyncpg.Pool, client: Optional[httpx.AsyncClient]) -> dict:
    live = await _collector_get(client, "/snapshot")
    async with pool.acquire() as conn:
        restarts = await _restart_counts(conn)
    if live:
        containers = []
        for c in live.get("containers") or []:
            containers.append({**c, "restarts_24h": restarts.get(c.get("name"))})
        host_info = live.get("host_info") or {}
        if not host_info:
            async with pool.acquire() as conn:
                host_info = (await _host_info(conn))["payload"]
        return {
            "updated_at": live.get("updated_at"),
            "stale": False,
            "host": live.get("host") or {},
            "containers": containers,
            "df": live.get("df"),
            "host_info": host_info,
            "probe": live.get("probe"),
        }

    async with pool.acquire() as conn:
        host = await _latest_host(conn)
        containers = await _latest_containers(conn, restarts)
        df = await _latest_df(conn)
        info = await _host_info(conn)
    probe = None
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT ts, ok, status, latency_ms, error FROM monitor_probe_samples "
            "WHERE target = 'backend_health' ORDER BY ts DESC LIMIT 1"
        )
        if row:
            probe = {"ts": _iso(row["ts"]), "ok": row["ok"], "status": row["status"],
                     "latency_ms": row["latency_ms"], "error": row["error"]}
    return {
        "updated_at": (host or {}).get("ts"),
        "stale": True,
        "host": host or {},
        "containers": containers,
        "df": df,
        "host_info": info["payload"],
        "probe": probe,
    }


def _disk_pct(host: dict) -> Optional[float]:
    values = [d.get("used_pct") for d in (host.get("disks") or []) if d.get("used_pct") is not None]
    return max(values) if values else None


async def get_health(pool: asyncpg.Pool, client: Optional[httpx.AsyncClient]) -> dict:
    live = await _collector_get(client, "/snapshot")
    latest: Optional[dict] = None
    counts: list[asyncpg.Record] = []
    async with pool.acquire() as conn:
        if live is None:
            latest = await _latest_host(conn)
            counts = await _container_state_counts(conn)
        p95 = await conn.fetchval(
            "SELECT percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) "
            "FROM monitor_probe_samples WHERE target = 'backend_health' AND ok "
            "AND ts >= now() - interval '5 minutes'"
        )
        spark_rows = await conn.fetch(
            """
            SELECT ts, cpu_pct,
                   100.0 * mem_used / NULLIF(mem_total, 0) AS mem_pct,
                   (SELECT MAX((d->>'used_pct')::real) FROM jsonb_array_elements(disks) d) AS disk_pct
            FROM monitor_host_samples
            WHERE ts >= now() - interval '5 minutes'
            ORDER BY ts
            """
        )
        probe_rows = await conn.fetch(
            "SELECT latency_ms FROM monitor_probe_samples WHERE target = 'backend_health' "
            "AND ok AND ts >= now() - interval '5 minutes' ORDER BY ts"
        )
        oom_recent = await conn.fetchval(
            "SELECT COUNT(*) FROM monitor_events WHERE kind = 'oom_kill' "
            "AND ts >= now() - interval '1 hour'"
        ) or 0
        last_probe = await conn.fetchrow(
            "SELECT ok FROM monitor_probe_samples WHERE target = 'backend_health' "
            "ORDER BY ts DESC LIMIT 1"
        )

    host = (live or {}).get("host") or latest or {}
    unhealthy_running: list[str] = []
    restarting: list[str] = []
    if live:
        running = sum(1 for c in live.get("containers") or [] if c.get("state") == "running")
        exited = sum(1 for c in live.get("containers") or [] if c.get("state") == "exited")
        total = len(live.get("containers") or [])
        # ⚠️ container ที่ exited ยังพก health ล่าสุด (unhealthy) ติดมา — นับเฉพาะที่กำลังรัน
        unhealthy_running = [
            c.get("name")
            for c in live.get("containers") or []
            if c.get("state") == "running" and c.get("health") == "unhealthy"
        ]
        restarting = [
            c.get("name")
            for c in live.get("containers") or []
            if c.get("state") == "restarting"
        ]
    else:
        running = sum(r["n"] for r in counts if r["state"] == "running")
        exited = sum(r["n"] for r in counts if r["state"] == "exited")
        total = sum(r["n"] for r in counts)
        health_bad = []

    mem_pct = None
    if host.get("mem_total") and host.get("mem_used") is not None:
        mem_pct = round(host["mem_used"] * 100.0 / host["mem_total"], 2)
    disk = _disk_pct(host)
    close_wait = (host.get("tcp") or {}).get("close_wait")

    issues: list[str] = []
    severity = 0
    if disk is not None and disk >= 90:
        severity = 2
        issues.append(f"ดิสก์ใช้งาน {disk:.0f}% — เสี่ยงเต็ม")
    elif disk is not None and disk >= 80:
        severity = max(severity, 1)
        issues.append(f"ดิสก์ใช้งาน {disk:.0f}%")
    if restarting:
        severity = 2
        issues.append("Container กำลังรีสตาร์ท: " + ", ".join(str(x) for x in restarting[:3]))
    if unhealthy_running:
        # unhealthy แต่ยังรัน = เตือน (ไม่ใช่ล่ม) — e.g. healthcheck ของ service ภายนอกพัง
        severity = max(severity, 1)
        issues.append("Container สุขภาพไม่ดี: " + ", ".join(str(x) for x in unhealthy_running[:3]))
    if oom_recent:
        severity = 2
        issues.append(f"พบ OOM kill {oom_recent} ครั้งใน 1 ชม.")
    if last_probe and last_probe["ok"] is False:
        severity = max(severity, 1)
        issues.append("Backend /health ตอบไม่ปกติ")
    if close_wait is not None and close_wait >= 100:
        severity = max(severity, 1)
        issues.append(f"TCP CLOSE_WAIT สูง ({close_wait})")

    data_available = bool(host) or total > 0
    status = "unknown" if not data_available else (
        "critical" if severity >= 2 else "warn" if severity >= 1 else "ok"
    )

    spark = {
        "cpu": [r["cpu_pct"] for r in spark_rows],
        "mem": [round(r["mem_pct"], 2) if r["mem_pct"] is not None else None for r in spark_rows],
        "disk": [r["disk_pct"] for r in spark_rows],
        "api": [r["latency_ms"] for r in probe_rows],
    }
    return {
        "status": status,
        "data_available": data_available,
        "stale": live is None,
        "updated_at": (live or {}).get("updated_at") or (host or {}).get("ts"),
        "cpu_pct": host.get("cpu_pct"),
        "mem_pct": mem_pct,
        "disk_pct": disk,
        "api_p95_ms": round(float(p95), 1) if p95 is not None else None,
        "containers_running": running,
        "containers_exited": exited,
        "containers_total": total,
        "issues": issues,
        "spark": spark,
    }


async def get_host_series(pool: asyncpg.Pool, window: str, per_core: bool = False) -> dict:
    kind, resolution, seconds = _WINDOWS.get(window, _WINDOWS["15m"])
    since = datetime.now(timezone.utc) - timedelta(seconds=seconds)
    async with pool.acquire() as conn:
        if kind == "raw":
            rows = await conn.fetch(
                """
                SELECT ts, cpu_pct, cpu_user, cpu_system, cpu_iowait, cpu_steal, load1,
                       mem_used, mem_total, mem_cache, swap_used, swap_total,
                       net_rx_bps, net_tx_bps, io_read_bps, io_write_bps, per_core,
                       (SELECT MAX((d->>'used_pct')::real) FROM jsonb_array_elements(disks) d) AS disk_max_used_pct,
                       (SELECT MIN((d->>'free_bytes')::bigint) FROM jsonb_array_elements(disks) d) AS disk_free_bytes
                FROM monitor_host_samples
                WHERE ts >= $1 ORDER BY ts
                """,
                since,
            )
        elif kind == "rollup":
            rows = await conn.fetch(
                """
                SELECT bucket AS ts, cpu_pct, cpu_user, cpu_system, cpu_iowait, cpu_steal, load1,
                       mem_used, mem_total, mem_cache, swap_used, swap_total,
                       net_rx_bps, net_tx_bps, io_read_bps, io_write_bps,
                       disk_max_used_pct, disk_free_bytes, NULL::jsonb AS per_core
                FROM monitor_host_rollups
                WHERE resolution_min = $1 AND bucket >= $2 ORDER BY bucket
                """,
                resolution,
                since,
            )
        else:  # rollup30 — รวม 15 นาที → 1 ชั่วโมง เพื่อคุมจำนวนจุด
            rows = await conn.fetch(
                """
                SELECT date_bin(interval '1 hour', bucket, 'epoch'::timestamptz) AS ts,
                       AVG(cpu_pct) AS cpu_pct, AVG(cpu_user) AS cpu_user,
                       AVG(cpu_system) AS cpu_system, AVG(cpu_iowait) AS cpu_iowait,
                       AVG(cpu_steal) AS cpu_steal, AVG(load1) AS load1,
                       ROUND(AVG(mem_used))::bigint AS mem_used,
                       ROUND(AVG(mem_total))::bigint AS mem_total,
                       ROUND(AVG(mem_cache))::bigint AS mem_cache,
                       ROUND(AVG(swap_used))::bigint AS swap_used,
                       ROUND(AVG(swap_total))::bigint AS swap_total,
                       AVG(net_rx_bps) AS net_rx_bps, AVG(net_tx_bps) AS net_tx_bps,
                       AVG(io_read_bps) AS io_read_bps, AVG(io_write_bps) AS io_write_bps,
                       MAX(disk_max_used_pct) AS disk_max_used_pct,
                       MIN(disk_free_bytes) AS disk_free_bytes,
                       NULL::jsonb AS per_core
                FROM monitor_host_rollups
                WHERE resolution_min = 15 AND bucket >= $1
                GROUP BY 1 ORDER BY 1
                """,
                since,
            )

    timestamps = [_iso(r["ts"]) for r in rows]
    series = {
        "window": window,
        "resolution_seconds": 3600 if kind == "rollup30" else (resolution * 60 if kind == "rollup" else resolution),
        "timestamps": timestamps,
        "cpu": [_f(r["cpu_pct"]) for r in rows],
        "cpu_user": [_f(r["cpu_user"]) for r in rows],
        "cpu_system": [_f(r["cpu_system"]) for r in rows],
        "cpu_iowait": [_f(r["cpu_iowait"]) for r in rows],
        "cpu_steal": [_f(r["cpu_steal"]) for r in rows],
        "load1": [_f(r["load1"]) for r in rows],
        "mem_used": [_i(r["mem_used"]) for r in rows],
        "mem_total": [_i(r["mem_total"]) for r in rows],
        "mem_cache": [_i(r["mem_cache"]) for r in rows],
        "swap_used": [_i(r["swap_used"]) for r in rows],
        "swap_total": [_i(r["swap_total"]) for r in rows],
        "net_rx_bps": [_f(r["net_rx_bps"]) for r in rows],
        "net_tx_bps": [_f(r["net_tx_bps"]) for r in rows],
        "io_read_bps": [_f(r["io_read_bps"]) for r in rows],
        "io_write_bps": [_f(r["io_write_bps"]) for r in rows],
        "disk_max_used_pct": [_f(r["disk_max_used_pct"]) for r in rows],
        "disk_free_bytes": [_i(r["disk_free_bytes"]) for r in rows],
        "per_core": None,
        "disk_forecast_days": None,
    }

    if per_core and kind == "raw":
        core_series: dict[str, list[Optional[float]]] = {}
        for r in rows:
            for c in _jload(r["per_core"]) or []:
                core_series.setdefault(str(c.get("core")), []).append(c.get("pct"))
        if core_series:
            series["per_core"] = core_series

    free_pairs = [(t, v) for t, v in zip(timestamps, series["disk_free_bytes"]) if v is not None and t]
    if len(free_pairs) >= 2 and seconds >= 86400:
        t0 = datetime.fromisoformat(free_pairs[0][0])
        t1 = datetime.fromisoformat(free_pairs[-1][0])
        days = (t1 - t0).total_seconds() / 86400
        slope = (free_pairs[-1][1] - free_pairs[0][1]) / days if days > 0 else 0
        if slope < 0 and free_pairs[-1][1] > 0:
            series["disk_forecast_days"] = round(free_pairs[-1][1] / (-slope), 1)
    return series


async def get_host_info(pool: asyncpg.Pool, client: Optional[httpx.AsyncClient]) -> dict:
    live = await _collector_get(client, "/snapshot")
    if live and live.get("host_info"):
        return {"payload": live["host_info"], "updated_at": live.get("updated_at")}
    async with pool.acquire() as conn:
        return await _host_info(conn)


async def get_containers(pool: asyncpg.Pool, client: Optional[httpx.AsyncClient]) -> dict:
    snap = await get_snapshot(pool, client)
    items = snap["containers"]
    return {
        "updated_at": snap["updated_at"],
        "stale": snap["stale"],
        "total": len(items),
        "items": items,
    }


async def get_container_inspect(client: Optional[httpx.AsyncClient], cid: str) -> dict:
    if not _CONTAINER_ID_RE.match(cid or ""):
        raise NotFoundError("รหัส container ไม่ถูกต้อง")
    if client is None:
        raise ServiceUnavailableError("collector ยังไม่พร้อม")
    try:
        resp = await client.get(f"/containers/{cid}/inspect")
    except httpx.HTTPError:
        raise ServiceUnavailableError("เชื่อมต่อ collector ไม่ได้")
    if resp.status_code == 403:
        raise ForbiddenError("ไม่ได้รับอนุญาตให้ดู container นี้")
    if resp.status_code == 404:
        raise NotFoundError("ไม่พบ container นี้")
    if resp.status_code != 200:
        raise ServiceUnavailableError("collector ตอบข้อมูลไม่สำเร็จ")
    return resp.json()


async def get_container_logs(
    client: Optional[httpx.AsyncClient], cid: str, tail: int, since: Optional[str]
) -> dict:
    if not _CONTAINER_ID_RE.match(cid or ""):
        raise NotFoundError("รหัส container ไม่ถูกต้อง")
    if client is None:
        raise ServiceUnavailableError("collector ยังไม่พร้อม")
    params: dict[str, Any] = {"tail": tail}
    if since:
        params["since"] = since
    try:
        resp = await client.get(f"/containers/{cid}/logs", params=params)
    except httpx.HTTPError:
        raise ServiceUnavailableError("เชื่อมต่อ collector ไม่ได้")
    if resp.status_code == 403:
        raise ForbiddenError("ไม่ได้รับอนุญาตให้ดู log ของ stack นี้")
    if resp.status_code == 404:
        raise NotFoundError("ไม่พบ container นี้")
    if resp.status_code != 200:
        raise ServiceUnavailableError("อ่าน log ไม่สำเร็จ")
    return resp.json()


async def get_storage(pool: asyncpg.Pool, client: Optional[httpx.AsyncClient]) -> dict:
    live = await _collector_get(client, "/df")
    if live and live.get("df"):
        return {"stale": False, "df": live["df"]}
    async with pool.acquire() as conn:
        df = await _latest_df(conn)
    return {"stale": True, "df": df}


async def get_events(pool: asyncpg.Pool, window: str = "24h") -> dict:
    seconds = _WINDOWS.get(window, _WINDOWS["24h"])[2]
    since = datetime.now(timezone.utc) - timedelta(seconds=seconds)
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT id, ts, kind, severity, entity, title, detail FROM monitor_events "
            "WHERE ts >= $1 ORDER BY ts DESC LIMIT 200",
            since,
        )
    return {
        "items": [
            {
                "id": r["id"],
                "ts": _iso(r["ts"]),
                "kind": r["kind"],
                "severity": r["severity"],
                "entity": r["entity"],
                "title": r["title"],
                "detail": _jload(r["detail"]) or {},
            }
            for r in rows
        ]
    }


# ============================================================
# 🆕 Phase 3 — APM / DB diagnostics / rule engine
# ============================================================
logger = logging.getLogger("MONITOR_SERVICE")


def _buckets(value: Any) -> list[int]:
    if isinstance(value, list):
        return [int(v or 0) for v in value]
    return []


async def get_apm(pool: asyncpg.Pool, window: str) -> dict:
    _, _, seconds = _WINDOWS.get(window, _WINDOWS["15m"])
    now = datetime.now(timezone.utc)
    since = now - timedelta(seconds=seconds)
    pct_since = max(since, now - timedelta(hours=24))

    async with pool.acquire() as conn:
        totals = await conn.fetch(
            "SELECT status_class, SUM(count)::bigint AS c, SUM(total_ms) AS t "
            "FROM monitor_apm_minute WHERE bucket >= $1 GROUP BY status_class",
            since,
        )
        per_min = await conn.fetch(
            "SELECT bucket, SUM(count)::bigint AS c FROM monitor_apm_minute "
            "WHERE bucket >= $1 GROUP BY bucket ORDER BY bucket",
            since,
        )
        endpoints = await conn.fetch(
            """
            SELECT path, SUM(count)::bigint AS c,
                   SUM(CASE WHEN status_class IN ('4xx','5xx') THEN count ELSE 0 END)::bigint AS e,
                   CASE WHEN SUM(count) > 0 THEN SUM(total_ms) / SUM(count) END AS avg_ms,
                   MAX(max_ms) AS m
            FROM monitor_apm_minute
            WHERE bucket >= $1
            GROUP BY path
            ORDER BY c DESC
            LIMIT 20
            """,
            since,
        )
        pct_rows = await conn.fetch(
            "SELECT bucket, latency_buckets FROM monitor_apm_minute WHERE bucket >= $1",
            pct_since,
        )
        lag = await conn.fetchrow(
            "SELECT MAX(max_ms) AS mx, AVG(avg_ms) AS av FROM monitor_eventloop_samples "
            "WHERE bucket >= $1",
            pct_since,
        )

    requests = sum(int(r["c"]) for r in totals)
    errors_4xx = sum(int(r["c"]) for r in totals if r["status_class"] == "4xx")
    errors_5xx = sum(int(r["c"]) for r in totals if r["status_class"] == "5xx")
    p50 = telemetry.percentile([_buckets(r["latency_buckets"]) for r in pct_rows], 50)
    p95 = telemetry.percentile([_buckets(r["latency_buckets"]) for r in pct_rows], 95)
    p99 = telemetry.percentile([_buckets(r["latency_buckets"]) for r in pct_rows], 99)

    # volume series (นาที ถ้า ≤ 24 ชม. · ชั่วโมงถ้ายาวกว่า)
    hourly = seconds > 86400
    vol_map: dict[str, int] = {}
    for r in per_min:
        bucket = r["bucket"]
        key = bucket.replace(minute=0, second=0, microsecond=0) if hourly else bucket
        iso = _iso(key) or ""
        vol_map[iso] = vol_map.get(iso, 0) + int(r["c"])
    labels = sorted(vol_map.keys())

    pct_map: dict[str, list[list[int]]] = {}
    for r in pct_rows:
        bucket = r["bucket"]
        key = bucket.replace(minute=0, second=0, microsecond=0) if hourly else bucket
        iso = _iso(key) or ""
        pct_map.setdefault(iso, []).append(_buckets(r["latency_buckets"]))
    series50 = [telemetry.percentile(pct_map[k], 50) if k in pct_map else None for k in labels]
    series95 = [telemetry.percentile(pct_map[k], 95) if k in pct_map else None for k in labels]
    series99 = [telemetry.percentile(pct_map[k], 99) if k in pct_map else None for k in labels]

    peak = max((int(r["c"]) for r in per_min), default=0) / 60.0 if not hourly else None
    return {
        "window": window,
        "requests": requests,
        "rps": round(requests / seconds, 2) if seconds else None,
        "peak_rps": round(peak, 2) if peak is not None else None,
        "errors_4xx": errors_4xx,
        "errors_5xx": errors_5xx,
        "error_rate": round((errors_4xx + errors_5xx) * 100.0 / requests, 2) if requests else None,
        "p50_ms": p50,
        "p95_ms": p95,
        "p99_ms": p99,
        "eventloop_max_ms": round(float(lag["mx"]), 1) if lag and lag["mx"] is not None else None,
        "eventloop_avg_ms": round(float(lag["av"]), 1) if lag and lag["av"] is not None else None,
        "percentile_window_hours": 24 if seconds > 86400 else max(1, round(seconds / 3600)),
        "timestamps": labels,
        "series_p50": series50,
        "series_p95": series95,
        "series_p99": series99,
        "volume": [vol_map[k] for k in labels],
        "endpoints": [
            {
                "path": r["path"],
                "count": int(r["c"]),
                "errors": int(r["e"]),
                "avg_ms": round(float(r["avg_ms"]), 1) if r["avg_ms"] is not None else None,
                "max_ms": round(float(r["m"]), 1) if r["m"] is not None else None,
            }
            for r in endpoints
        ],
    }


async def get_slow_requests(pool: asyncpg.Pool, window: str, limit: int = 100) -> dict:
    _, _, seconds = _WINDOWS.get(window, _WINDOWS["15m"])
    since = datetime.now(timezone.utc) - timedelta(seconds=seconds)
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT id, ts, method, path, status, total_ms, db_ms, app_ms, query_count, ip
            FROM monitor_slow_requests
            WHERE ts >= $1
            ORDER BY total_ms DESC
            LIMIT $2
            """,
            since,
            limit,
        )
    return {
        "items": [
            {
                "id": r["id"],
                "ts": _iso(r["ts"]),
                "method": r["method"],
                "path": r["path"],
                "status": r["status"],
                "total_ms": float(r["total_ms"]),
                "db_ms": float(r["db_ms"]),
                "app_ms": float(r["app_ms"]),
                "query_count": r["query_count"],
                "ip": r["ip"],
            }
            for r in rows
        ]
    }


async def get_db(pool: asyncpg.Pool, window: str) -> dict:
    _, _, seconds = _WINDOWS.get(window, _WINDOWS["15m"])
    since = datetime.now(timezone.utc) - timedelta(seconds=seconds)
    async with pool.acquire() as conn:
        act = await conn.fetchrow(
            """
            SELECT count(*)::int AS total,
                   count(*) FILTER (WHERE state = 'active')::int AS active,
                   count(*) FILTER (WHERE state = 'idle')::int AS idle,
                   count(*) FILTER (WHERE state = 'idle in transaction')::int AS idle_tx
            FROM pg_stat_activity WHERE datname = current_database()
            """
        )
        maxc = await conn.fetchval("SELECT setting::int FROM pg_settings WHERE name = 'max_connections'")
        hit = await conn.fetchval(
            "SELECT CASE WHEN blks_hit + blks_read = 0 THEN NULL "
            "ELSE ROUND(100.0 * blks_hit / (blks_hit + blks_read), 2) END "
            "FROM pg_stat_database WHERE datname = current_database()"
        )
        waits = await conn.fetch(
            """
            SELECT pid, state, EXTRACT(EPOCH FROM now() - query_start) * 1000 AS wait_ms,
                   pg_blocking_pids(pid) AS blocked_by, left(query, 300) AS query
            FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'
            ORDER BY query_start LIMIT 20
            """
        )
        longq = await conn.fetch(
            """
            SELECT pid, state, EXTRACT(EPOCH FROM now() - query_start) * 1000 AS wait_ms,
                   pg_blocking_pids(pid) AS blocked_by, left(query, 300) AS query
            FROM pg_stat_activity
            WHERE datname = current_database() AND state = 'active'
              AND pid <> pg_backend_pid() AND now() - query_start > interval '2 seconds'
            ORDER BY query_start LIMIT 10
            """
        )
        tables = await conn.fetch(
            """
            SELECT relname AS name, pg_total_relation_size(relid) AS total_bytes,
                   seq_scan, idx_scan, n_live_tup
            FROM pg_stat_user_tables
            ORDER BY total_bytes DESC LIMIT 12
            """
        )
        qstats = await conn.fetch(
            """
            SELECT query_hash, (ARRAY_AGG(sample ORDER BY bucket DESC))[1] AS sample,
                   SUM(calls)::bigint AS calls, SUM(total_ms) AS total_ms,
                   MAX(max_ms) AS max_ms, SUM(errors)::bigint AS errors
            FROM monitor_query_stats
            WHERE bucket >= $1
            GROUP BY query_hash
            ORDER BY total_ms DESC
            LIMIT 20
            """,
            since,
        )

    def _lock(r) -> dict:
        return {
            "pid": r["pid"],
            "state": r["state"],
            "wait_ms": round(float(r["wait_ms"]), 0) if r["wait_ms"] is not None else None,
            "blocked_by": list(r["blocked_by"] or []),
            "query": (r["query"] or "").strip(),
        }

    return {
        "connections": {
            "active": act["active"],
            "idle": act["idle"],
            "idle_in_transaction": act["idle_tx"],
            "total": act["total"],
            "max_connections": int(maxc or 0),
            "pool_size": pool.get_size(),
            "pool_idle": pool.get_idle_size(),
            "pool_max": pool.get_max_size(),
        },
        "cache_hit_ratio": float(hit) if hit is not None else None,
        "locks": [_lock(r) for r in waits],
        "long_queries": [_lock(r) for r in longq],
        "top_queries": [
            {
                "query_hash": r["query_hash"],
                "sample": r["sample"] or "-",
                "calls": int(r["calls"]),
                "total_ms": round(float(r["total_ms"]), 1),
                "mean_ms": round(float(r["total_ms"]) / int(r["calls"]), 2) if r["calls"] else 0,
                "max_ms": round(float(r["max_ms"]), 1),
                "errors": int(r["errors"]),
            }
            for r in qstats
        ],
        "tables": [
            {
                "name": r["name"],
                "total_bytes": int(r["total_bytes"] or 0),
                "seq_scan": int(r["seq_scan"] or 0),
                "idx_scan": int(r["idx_scan"] or 0),
                "live_tup": int(r["n_live_tup"] or 0),
            }
            for r in tables
        ],
    }


async def get_diagnostics(pool: asyncpg.Pool) -> dict:
    """🧠 Rule engine — เทียบข้อมูลข้ามชั้นแล้วสรุปเป็นภาษาไทย (Phase 3)"""
    now = datetime.now(timezone.utc)
    since15 = now - timedelta(minutes=15)
    items: list[dict] = []

    async with pool.acquire() as conn:
        host = await _latest_host(conn)
        restarts = await _restart_counts(conn)
        containers = await _latest_containers(conn, restarts)
        df = await _latest_df(conn)
        probe = await conn.fetchrow(
            "SELECT ok, ts FROM monitor_probe_samples WHERE target = 'backend_health' "
            "ORDER BY ts DESC LIMIT 1"
        )
        oom_1h = await conn.fetchval(
            "SELECT COUNT(*) FROM monitor_events WHERE kind = 'oom_kill' "
            "AND ts >= now() - interval '1 hour'"
        ) or 0
        lag = await conn.fetchrow(
            "SELECT MAX(max_ms) AS mx FROM monitor_eventloop_samples WHERE bucket >= $1",
            since15,
        )
        pct_rows = await conn.fetch(
            "SELECT latency_buckets FROM monitor_apm_minute WHERE bucket >= $1", since15
        )
        slow = await conn.fetchrow(
            "SELECT COUNT(*)::int AS n, COALESCE(SUM(total_ms), 0) AS total, "
            "COALESCE(SUM(db_ms), 0) AS db FROM monitor_slow_requests WHERE ts >= $1",
            since15,
        )
        slow_top = await conn.fetchrow(
            "SELECT path, SUM(db_ms) AS db, SUM(total_ms) AS total FROM monitor_slow_requests "
            "WHERE ts >= $1 GROUP BY path ORDER BY SUM(total_ms) DESC LIMIT 1",
            since15,
        )
        idle_tx = await conn.fetchval(
            "SELECT COUNT(*) FROM pg_stat_activity WHERE datname = current_database() "
            "AND state = 'idle in transaction'"
        ) or 0
        locks = await conn.fetchval(
            "SELECT COUNT(*) FROM pg_stat_activity WHERE datname = current_database() "
            "AND wait_event_type = 'Lock'"
        ) or 0
        backups = await conn.fetch(
            "SELECT DISTINCT ON (job) job, ts, status, size_bytes FROM monitor_backup_reports "
            "ORDER BY job, ts DESC"
        )

    host = host or {}
    disks = host.get("disks") or []
    disk_pct = max((d.get("used_pct") or 0) for d in disks) if disks else None
    disk_total = max((d.get("total_bytes") or 0) for d in disks) if disks else 0
    mem_total = host.get("mem_total") or 0
    mem_available = host.get("mem_available") or 0
    tcp = host.get("tcp") or {}
    steal = host.get("cpu_steal")
    iowait = host.get("cpu_iowait")
    swap_out = host.get("swap_out_bps")
    p95 = telemetry.percentile([_buckets(r["latency_buckets"]) for r in pct_rows], 95)
    lag_max = float(lag["mx"]) if lag and lag["mx"] is not None else None
    backend_cpu = max(
        ((c.get("cpu_pct") or 0) for c in containers
         if c.get("service") and "backend" in str(c.get("service"))),
        default=0,
    )

    if disk_pct is not None and disk_pct >= 90:
        items.append({
            "code": "disk_full", "severity": "critical",
            "title": f"ดิสก์เหลือน้อย ({disk_pct:.0f}%)",
            "detail": "ใช้ docker system df ตรวจ build cache/image ที่คืนพื้นที่ได้",
            "action_tab": "docker",
        })
    elif disk_pct is not None and disk_pct >= 80:
        items.append({
            "code": "disk_high", "severity": "warn",
            "title": f"ดิสก์ใช้งาน {disk_pct:.0f}%",
            "detail": "ควรวางแผนล้าง image/build cache ก่อนถึง 90%",
            "action_tab": "docker",
        })
    if df and df.get("build_cache", {}).get("reclaimable") and disk_total:
        ratio = df["build_cache"]["reclaimable"] / disk_total
        if ratio >= 0.15:
            items.append({
                "code": "build_cache", "severity": "warn",
                "title": f"Build cache ค้าง {ratio * 100:.0f}% ของดิสก์",
                "detail": "ล้างได้ด้วย docker builder prune (ดูตัวเลขในแท็บ Docker)",
                "action_tab": "docker",
            })
    unhealthy = [c["name"] for c in containers if c.get("state") == "running" and c.get("health") == "unhealthy"]
    restarting = [c["name"] for c in containers if c.get("state") == "restarting"]
    if restarting:
        items.append({
            "code": "container_restarting", "severity": "critical",
            "title": "Container กำลังรีสตาร์ท: " + ", ".join(restarting[:3]),
            "detail": "เปิด docker tab เพื่อดู exit code / log ล่าสุด",
            "action_tab": "docker",
        })
    if unhealthy:
        items.append({
            "code": "container_unhealthy", "severity": "warn",
            "title": "Container สุขภาพไม่ดี: " + ", ".join(unhealthy[:3]),
            "detail": "healthcheck ล้มเหลวแต่ container ยังรัน — ดู log ในแท็บ Docker",
            "action_tab": "docker",
        })
    if oom_1h:
        items.append({
            "code": "oom", "severity": "critical",
            "title": f"พบ OOM kill {oom_1h} ครั้งใน 1 ชม.",
            "detail": "ตรวจ RAM/limit ของ container ที่ถูก kill — อาจเป็น memory leak",
            "action_tab": "docker",
        })
    if mem_total and mem_available / mem_total < 0.10 and (swap_out or 0) > 1_000_000:
        items.append({
            "code": "swap_storm", "severity": "critical",
            "title": "RAM ใกล้หมดและกำลัง swap หนัก",
            "detail": "ทั้งระบบจะหน่วง — ลด container ที่กินแรมหรือเพิ่ม RAM",
            "action_tab": "host",
        })
    if steal is not None and steal >= 15:
        items.append({
            "code": "steal", "severity": "warn",
            "title": f"CPU steal สูง {steal:.0f}%",
            "detail": "โฮสต์ VPS ถูกแชร์ทรัพยากร — ปัญหาอยู่นอกโค้ดเรา",
            "action_tab": "host",
        })
    if iowait is not None and iowait >= 25:
        items.append({
            "code": "iowait", "severity": "warn",
            "title": f"CPU รอ I/O สูง {iowait:.0f}%",
            "detail": "ดิสก์ตัน — ตรวจ Disk I/O และ backup/query หนัก",
            "action_tab": "host",
        })
    if lag_max is not None and lag_max >= 200 and backend_cpu >= 70:
        items.append({
            "code": "eventloop", "severity": "warn",
            "title": f"Event loop ค้าง {lag_max:.0f} ms",
            "detail": "มีโค้ด synchronous บล็อก worker (เช่น ประมวลผลไฟล์/รูป) — ดู slow requests",
            "action_tab": "apm",
        })
    slow_total = float(slow["total"] or 0)
    slow_db = float(slow["db"] or 0)
    if slow_total > 0 and slow_db / slow_total >= 0.7 and slow_top:
        share = slow_db / slow_total * 100
        items.append({
            "code": "db_bound", "severity": "warn",
            "title": f"ความหน่วงมาจากฐานข้อมูล ({share:.0f}% ของเวลา)",
            "detail": f"path ที่หนักสุด: {slow_top['path']} (DB "
                      f"{float(slow_top['db']) / max(float(slow_top['total']), 1) * 100:.0f}% ของ endpoint นั้น)",
            "action_tab": "db",
        })
    close_wait = tcp.get("close_wait")
    if close_wait is not None and close_wait >= 100:
        items.append({
            "code": "close_wait", "severity": "warn",
            "title": f"TCP CLOSE_WAIT สูง ({close_wait})",
            "detail": "อาจมีโค้ด/ไคลเอนต์เปิด connection แล้วไม่ปิด",
            "action_tab": "host",
        })
    if idle_tx >= 3 or locks > 0:
        items.append({
            "code": "db_transaction", "severity": "warn",
            "title": f"DB มี idle-in-transaction {idle_tx} / lock {locks}",
            "detail": "ธุรกรรมค้างจะล็อกตารางและทำทั้งเว็บหน่วง",
            "action_tab": "db",
        })
    if probe is not None and probe["ok"] is False:
        items.append({
            "code": "backend_probe", "severity": "critical",
            "title": "Backend /health ตอบไม่ปกติ",
            "detail": "ตรวจ container backend และ DB connection",
            "action_tab": "docker",
        })
    for b in backups:
        age_h = (now - b["ts"]).total_seconds() / 3600 if b["ts"] else 999
        if b["status"] not in ("success", "ok") or (b["size_bytes"] or 0) == 0:
            items.append({
                "code": f"backup_{b['job']}", "severity": "critical",
                "title": f"Backup '{b['job']}' ล้มเหลว/ไฟล์ผิดปกติ",
                "detail": f"สถานะล่าสุด: {b['status']} · ขนาด {b['size_bytes']} ไบต์",
                "action_tab": "jobs",
            })
        elif age_h > 26:
            items.append({
                "code": f"backup_stale_{b['job']}", "severity": "warn",
                "title": f"Backup '{b['job']}' ไม่วิ่งมา {age_h:.0f} ชม.",
                "detail": "ตรวจ cron/สคริปต์ backup",
                "action_tab": "jobs",
            })

    order = {"critical": 0, "warn": 1, "info": 2}
    items.sort(key=lambda i: order.get(i["severity"], 3))
    return {"items": items}


# ============================================================
# 🆕 Phase 4 — backup heartbeat / probes / traffic / alerts
# ============================================================
async def get_backups(pool: asyncpg.Pool, days: int = 30) -> dict:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT id, ts, job, status, size_bytes, duration_s, remote, detail "
            "FROM monitor_backup_reports WHERE ts >= now() - ($1 || ' days')::interval "
            "ORDER BY ts DESC LIMIT 200",
            str(days),
        )
    return {
        "items": [
            {
                "id": r["id"],
                "ts": _iso(r["ts"]),
                "job": r["job"],
                "status": r["status"],
                "size_bytes": r["size_bytes"],
                "duration_s": float(r["duration_s"]) if r["duration_s"] is not None else None,
                "remote": r["remote"],
                "detail": _jload(r["detail"]) or {},
            }
            for r in rows
        ]
    }


async def add_backup_report(pool: asyncpg.Pool, data: dict) -> dict:
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            INSERT INTO monitor_backup_reports (job, status, size_bytes, duration_s, remote, detail)
            VALUES ($1, $2, $3, $4, $5, $6::jsonb)
            RETURNING id, ts, job, status, size_bytes, duration_s, remote, detail
            """,
            data["job"], data["status"], data.get("size_bytes"), data.get("duration_s"),
            data.get("remote"), json.dumps(data.get("detail") or {}),
        )
    return {
        "id": row["id"],
        "ts": _iso(row["ts"]),
        "job": row["job"],
        "status": row["status"],
        "size_bytes": row["size_bytes"],
        "duration_s": float(row["duration_s"]) if row["duration_s"] is not None else None,
        "remote": row["remote"],
        "detail": _jload(row["detail"]) or {},
    }


async def get_probes(pool: asyncpg.Pool) -> dict:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT DISTINCT ON (target) target, ts, ok, status, latency_ms, ssl_days_left, error
            FROM monitor_probe_samples
            WHERE ts >= now() - interval '24 hours'
            ORDER BY target, ts DESC
            """
        )
    return {
        "items": [
            {
                "target": r["target"],
                "ts": _iso(r["ts"]),
                "ok": r["ok"],
                "status": r["status"],
                "latency_ms": float(r["latency_ms"]) if r["latency_ms"] is not None else None,
                "ssl_days_left": r["ssl_days_left"],
                "error": r["error"],
            }
            for r in rows
        ]
    }


async def get_traffic(pool: asyncpg.Pool, window: str = "24h") -> dict:
    _, _, seconds = _WINDOWS.get(window, _WINDOWS["24h"])
    since = datetime.now(timezone.utc) - timedelta(seconds=seconds)
    async with pool.acquire() as conn:
        hourly = await conn.fetch(
            """
            SELECT date_bin(interval '1 hour', bucket, 'epoch'::timestamptz) AS h,
                   SUM(total)::bigint AS total, SUM(s401)::bigint AS s401,
                   SUM(s403)::bigint AS s403, SUM(s404)::bigint AS s404
            FROM monitor_traffic_ip
            WHERE bucket >= $1
            GROUP BY h ORDER BY h
            """,
            since,
        )
        top = await conn.fetch(
            """
            SELECT ip, SUM(total)::bigint AS n FROM monitor_traffic_ip
            WHERE bucket >= now() - interval '15 minutes'
            GROUP BY ip ORDER BY n DESC LIMIT 5
            """
        )
    return {
        "hourly": [
            {
                "ts": _iso(r["h"]) or "",
                "total": int(r["total"]),
                "s401": int(r["s401"]),
                "s403": int(r["s403"]),
                "s404": int(r["s404"]),
            }
            for r in hourly
        ],
        "top_ips": [{"ip": r["ip"], "count": int(r["n"])} for r in top],
    }


async def alert_loop(pool: asyncpg.Pool) -> None:
    """🔔 แจ้งเตือน critical เข้า webhook (ถ้าตั้ง `MONITOR_ALERT_WEBHOOK`) — dedupe 30 นาที"""
    while True:
        try:
            if settings.MONITOR_ALERT_WEBHOOK:
                await _alert_cycle(pool)
        except Exception:  # noqa: BLE001
            logger.warning("alert cycle ล้มเหลว", exc_info=True)
        await asyncio.sleep(300)


async def _alert_cycle(pool: asyncpg.Pool) -> None:
    diagnostics = await get_diagnostics(pool)
    criticals = [d for d in diagnostics["items"] if d["severity"] == "critical"]
    if not criticals:
        return
    to_send: list[dict] = []
    async with pool.acquire() as conn:
        async with conn.transaction():
            got = await conn.fetchval(
                "SELECT pg_try_advisory_xact_lock(hashtext('piri_monitor_alerts'))"
            )
            if not got:
                return
            for item in criticals[:5]:
                recent = await conn.fetchval(
                    "SELECT 1 FROM monitor_events WHERE kind = 'alert_sent' AND entity = $1 "
                    "AND ts > now() - interval '30 minutes' LIMIT 1",
                    item["code"],
                )
                if recent:
                    continue
                await conn.execute(
                    "INSERT INTO monitor_events (kind, severity, entity, title) "
                    "VALUES ('alert_sent', 'info', $1, $2)",
                    item["code"], item["title"][:200],
                )
                to_send.append(item)
    if not to_send:
        return
    lines = [f"🔴 PIRIvoice ({settings.PROJECT_NAME.split(' ')[0]})"]
    for item in to_send:
        lines.append(f"• {item['title']} — {item['detail']}")
    text = "\n".join(lines)[:1900]
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(settings.MONITOR_ALERT_WEBHOOK, json={"content": text})
    except httpx.HTTPError as e:
        logger.warning("ส่ง alert webhook ไม่สำเร็จ: %s", e)
