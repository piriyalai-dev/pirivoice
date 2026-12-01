"""🖥️ monitor_service — อ่านข้อมูล monitoring ให้หน้า /app/system (admin-only)

สองแหล่งข้อมูล:
1. **collector สด** (service `monitor`) — snapshot ปัจจุบัน + log/inspect/df
2. **PostgreSQL** (`monitor_*`) — ประวัติ + fallback เมื่อ collector ตาย

⚠️ collector ตายต้องไม่ทำให้หน้าเว็บพัง: คืนข้อมูลล่าสุดจาก DB พร้อม `stale=True`
   (frontend โชว์แบนเนอร์ "ข้อมูลอาจไม่เป็นปัจจุบัน" + จางลง — ไม่ใช่ 0%)
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import asyncpg
import httpx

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


async def _latest_containers(conn: asyncpg.Connection, restarts: dict[str, int]) -> list[dict]:
    rows = await conn.fetch(
        """
        SELECT DISTINCT ON (container_id) *
        FROM monitor_container_samples
        ORDER BY container_id, ts DESC
        """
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
    async with pool.acquire() as conn:
        latest = await _latest_host(conn)
        counts = await conn.fetch(
            "SELECT state, COUNT(*) AS n FROM ("
            "  SELECT DISTINCT ON (container_id) state FROM monitor_container_samples"
            "  ORDER BY container_id, ts DESC"
            ") t GROUP BY state"
        )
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
