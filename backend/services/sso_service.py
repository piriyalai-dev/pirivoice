"""
SSO (Single Sign-On) ไปยัง Pixel Stand (ระบบแปรอักษร)

เส้นทาง (Zero-Click Silent SSO):
  1. ผู้ใช้ PIRIvoice กดเมนู "แปรอักษร" → หน้า /app/sso/pixel → POST /api/sso/ticket
  2. ฝั่งนี้ตรวจ DB จริง (ไม่พึ่งแค่ JWT ที่ไม่มี revoke) แล้วออก `ticket` แบบใช้ครั้งเดียว
     เก็บใน Redis (shared ระหว่าง 3 replicas) อายุสั้น (SSO_TICKET_TTL_SECONDS)
  3. client redirect ไป {SSO_PIXEL_ORIGIN}/auth/sso-callback?ticket=...
  4. backend ของ Pixel เรียก POST /api/internal/sso/exchange กลับมา → ฝั่งนี้อ่าน
     ticket ด้วย GETDEL (ใช้ได้ครั้งเดียว 100%) แล้วคืน identity JSON

⚠️ SSO_INTERNAL_SECRET ว่าง = ฟีเจอร์ปิด (endpoint ตอบ 404 — ดู routers/sso_router.py)
"""

import json
import secrets
from typing import Optional

import asyncpg
import redis.asyncio as aioredis

from core.config import settings
from core.exceptions import ForbiddenError, ServiceUnavailableError
from core.rbac import get_role_is_admin

# Redis client แบบ lazy singleton — สร้างครั้งแรกที่ใช้ ไม่ใช่ตอน import
# (dev ที่ยังไม่ตั้ง REDIS_URL จะไม่ถูกบังคับให้ต่อ Redis แค่เพราะ import ไฟล์นี้)
_redis_client: Optional[aioredis.Redis] = None


def _get_redis() -> Optional[aioredis.Redis]:
    """คืน Redis client (สร้างครั้งแรก) หรือ None ถ้าไม่ได้ตั้ง REDIS_URL"""
    global _redis_client
    if _redis_client is None:
        if not settings.REDIS_URL:
            return None
        _redis_client = aioredis.Redis.from_url(settings.REDIS_URL, decode_responses=True)
    return _redis_client


async def _build_sso_identity(conn: asyncpg.Connection, user_id: int) -> dict:
    """
    สร้าง identity payload รองรับทั้งบัญชีพิเศษ (account_type='special') และบัญชีนักเรียน

    ⚠️ สัญญาระหว่างสองระบบ (ตรงกับ models/sso_schemas.py SsoIdentity — แก้ต้องแก้คู่กัน)
    Raise ForbiddenError ถ้า user ถูก soft-delete / ถูกระงับ / ไม่มีสมาชิก active
    (must_change_password **ไม่** เช็คที่นี่ — เป็นด่านเฉพาะของ /api/sso/ticket)
    """
    user = await conn.fetchrow(
        """
        SELECT id, username, full_name, account_type, special_role, special_status, title_position
        FROM users
        WHERE id = $1 AND deleted_at IS NULL
        """,
        int(user_id),
    )
    if not user:
        raise ForbiddenError("ไม่พบบัญชีผู้ใช้ หรือบัญชีถูกระงับ")

    is_super_admin = bool(
        settings.SUPER_ADMIN_ID and int(user_id) == int(settings.SUPER_ADMIN_ID)
    )

    # 🌟 บัญชีพิเศษ — อ่านจาก users.special_* (ไม่ผูก students)
    if user["account_type"] == "special":
        if user["special_status"] != "active":
            raise ForbiddenError("บัญชีถูกระงับ")
        role = user["special_role"] or "admin"
        return {
            "pirivoice_user_id": user_id,
            "username": user["username"],
            "student_id": None,
            "full_name": user["full_name"],
            "nickname": None,
            "classroom": None,
            "account_type": "special",
            "class_role": role,
            "title_position": user["title_position"],
            "is_admin": get_role_is_admin(role),
            "is_super_admin": is_super_admin,
        }

    # 🌟 บัญชีนักเรียน — ดึงแถว active ในปีการศึกษาปัจจุบัน (กันแถวปีเก่าหลังเลื่อนชั้น)
    student = await conn.fetchrow(
        """
        SELECT
            s.student_id, s.class_role, s.is_admin, s.nickname,
            s.prefix, s.first_name, s.last_name,
            r.room_code
        FROM students s
        JOIN academic_years y ON y.id = s.academic_year_id
        LEFT JOIN rooms r ON r.id = s.room_id
        WHERE s.user_id = $1
          AND s.deleted_at IS NULL
          AND s.status = 'active'
          AND y.is_current = TRUE
          AND y.deleted_at IS NULL
        ORDER BY s.id DESC
        LIMIT 1
        """,
        int(user_id),
    )

    if student is None:
        # ไม่มี membership active ในปีปัจจุบัน — อนุญาตเฉพาะ SUPER_ADMIN
        # (บัญชีระดับ server ที่อาจไม่มีแถว students) มิฉะนั้นปฏิเสธ fail-closed
        if not is_super_admin:
            raise ForbiddenError("ไม่พบรายชื่อนักเรียนที่ใช้งานอยู่ในปีการศึกษาปัจจุบัน")
        return {
            "pirivoice_user_id": user_id,
            "username": user["username"],
            "student_id": user["username"],
            "full_name": user["full_name"],
            "nickname": None,
            "classroom": None,
            "account_type": "special",
            "class_role": "admin",
            "title_position": None,
            "is_admin": True,
            "is_super_admin": True,
        }

    return {
        "pirivoice_user_id": user_id,
        "username": user["username"],
        "student_id": student["student_id"] or user["username"],
        "full_name": user["full_name"] or _compose_name(student),
        "nickname": student["nickname"],
        "classroom": student["room_code"],
        "account_type": "student",
        "class_role": student["class_role"] or "student",
        "title_position": None,
        "is_admin": bool(student["is_admin"]),
        "is_super_admin": is_super_admin,
    }


