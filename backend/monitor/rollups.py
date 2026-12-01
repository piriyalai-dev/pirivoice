"""🗄️ rollups — downsampling + retention ของข้อมูล monitoring

raw (10 วิ) → 1 นาที (เก็บ 8 วัน) → 15 นาที (เก็บ 31 วัน)

⚠️ ทำงานใน collector เอง (ไม่ใช่ backend) — backend เป็นผู้ "อ่าน" เท่านั้น
   และทุกครั้งถือ `pg_advisory_xact_lock` ⇒ collector 2 ตัว/2 stack พร้อมกัน
   (staging + production บนเครื่องเดียว) จะไม่แย่งกัน rollup/DELETE
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from core.config import settings

logger = logging.getLogger("MONITOR_ROLLUPS")


async def _rollup_host_1min(conn, cutoff: datetime) -> None:
    await conn.execute(
        """
        WITH mx AS (
            SELECT COALESCE(MAX(bucket), 'epoch'::timestamptz) AS b
            FROM monitor_host_rollups WHERE resolution_min = 1
        )
        INSERT INTO monitor_host_rollups (
            resolution_min, bucket, cpu_pct, cpu_user, cpu_system, cpu_iowait, cpu_steal,
            load1, load5, load15, mem_total, mem_used, mem_available, mem_cache,
            swap_total, swap_used, disk_max_used_pct, disk_free_bytes,
            net_rx_bps, net_tx_bps, io_read_bps, io_write_bps, sample_count
        )
        SELECT 1, date_trunc('minute', s.ts),
            AVG(s.cpu_pct), AVG(s.cpu_user), AVG(s.cpu_system), AVG(s.cpu_iowait), AVG(s.cpu_steal),
            AVG(s.load1), AVG(s.load5), AVG(s.load15),
            ROUND(AVG(s.mem_total))::bigint, ROUND(AVG(s.mem_used))::bigint,
            ROUND(AVG(s.mem_available))::bigint, ROUND(AVG(s.mem_cache))::bigint,
            ROUND(AVG(s.swap_total))::bigint, ROUND(AVG(s.swap_used))::bigint,
            MAX((SELECT MAX((d->>'used_pct')::real) FROM jsonb_array_elements(s.disks) d)),
            MIN((SELECT MIN((d->>'free_bytes')::bigint) FROM jsonb_array_elements(s.disks) d)),
            AVG(s.net_rx_bps), AVG(s.net_tx_bps), AVG(s.io_read_bps), AVG(s.io_write_bps),
            COUNT(*)
        FROM monitor_host_samples s, mx
        WHERE s.ts > mx.b AND s.ts < $1
        GROUP BY 2
        ON CONFLICT (resolution_min, bucket) DO NOTHING
        """,
        cutoff,
    )


async def _rollup_host_15min(conn, cutoff: datetime) -> None:
    await conn.execute(
        """
        WITH mx AS (
            SELECT COALESCE(MAX(bucket), 'epoch'::timestamptz) AS b
            FROM monitor_host_rollups WHERE resolution_min = 15
        )
        INSERT INTO monitor_host_rollups (
            resolution_min, bucket, cpu_pct, cpu_user, cpu_system, cpu_iowait, cpu_steal,
            load1, load5, load15, mem_total, mem_used, mem_available, mem_cache,
            swap_total, swap_used, disk_max_used_pct, disk_free_bytes,
            net_rx_bps, net_tx_bps, io_read_bps, io_write_bps, sample_count
        )
        SELECT 15, date_bin(interval '15 minutes', r.bucket, 'epoch'::timestamptz),
            AVG(r.cpu_pct), AVG(r.cpu_user), AVG(r.cpu_system), AVG(r.cpu_iowait), AVG(r.cpu_steal),
            AVG(r.load1), AVG(r.load5), AVG(r.load15),
            ROUND(AVG(r.mem_total))::bigint, ROUND(AVG(r.mem_used))::bigint,
            ROUND(AVG(r.mem_available))::bigint, ROUND(AVG(r.mem_cache))::bigint,
            ROUND(AVG(r.swap_total))::bigint, ROUND(AVG(r.swap_used))::bigint,
            MAX(r.disk_max_used_pct), MIN(r.disk_free_bytes),
            AVG(r.net_rx_bps), AVG(r.net_tx_bps), AVG(r.io_read_bps), AVG(r.io_write_bps),
            SUM(r.sample_count)
        FROM monitor_host_rollups r, mx
        WHERE r.resolution_min = 1 AND r.bucket > mx.b AND r.bucket < $1
        GROUP BY 2
        ON CONFLICT (resolution_min, bucket) DO NOTHING
        """,
        cutoff,
    )


async def _rollup_container_5min(conn, cutoff: datetime) -> None:
    await conn.execute(
        """
        WITH mx AS (
            SELECT COALESCE(MAX(bucket), 'epoch'::timestamptz) AS b
            FROM monitor_container_rollups WHERE resolution_min = 5
        )
        INSERT INTO monitor_container_rollups (
            resolution_min, bucket, container_id, name, stack,
            cpu_pct, mem_used, mem_peak, restart_count, sample_count
        )
        SELECT 5, date_bin(interval '5 minutes', s.ts, 'epoch'::timestamptz), s.container_id,
            (ARRAY_AGG(s.name ORDER BY s.ts DESC))[1],
            (ARRAY_AGG(s.stack ORDER BY s.ts DESC))[1],
            AVG(s.cpu_pct), ROUND(AVG(s.mem_used))::bigint, MAX(s.mem_used),
            MAX(s.restart_count), COUNT(*)
        FROM monitor_container_samples s, mx
        WHERE s.ts > mx.b AND s.ts < $1
        GROUP BY 2, 3
        ON CONFLICT (resolution_min, bucket, container_id) DO NOTHING
        """,
        cutoff,
    )


async def run_retention(pool, now: Optional[datetime] = None) -> None:
    """rollup ของเก่าแล้วลบ raw ตามนโยบาย retention (เรียกทุก ~5 นาทีจาก collector)"""
    now = now or datetime.now(timezone.utc)
    raw_cut = now - timedelta(hours=settings.MONITOR_RAW_RETENTION_HOURS)
    min_cut = now - timedelta(days=settings.MONITOR_MINUTE_RETENTION_DAYS)
    q_cut = now - timedelta(days=settings.MONITOR_QUARTER_RETENTION_DAYS)
    event_cut = now - timedelta(days=90)

    try:
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    "SELECT pg_advisory_xact_lock(hashtext('piri_monitor_retention'))"
                )
                await _rollup_host_1min(conn, raw_cut)
                await conn.execute("DELETE FROM monitor_host_samples WHERE ts < $1", raw_cut)

                await _rollup_host_15min(conn, min_cut)
                await conn.execute(
                    "DELETE FROM monitor_host_rollups WHERE resolution_min = 1 AND bucket < $1",
                    min_cut,
                )
                await conn.execute(
                    "DELETE FROM monitor_host_rollups WHERE resolution_min = 15 AND bucket < $1",
                    q_cut,
                )

                await _rollup_container_5min(conn, raw_cut)
                await conn.execute(
                    "DELETE FROM monitor_container_samples WHERE ts < $1", raw_cut
                )
                await conn.execute(
                    "DELETE FROM monitor_container_rollups WHERE bucket < $1", q_cut
                )

                await conn.execute("DELETE FROM monitor_probe_samples WHERE ts < $1", q_cut)
                await conn.execute("DELETE FROM monitor_docker_df_samples WHERE ts < $1", q_cut)
                await conn.execute("DELETE FROM monitor_events WHERE ts < $1", event_cut)
    except Exception as e:  # noqa: BLE001 — retention ล้มต้องไม่ฆ่า collector loop
        logger.error("❌ retention ล้มเหลว: %s", e)
