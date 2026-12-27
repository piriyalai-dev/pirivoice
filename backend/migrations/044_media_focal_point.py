"""044 — เพิ่มตำแหน่งโฟกัสภาพ (focal_x, focal_y) ใน media_images

เก็บเป็นเปอร์เซ็นต์ 0–100 (ค่าเริ่มต้น 50, 50 = กึ่งกลาง) เพื่อใช้จัดตำแหน่ง object-position ตอนแสดงผล
"""
VERSION = "044_media_focal_point"
DESCRIPTION = "Add focal_x and focal_y columns to media_images"


async def upgrade(conn):
    await conn.execute(
        "ALTER TABLE media_images ADD COLUMN IF NOT EXISTS focal_x SMALLINT NOT NULL DEFAULT 50"
    )
    await conn.execute(
        "ALTER TABLE media_images ADD COLUMN IF NOT EXISTS focal_y SMALLINT NOT NULL DEFAULT 50"
    )