async def issue_pixel_ticket(pool: asyncpg.Pool, user_id: int) -> dict:
    """
    ตรวจตัวตนใน DB จริง แล้วออก ticket แบบใช้ครั้งเดียว
    คืน {"ticket": str, "redirect_origin": str}
    Raise ForbiddenError ถ้าบัญชีไม่ควรได้สิทธิ์เข้าดูแปรอักษร (fail-closed)
    """
    async with pool.acquire() as conn:
        # 1. ด่านเฉพาะ /api/sso/ticket — ต้องเปลี่ยนรหัสผ่านแล้วก่อนใช้งาน (บัญชี seed โดนบังคับ)
        row = await conn.fetchrow(
            "SELECT must_change_password FROM users WHERE id = $1 AND deleted_at IS NULL",
            int(user_id),
        )
        if not row:
            raise ForbiddenError("ไม่พบบัญชีผู้ใช้ หรือบัญชีถูกระงับ")
        if row["must_change_password"]:
            raise ForbiddenError("ต้องเปลี่ยนรหัสผ่านก่อนใช้งานระบบ")

        # 2. สร้าง identity (รวมเช็ค special_status / student active / SUPER_ADMIN fallback)
        identity = await _build_sso_identity(conn, user_id)

    # 3. เก็บ ticket ใน Redis (single-use + หมดอายุเร็ว) — 3 replicas อ่านข้าม container ได้
    redis = _get_redis()
    if redis is None:
        raise ServiceUnavailableError("ระบบ SSO ไม่พร้อมใช้งาน (Redis ไม่ได้ตั้งค่า)")

    ticket = secrets.token_urlsafe(32)
    await redis.set(
        f"pirivoice:sso:ticket:{ticket}",
        json.dumps(identity),
        ex=settings.SSO_TICKET_TTL_SECONDS,
    )

    return {
        "ticket": ticket,
        "redirect_origin": settings.SSO_PIXEL_ORIGIN,
    }


async def get_identity_by_user_id(pool: asyncpg.Pool, user_id: int) -> dict:
    """
    คืน identity ของ user (สำหรับ GET /api/internal/sso/users/{id} — Pixel ตรวจตัวตนก่อน pre-provision)
    Raise ForbiddenError ถ้า user ถูกลบ / ถูกระงับ / ไม่มีสมาชิก active (router แปลงเป็น 404)
    """
    async with pool.acquire() as conn:
        return await _build_sso_identity(conn, user_id)


def _escape_like(s: str) -> str:
    """Escape SQL LIKE wildcard — จับคู่กับ `ILIKE ... ESCAPE '\\'` (กัน user ป้อน %/_ ดัมป์)"""
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


