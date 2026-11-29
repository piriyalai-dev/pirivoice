# === Special Accounts (บัญชีพิเศษ — ครู/ผู้ดูแล/บุคลากร) Tests ===
#
# ครอบ:
#   - CRUD บัญชีพิเศษ + /meta + รหัสผ่านชั่วคราว
#   - guardrails (SUPER_ADMIN / ตัวเอง / admin คนสุดท้าย)
#   - บัญชีพิเศษผ่าน /auth/me + rbac โดยไม่มีแถวใน students · suspended → 403
#   - หน้า "สมาชิก" (list_students) ไม่โผล่บัญชีพิเศษปน
import json
import random

import pytest
import pytest_asyncio

from core.config import settings
from services import auth_service
from services import student_service


def _bearer(user_id: int) -> dict:
    return {"Authorization": f"Bearer {auth_service.create_access_token(user_id)}"}


async def _make_special_account(
    db_pool,
    *,
    username: str | None = None,
    special_role: str = "admin",
    special_status: str = "active",
    special_permissions: list | None = None,
    title_position: str | None = None,
    email: str | None = None,
    must_change_password: bool = False,
) -> int:
    username = username or f"spec_{random.randint(1000, 9999)}"
    async with db_pool.acquire() as conn:
        return await conn.fetchval(
            """
            INSERT INTO users
                (username, password_hash, full_name, account_type, special_role,
                 special_permissions, special_status, staff_level, title_position, email, must_change_password)
            VALUES ($1, $2, $3, 'special', $4, $5, $6, NULL, $7, $8, $9)
            RETURNING id
            """,
            username, auth_service.hash_password("pass1234"), f"บัญชี {username}",
            special_role, json.dumps(special_permissions or []), special_status,
            title_position, email, must_change_password,
        )


async def _make_admin(db_pool) -> int:
    return await _make_special_account(db_pool, special_role="admin", title_position="ผู้ดูแลระบบ")


async def _make_student(db_pool, class_role: str = "student") -> int:
    username = f"stu_{random.randint(1000, 9999)}"
    async with db_pool.acquire() as conn:
        room = await conn.fetchval(
            "SELECT id FROM rooms WHERE room_code = 'ม.4/1' AND deleted_at IS NULL"
        )
        if not room:
            await conn.fetchval(
                "INSERT INTO rooms (room_code, room_name, level) VALUES ('ม.4/1', 'ม.4/1', 'ม.4') RETURNING id"
            )
    return await auth_service.register_user(
        db_pool, username, "1234", "ทดสอบ ระบบ", f"ID{username}", "ม.4/1", 1, class_role,
    )


async def _make_student_admin(db_pool) -> int:
    """แอดมินที่เป็นบัญชีนักเรียน (account_type='student' + students.is_admin) — ใช้ทดสอบ guardrail admin คนสุดท้าย"""
    return await _make_student(db_pool, class_role="council_president")


async def _clear_special_accounts(db_pool) -> None:
    """ลบ (soft delete) บัญชีพิเศษทั้งหมด — ใช้ทดสอบ guardrail 'admin คนสุดท้าย'

    ⚠️ ต้องล้างก่อน เพราะ `seed_default_users` (รันตอน TestClient startup) สร้าง admin/ครูสภา/
       ประธานสภา เป็นบัญชีพิเศษ 3 บัญชีทุกเทสต์ ⇒ ถ้าไม่ล้างก่อน 'admin คนสุดท้าย' จะไม่มีทางเกิด
    """
    async with db_pool.acquire() as conn:
        await conn.execute(
            "UPDATE users SET deleted_at = NOW() WHERE account_type = 'special' AND deleted_at IS NULL"
        )


# === 1. Auth gate + meta ===
@pytest.mark.asyncio
async def test_list_requires_admin(client, db_pool):
    uid = await _make_student(db_pool)
    res = client.get("/api/special-accounts", headers=_bearer(uid))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_meta_lists_roles_and_permissions(client, db_pool):
    admin_id = await _make_admin(db_pool)
    res = client.get("/api/special-accounts/meta", headers=_bearer(admin_id))
    assert res.status_code == 200
    data = res.json()
    roles = [r["role"] for r in data["roles"]]
    assert "student" not in roles
    assert "admin" in roles and "teacher" in roles
    perms = [p["permission"] for p in data["permissions"]]
    assert "MANAGE_STUDENTS" in perms
    assert all(p["label"] for p in data["permissions"])


