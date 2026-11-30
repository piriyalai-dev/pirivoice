# ============================================================
# 1) ตั้งรหัสของตัวเองครั้งแรก + รีเซ็ตรหัสผ่านนักเรียน
# ============================================================
# - POST /students/{id}/reset-password: MANAGE_STUDENTS + ขอบเขตระดับชั้น
# - รีเซ็ต → สุ่มรหัสชั่วคราว, ตั้ง must_change_password = TRUE, รหัสเก่าใช้ไม่ได้
# - บัญชีพิเศษ / SUPER_ADMIN ต้องรีเซ็ตผ่าน endpoint นี้ไม่ได้
# - POST /students ที่ระบุ password เอง → ยังต้องบังคับเปลี่ยนครั้งแรก
import random

import pytest
import pytest_asyncio

from core.config import settings
from services import auth_service


@pytest_asyncio.fixture
async def reset_world(db_pool):
    """ม.4 + ม.5: นักเรียนห้องละคน, ครู ม.4, แอดมิน (ประธานสภา, school-wide)"""
    rooms = {}
    for level in ("ม.4", "ม.5"):
        code = f"ร{random.randint(100, 999)}/{level[-1]}"
        async with db_pool.acquire() as conn:
            rid = await conn.fetchval(
                "INSERT INTO rooms (room_code, room_name, level) VALUES ($1,$2,$3) RETURNING id",
                code, code, level,
            )
        rooms[level] = {"room_id": rid, "room_code": code}

    users = {}
    for label, role, level, no in [
        ("m4_student", "student", "ม.4", 1),
        ("m5_student", "student", "ม.5", 1),
        ("m4_teacher", "teacher", "ม.4", 2),
    ]:
        sid = f"R{random.randint(1000, 9999)}"
        uid = await auth_service.register_user(
            db_pool, sid, "1234", f"{label} ทดสอบ", sid,
            rooms[level]["room_code"], no, role,
        )
        users[label] = {
            "user_id": uid,
            "username": sid,
            "token": auth_service.create_access_token(uid),
        }

    sid = f"R{random.randint(1000, 9999)}"
    uid = await auth_service.register_user(
        db_pool, sid, "1234", "แอดมิน ทดสอบ", sid,
        rooms["ม.4"]["room_code"], 9, "council_president",
    )
    users["admin"] = {
        "user_id": uid,
        "username": sid,
        "token": auth_service.create_access_token(uid),
    }
    users["rooms"] = rooms
    return users


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


async def _student_row_id(db_pool, user_id: int) -> int:
    async with db_pool.acquire() as conn:
        return await conn.fetchval(
            "SELECT id FROM students WHERE user_id = $1 AND deleted_at IS NULL ORDER BY id LIMIT 1",
            user_id,
        )


async def _user_auth_state(db_pool, user_id: int):
    async with db_pool.acquire() as conn:
        return await conn.fetchrow(
            "SELECT password_hash, must_change_password FROM users WHERE id = $1",
            user_id,
        )


