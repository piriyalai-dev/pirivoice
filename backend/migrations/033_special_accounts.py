"""033 — บัญชีพิเศษ (ครู/ผู้ดูแล/บุคลากร) แยกออกจากบัญชีนักเรียน
==============================================================
เดิมทุกคน (รวมครู/แอดมิน) ผูกตัวตนกับตาราง `students` (room_id=NULL, class_role
= 'admin'/'teacher'/'teacher_council') ⇒ สิทธิ์หายตอนเลื่อนชั้น + ไปโผล่ปนใน
รายชื่อนักเรียน + ไม่มีหน้าให้แอดมินจัดการบัญชีครู/บุคลากรแยก

งานนี้เพิ่มคอลัมน์ลงบน `users` ให้บัญชีพิเศษยืนอยู่ได้เองโดยไม่ต้องมีแถวใน
`students`:
- account_type        : 'student' | 'special'
- special_role        : ตำแหน่ง (แมป config/roles.json เช่น admin/teacher_council/teacher)
- special_permissions : สิทธิ์เสริมรายบุคคล (นอกเหนือ role พื้นฐาน)
- special_status      : 'active' | 'suspended'
- staff_level         : ระดับชั้นที่รับผิดชอบ (ครูทั่วไป)
- title_position      : ตำแหน่ง (เช่น 'ครูที่ปรึกษาสภา')

⚠️ Backfill เป็น **copy ไม่ใช่ move** — ปล่อยแถว `students` เดิมไว้ (กัน FK ของ
   ประวัติแจ้งเรื่อง/โหวต/audit เสียหาย) โค้ดที่อัปเดตแล้ว branch บน account_type ก่อนเสมอ
"""
VERSION = "033_special_accounts"
DESCRIPTION = "บัญชีพิเศษ (account_type/special_*) บน users — แยกครู/ผู้ดูแลออกจากนักเรียน"

import asyncpg


async def upgrade(conn: asyncpg.Connection) -> None:
    await conn.execute("""
        ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'student'
            CHECK (account_type IN ('student', 'special'))
    """)
    await conn.execute("""
        ALTER TABLE users ADD COLUMN IF NOT EXISTS special_role TEXT
    """)
    await conn.execute("""
        ALTER TABLE users ADD COLUMN IF NOT EXISTS special_permissions JSONB NOT NULL DEFAULT '[]'::jsonb
    """)
    await conn.execute("""
        ALTER TABLE users ADD COLUMN IF NOT EXISTS special_status TEXT NOT NULL DEFAULT 'active'
            CHECK (special_status IN ('active', 'suspended'))
    """)
    await conn.execute("""
        ALTER TABLE users ADD COLUMN IF NOT EXISTS staff_level TEXT
    """)
    await conn.execute("""
        ALTER TABLE users ADD COLUMN IF NOT EXISTS title_position TEXT
    """)

    # Partial index — ใช้กับการค้น/กรองบัญชีพิเศษ (WHERE deleted_at IS NULL)
    await conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_users_account_type_active "
        "ON users(account_type) WHERE deleted_at IS NULL"
    )

    # 🛡️ Backfill: ย้ายบัญชีเดิมที่เป็นครู/ผู้ดูแล (student_no IS NULL หรือ class_role
    #    ใน admin/teacher/teacher_council) → account_type='special'
    #    ⚠️ DISTINCT ON เลือกแถว representative ตัวเดียวต่อ user (active ขึ้นก่อน,
    #       id ใหม่สุดรอง) — กันกรณีคนมีหลายแถวข้ามปีแล้วได้ค่าที่ไม่แน่นอน
    await conn.execute("""
        WITH target AS (
            SELECT DISTINCT ON (s.user_id)
                s.user_id,
                s.class_role,
                s.permissions,
                s.status,
                s.staff_level
            FROM students s
            WHERE s.deleted_at IS NULL
              AND (s.student_no IS NULL OR s.class_role IN ('admin', 'teacher', 'teacher_council'))
            ORDER BY s.user_id, (s.status = 'active') DESC, s.id DESC
        )
        UPDATE users u
        SET account_type = 'special',
            special_role = t.class_role,
            special_permissions = COALESCE(t.permissions, '[]'::jsonb),
            special_status = CASE WHEN t.status = 'suspended' THEN 'suspended' ELSE 'active' END,
            staff_level = t.staff_level
        FROM target t
        WHERE t.user_id = u.id
    """)
