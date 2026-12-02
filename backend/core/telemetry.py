"""📈 telemetry — APM ฝั่ง backend (Phase 3)

เก็บ/สรุปข้อมูลประสิทธิภาพคำขอโดยไม่ต้องพึ่ง Prometheus หรือ pg_stat_statements:

1. **Middleware** วัดเวลารวมของทุก `/api/*` (ยกเว้น `/api/monitor/*` กัน recursion)
2. **asyncpg query logger** (`add_query_logger`) สะสมเวลา DB + จำนวนคิวรีต่อ request
   ⇒ slow request หนึ่งแถวมี `db_ms` / `app_ms` / `query_count` แยกกัน (จับ N+1 ได้)
3. **Aggregator ในหน่วยความจำ** ต่อนาที/ต่อ replica:
   - `monitor_apm_minute` — count/error/latency histogram (p50/p95/p99 ประมาณจาก histogram)
   - `monitor_query_stats` — คิวรีช้า/ถูกเรียกบ่อย (normalize $n) แทน `pg_stat_statements`
   - `monitor_traffic_ip` — เฉพาะ 4xx/5xx เพื่อจับ bot/สแกนช่องโหว่
   - `monitor_eventloop_samples` — event loop lag (sync code บล็อก loop)
4. **Flusher** เขียนเฉพาะ "นาทีที่ปิดแล้ว" ⇒ หนึ่ง replica เขียนหนึ่งแถวต่อ key (ไม่ต้อง upsert-add)

⚠️ ทุกอย่างเป็น best-effort: telemetry ล้มต้องไม่ทำให้ request ผู้ใช้ล้ม
"""
from __future__ import annotations

import asyncio
import contextvars
import hashlib
import logging
import os
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import asyncpg

from core.config import settings

logger = logging.getLogger("TELEMETRY")

# ขอบเขต latency (ms) — ค่าที่มากกว่าตัวสุดท้ายนับรวม bucket สุดท้าย
LATENCY_BUCKETS = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000]
_N_BUCKETS = len(LATENCY_BUCKETS)

_REPLICA = (os.environ.get("HOSTNAME") or "replica")[:40]

_UUID_RE = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
_LONG_HEX_RE = re.compile(r"\b[0-9a-fA-F]{16,}\b")
_DIGITS_RE = re.compile(r"\d+")
_WS_RE = re.compile(r"\s+")
_PARAM_RE = re.compile(r"\$\d+")

_SLOW_QUEUE_CAP = 2000


def _minute(dt: datetime) -> datetime:
    return dt.replace(second=0, microsecond=0)


def normalize_path(path: str) -> str:
    """ยุบ id ใน path เพื่อไม่ให้ cardinality ระเบิด (/api/students/123 → /api/students/:n)"""
    p = _UUID_RE.sub(":id", path)
    p = _LONG_HEX_RE.sub(":id", p)
    p = _DIGITS_RE.sub(":n", p)
    return p[:200]


def normalize_query(query: str) -> tuple[str, str]:
    s = _WS_RE.sub(" ", query).strip()
    s = _PARAM_RE.sub("$n", s)
    digest = hashlib.sha1(s.encode("utf-8", "replace")).hexdigest()[:16]
    return digest, s[:500]


@dataclass
class RequestTelemetry:
    db_ms: float = 0.0
    query_count: int = 0


_current: contextvars.ContextVar[Optional[RequestTelemetry]] = contextvars.ContextVar(
    "piri_request_telemetry", default=None
)


def start_request() -> RequestTelemetry:
    tel = RequestTelemetry()
    _current.set(tel)
    return tel


def clear_request() -> None:
    _current.set(None)


def on_query(record: Any) -> None:
    """callback จาก asyncpg — ต้องไม่ raise เด็ดขาด (จะหลุดเข้า request ของผู้ใช้)"""
    try:
        elapsed_ms = float(record.elapsed or 0.0) * 1000.0
        tel = _current.get()
        if tel is not None:
            tel.db_ms += elapsed_ms
            tel.query_count += 1

        query = getattr(record, "query", "") or ""
        if "monitor_" in query:
            return  # คิวรีของระบบ monitoring เอง — ไม่เก็บสถิติซ้ำ
        digest, sample = normalize_query(query)
        if not digest:
            return
        bucket = _minute(datetime.now(timezone.utc))
        entry = _agg.queries.get((bucket, digest))
        if entry is None:
            entry = _agg.queries[(bucket, digest)] = [0, 0.0, 0.0, 0, sample]
        entry[0] += 1
        entry[1] += elapsed_ms
        entry[2] = max(entry[2], elapsed_ms)
        if getattr(record, "exception", None) is not None:
            entry[3] += 1
    except Exception:  # noqa: BLE001
        logger.debug("telemetry.on_query ล้มเหลว", exc_info=True)


