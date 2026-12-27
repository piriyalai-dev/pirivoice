"""042 — ปลดล็อกให้บอร์ด (owner_type='board') แนบได้หลายรูป (สูงสุด 50 รูปต่อโพสต์)

แก้ partial unique index `uq_media_single_cover` ให้ยกเว้น `owner_type = 'board'`
(ยังคงบังคับ 1 รูปสำหรับ `event` cover และ `user` avatar ตามเดิม)
"""
VERSION = "042_board_multi_images"
DESCRIPTION = "Allow multiple images per board post by excluding board from uq_media_single_cover"


async def upgrade(conn):
    await conn.execute("DROP INDEX IF EXISTS uq_media_single_cover")
    await conn.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS uq_media_single_cover "
        "ON media_images(owner_type, owner_id) "
        "WHERE deleted_at IS NULL AND kind IN ('cover','avatar') AND owner_type <> 'board'"
    )
