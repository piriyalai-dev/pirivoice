"""
Migration: 034 — บังคับบัญชีเดิมทุกคนตั้งรหัสผ่านของตัวเอง (ครั้งเดียว)
======================================================================
- ตั้ง `must_change_password = TRUE` ให้ผู้ใช้ที่ยังใช้งานอยู่ (`deleted_at IS NULL`)
- ผลคือผู้ใช้ทุกคน (นักเรียน/ครู/บัญชีพิเศษ/แอดมิน) จะถูกพาไปหน้าเปลี่ยนรหัสผ่าน
  ตอนเข้าสู่ระบบครั้งถัดไป หลัง deploy รอบนี้
- ทำไม: รหัสเริ่มต้นเดิม (รหัสนักเรียน / รหัส seed) เป็นค่าที่คนอื่นเดาได้
  ⇒ ต้องการให้ทุกบัญชีมีรหัสของตัวเองจริง ๆ
- runner (`core.migrations`) รันครั้งเดียวต่อ DB ผ่านตาราง `schema_migrations`
  ⇒ UPDATE นี้ไม่รันซ้ำทุกรอบ deploy · `WHERE deleted_at IS NULL` กันบัญชีที่ถูกลบ
"""
VERSION = "034_force_password_change"
DESCRIPTION = "บังคับผู้ใช้ที่ยัง active ทั้งหมดตั้งรหัสผ่านของตัวเองครั้งถัดไป"


async def upgrade(conn) -> None:
    await conn.execute(
        """
        UPDATE users
        SET must_change_password = TRUE, updated_at = NOW()
        WHERE deleted_at IS NULL
        """
    )
