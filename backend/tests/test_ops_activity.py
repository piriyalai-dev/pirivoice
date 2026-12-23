import asyncio
from uuid import uuid4

import pytest

from core.config import settings
from services import auth_service
from services.ops_activity import PRUNE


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
