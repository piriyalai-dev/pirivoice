# === SSO (Single Sign-On → Pixel Stand) Tests ===
#
# เกณฑ์รับ (จากแผน):
#   - ticket ถูกใช้ซ้ำรอบ 2 (GETDEL) → 401
#   - ticket หมดอายุ → 401
#   - X-Internal-Service-Key ผิด → 403
#   - user ที่ must_change_password=True / students.status != 'active' → ขอ ticket ไม่ได้ (403)
import random
import time

import pytest
import pytest_asyncio

from core.config import settings
from services import auth_service
from services import sso_service


# --- Redis fake ใน memory ---
# ⚠️ เทสต์ไม่พึ่ง Redis จริง — monkeypatch `sso_service._get_redis` ให้คืนตัวนี้
#    รองรับ set/getdel + TTL (ex) เพียงพอสำหรับเช็ก "ใช้ครั้งเดียว" และ "หมดอายุ"
class FakeRedis:
    def __init__(self):
        self.store = {}

    async def set(self, key, value, ex=None):
        # ⚠️ ใช้ `ex is not None` ไม่ใช่ `if ex` — ex=0 (ในเทสต์หมดอายุ) ต้องตั้ง expiry จริง
        expires_at = time.time() + ex if ex is not None else None
        self.store[key] = (value, expires_at)

    async def getdel(self, key):
        item = self.store.pop(key, None)
        if item is None:
            return None
        value, expires_at = item
        if expires_at is not None and time.time() >= expires_at:
            return None
        return value


@pytest.fixture
def fake_redis(monkeypatch):
    fake = FakeRedis()
    monkeypatch.setattr(sso_service, "_get_redis", lambda: fake)
    return fake


@pytest.fixture
def sso_enabled(monkeypatch):
    """เปิดฟีเจอร์ SSO + ตั้ง secret/ปลายทาง/TTL ที่เดาได้"""
    monkeypatch.setattr(settings, "SSO_INTERNAL_SECRET", "test-internal-secret")
    monkeypatch.setattr(settings, "SSO_PIXEL_ORIGIN", "https://pixel.pirivoice.com")
    monkeypatch.setattr(settings, "SSO_TICKET_TTL_SECONDS", 30)


# --- ตัวช่วยสร้างผู้ใช้ (ผ่าน register_user แล้วปรับ flag/status) ---
async def _make_user(
    db_pool,
    *,
    class_role: str = "student",
    must_change_password: bool = False,
    status: str = "active",
):
    username = f"stu_{random.randint(1000, 9999)}"  # ≤8 chars → student_id "ID{username}" ≤10 (VARCHAR(10))
    # register_user ต้องเจอห้องก่อน (clean_database TRUNCATE rooms ทุกเทสต์) — สร้างถ้ายังไม่มี
    async with db_pool.acquire() as conn:
        room = await conn.fetchval(
            "SELECT id FROM rooms WHERE room_code = 'ม.4/1' AND deleted_at IS NULL"
        )
        if not room:
            await conn.fetchval(
                "INSERT INTO rooms (room_code, room_name, level) VALUES ('ม.4/1', 'ม.4/1', 'ม.4') RETURNING id"
            )
    uid = await auth_service.register_user(
        db_pool, username, "1234", "ทดสอบ ระบบ",
        f"ID{username}", "ม.4/1", 1, class_role,
    )
    async with db_pool.acquire() as conn:
        # register_user ตั้ง must_change_password = TRUE เสมอ (ต้องตั้งรหัสของตัวเองครั้งแรก)
        # ⇒ เทสต์นี้ต้องปรับค่าให้ตรงกับที่ต้องการ (default = เปลี่ยนรหัสแล้ว)
        await conn.execute(
            "UPDATE users SET must_change_password = $1 WHERE id = $2",
            must_change_password, uid,
        )
        if status != "active":
            await conn.execute("UPDATE students SET status = $1 WHERE user_id = $2", status, uid)
    return uid


async def _make_special_account(
    db_pool,
    *,
    username: str | None = None,
    special_role: str = "admin",
    special_status: str = "active",
    title_position: str | None = "ผู้ดูแลระบบ",
) -> int:
    """สร้างบัญชีพิเศษ (users.account_type='special') โดยไม่มีแถว students"""
    username = username or f"spec_{random.randint(1000, 9999)}"
    async with db_pool.acquire() as conn:
        return await conn.fetchval(
            """
            INSERT INTO users
                (username, password_hash, full_name, account_type, special_role,
                 special_permissions, special_status, staff_level, title_position)
            VALUES ($1, $2, $3, 'special', $4, '[]', $5, NULL, $6)
            RETURNING id
            """,
            username, auth_service.hash_password("pass1234"), f"บัญชี {username}",
            special_role, special_status, title_position,
        )


def _bearer(user_id: int) -> dict:
    return {"Authorization": f"Bearer {auth_service.create_access_token(user_id)}"}


