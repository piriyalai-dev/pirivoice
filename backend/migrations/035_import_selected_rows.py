"""
Migration: 035 — Dry-run ก่อนนำเข้านักเรียน + เลือกแถวที่จะนำเข้า
================================================================
เพิ่ม `student_import_jobs.selected_rows` (JSONB):
- `NULL` = ใช้ทั้งไฟล์ (client เดิม / ปุ่ม "นำเข้าทั้งหมด")
- `[row_no, ...]` = row_no (1-based ลำดับใน data_rows ของไฟล์) ที่ผู้ใช้เลือกจริง
  จากหน้า dry-run · ไฟล์ที่อัปโหลดนิ่งจนงานจบ ⇒ row_no คงที่ ⇒ สิ่งที่ผู้ใช้เห็น
  ตอน preview = สิ่งที่ worker รัน

เพิ่ม index `idx_students_student_id_year`:
- preview/import ต้องดึงแถวของนักเรียนแต่ละคนในปีที่ระบุเพื่อคำนวณ diff
  (ใหม่/แก้/ย้าย/ไม่เปลี่ยน) — ตาราง students ไม่มี index ที่ขึ้นต้นด้วย student_id
  มาก่อน (ตัว unique ขึ้นต้นด้วย room_id) ⇒ ถ้าไม่มี index นี้จะ seq scan ต่อแถว

⚠️ ต้อง mirror กับ `core/init_db.py` (DB ใหม่) — ถ้าแก้ที่เดียวจะเกิด schema drift
"""
VERSION = "035_import_selected_rows"
DESCRIPTION = "student_import_jobs.selected_rows (JSONB) + index students(student_id, academic_year_id)"


async def upgrade(conn) -> None:
    await conn.execute(
        """
        ALTER TABLE student_import_jobs
            ADD COLUMN IF NOT EXISTS selected_rows JSONB;
        """
    )
    await conn.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_students_student_id_year
            ON students(student_id, academic_year_id)
            WHERE deleted_at IS NULL;
        """
    )
