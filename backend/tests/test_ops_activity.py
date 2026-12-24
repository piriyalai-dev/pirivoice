import asyncio
from types import SimpleNamespace
from uuid import uuid4

import pytest

from core.config import settings
from services import auth_service
from services.ops_activity import PRUNE, action_label, capture_request


@pytest.fixture
def activity_enabled(monkeypatch):
    monkeypatch.setattr(settings, "OPS_ACTIVITY_CAPTURE_ENABLED", True)
    monkeypatch.setattr(settings, "LIVE_LOGS_ENABLED", True)
    monkeypatch.setattr(settings, "LIVE_LOGS_ENVIRONMENT", "development")


@pytest.mark.asyncio
async def test_named_activity_requires_live_log_access(activity_enabled, client, db_pool):
    room = "ม.4/1"
    await db_pool.execute(
        "INSERT INTO rooms (room_code, room_name, level) VALUES($1,$2,'ม.4')", room, room
    )
    admin = await auth_service.register_user(db_pool, "testadmin", "1234", "ผู้ดู ทดสอบ", "testadmin", room, 1, "admin")
    await auth_service.register_user(db_pool, "stu123", "1234", "นักเรียน ทดสอบ", "stu123", room, 2, "student")

    login = client.post("/api/auth/login?private=not-for-history", json={"username": "stu123", "password": "1234"})
    assert login.status_code == 200
    member = {"Authorization": f"Bearer {login.json()['access_token']}"}
    viewer = {"Authorization": f"Bearer {auth_service.create_access_token(admin)}"}
    history = "/api/ops/logs/activity"
    visit = client.post(f"{history}/page", headers=member, json={"route": "home"})
    assert visit.status_code == 204
    assert client.get("/api/auth/me?private=not-for-history", headers=member).status_code == 200
    assert client.get(history, headers=member).status_code == 403
    assert client.get(history).status_code == 401
    suggestion = client.post("/api/boards/suggestions", headers=member, json={
        "title": "ข้อเสนอทดสอบ", "description": "ข้อมูลส่วนตัวในคำขอ", "is_anonymous": True,
    })
    assert suggestion.status_code == 201

    async with asyncio.timeout(5):
        while await db_pool.fetchval("SELECT count(*) FROM ops_activity_events WHERE actor_id IS NOT NULL") < 3:
            await asyncio.sleep(0.03)

    async with asyncio.timeout(5):
        while not await db_pool.fetchval(
            "SELECT EXISTS(SELECT 1 FROM ops_activity_events "
            "WHERE action_key='POST /api/boards/suggestions' AND actor_id IS NULL)"
        ):
            await asyncio.sleep(0.03)

    expired = uuid4()
    await db_pool.execute(
        "INSERT INTO ops_activity_events(event_id,occurred_at,kind,action_key) "
        "VALUES($1,CURRENT_TIMESTAMP - INTERVAL '31 days','page','home')", expired,
    )
    await db_pool.execute(PRUNE)
    assert not await db_pool.fetchval("SELECT EXISTS(SELECT 1 FROM ops_activity_events WHERE event_id=$1)", expired)

    response = client.get(f"{history}?days=30", headers=viewer)
    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "private, no-store"
    actions = {(item["actor"], item["action"]) for item in response.json()["items"]}
    assert ("นักเรียน ทดสอบ", "เข้าสู่ระบบสำเร็จ") in actions
    assert ("นักเรียน ทดสอบ", "เปิดหน้าแรก") in actions
    assert ("นักเรียน ทดสอบ", "ตรวจสอบเซสชัน") in actions
    assert not await db_pool.fetchval(
        "SELECT EXISTS(SELECT 1 FROM ops_activity_events WHERE action_key LIKE '%not-for-history%')"
    )
    await db_pool.execute("UPDATE students SET status='inactive' WHERE user_id=$1", admin)
    assert client.get(history, headers=viewer).status_code == 403


def test_action_labels_are_readable_and_noise_is_skipped():
    assert action_label("page", "login", None) == "เปิดหน้าเข้าสู่ระบบ"
    assert action_label("page", "home", None) == "เปิดหน้าแรก"
    assert action_label("api", "GET /api/issues", 200) == "ดูรายการเรื่องแจ้งปัญหา"
    assert action_label("api", "POST /api/boards/suggestions", 201) == "ส่งข้อเสนอแนะใหม่"
    assert action_label("api", "GET /api/unknown/path", 200) == "ดูข้อมูลระบบ"
    assert action_label("api", "DELETE /api/issues/{issue_id}", 404) == (
        "ขอลบเรื่องแจ้งปัญหา · ไม่สำเร็จ"
    )

    recorded: list[tuple] = []

    class Writer:
        write = True

        def record(self, *args):
            recorded.append(args)

    def call(method: str, path: str) -> None:
        request = SimpleNamespace(
            app=SimpleNamespace(state=SimpleNamespace(ops_activity=Writer())),
            url=SimpleNamespace(path=path),
            method=method,
            scope={},
            state=SimpleNamespace(),
        )
        capture_request(request, 200)

    call("OPTIONS", "/api/issues")
    call("GET", "/api/monitor/health")
    call("GET", "/api/notifications/unread-count")
    call("GET", "/api/notifications/stream")
    call("GET", "/api/version")
    assert recorded == []
    call("GET", "/api/auth/me")
    assert recorded == [(None, "api", "GET #", 200, None)]


@pytest.mark.asyncio
async def test_http_issue_create_stores_detailed_summary(activity_enabled, client, db_pool):
    room = "ม.4/1"
    await db_pool.execute(
        "INSERT INTO rooms (room_code, room_name, level) VALUES($1,$2,'ม.4')", room, room
    )
    student = await auth_service.register_user(
        db_pool, "stu999", "1234", "นักเรียน ทดสอบ", "stu999", room, 2, "student"
    )
    title = f"ไฟส่องสว่างห้องน้ำ {uuid4().hex[:8]}"
    secret = f"รายละเอียดลับ {uuid4().hex}"
    response = client.post(
        "/api/issues",
        headers={"Authorization": f"Bearer {auth_service.create_access_token(student)}"},
        json={
            "main_category": "report", "category": "complaint",
            "title": title, "description": secret,
            "is_anonymous": False, "room_id": None,
        },
    )
    assert response.status_code == 200, response.text
    async with asyncio.timeout(5):
        while not await db_pool.fetchval(
            "SELECT EXISTS(SELECT 1 FROM ops_activity_events "
            "WHERE action_key='POST /api/issues' AND summary IS NOT NULL)"
        ):
            await asyncio.sleep(0.03)
    summary = await db_pool.fetchval(
        "SELECT summary FROM ops_activity_events WHERE action_key='POST /api/issues'"
    )
    assert title in summary
    assert secret not in summary
    assert "ส่งเรื่อง" in summary
