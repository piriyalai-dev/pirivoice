"""037 — Server monitoring Phase 3–4 (APM / DB diagnostics / backup / traffic)

เพิ่มตารางสำหรับ:
- APM: สรุปต่อนาที (counts + latency histogram), slow requests (App vs DB breakdown),
  สถิติคิวรี (แทน pg_stat_statements — ไม่ต้องรีสตาร์ท Postgres), event loop lag
- งานเบื้องหลัง/ความปลอดภัย: backup heartbeat, traffic ราย IP (เฉพาะ 4xx/5xx)
- probes ภายนอก: เพิ่มคอลัมน์ `ssl_days_left`

⚠️ additive ล้วน (CREATE TABLE IF NOT EXISTS / ADD COLUMN IF NOT EXISTS) — rollback-safe
"""
VERSION = "037_monitor_apm_phase34"
DESCRIPTION = "APM/DB diagnostics/backup/traffic tables + probe ssl column (monitor Phase 3–4)"

import asyncpg


async def upgrade(conn: asyncpg.Connection) -> None:
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_apm_minute (
            bucket TIMESTAMP WITH TIME ZONE NOT NULL,
            replica TEXT NOT NULL,
            path TEXT NOT NULL,
            status_class TEXT NOT NULL,
            count INTEGER NOT NULL DEFAULT 0,
            slow_count INTEGER NOT NULL DEFAULT 0,
            total_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            max_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            latency_buckets INTEGER[] NOT NULL DEFAULT '{}',
            PRIMARY KEY (bucket, replica, path, status_class)
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_slow_requests (
            id BIGSERIAL PRIMARY KEY,
            ts TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
            trace_id TEXT,
            method TEXT NOT NULL DEFAULT '-',
            path TEXT NOT NULL DEFAULT '-',
            status INTEGER NOT NULL DEFAULT 0,
            total_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            db_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            app_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            query_count INTEGER NOT NULL DEFAULT 0,
            user_id INTEGER,
            ip TEXT
        )
    """)
    await conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_monitor_slow_requests_ts "
        "ON monitor_slow_requests(ts DESC)"
    )
    await conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_monitor_slow_requests_path "
        "ON monitor_slow_requests(path, ts DESC)"
    )
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_query_stats (
            bucket TIMESTAMP WITH TIME ZONE NOT NULL,
            replica TEXT NOT NULL,
            query_hash TEXT NOT NULL,
            sample TEXT NOT NULL DEFAULT '-',
            calls INTEGER NOT NULL DEFAULT 0,
            total_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            max_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            errors INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (bucket, replica, query_hash)
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_eventloop_samples (
            bucket TIMESTAMP WITH TIME ZONE NOT NULL,
            replica TEXT NOT NULL,
            max_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            avg_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
            samples INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (bucket, replica)
        )
    """)
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_backup_reports (
            id BIGSERIAL PRIMARY KEY,
            ts TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
            job TEXT NOT NULL DEFAULT '-',
            status TEXT NOT NULL DEFAULT 'unknown',
            size_bytes BIGINT,
            duration_s DOUBLE PRECISION,
            remote TEXT,
            detail JSONB NOT NULL DEFAULT '{}'::jsonb
        )
    """)
    await conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_monitor_backup_reports_ts "
        "ON monitor_backup_reports(job, ts DESC)"
    )
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS monitor_traffic_ip (
            bucket TIMESTAMP WITH TIME ZONE NOT NULL,
            replica TEXT NOT NULL,
            ip TEXT NOT NULL,
            total INTEGER NOT NULL DEFAULT 0,
            s401 INTEGER NOT NULL DEFAULT 0,
            s403 INTEGER NOT NULL DEFAULT 0,
            s404 INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (bucket, replica, ip)
        )
    """)
    await conn.execute(
        "ALTER TABLE monitor_probe_samples ADD COLUMN IF NOT EXISTS ssl_days_left INTEGER"
    )