# === 2. Create ===
@pytest.mark.asyncio
async def test_create_random_password_and_list(client, db_pool):
    admin_id = await _make_admin(db_pool)
    res = client.post("/api/special-accounts", json={
        "username": "teacher01", "full_name": "ครู สมชาย", "special_role": "teacher",
        "title_position": "ครูที่ปรึกษา", "special_permissions": ["VIEW_DASHBOARD"], "staff_level": "ม.4",
    }, headers=_bearer(admin_id))
    assert res.status_code == 200
    data = res.json()
    assert len(data["temporary_password"]) == 12
    created_id = data["user_id"]

    res2 = client.get("/api/special-accounts", headers=_bearer(admin_id))
    items = res2.json()["items"]
    match = [i for i in items if i["id"] == created_id]
    assert match
    assert match[0]["special_role"] == "teacher"
    assert match[0]["title_position"] == "ครูที่ปรึกษา"
    assert "VIEW_DASHBOARD" in match[0]["special_permissions"]
    assert match[0]["special_status"] == "active"


@pytest.mark.asyncio
async def test_create_with_password_returns_no_temp(client, db_pool):
    admin_id = await _make_admin(db_pool)
    res = client.post("/api/special-accounts", json={
        "username": "teacher02", "full_name": "ครู สมหญิง", "special_role": "teacher", "password": "mysecret1",
    }, headers=_bearer(admin_id))
    assert res.status_code == 200
    assert res.json()["temporary_password"] is None


@pytest.mark.asyncio
async def test_create_duplicate_username_409(client, db_pool):
    admin_id = await _make_admin(db_pool)
    payload = {"username": "dup01", "full_name": "คนที่หนึ่ง", "special_role": "teacher"}
    assert client.post("/api/special-accounts", json=payload, headers=_bearer(admin_id)).status_code == 200
    res = client.post("/api/special-accounts", json=payload, headers=_bearer(admin_id))
    assert res.status_code == 409


@pytest.mark.asyncio
async def test_create_invalid_role_400(client, db_pool):
    admin_id = await _make_admin(db_pool)
    assert client.post("/api/special-accounts", json={
        "username": "bad1", "full_name": "x", "special_role": "student",
    }, headers=_bearer(admin_id)).status_code == 400
    assert client.post("/api/special-accounts", json={
        "username": "bad2", "full_name": "x", "special_role": "nonexistent",
    }, headers=_bearer(admin_id)).status_code == 400


@pytest.mark.asyncio
async def test_create_invalid_permission_400(client, db_pool):
    admin_id = await _make_admin(db_pool)
    res = client.post("/api/special-accounts", json={
        "username": "bad3", "full_name": "x", "special_role": "teacher",
        "special_permissions": ["NOT_A_REAL_PERM"],
    }, headers=_bearer(admin_id))
    assert res.status_code == 400


# === 3. Update guardrails ===
@pytest.mark.asyncio
async def test_update_self_suspend_403(client, db_pool):
    admin_id = await _make_admin(db_pool)
    res = client.patch(f"/api/special-accounts/{admin_id}", json={"special_status": "suspended"}, headers=_bearer(admin_id))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_update_super_admin_403(client, db_pool, monkeypatch):
    super_id = await _make_special_account(db_pool, special_role="admin")
    monkeypatch.setattr(settings, "SUPER_ADMIN_ID", super_id)
    admin_id = await _make_admin(db_pool)
    res = client.patch(f"/api/special-accounts/{super_id}", json={"full_name": "แฮ็ก"}, headers=_bearer(admin_id))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_suspend_last_admin_403(client, db_pool):
    await _clear_special_accounts(db_pool)
    admin_id = await _make_admin(db_pool)          # บัญชีพิเศษ admin คนเดียว
    caller_id = await _make_student_admin(db_pool)  # admin ที่เป็นนักเรียน (ไม่นับใน special)
    res = client.patch(f"/api/special-accounts/{admin_id}", json={"special_status": "suspended"}, headers=_bearer(caller_id))
    assert res.status_code == 403