# ============================================================
# 1) แอดมินรีเซ็ตนักเรียน — happy path + deep DB
# ============================================================
@pytest.mark.asyncio
async def test_admin_resets_student_password(client, db_pool, reset_world):
    """รีเซ็ตสำเร็จ: ได้รหัสชั่วคราว, flag=TRUE, รหัสเก่าใช้ไม่ได้, รหัสใหม่ล็อกอินได้"""
    w = reset_world
    target = w["m4_student"]
    sid = await _student_row_id(db_pool, target["user_id"])

    # จำลองว่าผู้ใช้เปลี่ยนรหัสไปแล้ว (flag FALSE) → รีเซ็ตต้องตั้งกลับเป็น TRUE
    async with db_pool.acquire() as conn:
        await conn.execute(
            "UPDATE users SET must_change_password = FALSE WHERE id = $1", target["user_id"]
        )

    res = client.post(
        f"/api/students/{sid}/reset-password", headers=_auth(w["admin"]["token"])
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["student_id"] == sid
    temp = body["temporary_password"]
    assert isinstance(temp, str) and len(temp) == 12

    row = await _user_auth_state(db_pool, target["user_id"])
    assert row["must_change_password"] is True
    assert auth_service.verify_password(temp, row["password_hash"])
    assert not auth_service.verify_password("1234", row["password_hash"])

    # ล็อกอินด้วยรหัสชั่วคราวได้ / รหัสเก่าไม่ได้ (audit ยังบันทึก login ล้มเหลว)
    ok = client.post(
        "/api/auth/login", json={"username": target["username"], "password": temp}
    )
    assert ok.status_code == 200, ok.text
    bad = client.post(
        "/api/auth/login", json={"username": target["username"], "password": "1234"}
    )
    assert bad.status_code == 401

    # audit log (deep DB) — entity_id เป็น VARCHAR
    async with db_pool.acquire() as conn:
        logged = await conn.fetchval(
            "SELECT count(*) FROM audit_logs WHERE action = 'RESET_STUDENT_PASSWORD' "
            "AND entity_id = $1 AND status = 'success'",
            str(sid),
        )
    assert logged == 1


# ============================================================
# 2) ขอบเขตระดับชั้น — ครู ม.4 รีเซ็ตได้เฉพาะ ม.4
# ============================================================
@pytest.mark.asyncio
async def test_teacher_scope_limits_reset(client, db_pool, reset_world):
    w = reset_world
    m4_sid = await _student_row_id(db_pool, w["m4_student"]["user_id"])
    m5_sid = await _student_row_id(db_pool, w["m5_student"]["user_id"])

    ok = client.post(
        f"/api/students/{m4_sid}/reset-password", headers=_auth(w["m4_teacher"]["token"])
    )
    assert ok.status_code == 200, ok.text

    denied = client.post(
        f"/api/students/{m5_sid}/reset-password", headers=_auth(w["m4_teacher"]["token"])
    )
    assert denied.status_code == 403
    # ยืนยันว่าไม่ mutate ข้ามเขต
    row = await _user_auth_state(db_pool, w["m5_student"]["user_id"])
    assert auth_service.verify_password("1234", row["password_hash"])


# ============================================================
# 3) นักเรียนธรรมดาไม่มีสิทธิ์
# ============================================================
@pytest.mark.asyncio
async def test_plain_student_cannot_reset(client, db_pool, reset_world):
    w = reset_world
    m4_sid = await _student_row_id(db_pool, w["m4_student"]["user_id"])
    res = client.post(
        f"/api/students/{m4_sid}/reset-password",
        headers=_auth(w["m5_student"]["token"]),
    )
    assert res.status_code == 403


# ============================================================
# 4) บัญชีบุคลากร (account_type='special') ห้ามผ่าน endpoint นี้
# ============================================================
@pytest.mark.asyncio
async def test_special_account_target_forbidden(client, db_pool, reset_world):
    w = reset_world
    async with db_pool.acquire() as conn:
        suid = await conn.fetchval(
            """
            INSERT INTO users (username, password_hash, full_name, account_type, special_role,
                               special_status)
            VALUES ($1, $2, 'ครูพิเศษ ทดสอบ', 'special', 'teacher', 'active')
            RETURNING id
            """,
            f"SP{random.randint(1000, 9999)}",
            auth_service.hash_password("1234"),
        )
        year_id = await conn.fetchval(
            "SELECT id FROM academic_years WHERE is_current = TRUE AND deleted_at IS NULL LIMIT 1"
        )
        sid = await conn.fetchval(
            """
            INSERT INTO students (room_id, user_id, student_id, student_no, class_role,
                                  academic_year_id)
            VALUES ($1, $2, $3, 5, 'teacher', $4)
            RETURNING id
            """,
            w["rooms"]["ม.4"]["room_id"], suid, f"T{random.randint(1000, 9999)}", year_id,
        )

    res = client.post(
        f"/api/students/{sid}/reset-password", headers=_auth(w["admin"]["token"])
    )
    assert res.status_code == 403, res.text


# ============================================================
# 5) SUPER_ADMIN / แถวไม่มีบัญชีผู้ใช้
# ============================================================
@pytest.mark.asyncio
async def test_super_admin_target_forbidden(client, db_pool, reset_world, monkeypatch):
    w = reset_world
    sid = await _student_row_id(db_pool, w["m4_student"]["user_id"])
    monkeypatch.setattr(settings, "SUPER_ADMIN_ID", w["m4_student"]["user_id"])

    res = client.post(
        f"/api/students/{sid}/reset-password", headers=_auth(w["admin"]["token"])
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_student_without_user_404(client, db_pool, reset_world):
    w = reset_world
    async with db_pool.acquire() as conn:
        year_id = await conn.fetchval(
            "SELECT id FROM academic_years WHERE is_current = TRUE AND deleted_at IS NULL LIMIT 1"
        )
        sid = await conn.fetchval(
            """
            INSERT INTO students (room_id, user_id, student_id, student_no, class_role,
                                  academic_year_id)
            VALUES ($1, NULL, $2, 6, 'student', $3)
            RETURNING id
            """,
            w["rooms"]["ม.4"]["room_id"], f"X{random.randint(1000, 9999)}", year_id,
        )

    res = client.post(
        f"/api/students/{sid}/reset-password", headers=_auth(w["admin"]["token"])
    )
    assert res.status_code == 404


# ============================================================
# 6) บังคับเปลี่ยนรหัส — ทุกเส้นทางสร้างบัญชี
# ============================================================
@pytest.mark.asyncio
async def test_manual_add_with_explicit_password_still_forces_change(client, db_pool, reset_world):
    """แอดมินพิมพ์รหัสเอง → บัญชียังต้องเปลี่ยนรหัสตอนล็อกอินครั้งแรก"""
    w = reset_world
    username = f"N{random.randint(1000, 9999)}"
    res = client.post(
        "/api/students",
        json={
            "username": username,
            "password": "secret99",
            "first_name": "ทดสอบ",
            "last_name": "รหัสเอง",
            "room_code": w["rooms"]["ม.4"]["room_code"],
            "class_role": "student",
        },
        headers=_auth(w["admin"]["token"]),
    )
    assert res.status_code == 201, res.text

    async with db_pool.acquire() as conn:
        flag = await conn.fetchval(
            "SELECT must_change_password FROM users WHERE username = $1", username
        )
    assert flag is True


@pytest.mark.asyncio
async def test_register_user_sets_must_change(db_pool):
    """register_user (ใช้โดย e2e/tests) สร้างบัญชีพร้อม flag = TRUE"""
    username = f"U{random.randint(1000, 9999)}"
    uid = await auth_service.register_user(
        db_pool, username, "1234", "ทดสอบ register", username, "", 1, "student"
    )
    async with db_pool.acquire() as conn:
        flag = await conn.fetchval(
            "SELECT must_change_password FROM users WHERE id = $1", uid
        )
    assert flag is True
