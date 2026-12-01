# === Integration Tests: Dry Run (Preview) + เลือกแถวที่จะนำเข้า ===
# ครอบคลุม: การจำแนก action (create/update/move/reactivate/unchanged/error),
#           preview ไม่เขียน DB, เก็บตำแหน่งเดิมเมื่อช่องว่าง, selected_rows,
#           scope/permission — ตามกฎ testing.md: deep DB verification ทุกกรณี
import io
import json
import random
from unittest.mock import patch, AsyncMock

import pytest
import pytest_asyncio
from openpyxl import Workbook

from services import auth_service, import_service

HEADER = [
    "รหัสนักเรียน", "ห้องเรียน", "เลขที่", "คำนำหน้า", "ชื่อ", "นามสกุล",
    "ชื่อเล่น", "ตำแหน่งในห้องเรียน",
]


# ============================================================
# Helpers (คัดลอกตามแบบ test_import_year.py — ไม่ import ข้ามไฟล์เทสต์)
# ============================================================
def make_xlsx_bytes(rows, header=None):
    wb = Workbook()
    ws = wb.active
    ws.append(header or HEADER)
    for r in rows:
        ws.append(r)
    bio = io.BytesIO()
    wb.save(bio)
    return bio.getvalue()


def login_token(client, username, password):
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def upload_excel(client, token, rows, filename="students.xlsx"):
    return client.post(
        "/api/upload-student-excel",
        files={"file": (filename, make_xlsx_bytes(rows),
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        headers=auth(token),
        params={"default_password": "1234"},
    )


async def upload_and_get_job(client, token, rows):
    res = upload_excel(client, token, rows)
    assert res.status_code == 200, res.text
    return res.json()["id"]


async def seed_import(client, db_pool, token, rows):
    """นำเข้าไฟล์ตั้งต้นให้เสร็จก่อน แล้วคืน job_id (seed ให้ preview มีข้อมูลเทียบ)"""
    job_id = await upload_and_get_job(client, token, rows)
    result = await import_service.process_import_job(db_pool, job_id)
    assert result["status"] == "COMPLETED", result
    return job_id


_OMIT = object()


async def start_and_run(client, db_pool, token, job_id, selected_rows=_OMIT):
    """start (body ไม่บังคับ) → mock Redis → process worker · คืนผล worker"""
    kwargs = {"headers": auth(token)}
    if selected_rows is not _OMIT:
        kwargs["json"] = {"selected_rows": selected_rows}
    with patch("services.import_service.enqueue_import_job", new_callable=AsyncMock):
        res = client.post(f"/api/start-import-job/{job_id}", **kwargs)
    assert res.status_code == 200, res.text
    return await import_service.process_import_job(db_pool, job_id)


def get_preview(client, token, job_id):
    return client.get(f"/api/import-jobs/{job_id}/preview", headers=auth(token))


def rows_by_student(preview_json):
    return {r["student_id"]: r for r in preview_json["rows"] if r.get("student_id")}


async def counts(db_pool):
    async with db_pool.acquire() as conn:
        return {
            "students": await conn.fetchval("SELECT count(*) FROM students"),
            "rooms": await conn.fetchval("SELECT count(*) FROM rooms"),
            "users": await conn.fetchval("SELECT count(*) FROM users"),
        }


# ============================================================
# Fixtures
# ============================================================
@pytest_asyncio.fixture
async def admin_user(db_pool):
    username = f"adm{random.randint(100000, 999999)}"
    uid = await auth_service.register_user(
        db_pool, username, "1234", "แอดมิน เทส", username, "", 0, "admin"
    )
    return uid, username, "1234"


@pytest_asyncio.fixture
async def student_user(db_pool):
    username = f"stu{random.randint(100000, 999999)}"
    async with db_pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO rooms (room_code, room_name, level, room_number)
            VALUES ('ม.4/1', 'ม.4/1', 'ม.4', 1)
            ON CONFLICT (room_code) DO NOTHING
            """
        )
    uid = await auth_service.register_user(
        db_pool, username, "1234", "นักเรียน เทส", username, "ม.4/1", 1, "student"
    )
    return uid, username, "1234"


@pytest_asyncio.fixture
async def level_teacher(db_pool):
    """ครูทั่วไปดูแล ม.4 (staff_level='ม.4')"""
    username = f"tch{random.randint(100000, 999999)}"
    uid = await auth_service.register_user(
        db_pool, username, "1234", "ครู เทส", username, "", 0, "teacher"
    )
    async with db_pool.acquire() as conn:
        await conn.execute("UPDATE students SET staff_level = 'ม.4' WHERE user_id = $1", uid)
    return uid, username, "1234"


# ============================================================
# 1) การจำแนก action ครบทุกแบบ
# ============================================================
@pytest.mark.asyncio
async def test_preview_classifies_all_actions(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)

    await seed_import(client, db_pool, token, [
        ["47001", "ม.4/1", 1, "นาย", "สมชาย", "ใจดี", "", "หัวหน้าห้อง"],
        ["47002", "ม.4/1", 2, "นางสาว", "สมหญิง", "รักเรียน", "", ""],
        ["47003", "ม.4/1", 3, "นาย", "ย้าย", "ห้อง", "", ""],
        ["47004", "ม.4/1", 4, "นาย", "กลับ", "มา", "", ""],
    ])
    # 47004: ปิดแถวเป็น superseded เพื่อทดสอบ reactivate (ไม่มี active row อื่น)
    async with db_pool.acquire() as conn:
        await conn.execute("UPDATE students SET status = 'superseded' WHERE student_id = '47004'")

    job_id = await upload_and_get_job(client, token, [
        ["47001", "ม.4/1", 1, "นาย", "สมชาย", "เปลี่ยนนามสกุล", "", ""],  # update (blank role → คงตำแหน่งเดิม)
        ["47002", "ม.4/1", 2, "นางสาว", "สมหญิง", "รักเรียน", "", ""],     # unchanged
        ["47003", "ม.4/2", 3, "นาย", "ย้าย", "ห้อง", "", ""],             # move (ห้องใหม่)
        ["47004", "ม.4/1", 4, "นาย", "กลับ", "มา", "", ""],               # reactivate
        ["47005", "ม.4/1", 5, "นาย", "ใหม่", "มาก", "", ""],               # create
        ["00001", "ม.4/1", 6, "นาย", "ตัวอย่าง", "ฟ้อง", "", ""],          # error (Template)
    ])

    res = get_preview(client, token, job_id)
    assert res.status_code == 200, res.text
    data = res.json()
    by = rows_by_student(data)

    assert by["47001"]["action"] == "update"
    assert by["47001"]["new_role_label"] == "หัวหน้าห้อง"  # blank = ใช้ตำแหน่งเดิม
    assert "นามสกุล" in by["47001"]["changed_fields"]

    assert by["47002"]["action"] == "unchanged"

    assert by["47003"]["action"] == "move"
    assert by["47003"]["old_room_code"] == "ม.4/1"
    assert by["47003"]["new_room_code"] == "ม.4/2"
    assert by["47003"]["room_will_be_created"] is True

    assert by["47004"]["action"] == "reactivate"

    assert by["47005"]["action"] == "create"
    assert by["47005"]["new_role_label"] == "นักเรียน"

    assert data["summary"]["by_action"] == {
        "create": 1, "update": 1, "move": 1,
        "reactivate": 1, "unchanged": 1, "error": 1,
    }
    assert data["summary"]["selectable"] == 4
    assert data["summary"]["total"] == 6


# ============================================================
# 2) Preview ต้องไม่เขียนอะไรเลย
# ============================================================
@pytest.mark.asyncio
async def test_preview_writes_nothing(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)
    await seed_import(client, db_pool, token, [
        ["47001", "ม.4/1", 1, "นาย", "สมชาย", "ใจดี", "", ""],
    ])

    job_id = await upload_and_get_job(client, token, [
        ["47001", "ม.4/1", 1, "นาย", "สมชาย", "แก้ชื่อ", "", ""],
        ["47002", "ม.4/9", 2, "นาย", "นักเรียน", "ใหม่", "", ""],  # ห้องใหม่ (ต้องไม่ถูกสร้าง)
    ])

    before = await counts(db_pool)
    res = get_preview(client, token, job_id)
    assert res.status_code == 200, res.text
    after = await counts(db_pool)
    assert after == before

    async with db_pool.acquire() as conn:
        # ห้องใหม่ต้องไม่ถูกสร้าง + job ยัง PENDING
        assert await conn.fetchval("SELECT count(*) FROM rooms WHERE room_code = 'ม.4/9'") == 0
        job = await conn.fetchrow("SELECT status, selected_rows FROM student_import_jobs WHERE id = $1", job_id)
        assert job["status"] == "PENDING"
        assert job["selected_rows"] is None


# ============================================================
# 3) ตำแหน่งว่าง = เก็บของเดิม (และ unchanged ไม่เขียนทับ)
# ============================================================
@pytest.mark.asyncio
async def test_blank_position_preserves_role_on_update(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)
    await seed_import(client, db_pool, token, [
        ["47001", "ม.4/1", 1, "นาย", "สมชาย", "ใจดี", "", "หัวหน้าห้อง"],
    ])

    job_id = await upload_and_get_job(client, token, [
        ["47001", "ม.4/1", 1, "นาย", "สมชาย", "แก้นามสกุล", "", ""],
    ])
    preview = get_preview(client, token, job_id).json()
    assert preview["rows"][0]["action"] == "update"
    assert preview["rows"][0]["new_role_label"] == "หัวหน้าห้อง"

    await start_and_run(client, db_pool, token, job_id, selected_rows=[1])

    async with db_pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT last_name, class_role, permissions, is_admin FROM students WHERE student_id = '47001'"
        )
    assert row["last_name"] == "แก้นามสกุล"
    assert row["class_role"] == "class_president"
    assert "RECEIVE_ISSUES" in json.loads(row["permissions"])


@pytest.mark.asyncio
async def test_unchanged_row_not_rewritten(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)
    await seed_import(client, db_pool, token, [
        ["47002", "ม.4/1", 2, "นางสาว", "สมหญิง", "รักเรียน", "", ""],
    ])
    async with db_pool.acquire() as conn:
        before = await conn.fetchval("SELECT updated_at FROM students WHERE student_id = '47002'")

    job_id = await upload_and_get_job(client, token, [
        ["47002", "ม.4/1", 2, "นางสาว", "สมหญิง", "รักเรียน", "", ""],
    ])
    preview = get_preview(client, token, job_id).json()
    assert preview["rows"][0]["action"] == "unchanged"

    result = await start_and_run(client, db_pool, token, job_id)  # ไม่ส่ง body = ทั้งไฟล์
    assert result["imported"] == 1

    async with db_pool.acquire() as conn:
        after = await conn.fetchval("SELECT updated_at FROM students WHERE student_id = '47002'")
    assert after == before, "แถว unchanged ต้องไม่ถูกเขียนทับ (updated_at ต้องเท่าเดิม)"


@pytest.mark.asyncio
async def test_explicit_student_resets_position(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)
    await seed_import(client, db_pool, token, [
        ["47001", "ม.4/1", 1, "นาย", "สมชาย", "ใจดี", "", "หัวหน้าห้อง"],
    ])

    job_id = await upload_and_get_job(client, token, [
        ["47001", "ม.4/1", 1, "นาย", "สมชาย", "ใจดี", "", "นักเรียน"],
    ])
    preview = get_preview(client, token, job_id).json()
    assert preview["rows"][0]["action"] == "update"
    assert preview["rows"][0]["new_role_label"] == "นักเรียน"

    await start_and_run(client, db_pool, token, job_id, selected_rows=[1])
    async with db_pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT class_role, permissions FROM students WHERE student_id = '47001'"
        )
    assert row["class_role"] == "student"
    assert "RECEIVE_ISSUES" not in json.loads(row["permissions"])


@pytest.mark.asyncio
async def test_new_student_blank_position_is_student(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)

    job_id = await upload_and_get_job(client, token, [
        ["48002", "ม.4/1", 1, "นาย", "ใหม่", "มาก", "", ""],
    ])
    preview = get_preview(client, token, job_id).json()
    assert preview["rows"][0]["action"] == "create"
    assert preview["rows"][0]["new_role_label"] == "นักเรียน"

    await start_and_run(client, db_pool, token, job_id, selected_rows=[1])
    async with db_pool.acquire() as conn:
        assert await conn.fetchval(
            "SELECT class_role FROM students WHERE student_id = '48002'"
        ) == "student"


# ============================================================
# 4) ย้ายห้อง + ตำแหน่งเดิม / NULL-room semantics
# ============================================================
@pytest.mark.asyncio
async def test_move_preserves_position(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)
    await seed_import(client, db_pool, token, [
        ["47003", "ม.4/1", 1, "นาย", "ย้าย", "ห้อง", "", "รองวิชาการ"],
    ])

    job_id = await upload_and_get_job(client, token, [
        ["47003", "ม.4/2", 1, "นาย", "ย้าย", "ห้อง", "", ""],  # ย้ายห้อง + ช่องตำแหน่งว่าง
    ])
    preview = get_preview(client, token, job_id).json()
    assert preview["rows"][0]["action"] == "move"
    assert preview["rows"][0]["old_role_label"] == "รองวิชาการ"
    assert preview["rows"][0]["new_role_label"] == "รองวิชาการ"

    await start_and_run(client, db_pool, token, job_id, selected_rows=[1])
    async with db_pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT s.status, s.class_role, r.room_code
            FROM students s LEFT JOIN rooms r ON r.id = s.room_id
            WHERE s.student_id = '47003' ORDER BY s.id
            """
        )
    active = [r for r in rows if r["status"] == "active"]
    assert len(active) == 1
    assert active[0]["room_code"] == "ม.4/2"
    assert active[0]["class_role"] == "vice_academic"
    assert any(r["status"] == "superseded" for r in rows)


@pytest.mark.asyncio
async def test_null_room_superseded_is_not_reactivated(client, db_pool, admin_user):
    """ห้องว่าง (school-wide) ไม่มี supersede guard และไม่เปิดแถว superseded คืน"""
    _, username, password = admin_user
    token = login_token(client, username, password)
    await seed_import(client, db_pool, token, [
        ["48010", "", 1, "นาย", "ไม่มี", "ห้อง", "", ""],
    ])
    async with db_pool.acquire() as conn:
        await conn.execute("UPDATE students SET status = 'superseded' WHERE student_id = '48010'")

    job_id = await upload_and_get_job(client, token, [
        ["48010", "", 1, "นาย", "ไม่มี", "ชื่อใหม่", "", ""],
    ])
    preview = get_preview(client, token, job_id).json()
    row = preview["rows"][0]
    assert row["action"] == "update"
    assert any("superseded" in w for w in row["warnings"])

    await start_and_run(client, db_pool, token, job_id, selected_rows=[1])
    async with db_pool.acquire() as conn:
        got = await conn.fetchrow(
            "SELECT status, last_name FROM students WHERE student_id = '48010'"
        )
    assert got["status"] == "superseded", "ห้องว่างต้องไม่ถูกเปิดคืน"
    assert got["last_name"] == "ชื่อใหม่"


# ============================================================
# 5) รหัสซ้ำในไฟล์เดียว — ต้องจำลองตามลำดับ
# ============================================================
@pytest.mark.asyncio
async def test_duplicate_student_in_file_matches_apply(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)

    job_id = await upload_and_get_job(client, token, [
        ["48020", "ม.4/1", 1, "นาย", "ซ้ำ", "ไฟล์", "", ""],
        ["48020", "ม.4/2", 1, "นาย", "ซ้ำ", "ไฟล์", "", ""],
    ])
    preview = get_preview(client, token, job_id).json()
    actions = [r["action"] for r in preview["rows"]]
    assert actions == ["create", "move"]

    await start_and_run(client, db_pool, token, job_id, selected_rows=[1, 2])
    async with db_pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT s.status, r.room_code
            FROM students s LEFT JOIN rooms r ON r.id = s.room_id
            WHERE s.student_id = '48020' ORDER BY s.id
            """
        )
    active = [r for r in rows if r["status"] == "active"]
    assert len(active) == 1
    assert active[0]["room_code"] == "ม.4/2"


# ============================================================
# 6) ชน unique ที่ถูก soft-delete
# ============================================================
@pytest.mark.asyncio
async def test_soft_deleted_room_and_user_conflicts(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)

    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO rooms (room_code, room_name, level, room_number, deleted_at) "
            "VALUES ('ม.9/9', 'ม.9/9', 'ม.9', 9, NOW())"
        )
        await conn.execute(
            "INSERT INTO users (username, password_hash, full_name, deleted_at) VALUES ($1, $2, $3, NOW())",
            "49001", auth_service.hash_password("x"), "ผู้ใช้ถูกลบ",
        )

    job_id = await upload_and_get_job(client, token, [
        ["48030", "ม.9/9", 1, "นาย", "ห้อง", "ถูกลบ", "", ""],
        ["49001", "ม.4/1", 2, "นาย", "บัญชี", "ถูกลบ", "", ""],
    ])
    preview = get_preview(client, token, job_id).json()
    by = rows_by_student(preview)
    assert by["48030"]["action"] == "error"
    assert "soft-deleted" in by["48030"]["error"]
    assert by["49001"]["action"] == "error"
    assert "soft-deleted" in by["49001"]["error"]


# ============================================================
# 7) selected_rows — เลือกเฉพาะแถว / validation / ไม่ส่ง body
# ============================================================
@pytest.mark.asyncio
async def test_selected_rows_applies_subset_only(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)

    job_id = await upload_and_get_job(client, token, [
        ["47031", "ม.4/1", 1, "นาย", "หนึ่ง", "คัด", "", ""],
        ["47032", "ม.4/1", 2, "นาย", "สอง", "ไม่คัด", "", ""],
        ["47033", "ม.4/1", 3, "นาย", "สาม", "คัด", "", ""],
    ])
    result = await start_and_run(client, db_pool, token, job_id, selected_rows=[1, 3])
    assert result["imported"] == 2
    assert result["skipped"] == 0

    async with db_pool.acquire() as conn:
        ids = {r["student_id"] for r in await conn.fetch(
            "SELECT student_id FROM students WHERE student_id IN ('47031','47032','47033')"
        )}
        assert ids == {"47031", "47033"}, "แถวที่ไม่เลือกต้องไม่ถูกสร้าง"
        job = await conn.fetchrow(
            "SELECT selected_rows, processed_rows, total_rows, imported_count FROM student_import_jobs WHERE id = $1",
            job_id,
        )
    assert json.loads(job["selected_rows"]) == [1, 3]
    assert job["processed_rows"] == job["total_rows"] == 3
    assert job["imported_count"] == 2


@pytest.mark.asyncio
async def test_selected_rows_validation(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)
    job_id = await upload_and_get_job(client, token, [
        ["47041", "ม.4/1", 1, "นาย", "หนึ่ง", "ทดสอบ", "", ""],
        ["47042", "ม.4/1", 2, "นาย", "สอง", "ทดสอบ", "", ""],
    ])

    for bad in ([], [0], [3], [1, 0]):
        with patch("services.import_service.enqueue_import_job", new_callable=AsyncMock):
            res = client.post(
                f"/api/start-import-job/{job_id}",
                json={"selected_rows": bad}, headers=auth(token),
            )
        assert res.status_code == 400, (bad, res.text)

    # ค่าซ้ำต้องถูก dedupe
    await start_and_run(client, db_pool, token, job_id, selected_rows=[1, 1])
    async with db_pool.acquire() as conn:
        stored = await conn.fetchval(
            "SELECT selected_rows FROM student_import_jobs WHERE id = $1", job_id
        )
        count = await conn.fetchval(
            "SELECT count(*) FROM students WHERE student_id IN ('47041','47042')"
        )
    assert json.loads(stored) == [1]
    assert count == 1


@pytest.mark.asyncio
async def test_start_without_body_applies_all(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)
    job_id = await upload_and_get_job(client, token, [
        ["47051", "ม.4/1", 1, "นาย", "หนึ่ง", "ทั้งหมด", "", ""],
        ["47052", "ม.4/1", 2, "นาย", "สอง", "ทั้งหมด", "", ""],
    ])
    result = await start_and_run(client, db_pool, token, job_id)  # ไม่ส่ง body
    assert result["imported"] == 2
    async with db_pool.acquire() as conn:
        assert await conn.fetchval(
            "SELECT selected_rows FROM student_import_jobs WHERE id = $1", job_id
        ) is None


# ============================================================
# 8) Scope / permission / lifecycle
# ============================================================
@pytest.mark.asyncio
async def test_preview_scope_marks_out_of_level_rows(client, db_pool, level_teacher):
    _, username, password = level_teacher
    token = login_token(client, username, password)

    job_id = await upload_and_get_job(client, token, [
        ["47101", "ม.4/1", 1, "นาย", "ในระดับ", "ได้", "", ""],
        ["48101", "ม.5/1", 1, "นาย", "นอกระดับ", "ไม่ได้", "", ""],
    ])
    preview = get_preview(client, token, job_id).json()
    by = rows_by_student(preview)
    assert by["47101"]["action"] == "create"
    assert by["48101"]["action"] == "error"
    assert "ไม่ตรงกับสิทธิ์" in by["48101"]["error"]


@pytest.mark.asyncio
async def test_preview_permission_and_scope_denied(client, db_pool, admin_user, student_user, level_teacher):
    _, admin_name, admin_pass = admin_user
    admin_token = login_token(client, admin_name, admin_pass)
    job_id = await upload_and_get_job(client, admin_token, [
        ["47111", "ม.4/1", 1, "นาย", "แอดมิน", "สร้าง", "", ""],
    ])

    # ไม่มี token → 401
    assert client.get(f"/api/import-jobs/{job_id}/preview").status_code == 401

    # นักเรียน → 403 (ไม่มี MANAGE_STUDENTS)
    _, stu_name, stu_pass = student_user
    stu_token = login_token(client, stu_name, stu_pass)
    assert get_preview(client, stu_token, job_id).status_code == 403

    # ครูระดับชั้นดู job ของแอดมิน → 403
    _, tch_name, tch_pass = level_teacher
    tch_token = login_token(client, tch_name, tch_pass)
    assert get_preview(client, tch_token, job_id).status_code == 403


@pytest.mark.asyncio
async def test_preview_completed_job_conflict(client, db_pool, admin_user):
    _, username, password = admin_user
    token = login_token(client, username, password)
    job_id = await upload_and_get_job(client, token, [
        ["47061", "ม.4/1", 1, "นาย", "เสร็จ", "แล้ว", "", ""],
    ])
    await start_and_run(client, db_pool, token, job_id, selected_rows=[1])  # COMPLETED + ไฟล์ถูกลบ

    res = get_preview(client, token, job_id)
    assert res.status_code == 409, res.text