# === 4. Delete guardrails ===
@pytest.mark.asyncio
async def test_delete_self_403(client, db_pool):
    admin_id = await _make_admin(db_pool)
    res = client.delete(f"/api/special-accounts/{admin_id}", headers=_bearer(admin_id))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_delete_super_admin_403(client, db_pool, monkeypatch):
    super_id = await _make_special_account(db_pool, special_role="admin")
    monkeypatch.setattr(settings, "SUPER_ADMIN_ID", super_id)
    admin_id = await _make_admin(db_pool)
    res = client.delete(f"/api/special-accounts/{super_id}", headers=_bearer(admin_id))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_delete_last_admin_403(client, db_pool):
    await _clear_special_accounts(db_pool)
    admin_id = await _make_admin(db_pool)
    caller_id = await _make_student_admin(db_pool)
    res = client.delete(f"/api/special-accounts/{admin_id}", headers=_bearer(caller_id))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_delete_soft(client, db_pool):
    admin_id = await _make_admin(db_pool)
    target_id = await _make_special_account(db_pool, special_role="teacher")
    res = client.delete(f"/api/special-accounts/{target_id}", headers=_bearer(admin_id))
    assert res.status_code == 200

    # ลบแล้วไม่โผล่ใน list (soft delete)
    items = client.get("/api/special-accounts", headers=_bearer(admin_id)).json()["items"]
    assert all(i["id"] != target_id for i in items)


# === 5. Reset password ===
@pytest.mark.asyncio
async def test_reset_password(client, db_pool):
    admin_id = await _make_admin(db_pool)
    target_id = await _make_special_account(db_pool, special_role="teacher")
    res = client.post(f"/api/special-accounts/{target_id}/reset-password", headers=_bearer(admin_id))
    assert res.status_code == 200
    assert len(res.json()["temporary_password"]) == 12

    async with db_pool.acquire() as conn:
        must_change = await conn.fetchval("SELECT must_change_password FROM users WHERE id = $1", target_id)
    assert must_change is True


# === 6. บัญชีพิเศษผ่าน /me + rbac โดยไม่มีแถว students ===
@pytest.mark.asyncio
async def test_special_account_me(client, db_pool):
    uid = await _make_special_account(db_pool, special_role="admin", title_position="ผู้ดูแลระบบ")
    res = client.get("/api/auth/me", headers=_bearer(uid))
    assert res.status_code == 200
    data = res.json()
    assert data["is_admin"] is True
    assert data["account_type"] == "special"
    assert data["title_position"] == "ผู้ดูแลระบบ"
    assert data["roles"][0]["role"] == "admin"
    assert "MANAGE_STUDENTS" in data["permissions"]


@pytest.mark.asyncio
async def test_suspended_special_account_me_403(client, db_pool):
    uid = await _make_special_account(db_pool, special_role="admin", special_status="suspended")
    res = client.get("/api/auth/me", headers=_bearer(uid))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_list_students_excludes_special_accounts(db_pool, current_year):
    # บัญชีพิเศษ + แถว students เดิม (จำลอง backfill ของ migration 033)
    uid = await _make_special_account(db_pool, special_role="admin")
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO students (room_id, user_id, student_id, student_no, class_role, is_admin, status, academic_year_id) "
            "VALUES (NULL, $1, 'ADM0001', 0, 'admin', TRUE, 'active', $2)",
            uid, current_year["id"],
        )
    # นักเรียนธรรมดา (account_type='student')
    await _make_student(db_pool)

    students = await student_service.list_students(db_pool)
    student_ids = {s["student_id"] for s in students}
    assert "ADM0001" not in student_ids  # บัญชีพิเศษต้องไม่โผล่ปนในรายชื่อสมาชิก
