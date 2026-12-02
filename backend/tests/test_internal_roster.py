"""Internal roster API (/api/internal/roster/*) — ให้ Pixel list ระดับชั้น/ห้อง/นักเรียน"""
import pytest

from core.config import settings

_INTERNAL_SECRET = "test-internal-secret"


@pytest.fixture
def internal_key(monkeypatch):
    monkeypatch.setattr(settings, "SSO_INTERNAL_SECRET", _INTERNAL_SECRET)
    return {"X-Internal-Service-Key": _INTERNAL_SECRET}


async def _make_room(conn, room_code: str, level: str, room_number: int) -> int:
    return await conn.fetchval(
        "INSERT INTO rooms (room_code, room_name, level, room_number)"
        " VALUES ($1, $2, $3, $4) RETURNING id",
        room_code, room_code, level, room_number,
    )


async def _make_student(
    conn,
    *,
    room_id: int,
    year_id: int,
    student_id: str,
    student_no: int,
    first_name: str,
    last_name: str,
    nickname: str | None = None,
    prefix: str = "นาย",
    status: str = "active",
    username: str | None = None,
    user_deleted: bool = False,
    no_user: bool = False,
):
    """คืน (user_id|None, student_row_id)"""
    user_id = None
    if not no_user:
        user_id = await conn.fetchval(
            "INSERT INTO users (username, password_hash, full_name, account_type, deleted_at)"
            " VALUES ($1, 'x', $2, 'student', CASE WHEN $3 THEN now() ELSE NULL END)"
            " RETURNING id",
            username or f"u_{student_id}", f"{prefix}{first_name} {last_name}", user_deleted,
        )
    row_id = await conn.fetchval(
        "INSERT INTO students (room_id, user_id, student_id, student_no, prefix,"
        " first_name, last_name, nickname, status, academic_year_id)"
        " VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id",
        room_id, user_id, student_id, student_no, prefix,
        first_name, last_name, nickname, status, year_id,
    )
    return user_id, row_id


@pytest.mark.asyncio
async def test_levels_and_grade_filter_current_year_active(db_pool, current_year, client, internal_key):
    year_id = current_year["id"]
    async with db_pool.acquire() as conn:
        old_year_id = await conn.fetchval(
            "INSERT INTO academic_years (year_be, name, is_current)"
            " VALUES (2568, 'ปีการศึกษา 2568', FALSE) RETURNING id"
        )
        r431 = await _make_room(conn, "ม.4/1", "ม.4", 1)
        r432 = await _make_room(conn, "ม.4/2", "ม.4", 2)
        r433 = await _make_room(conn, "ม.4/3", "ม.4", 3)  # ห้องว่าง
        r511 = await _make_room(conn, "ม.5/1", "ม.5", 1)

        # ม.4/1 — 4 คนที่ต้องเห็น + 1 suspended + 1 ปีเก่า (ต้องถูกกรอง)
        b_uid, _ = await _make_student(
            conn, room_id=r431, year_id=year_id, student_id="1002", student_no=1,
            first_name="สมหญิง", last_name="ใจดี", nickname="หญิง",
        )
        a_uid, _ = await _make_student(
            conn, room_id=r431, year_id=year_id, student_id="1001", student_no=2,
            first_name="สมชาย", last_name="รักเรียน", nickname="ชาย",
        )
        c_uid, _ = await _make_student(
            conn, room_id=r431, year_id=year_id, student_id="1003", student_no=3,
            first_name="ไม่มีบัญชี", last_name="ทดสอบ", no_user=True,
        )
        d_uid, _ = await _make_student(
            conn, room_id=r431, year_id=year_id, student_id="1004", student_no=4,
            first_name="ถูกลบ", last_name="บัญชี", user_deleted=True,
        )
        await _make_student(
            conn, room_id=r431, year_id=year_id, student_id="1005", student_no=5,
            first_name="พักการเรียน", last_name="ทดสอบ", status="suspended",
        )
        await _make_student(
            conn, room_id=r431, year_id=old_year_id, student_id="1006", student_no=6,
            first_name="ปีเก่า", last_name="ทดสอบ",
        )
        # ม.4/2 — 1 คน
        await _make_student(
            conn, room_id=r432, year_id=year_id, student_id="2001", student_no=1,
            first_name="ห้องสอง", last_name="ทดสอบ",
        )
        # ม.5/1 — 1 คน
        await _make_student(
            conn, room_id=r511, year_id=year_id, student_id="3001", student_no=1,
            first_name="ห้องห้า", last_name="ทดสอบ",
        )

    res = client.get("/api/internal/roster/levels", headers=internal_key)
    assert res.status_code == 200, res.text
    assert res.json()["levels"] == ["ม.4", "ม.5"]

    res = client.get("/api/internal/roster/grade", params={"level": "ม.4"}, headers=internal_key)
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["level"] == "ม.4"
    rooms = {r["room_code"]: r for r in data["rooms"]}
    assert set(rooms) == {"ม.4/1", "ม.4/2", "ม.4/3"}
    assert rooms["ม.4/3"]["students"] == []

    students = rooms["ม.4/1"]["students"]
    assert [s["student_no"] for s in students] == [1, 2, 3, 4]
    by_id = {s["student_id"]: s for s in students}

    # active + มีบัญชี
    assert by_id["1001"]["pirivoice_user_id"] == a_uid
    assert by_id["1001"]["has_account"] is True
    assert by_id["1001"]["full_name"] == "นายสมชาย รักเรียน"
    # ไม่มี user
    assert by_id["1003"]["pirivoice_user_id"] is None
    assert by_id["1003"]["has_account"] is False
    # user ถูก soft-delete → ยังคืน user_id แต่ has_account=False
    assert by_id["1004"]["pirivoice_user_id"] == d_uid
    assert by_id["1004"]["has_account"] is False
    assert by_id["1004"]["full_name"] == "นาย ถูกลบ บัญชี"
    assert by_id["1002"]["pirivoice_user_id"] == b_uid
    assert c_uid is None


@pytest.mark.asyncio
async def test_internal_key_wrong_403(client, internal_key):
    res = client.get(
        "/api/internal/roster/levels",
        headers={"X-Internal-Service-Key": "wrong-key"},
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_internal_key_missing_403(client, internal_key):
    res = client.get("/api/internal/roster/levels")
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_disabled_when_no_secret_404(client, monkeypatch):
    monkeypatch.setattr(settings, "SSO_INTERNAL_SECRET", "")
    res = client.get(
        "/api/internal/roster/levels",
        headers={"X-Internal-Service-Key": "x"},
    )
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_grade_requires_level(client, internal_key):
    res = client.get("/api/internal/roster/grade", headers=internal_key)
    assert res.status_code == 422