class _Aggregator:
    def __init__(self) -> None:
        self.apm: dict[tuple, list] = {}
        self.queries: dict[tuple, list] = {}
        self.traffic: dict[tuple, list] = {}
        self.lag: dict[tuple, list] = {}
        self.slow: list[tuple] = []


_agg = _Aggregator()


def record_request(
    *,
    method: str,
    path: str,
    status: int,
    total_ms: float,
    db_ms: float,
    query_count: int,
    ip: Optional[str] = None,
    trace_id: Optional[str] = None,
    user_id: Optional[int] = None,
) -> None:
    try:
        now = datetime.now(timezone.utc)
        bucket = _minute(now)
        norm = normalize_path(path)
        status_class = f"{status // 100}xx"
        key = (bucket, norm, status_class)
        entry = _agg.apm.get(key)
        if entry is None:
            entry = _agg.apm[key] = [0, 0, 0.0, 0.0, [0] * _N_BUCKETS]
        entry[0] += 1
        is_slow = total_ms >= settings.MONITOR_SLOW_MS or status >= 500
        if is_slow:
            entry[1] += 1
        entry[2] += total_ms
        entry[3] = max(entry[3], total_ms)
        idx = next((i for i, limit in enumerate(LATENCY_BUCKETS) if total_ms <= limit), _N_BUCKETS - 1)
        entry[4][idx] += 1

        if is_slow:
            if len(_agg.slow) >= _SLOW_QUEUE_CAP:
                _agg.slow.pop(0)
            _agg.slow.append((
                now, trace_id, method[:10], norm, status,
                round(total_ms, 1), round(db_ms, 1), round(max(total_ms - db_ms, 0.0), 1),
                query_count, user_id, (ip or "")[:45] or None,
            ))

        if status >= 400 and ip:
            tkey = (bucket, ip[:45])
            tentry = _agg.traffic.get(tkey)
            if tentry is None:
                tentry = _agg.traffic[tkey] = [0, 0, 0, 0]
            tentry[0] += 1
            if status == 401:
                tentry[1] += 1
            elif status == 403:
                tentry[2] += 1
            elif status == 404:
                tentry[3] += 1
    except Exception:  # noqa: BLE001
        logger.debug("telemetry.record_request ล้มเหลว", exc_info=True)


def record_eventloop_lag(lag_ms: float) -> None:
    bucket = _minute(datetime.now(timezone.utc))
    entry = _agg.lag.get((bucket, _REPLICA))
    if entry is None:
        entry = _agg.lag[(bucket, _REPLICA)] = [0.0, 0.0, 0]
    entry[0] = max(entry[0], lag_ms)
    entry[1] += lag_ms
    entry[2] += 1


def percentile(values: list[list[int]], pct: float) -> Optional[float]:
    """p50/p95/p99 จาก histogram ที่รวมหลายแถว (คืนขอบบนของ bucket)"""
    merged = [0] * _N_BUCKETS
    for arr in values:
        for i, n in enumerate(arr[:_N_BUCKETS]):
            merged[i] += int(n or 0)
    total = sum(merged)
    if total <= 0:
        return None
    target = total * pct / 100.0
    cumulative = 0
    for i, n in enumerate(merged):
        cumulative += n
        if cumulative >= target:
            return float(LATENCY_BUCKETS[i])
    return float(LATENCY_BUCKETS[-1])


def _collect_closed(now: datetime) -> tuple[list, list, list, list, list]:
    current = _minute(now)
    apm_rows = [
        (k[0], _REPLICA, k[1], k[2], v[0], v[1], v[2], v[3], v[4])
        for k, v in _agg.apm.items() if k[0] < current
    ]
    query_rows = [
        (k[0], _REPLICA, k[1], v[4], v[0], v[1], v[2], v[3])
        for k, v in _agg.queries.items() if k[0] < current
    ]
    traffic_rows = [
        (k[0], _REPLICA, k[1], v[0], v[1], v[2], v[3])
        for k, v in _agg.traffic.items() if k[0] < current
    ]
    lag_rows = [
        (k[0], k[1], v[0], (v[1] / v[2]) if v[2] else 0.0, v[2])
        for k, v in _agg.lag.items() if k[0] < current
    ]
    slow_rows = list(_agg.slow)
    return apm_rows, query_rows, traffic_rows, lag_rows, slow_rows


def _prune_closed(now: datetime) -> None:
    current = _minute(now)
    for store in (_agg.apm, _agg.queries, _agg.traffic, _agg.lag):
        for key in [k for k in store if k[0] < current]:
            store.pop(key, None)
    _agg.slow.clear()


