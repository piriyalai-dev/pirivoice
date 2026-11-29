"""
Special Accounts Service — จัดการบัญชีพิเศษ (ครู/ผู้ดูแล/บุคลากร)
===============================================================
บัญชีพิเศษ (users.account_type='special') ยืนอยู่บน `users` ตรง ๆ ไม่ผูกตาราง
`students` ⇒ สิทธิ์ไม่หายตอนเลื่อนชั้น และไม่ไปโผล่ปนในรายชื่อนักเรียน

ทุก action ต้องผ่านสิทธิ์ admin (is_admin) — ด่านอยู่ใน routers/special_account_router.py
"""
import json
from typing import Optional

import asyncpg

from core.config import settings
from core.rbac import AVAILABLE_PERMISSIONS, get_role_is_admin, get_special_account_roles
from core.exceptions import ForbiddenError, NotFoundError, ValidationError, ConflictError
from core.logger import AuditLogger
from services.auth_service import hash_password
from core.seed_users import _random_password  # ตัวสุ่มรหัสชั่วคราวแบบอ่านง่าย (single source of truth)


# คำอธิบายภาษาไทยของแต่ละ permission — ใช้ render checkbox ในหน้า "บุคลากรและผู้ดูแล"
PERMISSION_LABELS = {
    "SUBMIT_ISSUE": "แจ้งปัญหา/ความคิดเห็น",
    "VIEW_OWN_ISSUES": "ดูเรื่องของตัวเอง",
    "RECEIVE_ISSUES": "รับเรื่อง",
    "MANAGE_ISSUE_STEPS": "เพิ่มขั้นตอนการดำเนินงาน",
    "SET_COUNTDOWN": "ตั้งเวลานับถอยหลัง",
    "ESCALATE_ISSUE": "ส่งต่อเรื่องไประดับบน",
    "VIEW_LEVEL_PYRAMID": "เห็นเรื่องระดับล่าง (พีระมิด)",
    "MANAGE_STUDENTS": "จัดการนักเรียน (นำเข้า Excel)",
    "VIEW_DASHBOARD": "ดู Dashboard/รายงาน",
    "MANAGE_SETTINGS": "ตั้งค่าระบบ",
    "VIEW_AUDIT_LOG": "ดูบันทึกการใช้งาน (Audit)",
    "MANAGE_ANNOUNCEMENTS": "จัดการประกาศ",
    "MANAGE_EVENTS": "จัดการกิจกรรม",
}


def _escape_like(s: str) -> str:
    """Escape SQL LIKE wildcard — จับคู่กับ `ILIKE ... ESCAPE '\\'`"""
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _parse_json_list(raw) -> list:
    if not raw:
        return []
    if isinstance(raw, list):
        return raw
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return []


def _to_out(row) -> dict:
    return {
        "id": row["id"],
        "username": row["username"],
        "full_name": row["full_name"],
        "title_position": row["title_position"],
        "email": row["email"],
        "phone_number": row["phone_number"],
        "special_role": row["special_role"],
        "special_permissions": _parse_json_list(row["special_permissions"]),
        "special_status": row["special_status"],
        "staff_level": row["staff_level"],
        "must_change_password": bool(row["must_change_password"]),
        "created_at": row["created_at"].isoformat() if row["created_at"] else None,
    }


def _admin_roles() -> list:
    """บทบาทบัญชีพิเศษที่มี is_admin=True (admin/teacher_council/council_president)"""
    return [r["role"] for r in get_special_account_roles() if r["is_admin"]]


def _validate_role_and_permissions(special_role: str, special_permissions: list) -> None:
    valid_roles = {r["role"] for r in get_special_account_roles()}
    if special_role not in valid_roles:
        raise ValidationError(f"บทบาทไม่ถูกต้อง: {special_role}")
    for p in special_permissions:
        if p not in AVAILABLE_PERMISSIONS:
            raise ValidationError(f"สิทธิ์ไม่ถูกต้อง: {p}")


async def _get_special_account(conn: asyncpg.Connection, user_id: int) -> Optional[asyncpg.Record]:
    return await conn.fetchrow(
        """
        SELECT id, username, full_name, email, phone_number, special_role, special_permissions,
               special_status, staff_level, title_position, must_change_password, created_at
        FROM users
        WHERE id = $1 AND account_type = 'special' AND deleted_at IS NULL
        """,
        int(user_id),
    )


async def _count_active_admins(conn: asyncpg.Connection, exclude_id: Optional[int] = None) -> int:
    """นับบัญชีพิเศษที่เป็น admin + active (ใช้กันลบ/ระงับ admin คนสุดท้าย)"""
    roles = _admin_roles()
    if not roles:
        return 0
    if exclude_id is None:
        return await conn.fetchval(
            """
            SELECT COUNT(*) FROM users
            WHERE account_type = 'special' AND special_status = 'active'
              AND deleted_at IS NULL AND special_role = ANY($1::text[])
            """,
            roles,
        )
    return await conn.fetchval(
        """
        SELECT COUNT(*) FROM users
        WHERE account_type = 'special' AND special_status = 'active'
          AND deleted_at IS NULL AND special_role = ANY($1::text[]) AND id <> $2
        """,
        roles, int(exclude_id),
    )


