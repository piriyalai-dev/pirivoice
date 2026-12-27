"""043 — เพิ่ม board_type = 'post' สำหรับโพสต์ทั่วไป (แยกจาก 'suggestion' ข้อเสนอแนะ)

ให้ผู้ใช้สร้างโพสต์ทั่วไปได้โดยค่าเริ่มต้น และเลือกติดป้าย 'suggestion' (เสนอแนะ) ได้เมื่อต้องการ
"""
VERSION = "043_board_type_post"
DESCRIPTION = "Allow board_type='post' in piri_boards.chk_piri_boards_type"


async def upgrade(conn):
    await conn.execute("ALTER TABLE piri_boards DROP CONSTRAINT IF EXISTS chk_piri_boards_type")
    await conn.execute(
        "ALTER TABLE piri_boards ADD CONSTRAINT chk_piri_boards_type "
        "CHECK (board_type IN ('talk', 'vote', 'suggestion', 'post'))"
    )
