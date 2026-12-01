"""🧪 Retention / rollup ของ monitor_* — ใช้เวลา fix ในพารามิเตอร์ `now` (ไม่ mock นาฬิกา)

ยืนยันว่า:
- raw เก่า > 25 ชม. ถูก rollup เป็น 1 นาที แล้วลบ
- rollup 1 นาทีเก่า > 8 วัน ถูก rollup เป็น 15 นาที แล้วลบ
- rollup 15 นาทีเก่า > 31 วันถูกลบ
- container raw ถูก rollup เป็น 5 นาที
- probe/df/events ถูกตัดตามอายุ
"""
import json
from datetime import datetime, timedelta, timezone

import pytest

from monitor.rollups import run_retention

NOW = datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc)


async def _seed_host(db_pool, ts, cpu):
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_host_samples (ts, cpu_pct, mem_total, mem_used, mem_cache, disks) "
            "VALUES ($1, $2, 1000, 500, 100, $3::jsonb)",
            ts, cpu, json.dumps([{"mount": "/", "used_pct": 40.0, "free_bytes": 600}]),
        )


async def _seed_host_rollup(db_pool, resolution, bucket, cpu):
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_host_rollups (resolution_min, bucket, cpu_pct, sample_count) "
            "VALUES ($1, $2, $3, 6)",
            resolution, bucket, cpu,
        )


async def _seed_container(db_pool, ts, cid="a" * 64):
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_container_samples (ts, container_id, name, cpu_pct, mem_used) "
            "VALUES ($1, $2, 'ctr', 10.0, 100)",
            ts, cid,
        )


@pytest.mark.asyncio
async def test_retention_rolls_and_deletes(db_pool):
    raw_old = NOW - timedelta(hours=30)
    raw_mid = NOW - timedelta(hours=6)
    await _seed_host(db_pool, raw_old, 10.0)
    await _seed_host(db_pool, raw_old + timedelta(seconds=10), 30.0)
    await _seed_host(db_pool, raw_mid, 50.0)

    ten_days = NOW - timedelta(days=10)
    await _seed_host_rollup(db_pool, 1, ten_days, 20.0)
    two_days = NOW - timedelta(days=2)
    await _seed_host_rollup(db_pool, 1, two_days, 40.0)
    forty_days = NOW - timedelta(days=40)
    await _seed_host_rollup(db_pool, 15, forty_days, 60.0)

    await _seed_container(db_pool, raw_old)

    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_probe_samples (ts, target, ok, latency_ms) "
            "VALUES ($1, 'backend_health', TRUE, 50)",
            forty_days,
        )
        await conn.execute(
            "INSERT INTO monitor_docker_df_samples (ts, images_bytes) VALUES ($1, 100)", forty_days
        )
        await conn.execute(
            "INSERT INTO monitor_events (ts, kind, entity, title) VALUES ($1, 'restart', 'old', 'x')",
            NOW - timedelta(days=100),
        )
        await conn.execute(
            "INSERT INTO monitor_events (ts, kind, entity, title) VALUES ($1, 'restart', 'recent', 'y')",
            NOW - timedelta(days=1),
        )

    await run_retention(db_pool, now=NOW)

    async with db_pool.acquire() as conn:
        raw_rows = await conn.fetch("SELECT ts, cpu_pct FROM monitor_host_samples ORDER BY ts")
        assert [r["ts"] for r in raw_rows] == [raw_mid]

        # raw เก่า 30 ชม. ถูก rollup เป็น 1 นาทีก่อนลบ ⇒ ยังเหลือ 2 bucket ใน res1:
        #   (ก) bucket ที่เพิ่งสร้างจาก raw_old  (ข) bucket ที่ seed ไว้ตอน 2 วัน
        res1 = await conn.fetch(
            "SELECT bucket, cpu_pct FROM monitor_host_rollups WHERE resolution_min = 1 ORDER BY bucket"
        )
        assert [r["bucket"] for r in res1] == [two_days, raw_old.replace(second=0, microsecond=0)]
        assert res1[1]["cpu_pct"] == pytest.approx(20.0)  # avg(10, 30)

        res15 = await conn.fetch(
            "SELECT bucket, cpu_pct FROM monitor_host_rollups WHERE resolution_min = 15 ORDER BY bucket"
        )
        # 40 วันถูกลบ · 10 วันถูก rollup ขึ้นเป็น 15 นาที (raw_old อายุ 30 ชม. ยังไม่ถึง 8 วัน
        # ⇒ ยังอยู่ใน res1 ตามนโยบาย ไม่ถูกยุบ)
        assert len(res15) == 1
        assert res15[0]["bucket"].date() == ten_days.date()
        assert res15[0]["cpu_pct"] == 20.0

        raw_ctr = await conn.fetch("SELECT 1 FROM monitor_container_samples")
        assert raw_ctr == []
        ctr_rollup = await conn.fetch("SELECT container_id FROM monitor_container_rollups")
        assert len(ctr_rollup) == 1

        assert await conn.fetchval("SELECT COUNT(*) FROM monitor_probe_samples") == 0
        assert await conn.fetchval("SELECT COUNT(*) FROM monitor_docker_df_samples") == 0
        entities = await conn.fetch("SELECT entity FROM monitor_events")
        assert [r["entity"] for r in entities] == ["recent"]


@pytest.mark.asyncio
async def test_retention_is_idempotent(db_pool):
    raw_old = NOW - timedelta(hours=30)
    await _seed_host(db_pool, raw_old, 5.0)
    await run_retention(db_pool, now=NOW)
    await run_retention(db_pool, now=NOW)
    async with db_pool.acquire() as conn:
        assert await conn.fetchval("SELECT COUNT(*) FROM monitor_host_samples") == 0
        assert await conn.fetchval("SELECT COUNT(*) FROM monitor_host_rollups WHERE resolution_min = 1") == 1