async def flush(pool: asyncpg.Pool) -> None:
    now = datetime.now(timezone.utc)
    apm_rows, query_rows, traffic_rows, lag_rows, slow_rows = _collect_closed(now)
    if not any((apm_rows, query_rows, traffic_rows, lag_rows, slow_rows)):
        return
    try:
        async with pool.acquire() as conn:
            async with conn.transaction():
                if apm_rows:
                    await conn.executemany(
                        """
                        INSERT INTO monitor_apm_minute
                            (bucket, replica, path, status_class, count, slow_count,
                             total_ms, max_ms, latency_buckets)
                        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
                        ON CONFLICT (bucket, replica, path, status_class) DO NOTHING
                        """,
                        apm_rows,
                    )
                if query_rows:
                    await conn.executemany(
                        """
                        INSERT INTO monitor_query_stats
                            (bucket, replica, query_hash, sample, calls, total_ms, max_ms, errors)
                        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
                        ON CONFLICT (bucket, replica, query_hash) DO NOTHING
                        """,
                        query_rows,
                    )
                if traffic_rows:
                    await conn.executemany(
                        """
                        INSERT INTO monitor_traffic_ip
                            (bucket, replica, ip, total, s401, s403, s404)
                        VALUES ($1,$2,$3,$4,$5,$6,$7)
                        ON CONFLICT (bucket, replica, ip) DO NOTHING
                        """,
                        traffic_rows,
                    )
                if lag_rows:
                    await conn.executemany(
                        """
                        INSERT INTO monitor_eventloop_samples (bucket, replica, max_ms, avg_ms, samples)
                        VALUES ($1,$2,$3,$4,$5)
                        ON CONFLICT (bucket, replica) DO NOTHING
                        """,
                        lag_rows,
                    )
                if slow_rows:
                    await conn.executemany(
                        """
                        INSERT INTO monitor_slow_requests
                            (ts, trace_id, method, path, status, total_ms, db_ms, app_ms,
                             query_count, user_id, ip)
                        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                        """,
                        slow_rows,
                    )
        _prune_closed(now)
    except Exception:  # noqa: BLE001
        # ไม่ prune ⇒ ข้อมูลทั้งหมด (รวม slow rows) ยังอยู่ในหน่วยความจำ ลองใหม่รอบหน้าได้
        logger.warning("telemetry flush ล้มเหลว — จะลองใหม่รอบหน้า", exc_info=True)


async def _retention(pool: asyncpg.Pool) -> None:
    try:
        async with pool.acquire() as conn:
            async with conn.transaction():
                got = await conn.fetchval(
                    "SELECT pg_try_advisory_xact_lock(hashtext('piri_telemetry_retention'))"
                )
                if not got:
                    return
                await conn.execute(
                    "DELETE FROM monitor_apm_minute WHERE bucket < now() - interval '31 days'"
                )
                await conn.execute(
                    "DELETE FROM monitor_slow_requests WHERE ts < now() - interval '30 days'"
                )
                await conn.execute(
                    "DELETE FROM monitor_query_stats WHERE bucket < now() - interval '31 days'"
                )
                await conn.execute(
                    "DELETE FROM monitor_eventloop_samples WHERE bucket < now() - interval '31 days'"
                )
                await conn.execute(
                    "DELETE FROM monitor_traffic_ip WHERE bucket < now() - interval '24 hours'"
                )
    except Exception:  # noqa: BLE001
        logger.warning("telemetry retention ล้มเหลว", exc_info=True)


class _Background:
    def __init__(self) -> None:
        self.tasks: list[asyncio.Task] = []
        self.pool: Optional[asyncpg.Pool] = None

    async def _flusher(self) -> None:
        last_retention = 0.0
        loop = asyncio.get_running_loop()
        while True:
            await asyncio.sleep(15)
            if self.pool is not None:
                await flush(self.pool)
                if loop.time() - last_retention > 600:
                    last_retention = loop.time()
                    await _retention(self.pool)

    async def _lag_monitor(self) -> None:
        loop = asyncio.get_running_loop()
        interval = 0.5
        while True:
            started = loop.time()
            await asyncio.sleep(interval)
            drift = max((loop.time() - started - interval) * 1000.0, 0.0)
            record_eventloop_lag(drift)


_background = _Background()


def start_background(pool: asyncpg.Pool) -> None:
    _background.pool = pool
    _background.tasks = [
        asyncio.create_task(_background._flusher(), name="telemetry-flusher"),
        asyncio.create_task(_background._lag_monitor(), name="telemetry-lag"),
    ]


async def stop_background() -> None:
    for task in _background.tasks:
        task.cancel()
    for task in _background.tasks:
        try:
            await task
        except asyncio.CancelledError:
            pass
    _background.tasks = []
    if _background.pool is not None:
        await flush(_background.pool)
        _background.pool = None


async def init_connection(conn: asyncpg.Connection) -> None:
    """ใช้เป็น `init=` ของ asyncpg.create_pool (asyncpg **await** callback นี้) — ผูก query logger"""
    conn.add_query_logger(on_query)
