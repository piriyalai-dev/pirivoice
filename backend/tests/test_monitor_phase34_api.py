"""🧪 Phase 3–4 API — APM percentiles / diagnostics / DB / backup report / probes / traffic"""
import json
import random
from datetime import datetime, timedelta, timezone

import pytest

from core.config import settings
from services import auth_service


async def _token(db_pool, role: str = "admin") -> str:
    username = f"mon34_{role}_{random.randint(10000, 99999)}"
    uid = await auth_service.register_user(
        db_pool, username, "1234", f"ผู้ใช้ {username}",
        f"M{random.randint(100000, 999999)}", "", 1, role,
    )
    return auth_service.create_access_token(uid)


def _h(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _buckets() -> list[int]:
    return [0] * 11


@pytest.mark.asyncio
async def test_apm_percentiles_errors_and_endpoints(client, db_pool):
    token = await _token(db_pool)
    now = datetime.now(timezone.utc)
    bucket = now - timedelta(minutes=2)
    fast = _buckets(); fast[3] = 10    # 100ms
    slow = _buckets(); slow[8] = 2     # 5000ms
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_apm_minute (bucket, replica, path, status_class, count, slow_count,"
            " total_ms, max_ms, latency_buckets) VALUES ($1,'r1','/api/items','2xx',10,0,500,100,$2)",
            bucket, fast,
        )
        await conn.execute(
            "INSERT INTO monitor_apm_minute (bucket, replica, path, status_class, count, slow_count,"
            " total_ms, max_ms, latency_buckets) VALUES ($1,'r1','/api/items','5xx',2,2,600,5000,$2)",
            bucket, slow,
        )
    res = client.get("/api/monitor/apm?window=15m", headers=_h(token))
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["requests"] == 12
    assert body["errors_5xx"] == 2
    assert body["p50_ms"] == 100
    assert body["p95_ms"] == 5000
    assert body["endpoints"][0]["path"] == "/api/items"
    assert body["endpoints"][0]["count"] == 12
    assert len(body["timestamps"]) >= 1


@pytest.mark.asyncio
async def test_slow_requests_and_diagnostics(client, db_pool):
    token = await _token(db_pool)
    now = datetime.now(timezone.utc)
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_slow_requests (ts, method, path, status, total_ms, db_ms, app_ms, query_count)"
            " VALUES ($1,'POST','/api/reports/export',200,1840,1660,180,42)",
            now,
        )
        await conn.execute(
            "INSERT INTO monitor_host_samples (ts, cpu_pct, mem_total, mem_used, disks) "
            "VALUES ($1, 10, 1000, 500, $2::jsonb)",
            now,
            json.dumps([{"mount": "/", "used_pct": 92.0, "free_bytes": 1000, "total_bytes": 10000}]),
        )
        await conn.execute(
            "INSERT INTO monitor_docker_df_samples (ts, build_cache_bytes, build_cache_reclaimable) "
            "VALUES ($1, 5000, 4000)",
            now,
        )

    slow = client.get("/api/monitor/apm/slow?window=15m", headers=_h(token))
    assert slow.status_code == 200
    item = slow.json()["items"][0]
    assert item["path"] == "/api/reports/export"
    assert item["db_ms"] == 1660
    assert item["query_count"] == 42

    diag = client.get("/api/monitor/diagnostics", headers=_h(token))
    assert diag.status_code == 200, diag.text
    codes = {i["code"] for i in diag.json()["items"]}
    assert "disk_full" in codes


@pytest.mark.asyncio
async def test_db_summary(client, db_pool):
    token = await _token(db_pool)
    res = client.get("/api/monitor/db?window=15m", headers=_h(token))
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["connections"]["max_connections"] > 0
    assert body["connections"]["total"] >= 1
    assert isinstance(body["tables"], list)


@pytest.mark.asyncio
async def test_backup_report_requires_api_key_and_stores(client, db_pool):
    no_key = client.post("/api/monitor/backup-report", json={"job": "db", "status": "success"})
    assert no_key.status_code == 401

    res = client.post(
        "/api/monitor/backup-report",
        headers={"X-API-Key": settings.API_KEY},
        json={"job": "db", "status": "success", "size_bytes": 1234, "duration_s": 12.5},
    )
    assert res.status_code == 200, res.text
    assert res.json()["job"] == "db"

    token = await _token(db_pool)
    listing = client.get("/api/monitor/backups?days=30", headers=_h(token))
    assert listing.status_code == 200
    assert listing.json()["items"][0]["size_bytes"] == 1234
    async with db_pool.acquire() as conn:
        assert await conn.fetchval("SELECT count(*) FROM monitor_backup_reports") == 1


@pytest.mark.asyncio
async def test_probes_and_traffic(client, db_pool):
    token = await _token(db_pool)
    now = datetime.now(timezone.utc)
    async with db_pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO monitor_probe_samples (ts, target, ok, status, latency_ms, ssl_days_left)"
            " VALUES ($1, 'web', TRUE, 200, 120.5, 47)",
            now,
        )
        for minutes, ip, total, s401, s403, s404 in (
            (5, "1.2.3.4", 5, 2, 1, 2),
            (30, "5.6.7.8", 3, 0, 0, 3),
        ):
            await conn.execute(
                "INSERT INTO monitor_traffic_ip (bucket, replica, ip, total, s401, s403, s404)"
                " VALUES ($1,'r1',$2,$3,$4,$5,$6)",
                now - timedelta(minutes=minutes), ip, total, s401, s403, s404,
            )

    probes = client.get("/api/monitor/probes", headers=_h(token))
    assert probes.status_code == 200
    target = probes.json()["items"][0]
    assert target["target"] == "web" and target["ssl_days_left"] == 47

    traffic = client.get("/api/monitor/traffic?window=24h", headers=_h(token))
    assert traffic.status_code == 200
    body = traffic.json()
    assert sum(h["total"] for h in body["hourly"]) == 8
    assert body["top_ips"][0]["ip"] == "1.2.3.4"  # เฉพาะ 15 นาทีล่าสุด