async def list_special_accounts(
    pool: asyncpg.Pool,
    q: Optional[str] = None,
    role: Optional[str] = None,
    status: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> dict:
    page = max(1, page)
    limit = max(1, min(page_size, 100))
    offset = (page - 1) * limit

    async with pool.acquire() as conn:
        where = ["u.deleted_at IS NULL", "u.account_type = 'special'"]
        params: list = []

        if q and q.strip():
            esc = _escape_like(q.strip())
            params.append(f"%{esc}%")
            where.append(
                f"(u.username ILIKE ${len(params)} ESCAPE '\\'"
                f" OR u.full_name ILIKE ${len(params)} ESCAPE '\\'"
                f" OR u.email ILIKE ${len(params)} ESCAPE '\\'"
                f" OR u.title_position ILIKE ${len(params)} ESCAPE '\\')"
            )
        if role:
            params.append(role)
            where.append(f"u.special_role = ${len(params)}")
        if status:
            params.append(status)
            where.append(f"u.special_status = ${len(params)}")

        params.append(limit)
        params.append(offset)
        sql = f"""
            SELECT u.id, u.username, u.full_name, u.title_position, u.email, u.phone_number,
                   u.special_role, u.special_permissions, u.special_status, u.staff_level,
                   u.must_change_password, u.created_at,
                   COUNT(*) OVER() AS total_count
            FROM users u
            WHERE {' AND '.join(where)}
            ORDER BY u.id
            LIMIT ${len(params) - 1} OFFSET ${len(params)}
        """
        rows = await conn.fetch(sql, *params)
        total = rows[0]["total_count"] if rows else 0
        items = [_to_out(r) for r in rows]

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": limit,
        "pages": (total + limit - 1) // limit if total else 0,
    }


def get_meta() -> dict:
    """บทบาทที่ใช้เป็นบัญชีพิเศษได้ + สิทธิ์ทั้งหมดพร้อมคำอธิบายไทย"""
    return {
        "roles": get_special_account_roles(),
        "permissions": [
            {"permission": p, "label": PERMISSION_LABELS.get(p, p)}
            for p in AVAILABLE_PERMISSIONS
        ],
    }


async def create_special_account(pool: asyncpg.Pool, actor_user_id: int, req) -> dict:
    _validate_role_and_permissions(req.special_role, req.special_permissions)

    if req.password:
        temporary_password = None
        password = req.password
    else:
        password = _random_password(12)
        temporary_password = password

    hashed = hash_password(password)

    async with pool.acquire() as conn:
        async with conn.transaction():
            dup = await conn.fetchrow(
                "SELECT id FROM users WHERE username = $1 AND deleted_at IS NULL", req.username
            )
            if dup:
                raise ConflictError("ชื่อผู้ใช้นี้ถูกใช้แล้ว")
            if req.email:
                dup = await conn.fetchrow(
                    "SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL", req.email
                )
                if dup:
                    raise ConflictError("อีเมลนี้ถูกใช้แล้ว")

            user_id = await conn.fetchval(
                """
                INSERT INTO users
                    (username, password_hash, full_name, email, phone_number, must_change_password,
                     account_type, special_role, special_permissions, special_status, staff_level, title_position)
                VALUES ($1, $2, $3, $4, $5, TRUE,
                        'special', $6, $7, 'active', $8, $9)
                RETURNING id
                """,
                req.username, hashed, req.full_name, req.email, req.phone_number,
                req.special_role, json.dumps(req.special_permissions), req.staff_level, req.title_position,
            )

            await AuditLogger("special_account_service").log(
                conn=conn, action="special_account.create",
                actor_identifier=str(actor_user_id), client_source="web",
                user_id=actor_user_id, entity_type="user", entity_id=user_id,
                new_values={
                    "username": req.username, "full_name": req.full_name,
                    "special_role": req.special_role,
                },
                endpoint_or_command="special_account.create",
            )

    return {"user_id": user_id, "temporary_password": temporary_password}