# === 1. /api/sso/ticket — auth gate ===
@pytest.mark.asyncio
async def test_ticket_requires_auth(client):
    res = client.post("/api/sso/ticket")
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_ticket_disabled_when_no_secret(client, db_pool):
    uid = await _make_user(db_pool)
    # ไม่ได้ตั้ง SSO_INTERNAL_SECRET → ฟีเจอร์ปิด → 404
    res = client.post("/api/sso/ticket", headers=_bearer(uid))
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_ticket_happy_path(client, db_pool, fake_redis, sso_enabled):
    uid = await _make_user(db_pool)
    res = client.post("/api/sso/ticket", headers=_bearer(uid))
    assert res.status_code == 200
    data = res.json()
    assert data["ticket"]
    assert data["redirect_origin"] == "https://pixel.pirivoice.com"


@pytest.mark.asyncio
async def test_ticket_must_change_password_403(client, db_pool, fake_redis, sso_enabled):
    uid = await _make_user(db_pool, must_change_password=True)
    res = client.post("/api/sso/ticket", headers=_bearer(uid))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_ticket_non_active_student_403(client, db_pool, fake_redis, sso_enabled):
    uid = await _make_user(db_pool, status="suspended")
    res = client.post("/api/sso/ticket", headers=_bearer(uid))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_ticket_system_api_key_403(client, db_pool, fake_redis, sso_enabled):
    # X-API-Key → get_current_user คืน is_system=True → ห้ามออก ticket
    res = client.post("/api/sso/ticket", headers={"X-API-Key": settings.API_KEY})
    assert res.status_code == 403


