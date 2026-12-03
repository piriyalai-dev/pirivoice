"""Internal roster query — ระดับชั้น / ห้อง / นักเรียน (สำหรับ Pixel)

อ่านข้อมูลปีการศึกษาปัจจุบัน + เฉพาะนักเรียน status='active'
(นักเรียนที่ user ถูก soft-delete ยังถูกคืนพร้อม has_account=False เพื่อไม่ให้
 assignment ฝั่ง Pixel กลายเป็น orphan)
"""
import asyncpg

from services import year_service


async def list_levels(pool: asyncpg.Pool) -> list[str]:
    """ระดับชั้นที่มีนักเรียน active ในปีปัจจุบัน (เรียงตามชื่อ เช่น ม.4, ม.5, ม.6)"""
    async with pool.acquire() as conn:
        year = await year_service.fetch_current_year(conn)
        if year is None:
            return []
        rows = await conn.fetch(
            """
            SELECT DISTINCT r.level
            FROM rooms r
            JOIN students s ON s.room_id = r.id
            WHERE r.deleted_at IS NULL
              AND r.level IS NOT NULL AND r.level <> ''
              AND s.deleted_at IS NULL AND s.status = 'active'
              AND s.academic_year_id = $1
            ORDER BY r.level
            """,
            year["id"],
        )
    return [r["level"] for r in rows]


async def list_grade(pool: asyncpg.Pool, level: str) -> dict:
    """ห้องทั้งหมดของระดับชั้น + รายชื่อนักเรียนต่อห้อง (รวมห้องว่าง)"""
    async with pool.acquire() as conn:
        year = await year_service.fetch_current_year(conn)
        if year is None:
            return {"level": level, "rooms": []}

        room_rows = await conn.fetch(
            """
            SELECT room_code, room_name, level, room_number
            FROM rooms
            WHERE level = $1 AND deleted_at IS NULL
            ORDER BY room_number NULLS LAST, room_code
            """,
            level,
        )
        student_rows = await conn.fetch(
            """
            SELECT
                s.user_id AS pirivoice_user_id,
                (u.id IS NOT NULL) AS has_account,
                s.student_id,
                s.student_no,
                s.prefix,
                s.first_name,
                s.last_name,
                COALESCE(
                    NULLIF(u.full_name, ''),
                    NULLIF(btrim(concat_ws(' ', s.prefix, s.first_name, s.last_name)), ''),
                    s.student_id
                ) AS full_name,
                s.nickname,
                r.room_code,
                r.level,
                s.class_role
            FROM students s
            JOIN rooms r ON r.id = s.room_id
            LEFT JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
            WHERE s.deleted_at IS NULL
              AND s.status = 'active'
              AND s.academic_year_id = $1
              AND r.level = $2
              AND r.deleted_at IS NULL
            ORDER BY r.room_number NULLS LAST, r.room_code,
                     s.student_no NULLS LAST, s.first_name, s.last_name
            """,
            year["id"],
            level,
        )

    students_by_room: dict[str, list[dict]] = {}
    for r in student_rows:
        students_by_room.setdefault(r["room_code"], []).append({
            "pirivoice_user_id": r["pirivoice_user_id"],
            "has_account": bool(r["has_account"]),
            "student_id": r["student_id"],
            "student_no": r["student_no"],
            "prefix": r["prefix"],
            "first_name": r["first_name"],
            "last_name": r["last_name"],
            "full_name": r["full_name"],
            "nickname": r["nickname"],
            "room_code": r["room_code"],
            "level": r["level"],
            "class_role": r["class_role"],
        })

    rooms = [
        {
            "room_code": r["room_code"],
            "room_name": r["room_name"],
            "level": r["level"],
            "room_number": r["room_number"],
            "students": students_by_room.get(r["room_code"], []),
        }
        for r in room_rows
    ]
    return {"level": level, "rooms": rooms}
