"""🧪 /api/monitor/* — collector สด / fallback จาก DB / series / logs / inspect

ใช้ `httpx.MockTransport` แทน collector จริง (override dependency `get_monitor_client`)
"""
import json
import random
from datetime import datetime, timedelta, timezone

import httpx
import pytest
import pytest_asyncio

from core.monitor_client import get_monitor_client
from main import app
from services import auth_service

SNAPSHOT = {
    "updated_at": "2026-12-01T10:00:00+00:00",
    "host": {
        "cpu_pct": 12.5,
        "mem_total": 1000,
        "mem_used": 500,
        "tcp": {"close_wait": 0},
        "disks": [],
    },
    "containers": [
        {"id": "abc123456789", "full_id": "abc" * 21 + "abc", "name": "web", "state": "running"},
    ],
    "df": None,
    "host_info": {"hostname": "vmi3511202"},
    "probe": None,
}


async def _make_user(db_pool, role: str = "admin") -> tuple[int, str]:
    username = f"mon_{role}_{random.randint(10000, 99999)}"
    uid = await auth_service.register_user(
        db_pool, username, "1234", f"ผู้ใช้ {username}",
        f"M{random.randint(100000, 999999)}", "", 1, role,
    )
    return uid, auth_service.create_access_token(uid)


def _headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def collector():
    """ติดตั้ง MockTransport แทน get_monitor_client (คืน None ได้ถ้า handler=None)"""

    def _install(handler):
        async def _dep():
            if handler is None:
                yield None
                return
            async with httpx.AsyncClient(
                base_url="http://collector", transport=httpx.MockTransport(handler)
            ) as c:
                yield c

        app.dependency_overrides[get_monitor_client] = _dep

    yield _install
    app.dependency_overrides.pop(get_monitor_client, None)


async def _seed_host(db_pool, ts, cpu=33.3, mem_used=500, used_pct=55.0, per_core=None):
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_host_samples "
            "(ts, cpu_pct, cpu_user, mem_total, mem_used, mem_cache, disks, per_core) "
            "VALUES ($1, $2, 10, 1000, $3, 100, $4::jsonb, $5::jsonb)",
            ts, cpu, mem_used,
            json.dumps([{"mount": "/", "used_pct": used_pct, "free_bytes": 1000}]),
            json.dumps(per_core) if per_core is not None else None,
        )


@pytest.mark.asyncio
async def test_health_uses_live_snapshot_and_probe_p95(client, db_pool, collector):
    _, token = await _make_user(db_pool)
    async with db_pool.acquire() as conn:
        for lat in (100, 200, 300):
            await conn.execute(
                "INSERT INTO monitor_probe_samples (ts, target, ok, latency_ms) "
                "VALUES (now(), 'backend_health', TRUE, $1)",
                lat,
            )
    collector(lambda req: httpx.Response(200, json=SNAPSHOT))
    res = client.get("/api/monitor/health", headers=_headers(token))
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "ok"
    assert body["cpu_pct"] == 12.5
    assert body["mem_pct"] == 50.0
    assert body["api_p95_ms"] > 250
    assert body["containers_running"] == 1
    assert body["stale"] is False


@pytest.mark.asyncio
async def test_health_unknown_when_no_data(client, db_pool, collector):
    _, token = await _make_user(db_pool)
    collector(None)  # ไม่มี collector
    res = client.get("/api/monitor/health", headers=_headers(token))
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "unknown"
    assert body["data_available"] is False
    assert body["stale"] is True


@pytest.mark.asyncio
async def test_snapshot_falls_back_to_db_when_collector_down(client, db_pool, collector):
    _, token = await _make_user(db_pool)
    now = datetime.now(timezone.utc)

    def _down(req):
        raise httpx.ConnectError("collector down")

    collector(_down)
    await _seed_host(db_pool, now, cpu=33.3)
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_container_samples "
            "(ts, container_id, name, state, exit_code, oom_killed, restart_count) "
            "VALUES ($1, $2, 'worker', 'exited', 137, TRUE, 3)",
            now, "c" * 64,
        )
        await conn.execute(
            "INSERT INTO monitor_docker_df_samples (ts, images_bytes, build_cache_bytes) "
            "VALUES ($1, 1000, 2000)",
            now,
        )

    res = client.get("/api/monitor/snapshot", headers=_headers(token))
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["stale"] is True
    assert body["host"]["cpu_pct"] == pytest.approx(33.3, abs=0.01)
    assert body["containers"][0]["name"] == "worker"
    assert body["containers"][0]["exit_code"] == 137
    assert body["containers"][0]["oom_killed"] is True
    assert body["df"]["images"]["bytes"] == 1000