# === 2. /api/internal/sso/exchange — internal gate ===
@pytest.mark.asyncio
async def test_exchange_wrong_key_403(client, sso_enabled):
    res = client.post(
        "/api/internal/sso/exchange",
        json={"ticket": "whatever"},
        headers={"X-Internal-Service-Key": "wrong-key"},
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_exchange_missing_key_403(client, sso_enabled):
    res = client.post("/api/internal/sso/exchange", json={"ticket": "whatever"})
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_exchange_disabled_when_no_secret(client):
    res = client.post(
        "/api/internal/sso/exchange",
        json={"ticket": "whatever"},
        headers={"X-Internal-Service-Key": "x"},
    )
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_exchange_invalid_ticket_401(client, fake_redis, sso_enabled):
    res = client.post(
        "/api/internal/sso/exchange",
        json={"ticket": "nonexistent"},
        headers={"X-Internal-Service-Key": "test-internal-secret"},
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_exchange_happy_path_then_reuse_401(client, db_pool, fake_redis, sso_enabled):
    uid = await _make_user(db_pool)
    issue = client.post("/api/sso/ticket", headers=_bearer(uid))
    ticket = issue.json()["ticket"]
    headers = {"X-Internal-Service-Key": "test-internal-secret"}

    # ใช้ครั้งแรก → ได้ identity
    res = client.post("/api/internal/sso/exchange", json={"ticket": ticket}, headers=headers)
    assert res.status_code == 200
    identity = res.json()
    assert identity["pirivoice_user_id"] == uid
    assert identity["username"]
    assert identity["student_id"]
    assert identity["account_type"] == "student"
    assert identity["class_role"] == "student"
    assert "nickname" in identity
    assert "title_position" in identity
    assert identity["is_admin"] is False

    # ใช้ซ้ำรอบ 2 → ticket ถูก GETDEL ไปแล้ว → 401
    res2 = client.post("/api/internal/sso/exchange", json={"ticket": ticket}, headers=headers)
    assert res2.status_code == 401


@pytest.mark.asyncio
async def test_exchange_expired_ticket_401(client, db_pool, fake_redis, sso_enabled, monkeypatch):
    # TTL = 0 → ticket หมดอายุทันทีที่ set → exchange ต้อง 401
    monkeypatch.setattr(settings, "SSO_TICKET_TTL_SECONDS", 0)
    uid = await _make_user(db_pool)
    issue = client.post("/api/sso/ticket", headers=_bearer(uid))
    ticket = issue.json()["ticket"]

    res = client.post(
        "/api/internal/sso/exchange",
        json={"ticket": ticket},
        headers={"X-Internal-Service-Key": "test-internal-secret"},
    )
    assert res.status_code == 401


# === 3. บัญชีพิเศษ + /api/sso/ticket ===
@pytest.mark.asyncio
async def test_ticket_special_account(client, db_pool, fake_redis, sso_enabled):
    uid = await _make_special_account(db_pool, special_role="admin", title_position="ผู้ดูแลระบบ")
    issue = client.post("/api/sso/ticket", headers=_bearer(uid))
    assert issue.status_code == 200
    ticket = issue.json()["ticket"]

    ex = client.post(
        "/api/internal/sso/exchange",
        json={"ticket": ticket},
        headers={"X-Internal-Service-Key": "test-internal-secret"},
    )
    assert ex.status_code == 200
    identity = ex.json()
    assert identity["account_type"] == "special"
    assert identity["class_role"] == "admin"
    assert identity["is_admin"] is True
    assert identity["classroom"] is None
    assert identity["student_id"] is None


@pytest.mark.asyncio
async def test_ticket_suspended_special_account_403(client, db_pool, fake_redis, sso_enabled):
    uid = await _make_special_account(db_pool, special_role="admin", special_status="suspended")
    res = client.post("/api/sso/ticket", headers=_bearer(uid))
    assert res.status_code == 403


# === 4. Internal user search (anti-dump) + get-by-id ===
_INTERNAL = {"X-Internal-Service-Key": "test-internal-secret"}


@pytest.mark.asyncio
async def test_internal_search_wrong_key_403(client, sso_enabled):
    res = client.get("/api/internal/sso/users/search", params={"q": "ab"},
                     headers={"X-Internal-Service-Key": "wrong"})
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_internal_search_disabled_404(client):
    res = client.get("/api/internal/sso/users/search", params={"q": "ab"},
                     headers={"X-Internal-Service-Key": "x"})
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_internal_search_short_q_empty(client, db_pool, sso_enabled):
    await _make_user(db_pool)
    res = client.get("/api/internal/sso/users/search", params={"q": "ก"}, headers=_INTERNAL)
    assert res.status_code == 200
    assert res.json()["items"] == []


@pytest.mark.asyncio
async def test_internal_search_no_secret_fields(client, db_pool, sso_enabled):
    uid = await _make_user(db_pool)
    res = client.get("/api/internal/sso/users/search", params={"q": "ทดสอบ", "scope": "students"}, headers=_INTERNAL)
    assert res.status_code == 200
    items = res.json()["items"]
    assert any(i["pirivoice_user_id"] == uid for i in items)
    for i in items:
        assert "password_hash" not in i
        assert "email" not in i
        assert "phone_number" not in i
        assert "permissions" not in i


@pytest.mark.asyncio
async def test_internal_search_limit_capped(client, db_pool, sso_enabled):
    await _make_user(db_pool)
    res = client.get("/api/internal/sso/users/search", params={"q": "ทดสอบ", "limit": 999}, headers=_INTERNAL)
    assert res.status_code == 200
    assert len(res.json()["items"]) <= 20


@pytest.mark.asyncio
async def test_internal_search_scope_students_excludes_special(client, db_pool, sso_enabled):
    spec_id = await _make_special_account(db_pool, special_role="admin", title_position="ผู้ดูแลระบบ")
    await _make_user(db_pool)
    res = client.get("/api/internal/sso/users/search",
                     params={"q": "ผู้ดูแล", "scope": "students"}, headers=_INTERNAL)
    ids = [i["pirivoice_user_id"] for i in res.json()["items"]]
    assert spec_id not in ids


@pytest.mark.asyncio
async def test_internal_search_scope_all_includes_special(client, db_pool, sso_enabled):
    spec_id = await _make_special_account(db_pool, special_role="admin", title_position="ผู้ดูแลระบบ")
    await _make_user(db_pool)
    res = client.get("/api/internal/sso/users/search",
                     params={"q": "ผู้ดูแล", "scope": "all"}, headers=_INTERNAL)
    ids = [i["pirivoice_user_id"] for i in res.json()["items"]]
    assert spec_id in ids


@pytest.mark.asyncio
async def test_internal_get_by_id_student(client, db_pool, sso_enabled):
    uid = await _make_user(db_pool)
    res = client.get(f"/api/internal/sso/users/{uid}", headers=_INTERNAL)
    assert res.status_code == 200
    data = res.json()
    assert data["pirivoice_user_id"] == uid
    assert data["account_type"] == "student"


@pytest.mark.asyncio
async def test_internal_get_by_id_special(client, db_pool, sso_enabled):
    spec_id = await _make_special_account(db_pool, special_role="admin", title_position="ผู้ดูแลระบบ")
    res = client.get(f"/api/internal/sso/users/{spec_id}", headers=_INTERNAL)
    assert res.status_code == 200
    data = res.json()
    assert data["account_type"] == "special"
    assert data["class_role"] == "admin"
    assert data["is_admin"] is True


@pytest.mark.asyncio
async def test_internal_get_by_id_deleted_404(client, db_pool, sso_enabled):
    uid = await _make_user(db_pool)
    async with db_pool.acquire() as conn:
        await conn.execute("UPDATE users SET deleted_at = NOW() WHERE id = $1", uid)
    res = client.get(f"/api/internal/sso/users/{uid}", headers=_INTERNAL)
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_internal_get_by_id_suspended_special_404(client, db_pool, sso_enabled):
    spec_id = await _make_special_account(db_pool, special_role="admin", special_status="suspended")
    res = client.get(f"/api/internal/sso/users/{spec_id}", headers=_INTERNAL)
    assert res.status_code == 404