async def update_special_account(pool: asyncpg.Pool, actor_user_id: int, user_id: int, req) -> dict:
    data = req.model_dump(exclude_unset=True)

    # validate ค่าที่ถูกส่งมา (ถ้ามี)
    if "special_role" in data:
        _validate_role_and_permissions(data["special_role"], data.get("special_permissions", []))
    elif "special_permissions" in data:
        for p in data["special_permissions"]:
            if p not in AVAILABLE_PERMISSIONS:
                raise ValidationError(f"สิทธิ์ไม่ถูกต้อง: {p}")

    async with pool.acquire() as conn:
        async with conn.transaction():
            current = await _get_special_account(conn, user_id)
            if not current:
                raise NotFoundError("ไม่พบบัญชีพิเศษ")

            if settings.SUPER_ADMIN_ID and int(user_id) == int(settings.SUPER_ADMIN_ID):
                raise ForbiddenError("ไม่สามารถแก้ไขบัญชี SUPER_ADMIN ได้")

            final_role = data.get("special_role", current["special_role"])
            final_status = data.get("special_status", current["special_status"])
            final_perms = data.get("special_permissions", _parse_json_list(current["special_permissions"]))

            will_suspend = final_status == "suspended"
            will_demote = get_role_is_admin(current["special_role"]) and not get_role_is_admin(final_role)

            # Guardrail: ห้าม admin ลดสิทธิ์/ระงับตัวเอง
            if int(user_id) == int(actor_user_id) and (will_suspend or will_demote or "special_permissions" in data):
                raise ForbiddenError("ไม่สามารถระงับหรือลดสิทธิ์บัญชีของตัวเองได้")

            # Guardrail: ต้องเหลือ active admin ≥ 1
            if will_suspend or will_demote:
                if await _count_active_admins(conn, exclude_id=user_id) < 1:
                    raise ForbiddenError("ต้องเหลือผู้ดูแลระบบที่ active อย่างน้อย 1 คน")

            # email uniqueness (ถ้าเปลี่ยน)
            if "email" in data and data["email"]:
                dup = await conn.fetchrow(
                    "SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL AND id <> $2",
                    data["email"], user_id,
                )
                if dup:
                    raise ConflictError("อีเมลนี้ถูกใช้แล้ว")

            await conn.execute(
                """
                UPDATE users SET
                    full_name = $1, title_position = $2, email = $3, phone_number = $4,
                    special_role = $5, special_permissions = $6, special_status = $7, staff_level = $8,
                    updated_at = NOW()
                WHERE id = $9 AND account_type = 'special' AND deleted_at IS NULL
                """,
                data.get("full_name", current["full_name"]),
                data.get("title_position", current["title_position"]),
                data.get("email", current["email"]),
                data.get("phone_number", current["phone_number"]),
                final_role,
                json.dumps(final_perms),
                final_status,
                data.get("staff_level", current["staff_level"]),
                user_id,
            )

            await AuditLogger("special_account_service").log(
                conn=conn, action="special_account.update",
                actor_identifier=str(actor_user_id), client_source="web",
                user_id=actor_user_id, entity_type="user", entity_id=user_id,
                old_values={"special_role": current["special_role"], "special_status": current["special_status"]},
                new_values={"special_role": final_role, "special_status": final_status},
                endpoint_or_command="special_account.update",
            )

            updated = await _get_special_account(conn, user_id)

    return _to_out(updated)


async def reset_password(pool: asyncpg.Pool, actor_user_id: int, user_id: int) -> dict:
    temporary_password = _random_password(12)
    hashed = hash_password(temporary_password)

    async with pool.acquire() as conn:
        async with conn.transaction():
            if settings.SUPER_ADMIN_ID and int(user_id) == int(settings.SUPER_ADMIN_ID):
                raise ForbiddenError("ไม่สามารถรีเซ็ตรหัสผ่านของบัญชี SUPER_ADMIN ได้")

            current = await _get_special_account(conn, user_id)
            if not current:
                raise NotFoundError("ไม่พบบัญชีพิเศษ")

            await conn.execute(
                """
                UPDATE users SET password_hash = $1, must_change_password = TRUE, updated_at = NOW()
                WHERE id = $2
                """,
                hashed, user_id,
            )

            await AuditLogger("special_account_service").log(
                conn=conn, action="special_account.reset_password",
                actor_identifier=str(actor_user_id), client_source="web",
                user_id=actor_user_id, entity_type="user", entity_id=user_id,
                endpoint_or_command="special_account.reset_password",
            )

    return {"user_id": user_id, "temporary_password": temporary_password}


async def soft_delete(pool: asyncpg.Pool, actor_user_id: int, user_id: int) -> None:
    async with pool.acquire() as conn:
        async with conn.transaction():
            if int(user_id) == int(actor_user_id):
                raise ForbiddenError("ไม่สามารถลบบัญชีของตัวเองได้")
            if settings.SUPER_ADMIN_ID and int(user_id) == int(settings.SUPER_ADMIN_ID):
                raise ForbiddenError("ไม่สามารถลบบัญชี SUPER_ADMIN ได้")

            current = await _get_special_account(conn, user_id)
            if not current:
                raise NotFoundError("ไม่พบบัญชีพิเศษ")

            # Guardrail: ห้ามลบ admin คนสุดท้าย
            if get_role_is_admin(current["special_role"]):
                if await _count_active_admins(conn, exclude_id=user_id) < 1:
                    raise ForbiddenError("ต้องเหลือผู้ดูแลระบบที่ active อย่างน้อย 1 คน")

            await conn.execute("UPDATE users SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1", user_id)

            await AuditLogger("special_account_service").log(
                conn=conn, action="special_account.delete",
                actor_identifier=str(actor_user_id), client_source="web",
                user_id=actor_user_id, entity_type="user", entity_id=user_id,
                endpoint_or_command="special_account.delete",
            )
