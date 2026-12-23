import asyncio
import json
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from pydantic import ValidationError

from core.config import settings
from core.logger import AuditLogger
from main import app
from models.live_log_schemas import Code, LiveEvent
from routers import live_logs_router
from services import auth_service, issue_service
from services.live_log_service import LiveLogTransport, format_cursor, read_projection


def test_contract_is_versioned_and_allowlisted():
    now = datetime.now(timezone(timedelta(hours=7)))
    event = LiveEvent(event_id=uuid4(), occurred_at=now, ingested_at=now,
                      code=Code.PIXEL_RENDERED, environment="staging", outcome="reported")
    wire = event.public_data()
    assert wire["occurred_at"].endswith("Z")
    assert wire["request_id"] is None and wire["version"] == 1
    assert "เบราว์เซอร์" in wire["message"]
    assert not event.visible_to("pirivoice", "staging", frozenset({"activity"}))
    values = event.model_dump()
    for unsafe in ({"message": "\n\nevent: log"}, {"code": "unknown"},
                   {"job_id": "push:3"}, {"outcome": "success"},
                   {"occurred_at": now.replace(tzinfo=None)}):
        with pytest.raises(ValidationError):
            LiveEvent.model_validate(values | unsafe)
    served = LiveEvent.model_validate(values | {"code": Code.PIXEL_SERVED, "outcome": "success"})
    attendance = LiveEvent.model_validate(values | {"code": Code.PIXEL_ATTENDANCE, "outcome": "success"})
    assert len({event.public_data()["message"], served.public_data()["message"],
                attendance.public_data()["message"]}) == 3


async def register(pool, label, room):
    login = uuid4().hex[:9]
    return await auth_service.register_user(pool, login, "1234", f"{label} ทดสอบ",
                                            login, room, 1, label)


async def read_sse(token, *, cursor=None, on_first=None, chunks=1, stalled=False, api_key=None):
    calls = []
    initial = True
    disconnect = asyncio.Event()

    async def receive():
        nonlocal initial
        if initial:
            initial = False
            return {"type": "http.request", "body": b"", "more_body": False}
        await disconnect.wait()
        return {"type": "http.disconnect"}

    async def send(message):
        calls.append(message)
        if message["type"] == "http.response.start" and message["status"] != 200:
            return
        blocks = [call for call in calls if call.get("body")]
        if message["type"] == "http.response.body" and message.get("body"):
            if stalled:
                await asyncio.Future()
            if on_first and len(blocks) == 1:
                await on_first()
            if len(blocks) >= chunks:
                disconnect.set()

    headers = [(b"host", b"testserver")]
    if token:
        headers.append((b"authorization", f"Bearer {token}".encode()))
    if cursor:
        headers.append((b"last-event-id", cursor.encode()))
    if api_key:
        headers.append((b"x-api-key", api_key.encode()))
    await asyncio.wait_for(app(
        {"type": "http", "asgi": {"version": "3.0", "spec_version": "2.3"},
         "method": "GET", "path": "/api/ops/logs/stream", "query_string": b"",
         "headers": headers, "scheme": "http", "client": ("127.0.0.1", 1234)},
        receive, send,
    ), 3)
    return calls[0]["status"], b"".join(call.get("body", b"") for call in calls).decode()


def events_in(body):
    return [json.loads(line.removeprefix("data: ")) for frame in body.split("\n\n")
            if "event: log\n" in frame for line in frame.splitlines() if line.startswith("data: ")]


