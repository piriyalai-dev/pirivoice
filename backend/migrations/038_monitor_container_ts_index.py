"""038 — เพิ่ม index บน monitor_container_samples(ts DESC)

รองรับการดึง snapshot ล่าสุดด้วยช่วงเวลาสั้นๆ (WHERE ts >= max_ts - interval '10 min')
และ retention DELETE WHERE ts < $1 โดยไม่ต้อง sequential scan ทั้งตาราง
⚠️ additive ล้วน (CREATE INDEX IF NOT EXISTS) — rollback-safe
"""
VERSION = "038_monitor_container_ts_index"
DESCRIPTION = "Index บน monitor_container_samples(ts DESC) สำหรับ query ช่วงเวลาล่าสุด"

import asyncpg


async def upgrade(conn: asyncpg.Connection) -> None:
    await conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_monitor_container_samples_ts "
        "ON monitor_container_samples(ts DESC)"
    )