@pytest.mark.asyncio
async def test_host_series_raw_and_rollup(client, db_pool):
    _, token = await _make_user(db_pool)
    now = datetime.now(timezone.utc)
    await _seed_host(db_pool, now - timedelta(minutes=5), cpu=10.0,
                     per_core=[{"core": 0, "pct": 10.0}, {"core": 1, "pct": 30.0}])
    await _seed_host(db_pool, now - timedelta(minutes=4), cpu=20.0, per_core=[])
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_host_rollups (resolution_min, bucket, cpu_pct, disk_max_used_pct, sample_count) "
            "VALUES (1, $1, 44.0, 66.0, 6)",
            now - timedelta(hours=2),
        )

    res = client.get(
        "/api/monitor/host/series?window=15m&per_core=true", headers=_headers(token)
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body["timestamps"]) == 2
    assert body["cpu"] == [10.0, 20.0]
    assert body["disk_max_used_pct"] == [55.0, 55.0]
    assert body["per_core"]["0"] == [10.0]
    assert body["per_core"]["1"] == [30.0]

    res24 = client.get("/api/monitor/host/series?window=24h", headers=_headers(token))
    body24 = res24.json()
    assert len(body24["timestamps"]) == 1
    assert body24["cpu"] == [44.0]
    assert body24["disk_max_used_pct"] == [66.0]
    assert body24["per_core"] is None


@pytest.mark.asyncio
async def test_containers_fallback_keeps_exit_code(client, db_pool, collector):
    _, token = await _make_user(db_pool)
    now = datetime.now(timezone.utc)
    collector(None)
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_container_samples "
            "(ts, container_id, name, stack, state, exit_code, oom_killed, restart_count) "
            "VALUES ($1, $2, 'api', 'pirivoice_production_app', 'exited', 137, TRUE, 2)",
            now, "d" * 64,
        )
        await conn.execute(
            "INSERT INTO monitor_events (ts, kind, entity, title) "
            "VALUES ($1, 'restart', 'api', 'restart')",
            now - timedelta(hours=1),
        )

    res = client.get("/api/monitor/containers", headers=_headers(token))
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["stale"] is True
    assert body["total"] == 1
    item = body["items"][0]
    assert item["exit_code"] == 137
    assert item["oom_killed"] is True
    assert item["restarts_24h"] == 1


@pytest.mark.asyncio
async def test_logs_and_inspect_via_collector(client, db_pool, collector):
    _, token = await _make_user(db_pool)

    def handler(req):
        if req.url.path.endswith("/logs"):
            return httpx.Response(200, json={
                "container": "web",
                "lines": [{"ts": None, "stream": "stdout", "text": "hello"}],
                "truncated": False,
            })
        if req.url.path.endswith("/inspect"):
            return httpx.Response(200, json={
                "id": "abc123456789",
                "name": "web",
                "state": {},
                "labels": {},
                "env_keys": ["DB_PASSWORD"],
                "mounts": [],
                "networks": {},
            })
        return httpx.Response(404)

    collector(handler)

    res = client.get("/api/monitor/containers/abc123456789/logs", headers=_headers(token))
    assert res.status_code == 200, res.text
    assert res.json()["lines"][0]["text"] == "hello"

    res2 = client.get("/api/monitor/containers/abc123456789/inspect", headers=_headers(token))
    assert res2.status_code == 200, res2.text
    body = res2.json()
    assert body["env_keys"] == ["DB_PASSWORD"]
    # ต้องไม่มีค่า env หลุดออกมา (มีแต่ชื่อ key)
    assert "secret-value" not in res2.text


