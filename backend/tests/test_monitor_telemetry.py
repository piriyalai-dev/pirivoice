"""🧪 telemetry (Phase 3) — path/query normalization, percentile จาก histogram, flush ลง DB"""
from datetime import datetime, timedelta, timezone

import pytest

from core import telemetry


def test_normalize_path_collapses_ids():
    assert telemetry.normalize_path("/api/students/12345") == "/api/students/:n"
    assert (
        telemetry.normalize_path("/api/issues/0b6c9e5f-42eb-4c7c-8f4e-1234567890ab")
        == "/api/issues/:id"
    )
    assert telemetry.normalize_path("/api/monitor/containers/abcdef0123456789/logs").endswith("/:id/logs")


def test_normalize_query_hashes_params_and_whitespace():
    h1, s1 = telemetry.normalize_query("SELECT * FROM users WHERE id = $1   AND room = $2")
    h2, _ = telemetry.normalize_query("SELECT * FROM users\nWHERE id = $7 AND room = $9")
    assert h1 == h2  # พารามิเตอร์ต่างกันแต่รูปคิวรีเดียวกัน
    assert "$n" in s1 and "\n" not in s1


def test_percentile_from_histograms():
    empty = [0] * len(telemetry.LATENCY_BUCKETS)
    fast = empty[:]
    fast[3] = 10  # 100ms
    slow = empty[:]
    slow[8] = 10  # 5000ms
    assert telemetry.percentile([fast], 50) == 100
    assert telemetry.percentile([fast, slow], 50) == 100  # ครึ่งแรกเร็ว
    assert telemetry.percentile([fast, slow], 95) == 5000
    assert telemetry.percentile([], 95) is None


@pytest.mark.asyncio
async def test_flush_writes_closed_minute_rows(db_pool):
    now = datetime.now(timezone.utc)
    bucket = (now - timedelta(minutes=2)).replace(second=0, microsecond=0)
    buckets = [0] * len(telemetry.LATENCY_BUCKETS)
    buckets[2] = 3  # 50ms
    telemetry._agg.apm[(bucket, "/api/test", "2xx")] = [3, 0, 150.0, 60.0, buckets]
    telemetry._agg.queries[(bucket, "hash123")] = [3, 150.0, 60.0, 0, "SELECT 1"]
    telemetry._agg.traffic[(bucket, "1.2.3.4")] = [2, 1, 0, 1]
    telemetry._agg.lag[(bucket, "rep-1")] = [120.0, 100.0, 2]
    telemetry._agg.slow.append((
        now, None, "GET", "/api/test", 200, 640.0, 500.0, 140.0, 3, None, "1.2.3.4",
    ))
    try:
        await telemetry.flush(db_pool)
    finally:
        telemetry._agg.apm.clear()
        telemetry._agg.queries.clear()
        telemetry._agg.traffic.clear()
        telemetry._agg.lag.clear()
        telemetry._agg.slow.clear()

    async with db_pool.acquire() as conn:
        apm = await conn.fetchrow(
            "SELECT count, latency_buckets FROM monitor_apm_minute WHERE path = '/api/test'"
        )
        assert apm["count"] == 3
        assert apm["latency_buckets"][2] == 3
        q = await conn.fetchrow("SELECT calls, sample FROM monitor_query_stats WHERE query_hash = 'hash123'")
        assert q["calls"] == 3 and q["sample"] == "SELECT 1"
        tr = await conn.fetchrow("SELECT total, s401, s404 FROM monitor_traffic_ip WHERE ip = '1.2.3.4'")
        assert (tr["total"], tr["s401"], tr["s404"]) == (2, 1, 1)
        lag = await conn.fetchrow("SELECT max_ms, samples FROM monitor_eventloop_samples WHERE replica = 'rep-1'")
        assert lag["max_ms"] == 120.0 and lag["samples"] == 2
        slow = await conn.fetchrow("SELECT total_ms, db_ms, app_ms, query_count FROM monitor_slow_requests")
        assert slow["query_count"] == 3
        assert slow["db_ms"] == 500.0 and slow["app_ms"] == 140.0