@pytest.mark.asyncio
async def test_real_issue_commit_replay_privacy_and_revocation(db_pool, test_db_url, monkeypatch):
    monkeypatch.setattr(settings, "LIVE_LOGS_ENABLED", True)
    monkeypatch.setattr(settings, "LIVE_LOGS_ENVIRONMENT", "development")
    monkeypatch.setattr(live_logs_router, "POLL_SECONDS", 0.02)
    room = f"ม.4/{uuid4().int % 90 + 1}"
    room_id = await db_pool.fetchval(
        "INSERT INTO rooms (room_code, room_name, level) VALUES($1,$2,'ม.4') RETURNING id", room, room)
    admin = await register(db_pool, "admin", room)
    student = await register(db_pool, "student", room)
    token = auth_service.create_access_token(admin)
    student_token = auth_service.create_access_token(student)
    transport = LiveLogTransport(test_db_url, "development")
    replica = LiveLogTransport(test_db_url, "development")
    await transport.start()
    await replica.start()
    monkeypatch.setattr(app.state, "live_log_transport", transport, raising=False)
    monkeypatch.setattr(app.state, "db_pool", db_pool, raising=False)
    raw_title = "ข้อมูลส่วนตัวสมมติ " + uuid4().hex
    try:
        async def create_issue(title):
            return await issue_service.create_issue(
                db_pool, user_id=student, main_category="suggestion", category="academic",
                title=title, description="ข้อมูลห้ามส่งเข้า feed", is_anonymous=False, room_id=room_id)
        original_log = AuditLogger.log

        async def fail_after_insert(self, *args, **kwargs):
            await original_log(self, *args, **kwargs)
            if kwargs.get("action") == "CREATE_ISSUE":
                raise RuntimeError("rollback test")

        with monkeypatch.context() as tx:
            tx.setattr(AuditLogger, "log", fail_after_insert)
            with pytest.raises(RuntimeError, match="rollback test"):
                await create_issue("rollback")
        assert await db_pool.fetchval("SELECT count(*) FROM issues WHERE title='rollback'") == 0

        await create_issue(raw_title)
        audit_ids = await db_pool.fetch("SELECT id FROM audit_logs WHERE action='CREATE_ISSUE' AND user_id=$1", student)
        assert len(audit_ids) == 1
        assert (await read_sse(None))[0] == 401
        assert (await read_sse(student_token))[0] == 403
        assert (await read_sse(None, api_key=settings.API_KEY))[0] == 403

        first, second = await asyncio.gather(read_sse(token), read_sse(token))
        assert first[0] == second[0] == 200
        for _, body in (first, second):
            assert raw_title not in body and "ข้อมูลห้ามส่ง" not in body
            assert len(events_in(body)) == 1
            assert events_in(body)[0]["event_id"] == str(audit_ids[0]["id"])
            assert "event: heartbeat" in body
        assert not transport.watchers

        cursor = next(line[4:] for line in first[1].splitlines() if line.startswith("id: "))
        app.state.live_log_transport = replica
        replay = await read_sse(token, cursor=cursor)
        assert events_in(replay[1])[0]["event_id"] == str(audit_ids[0]["id"])
        expired = format_cursor(datetime.now(timezone.utc) - timedelta(hours=1), "development",
                                frozenset({"activity", "technical"}))
        assert "event: gap" in (await read_sse(token, cursor=expired))[1]

        # The same event ID is emitted once per connection across overlapping polls.
        repeated = await read_sse(token, chunks=2)
        assert len(events_in(repeated[1])) == 1

        async def revoke():
            await db_pool.execute("UPDATE students SET status='inactive', is_admin=false WHERE user_id=$1", admin)

        denied = await read_sse(token, on_first=revoke, chunks=2)
        assert "event: denied" in denied[1]
        assert not replica.watchers
        assert (await read_sse(token))[0] == 403

        monkeypatch.setattr(settings, "LIVE_LOGS_ENABLED", False)
        assert (await read_sse(student_token))[0] == 404
        assert await create_issue("export-disabled")
        assert await db_pool.fetchval("SELECT count(*) FROM audit_logs WHERE action='CREATE_ISSUE' AND user_id=$1", student) == 2
    finally:
        await transport.pool.close()
        await replica.pool.close()
        await transport.pixel_client.aclose()
        await replica.pixel_client.aclose()


@pytest.mark.asyncio
async def test_bounded_push_samples_and_projection_backpressure(db_pool, monkeypatch):
    from services.live_log_service import record_push_acceptance

    monkeypatch.setattr(settings, "LIVE_LOGS_ENABLED", True)
    monkeypatch.setattr(settings, "LIVE_LOGS_ENVIRONMENT", "development")
    await record_push_acceptance(db_pool, 123)
    rows = await db_pool.fetch("SELECT code, job_id FROM live_log_samples")
    assert [(row["code"], row["job_id"]) for row in rows] == [(Code.PUSH_ACCEPTED.value, 123)]
    await db_pool.execute("""
        INSERT INTO audit_logs (action, trace_id, old_values)
        SELECT 'CREATE_ISSUE', '-', '{"secret":"synthetic"}' FROM generate_series(1, 150)
    """)
    async with db_pool.acquire() as conn:
        now = await conn.fetchval("SELECT clock_timestamp()")
        events, sources, dropped = await read_projection(
            conn, now - timedelta(seconds=10), now, "development", frozenset({"activity", "technical"}))
        assert len(events) == 100 and dropped >= 1
        assert sources["audit"] == sources["push"] == "ready"
        assert all(event.request_id is None and "secret" not in str(event.public_data()) for event in events)
        restricted, _, _ = await read_projection(
            conn, now - timedelta(seconds=10), now, "development", frozenset({"technical"}))
        assert [event.job_id for event in restricted] == ["push:123"]


