"""036 — Server monitoring foundation (Phase 1–2)
=================================================
เพิ่มตาราง `monitor_*` สำหรับหน้า "สถานะเซิร์ฟเวอร์" (admin-only)

- collector service (`monitor`, ใช้ image เดียวกับ backend) อ่าน /proc ของ host +
  Docker API ผ่าน socket proxy แบบ read-only แล้วเขียนลงตารางเหล่านี้
- backend อ่านเฉพาะ (raw 10 วิ / rollup 1 นาที / rollup 15 นาที)
- ⚠️ additive ล้วน (`CREATE TABLE IF NOT EXISTS`) — ไม่มี FK กับตารางธุรกิจ
  ⇒ rollback image ได้โดยไม่ต้องถอย schema (ตารางที่เหลือไม่มีใครใช้ = ไม่มีผล)

Retention (ทำใน collector):
- raw เก็บ 25 ชม. → rollup 1 นาที เก็บ 8 วัน → rollup 15 นาที เก็บ 31 วัน
"""
VERSION = "036_monitor_foundation"
DESCRIPTION = "ตาราง monitor_* — ประวัติ host/container/probe/docker df สำหรับหน้าสถานะเซิร์ฟเวอร์"

import asyncpg


async def upgrade(conn: asyncpg.Connection) -> None:
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_host_samples (
            ts TIMESTAMP WITH TIME ZONE PRIMARY KEY,
            cpu_pct REAL,
            per_core JSONB,
            cpu_user REAL,
            cpu_system REAL,
            cpu_iowait REAL,
            cpu_steal REAL,
            load1 REAL,
            load5 REAL,
            load15 REAL,
            mem_total BIGINT,
            mem_used BIGINT,
            mem_available BIGINT,
            mem_cache BIGINT,
            swap_total BIGINT,
            swap_used BIGINT,
            swap_in_bps REAL,
            swap_out_bps REAL,
            net_rx_bps REAL,
            net_tx_bps REAL,
            io_read_bps REAL,
            io_write_bps REAL,
            io_read_iops REAL,
            io_write_iops REAL,
            disks JSONB NOT NULL DEFAULT '[]'::jsonb,
            net JSONB NOT NULL DEFAULT '[]'::jsonb,
            tcp JSONB NOT NULL DEFAULT '{}'::jsonb,
            fd_open BIGINT,
            fd_max BIGINT,
            oom_kills BIGINT,
            extra JSONB NOT NULL DEFAULT '{}'::jsonb
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_host_rollups (
            resolution_min SMALLINT NOT NULL,
            bucket TIMESTAMP WITH TIME ZONE NOT NULL,
            cpu_pct REAL,
            cpu_user REAL,
            cpu_system REAL,
            cpu_iowait REAL,
            cpu_steal REAL,
            load1 REAL,
            load5 REAL,
            load15 REAL,
            mem_total BIGINT,
            mem_used BIGINT,
            mem_available BIGINT,
            mem_cache BIGINT,
            swap_total BIGINT,
            swap_used BIGINT,
            disk_max_used_pct REAL,
            disk_free_bytes BIGINT,
            net_rx_bps REAL,
            net_tx_bps REAL,
            io_read_bps REAL,
            io_write_bps REAL,
            sample_count INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (resolution_min, bucket)
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_container_samples (
            ts TIMESTAMP WITH TIME ZONE NOT NULL,
            container_id TEXT NOT NULL,
            name TEXT NOT NULL DEFAULT '-',
            stack TEXT,
            project TEXT,
            service TEXT,
            state TEXT NOT NULL DEFAULT 'unknown',
            health TEXT,
            exit_code INTEGER,
            oom_killed BOOLEAN NOT NULL DEFAULT FALSE,
            restart_count INTEGER,
            image TEXT,
            image_id TEXT,
            cpu_pct REAL,
            mem_used BIGINT,
            mem_limit BIGINT,
            mem_pct REAL,
            net_rx BIGINT,
            net_tx BIGINT,
            blk_read BIGINT,
            blk_write BIGINT,
            pids INTEGER,
            started_at TIMESTAMP WITH TIME ZONE,
            PRIMARY KEY (ts, container_id)
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_container_rollups (
            resolution_min SMALLINT NOT NULL,
            bucket TIMESTAMP WITH TIME ZONE NOT NULL,
            container_id TEXT NOT NULL,
            name TEXT NOT NULL DEFAULT '-',
            stack TEXT,
            cpu_pct REAL,
            mem_used BIGINT,
            mem_peak BIGINT,
            restart_count INTEGER,
            sample_count INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (resolution_min, bucket, container_id)
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_docker_df_samples (
            ts TIMESTAMP WITH TIME ZONE PRIMARY KEY,
            images_bytes BIGINT,
            images_reclaimable BIGINT,
            images_count INTEGER,
            containers_bytes BIGINT,
            containers_reclaimable BIGINT,
            containers_count INTEGER,
            volumes_bytes BIGINT,
            volumes_reclaimable BIGINT,
            volumes_count INTEGER,
            build_cache_bytes BIGINT,
            build_cache_reclaimable BIGINT,
            build_cache_count INTEGER
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_probe_samples (
            ts TIMESTAMP WITH TIME ZONE NOT NULL,
            target TEXT NOT NULL,
            ok BOOLEAN NOT NULL,
            status INTEGER,
            latency_ms REAL,
            error TEXT,
            PRIMARY KEY (ts, target)
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_events (
            id BIGSERIAL PRIMARY KEY,
            ts TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
            kind TEXT NOT NULL DEFAULT '-',
            severity TEXT NOT NULL DEFAULT 'info',
            entity TEXT NOT NULL DEFAULT '-',
            title TEXT NOT NULL DEFAULT '-',
            detail JSONB NOT NULL DEFAULT '{}'::jsonb
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_host_info (
            id SMALLINT PRIMARY KEY DEFAULT 1,
            payload JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT chk_monitor_host_info_single CHECK (id = 1)
        )
    """)

    # index ที่คิวรีหลักต้องใช้ (mirror ของ init_db)
    await conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_monitor_container_samples_container "
        "ON monitor_container_samples(container_id, ts DESC)"
    )
    await conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_monitor_events_ts ON monitor_events(ts DESC)"
    )
