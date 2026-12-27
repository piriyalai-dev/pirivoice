"""045 — เพิ่ม sort_order ใน media_images เพื่อรักษาลำดับรูปภาพในโพสต์

ใน PostgreSQL CURRENT_TIMESTAMP มีค่าเท่ากันทั้ง transaction ทำให้ ORDER BY created_at, id
เรียงตาม UUID สุ่มเมื่ออัปโหลดหลายรูปพร้อมกัน — sort_order ทำให้เรียงตามลำดับที่อัปโหลดจริงเสมอ
"""
VERSION = "045_media_sort_order"
DESCRIPTION = "Add sort_order column to media_images to preserve multi-image upload order"


async def upgrade(conn):
    await conn.execute(
        "ALTER TABLE media_images ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0"
    )