@pytest.mark.asyncio
async def test_storage_and_events(client, db_pool, collector):
    _, token = await _make_user(db_pool)

    def handler(req):
        if req.url.path == "/df":
            return httpx.Response(200, json={"df": {
                "images": {"bytes": 10, "reclaimable": 5, "count": 1},
                "containers": {"bytes": 1, "reclaimable": 0, "count": 1},
                "volumes": {"bytes": 2, "reclaimable": 0, "count": 1},
                "build_cache": {"bytes": 3, "reclaimable": 3, "count": 1},
            }})
        return httpx.Response(404)

    collector(handler)
    res = client.get("/api/monitor/docker/storage", headers=_headers(token))
    assert res.status_code == 200
    assert res.json()["df"]["build_cache"]["reclaimable"] == 3

    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_events (ts, kind, severity, entity, title) "
            "VALUES (now(), 'oom_kill', 'critical', 'api', 'OOM')"
        )
    ev = client.get("/api/monitor/events?window=24h", headers=_headers(token))
    assert ev.status_code == 200
    assert ev.json()["items"][0]["kind"] == "oom_kill"


@pytest.mark.asyncio
async def test_health_unhealthy_running_is_warn_not_critical(client, db_pool, collector):
    """container ที่รันอยู่แต่ unhealthy = เตือน · exited ที่พก health เก่าต้องไม่ถูกนับ"""
    _, token = await _make_user(db_pool)
    snap = {
        "updated_at": "2026-12-01T10:00:00+00:00",
        "host": {"cpu_pct": 5.0, "mem_total": 100, "mem_used": 10, "disks": [], "tcp": {"close_wait": 0}},
        "containers": [
            {"id": "a" * 12, "full_id": "a" * 64, "name": "legacy", "state": "running", "health": "unhealthy"},
            {"id": "b" * 12, "full_id": "b" * 64, "name": "old", "state": "exited",
             "health": "unhealthy", "exit_code": 137, "oom_killed": True},
        ],
        "df": None,
        "host_info": {},
        "probe": None,
    }
    collector(lambda req: httpx.Response(200, json=snap))
    res = client.get("/api/monitor/health", headers=_headers(token))
    body = res.json()
    assert body["status"] == "warn"
    assert any("สุขภาพไม่ดี" in i for i in body["issues"])
    assert not any("old" in i for i in body["issues"])


@pytest.mark.asyncio
async def test_monitor_container_samples_has_ts_index_and_bounded_fallback(client, db_pool, collector):
    """ต้องมี index บน ts DESC และ fallback ต้องกรองช่วงเวลาล่าสุดไม่สแกนข้อมูลค้างเก่า"""
    _, token = await _make_user(db_pool)
    now = datetime.now(timezone.utc)
    collector(None)
    async with db_pool.acquire() as conn:
        idx_exists = await conn.fetchval(
            "SELECT EXISTS (SELECT 1 FROM pg_indexes "
            "WHERE tablename = 'monitor_container_samples' "
            "AND indexname = 'idx_monitor_container_samples_ts')"
        )
        assert idx_exists is True

        # ancient orphan (> 10 นาทีก่อน max_ts) ต้องถูกตัดออก ไม่ถูก scan ทั้งตาราง
        await conn.execute(
            "INSERT INTO monitor_container_samples (ts, container_id, name, state) "
            "VALUES ($1, $2, 'ancient-exited', 'exited')",
            now - timedelta(hours=3), "e" * 64,
        )
        await conn.execute(
            "INSERT INTO monitor_container_samples (ts, container_id, name, state) "
            "VALUES ($1, $2, 'current-running', 'running')",
            now, "f" * 64,
        )

    res = client.get("/api/monitor/containers", headers=_headers(token))
    assert res.status_code == 200, res.text
    names = [c["name"] for c in res.json()["items"]]
    assert names == ["current-running"]

    health = client.get("/api/monitor/health", headers=_headers(token))
    assert health.status_code == 200
    assert health.json()["containers_running"] == 1
    assert health.json()["containers_exited"] == 0


@pytest.mark.asyncio
async def test_health_skips_db_container_query_when_live(client, db_pool, collector, monkeypatch):
    """เมื่อได้ live snapshot แล้ว get_health ต้องไม่ยิง query นับ container จาก DB ซ้ำ"""
    from services import monitor_service

    _, token = await _make_user(db_pool)
    collector(lambda req: httpx.Response(200, json=SNAPSHOT))

    called = False

    async def _boom(_conn):
        nonlocal called
        called = True
        return []

    monkeypatch.setattr(monitor_service, "_container_state_counts", _boom)
    res = client.get("/api/monitor/health", headers=_headers(token))
    assert res.status_code == 200, res.text
    assert called is False
    assert res.json()["containers_running"] == 1