@pytest.mark.asyncio
async def test_platform_source_can_fail_without_silencing_other_sources(db_pool):
    import asyncpg

    from services.live_log_platform import read_platform

    await db_pool.execute("""
        INSERT INTO monitor_events (kind, severity, entity, title)
        VALUES ('oom_kill', 'critical', 'synthetic-private-instance', 'raw synthetic title')
    """)
    now = await db_pool.fetchval("SELECT clock_timestamp()")

    class MissingBackup:
        async def fetch(self, sql, *args, **kwargs):
            if "monitor_backup_reports" in sql:
                raise asyncpg.UndefinedTableError("synthetic outage")
            return await db_pool.fetch(sql, *args, **kwargs)

    events, sources = await read_platform(
        MissingBackup(), now - timedelta(seconds=5), now, "development", 100)
    assert sources == {"backup": "unavailable", "docker": "ready"}
    assert [event.code for event in events] == [Code.DOCKER_OOM]
    assert "synthetic" not in str(events[0].public_data())


@pytest.mark.asyncio
async def test_slow_send_times_out_and_releases_stream(monkeypatch):
    monkeypatch.setattr(live_logs_router, "SEND_TIMEOUT", 0.01)
    released = []
    closed = []

    async def stream():
        try:
            yield "event: heartbeat\ndata: {}\n\n"
        finally:
            closed.append(True)

    async def send(message):
        if message["type"] == "http.response.body":
            await asyncio.Future()

    async def receive():
        await asyncio.Future()

    response = live_logs_router.LiveResponse(stream(), lambda: released.append(True))
    with pytest.raises((TimeoutError, ExceptionGroup)):
        await response({"type": "http", "asgi": {"spec_version": "2.3"}}, receive, send)
    assert closed == released == [True]


@pytest.mark.asyncio
async def test_activity_and_pixel_arrive_in_existing_stream(db_pool, test_db_url, monkeypatch):
    import httpx
    from main import app

    monkeypatch.setattr(settings, "LIVE_LOGS_ENABLED", True)
    monkeypatch.setattr(settings, "LIVE_LOGS_ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "OPS_ACTIVITY_CAPTURE_ENABLED", True)
    monkeypatch.setattr(live_logs_router, "POLL_SECONDS", 0.02)
    room = "ม.4/1"
    await db_pool.execute("INSERT INTO rooms (room_code,room_name,level) VALUES($1,$2,'ม.4')", room, room)
    viewer = await register(db_pool, "admin", room)
    token = auth_service.create_access_token(viewer)
    monkeypatch.setattr(settings, "LIVE_LOGS_PIXEL_LINKED_AUDIT_VIEWERS", True)
    monkeypatch.setattr(settings, "LIVE_LOGS_PIXEL_ORIGIN", "http://localhost")
    monkeypatch.setattr(settings, "LIVE_LOGS_PIXEL_DELEGATION_SECRET", "synthetic-test-delegation")
    now = datetime.now(timezone.utc)
    pixel_event = uuid4()
    requested = False

    def pixel(request):
        nonlocal requested
        assert request.url.path == "/api/v1/internal/ops/logs"
        assert request.url.params["activity"] == "true"
        assert request.headers["Authorization"].startswith("Bearer ")
        requested = True
        return httpx.Response(200, json={
            "items": [{
                "event_id": str(pixel_event), "occurred_at": now.isoformat(),
                "ingested_at": now.isoformat(), "environment": "development",
                "code": "pixel.activity.api", "activity_text": "คนทดสอบ บันทึกผลเช็กชื่อตามห้อง",
            }],
            "checkpoint": now.isoformat(), "gap": False,
        })

    transport = LiveLogTransport(test_db_url, "development")
    await transport.pixel_client.aclose()
    transport.pixel_client = httpx.AsyncClient(transport=httpx.MockTransport(pixel))
    await transport.start()
    monkeypatch.setattr(app.state, "live_log_transport", transport, raising=False)
    local_event = uuid4()
    try:
        async def open_page():
            await db_pool.execute(
                "INSERT INTO ops_activity_events(event_id,occurred_at,actor_id,kind,action_key) "
                "VALUES ($1,clock_timestamp(),$2,'page','home')", local_event, viewer,
            )

        status, body = await read_sse(token, on_first=open_page, chunks=3)
        assert status == 200 and requested
        items = events_in(body)
        assert [x["message"] for x in items if x["event_id"] == str(local_event)] == ["admin ทดสอบ เปิดหน้าแรก"]
        assert [x["message"] for x in items if x["event_id"] == str(pixel_event)] == [
            "คนทดสอบ บันทึกผลเช็กชื่อตามห้อง",
        ]
    finally:
        await transport.pool.close()
        await transport.pixel_client.aclose()