async def search_users(pool: asyncpg.Pool, q: str, scope: str, limit: int) -> list:
    """
    ค้นผู้ใช้ขั้นต่ำ (Anti-Dump) สำหรับ GET /api/internal/sso/users/search
    คืน list ของ dict ที่ตรงกับ models/sso_schemas.py InternalUserSearchItem

    Anti-dump:
      - q สั้นกว่า 2 ตัว → [] ทันที (ไม่คืนรายชื่อทั้งโรงเรียน)
      - limit ถูก cap 1..20
      - escape SQL LIKE wildcard ก่อน query
      - ไม่คืน password_hash/email/phone_number/permissions
    """
    q = (q or "").strip()
    if len(q) < 2:
        return []
    limit = max(1, min(int(limit), 20))
    esc = _escape_like(q)
    pattern = f"%{esc}%"

    student_sql = """
        SELECT DISTINCT ON (u.id)
            u.id AS pirivoice_user_id, u.username, u.full_name,
            s.student_id, s.nickname, r.room_code AS classroom,
            'student' AS account_type, s.class_role, NULL::text AS title_position
        FROM users u
        JOIN students s ON s.user_id = u.id
        JOIN academic_years y ON y.id = s.academic_year_id
        LEFT JOIN rooms r ON r.id = s.room_id
        WHERE u.account_type = 'student'
          AND u.deleted_at IS NULL
          AND s.deleted_at IS NULL AND s.status = 'active'
          AND y.is_current = TRUE AND y.deleted_at IS NULL
          AND (s.student_id ILIKE $1 ESCAPE '\\'
               OR s.first_name ILIKE $1 ESCAPE '\\'
               OR s.last_name ILIKE $1 ESCAPE '\\'
               OR s.nickname ILIKE $1 ESCAPE '\\'
               OR u.full_name ILIKE $1 ESCAPE '\\'
               OR u.username ILIKE $1 ESCAPE '\\')
        ORDER BY u.id, s.id DESC
        LIMIT $2
    """
    special_sql = """
        SELECT u.id AS pirivoice_user_id, u.username, u.full_name,
               NULL::text AS student_id, NULL::text AS nickname, NULL::text AS classroom,
               'special' AS account_type, u.special_role AS class_role, u.title_position
        FROM users u
        WHERE u.account_type = 'special'
          AND u.deleted_at IS NULL AND u.special_status = 'active'
          AND (u.username ILIKE $1 ESCAPE '\\'
               OR u.full_name ILIKE $1 ESCAPE '\\'
               OR u.title_position ILIKE $1 ESCAPE '\\')
        ORDER BY u.id
        LIMIT $2
    """

    async with pool.acquire() as conn:
        if scope == "all":
            special_rows = await conn.fetch(special_sql, pattern, limit)
            student_rows = await conn.fetch(student_sql, pattern, limit)
            rows = list(special_rows) + list(student_rows)
            rows.sort(key=lambda r: r["pirivoice_user_id"])
            rows = rows[:limit]
        else:  # 'students' (default) — เฉพาะนักเรียน
            rows = await conn.fetch(student_sql, pattern, limit)

    return [
        {
            "pirivoice_user_id": r["pirivoice_user_id"],
            "username": r["username"],
            "student_id": r["student_id"],
            "full_name": r["full_name"],
            "nickname": r["nickname"],
            "classroom": r["classroom"],
            "account_type": r["account_type"],
            "class_role": r["class_role"],
            "title_position": r["title_position"],
        }
        for r in rows
    ]


async def exchange_pixel_ticket(ticket: str) -> Optional[dict]:
    """
    อ่านและลบ ticket ในคำสั่งเดียว (GETDEL) — ใช้ได้ครั้งเดียว 100%
    คืน identity dict หรือ None ถ้า ticket หมดอายุ / ใช้ไปแล้ว / ไม่มีอยู่
    """
    redis = _get_redis()
    if redis is None:
        return None
    raw = await redis.getdel(f"pirivoice:sso:ticket:{ticket}")
    if raw is None:
        return None
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return None


def _compose_name(student) -> str:
    """ประกอบชื่อเต็มจาก prefix + first_name + last_name (ใช้เฉพาะ users.full_name ว่าง)"""
    parts = [p for p in (student["prefix"], student["first_name"], student["last_name"]) if p]
    return " ".join(parts) if parts else ""
