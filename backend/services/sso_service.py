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


async def issue_pixel_ticket(pool: asyncpg.Pool, user_id: int) -> dict:
    """
    ตรวจตัวตนใน DB จริง แล้วออก ticket แบบใช้ครั้งเดียว
    คืน {"ticket": str, "redirect_origin": str}
    Raise ForbiddenError ถ้าบัญชีไม่ควรได้สิทธิ์เข้าดูแปรอักษร (fail-closed)
    """
    async with pool.acquire() as conn:
        # 1. ผู้ใช้ต้องมีอยู่ + ไม่ถูก soft-delete + เปลี่ยนรหัสผ่านแล้ว
        user = await conn.fetchrow(
            """
            SELECT id, username, full_name, must_change_password
            FROM users
            WHERE id = $1 AND deleted_at IS NULL
            """,
            user_id,
        )
        if not user:
            raise ForbiddenError("ไม่พบบัญชีผู้ใช้ หรือบัญชีถูกระงับ")
        if user["must_change_password"]:
            raise ForbiddenError("ต้องเปลี่ยนรหัสผ่านก่อนใช้งานระบบ")

        is_super_admin = bool(
            settings.SUPER_ADMIN_ID and int(user_id) == int(settings.SUPER_ADMIN_ID)
        )

        # 2. หาแถว students ที่ active ในปีการศึกษาปัจจุบัน
        #    ⚠️ ต้องกรอง y.is_current — คนหนึ่งมีได้หลายแถวข้ามปี (migration 027)
        #       ไม่งั้นจะไปหยิบแถวปีเก่า (status='promoted'/'graduated') มาใช้
        student = await conn.fetchrow(
            """
            SELECT
                s.student_id, s.class_role, s.is_admin,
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
            user_id,
        )

        if student is None:
            # ไม่มี membership active ในปีปัจจุบัน — อนุญาตเฉพาะ SUPER_ADMIN
            # (บัญชีระดับ server ที่อาจไม่มีแถว students) มิฉะนั้นปฏิเสธ fail-closed
            if not is_super_admin:
                raise ForbiddenError("ไม่พบรายชื่อนักเรียนที่ใช้งานอยู่ในปีการศึกษาปัจจุบัน")
            identity = {
                "pirivoice_user_id": user_id,
                "username": user["username"],
                "student_id": user["username"],
                "full_name": user["full_name"],
                "classroom": None,
                "class_role": "admin",
                "is_admin": True,
                "is_super_admin": True,
            }
        else:
            identity = {
                "pirivoice_user_id": user_id,
                "username": user["username"],
                "student_id": student["student_id"] or user["username"],
                "full_name": user["full_name"] or _compose_name(student),
                "classroom": student["room_code"],
                "class_role": student["class_role"] or "student",
                "is_admin": bool(student["is_admin"]),
                "is_super_admin": is_super_admin,
            }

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
