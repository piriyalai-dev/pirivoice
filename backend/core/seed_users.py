"""
Seed Users — สร้างบัญชีผู้ดูแลระบบอัตโนมัติตอนเปิดระบบครั้งแรก
==============================================================
สร้างบัญชี admin / ครูสภา / ประธานสภา ด้วย username ที่เดายาก + รหัสผ่านชั่วคราว
และตั้ง flag `must_change_password = TRUE` เพื่อบังคับให้เปลี่ยนรหัสตอน login ครั้งแรก

Idempotent: ถ้ามีผู้ใช้ในบทบาทเหล่านี้อยู่แล้ว (เช่น นำเข้า Excel / seed ไปแล้ว) → ข้าม
ข้อมูล username/rหัสชั่วคราวถูกพิมพ์ที่ log และเขียนลงไฟล์ (SEED_CREDENTIALS_FILE)
"""
import asyncio
import json
import logging
import os
import secrets
import string

import asyncpg

from core.config import settings
from core.rbac import get_role_permissions
from services.auth_service import hash_password

logger = logging.getLogger("API_SEED_USERS")

# บทบาทที่จะ seed (ทุกตัวเป็น is_admin ตาม config/roles.json)
SEED_ROLES = [
    ("admin", "แอดมินระบบ", "แอดมิน", "ระบบ", "PADM"),     # สิทธิ์สูงสุด
    ("teacher_council", "ครูสภา", "ครู", "ที่ปรึกษาสภา", "TCH"),   # ดูแลทั้งโรงเรียน
    ("council_president", "ประธานสภา", "ประธาน", "สภานักเรียน", "PRS"),
]

# ตำแหน่ง (title_position) ของบัญชีพิเศษแต่ละ role — เก็บบน users.title_position (migration 033)
SEED_TITLE_POSITIONS = {
    "admin": "ผู้ดูแลระบบ",
    "teacher_council": "ครูที่ปรึกษาสภา",
    "council_president": "ประธานสภานักเรียน",
}


def _random_username(prefix: str) -> str:
    """username เดายาก เช่น piri_admin_9f2k3c (ตัวพิมพ์เล็ก+hex — พิมพ์เองไม่พลาดง่าย)"""
    return f"piri_{prefix}_{secrets.token_hex(3)}"


def _random_password(length: int = 12) -> str:
    """รหัสผ่านชั่วคราวสุ่ม — ตัวพิมพ์ใหญ่/เล็ก/เลข/สัญลักษณ์"""
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*-_"
    # กันตัวอักษรที่พิมพ์/อ่านสับสน (0/O, 1/l/I) ในรหัสชั่วคราว
    safe = alphabet.replace("0", "").replace("O", "").replace("1", "").replace("l", "").replace("I", "")
    return "".join(secrets.choice(safe) for _ in range(length))


async def _has_privileged_users(pool: asyncpg.Pool) -> bool:
    """มี admin/ครูสภา/ประธานสภา อยู่แล้วหรือยัง (active) — ถ้ามีแล้วข้าม seed"""
    async with pool.acquire() as conn:
        return await conn.fetchval(
            """
            SELECT 1 FROM users
            WHERE account_type = 'special'
              AND special_role = ANY($1::text[])
              AND special_status = 'active'
              AND deleted_at IS NULL
            LIMIT 1
            """,
            [r[0] for r in SEED_ROLES],
        )


def _write_credentials_file(creds: dict) -> str:
    """เขียน username + รหัสชั่วคราวลงไฟล์ (gitignored) — path จาก settings"""
    lines = [
        "PIRIvoice — บัญชีผู้ดูแลระบบที่สร้างอัตโนมัติ (เปิดระบบครั้งแรก)",
        "=" * 60,
        "⚠️ ระบบจะบังคับให้เปลี่ยนรหัสผ่านเมื่อเข้าสู่ระบบครั้งแรก",
        "โปรดเก็บไฟล์นี้ไว้ในที่ปลอดภัย และลบออกหลังเปลี่ยนรหัสผ่านครบแล้ว",
        "",
    ]
    for role, info in creds.items():
        lines.append(f"[{role}] ({info['full_name']})")
        lines.append(f"  Username : {info['username']}")
        lines.append(f"  Password : {info['password']}")
        lines.append("")

    path = os.path.abspath(settings.SEED_CREDENTIALS_FILE)
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    return path


async def seed_default_users(pool: asyncpg.Pool) -> dict:
    """
    สร้างบัญชีผู้ดูแลระบบถ้ายังไม่มี (idempotent)
    คืน dict: { role: {username, password, full_name} } — ถ้าไม่ seed คืน {}
    """
    if await _has_privileged_users(pool):
        logger.info("ℹ️ พบบัญชี admin/ครูสภา/ประธานสภา อยู่แล้ว — ข้ามการ seed default users")
        return {}

    creds = {}
    async with pool.acquire() as conn:
        async with conn.transaction():
            for role, _label, first, last, _code in SEED_ROLES:
                username = _random_username(role.replace("_", ""))
                password = _random_password()
                full_name = f"{first} {last}"

                role_perms = get_role_permissions(role)
                title_position = SEED_TITLE_POSITIONS.get(role)

                # 🌟 บัญชีพิเศษ (migration 033) — อยู่บน `users` ตรง ๆ ไม่ต้องยัดเข้า `students`
                #    (สิทธิ์ไม่ผูกปีการศึกษา ⇒ เลื่อนชั้นไม่ทำให้สิทธิ์หาย)
                await conn.execute(
                    """
                    INSERT INTO users
                        (username, password_hash, full_name, must_change_password,
                         account_type, special_role, special_permissions, special_status,
                         staff_level, title_position)
                    VALUES ($1, $2, $3, TRUE,
                            'special', $4, $5, 'active', NULL, $6)
                    """,
                    username, hash_password(password), full_name,
                    role, json.dumps(role_perms), title_position,
                )

                creds[role] = {
                    "username": username,
                    "password": password,
                    "full_name": full_name,
                }

    # เขียนไฟล์ + log (นอก transaction — ไฟล์ไม่เกี่ยวกับ DB)
    path = _write_credentials_file(creds)
    logger.info(
        "✅ สร้างบัญชีผู้ดูแลระบบเริ่มต้นแล้ว (%d บัญชี) — เปลี่ยนรหัสผ่านเมื่อ login ครั้งแรก\n"
        "   เก็บข้อมูลไว้ในไฟล์: %s",
        len(creds), path,
    )
    for role, info in creds.items():
        logger.info("   • [%s] username=%s password=%s", role, info["username"], info["password"])

    return creds


if __name__ == "__main__":
    async def _main():
        p = await asyncpg.create_pool(settings.DATABASE_URL, min_size=1, max_size=2)
        try:
            await seed_default_users(p)
        finally:
            await p.close()
    asyncio.run(_main())
