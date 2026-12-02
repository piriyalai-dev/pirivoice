"""🧪 ด่าน admin ของ /api/monitor/* — student 403 · admin 200 · ไม่มี token 401

Endpoint ที่ต้องคุยกับ collector จริง (inspect/logs) จะได้ 503 เมื่อยังไม่ตั้ง collector
ในเทสต์ — นั่นคือพฤติกรรมที่ต้องการ (fail closed) ไม่ใช่ 500
"""
import random

import pytest

from services import auth_service

ENDPOINTS = [
    ("/api/monitor/health", "ok"),
    ("/api/monitor/snapshot", "ok"),
    ("/api/monitor/host/series?window=15m", "ok"),
    ("/api/monitor/host/info", "ok"),
    ("/api/monitor/containers", "ok"),
    ("/api/monitor/docker/storage", "ok"),
    ("/api/monitor/events?window=24h", "ok"),
    ("/api/monitor/containers/abcdef123456/inspect", "no_collector"),
    ("/api/monitor/containers/abcdef123456/logs", "no_collector"),
    # Phase 3–4
    ("/api/monitor/apm?window=15m", "ok"),
    ("/api/monitor/apm/slow?window=15m", "ok"),
    ("/api/monitor/db?window=15m", "ok"),
    ("/api/monitor/diagnostics", "ok"),
    ("/api/monitor/backups?days=30", "ok"),
    ("/api/monitor/probes", "ok"),
    ("/api/monitor/traffic?window=24h", "ok"),
]


async def _make_user(db_pool, role: str) -> str:
    username = f"monadm_{role}_{random.randint(10000, 99999)}"
    uid = await auth_service.register_user(
        db_pool, username, "1234", f"ผู้ใช้ {username}",
        f"M{random.randint(100000, 999999)}", "", 1, role,
    )
    return auth_service.create_access_token(uid)


def _h(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_no_token_returns_401(client, db_pool):
    for path, _ in ENDPOINTS:
        res = client.get(path)
        assert res.status_code == 401, f"{path} -> {res.status_code}"


@pytest.mark.asyncio
async def test_student_is_forbidden(client, db_pool):
    token = await _make_user(db_pool, "student")
    for path, _ in ENDPOINTS:
        res = client.get(path, headers=_h(token))
        assert res.status_code == 403, f"{path} -> {res.status_code} {res.text}"


@pytest.mark.asyncio
async def test_admin_is_allowed(client, db_pool):
    token = await _make_user(db_pool, "admin")
    for path, kind in ENDPOINTS:
        res = client.get(path, headers=_h(token))
        expected = 503 if kind == "no_collector" else 200
        assert res.status_code == expected, f"{path} -> {res.status_code} {res.text}"


@pytest.mark.asyncio
async def test_system_api_key_is_not_enough(client, db_pool):
    res = client.get("/api/monitor/health", headers={"X-API-Key": "definitely-not-the-key"})
    assert res.status_code == 401
