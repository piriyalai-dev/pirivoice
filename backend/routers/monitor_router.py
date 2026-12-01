"""🖥️ /api/monitor/* — หน้าสถานะเซิร์ฟเวอร์ (admin-only)

ทุก endpoint ผ่านด่าน `assert_admin` (is_admin + scope super/all)
ข้อมูลสดมาจาก collector (service `monitor`); ประวัติมาจาก PostgreSQL
⚠️ ไม่เรียก audit_service.log_read บน endpoint ที่ poll ทุก 5 วิ (กัน audit flood)
   — บันทึกเฉพาะการดู log/inspect ซึ่งเป็นข้อมูลอ่อนไหว
"""
from typing import Optional

import asyncpg
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from core.dependencies import get_current_user, get_db_pool
from core.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
    ValidationError,
)
from core.monitor_client import get_monitor_client
from core.rbac import assert_admin
from models.monitor_schemas import (
    MonitorContainersOut,
    MonitorEventsOut,
    MonitorHealthOut,
    MonitorHostInfoOut,
    MonitorHostSeriesOut,
    MonitorInspectOut,
    MonitorLogsOut,
    MonitorSnapshotOut,
    MonitorStorageOut,
)
from services import audit_service, monitor_service

router = APIRouter(prefix="/monitor", tags=["Server Monitor"])


def _ensure_user(user_ctx: dict) -> int:
    uid = user_ctx.get("user_id")
    if not uid:
        raise HTTPException(status_code=401, detail="ต้องเข้าสู่ระบบ")
    return uid


def _err(e: Exception) -> HTTPException:
    if isinstance(e, NotFoundError):
        return HTTPException(status_code=404, detail=str(e))
    if isinstance(e, ForbiddenError):
        return HTTPException(status_code=403, detail=str(e))
    if isinstance(e, ValidationError):
        return HTTPException(status_code=400, detail=str(e))
    if isinstance(e, ConflictError):
        return HTTPException(status_code=409, detail=str(e))
    if isinstance(e, ServiceUnavailableError):
        return HTTPException(status_code=503, detail=str(e))
    return HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาด: {e}")


async def _gate(pool: asyncpg.Pool, user_ctx: dict) -> int:
    uid = _ensure_user(user_ctx)
    try:
        await assert_admin(pool, uid)
    except ForbiddenError as e:
        raise _err(e)
    return uid


@router.get("/health", response_model=MonitorHealthOut)
async def get_health(
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
    client: Optional[httpx.AsyncClient] = Depends(get_monitor_client),
):
    await _gate(pool, user_ctx)
    data = await monitor_service.get_health(pool, client)
    return MonitorHealthOut(**data)


@router.get("/snapshot", response_model=MonitorSnapshotOut)
async def get_snapshot(
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
    client: Optional[httpx.AsyncClient] = Depends(get_monitor_client),
):
    await _gate(pool, user_ctx)
    data = await monitor_service.get_snapshot(pool, client)
    return MonitorSnapshotOut(**data)


@router.get("/host/series", response_model=MonitorHostSeriesOut)
async def get_host_series(
    window: str = Query("15m", pattern="^(15m|1h|24h|7d|30d)$"),
    per_core: bool = Query(False),
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    await _gate(pool, user_ctx)
    data = await monitor_service.get_host_series(pool, window, per_core=per_core)
    return MonitorHostSeriesOut(**data)


@router.get("/host/info", response_model=MonitorHostInfoOut)
async def get_host_info(
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
    client: Optional[httpx.AsyncClient] = Depends(get_monitor_client),
):
    await _gate(pool, user_ctx)
    data = await monitor_service.get_host_info(pool, client)
    return MonitorHostInfoOut(**data)


@router.get("/containers", response_model=MonitorContainersOut)
async def get_containers(
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
    client: Optional[httpx.AsyncClient] = Depends(get_monitor_client),
):
    await _gate(pool, user_ctx)
    data = await monitor_service.get_containers(pool, client)
    return MonitorContainersOut(**data)


@router.get("/containers/{cid}/inspect", response_model=MonitorInspectOut)
async def get_container_inspect(
    cid: str,
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
    client: Optional[httpx.AsyncClient] = Depends(get_monitor_client),
):
    uid = await _gate(pool, user_ctx)
    try:
        data = await monitor_service.get_container_inspect(client, cid)
    except Exception as e:  # noqa: BLE001
        raise _err(e)
    await audit_service.log_read(
        pool, uid, "VIEW_CONTAINER_INSPECT", "monitor_container",
        endpoint=f"GET /api/monitor/containers/{cid}/inspect",
    )
    return MonitorInspectOut(**data)


@router.get("/containers/{cid}/logs", response_model=MonitorLogsOut)
async def get_container_logs(
    cid: str,
    tail: int = Query(1000, ge=1, le=5000),
    since: Optional[str] = Query(None),
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
    client: Optional[httpx.AsyncClient] = Depends(get_monitor_client),
):
    uid = await _gate(pool, user_ctx)
    try:
        data = await monitor_service.get_container_logs(client, cid, tail, since)
    except Exception as e:  # noqa: BLE001
        raise _err(e)
    await audit_service.log_read(
        pool, uid, "VIEW_CONTAINER_LOGS", "monitor_container",
        endpoint=f"GET /api/monitor/containers/{cid}/logs",
    )
    return MonitorLogsOut(**data)


@router.get("/docker/storage", response_model=MonitorStorageOut)
async def get_docker_storage(
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
    client: Optional[httpx.AsyncClient] = Depends(get_monitor_client),
):
    await _gate(pool, user_ctx)
    data = await monitor_service.get_storage(pool, client)
    return MonitorStorageOut(**data)


@router.get("/events", response_model=MonitorEventsOut)
async def get_events(
    window: str = Query("24h", pattern="^(15m|1h|24h|7d|30d)$"),
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    await _gate(pool, user_ctx)
    data = await monitor_service.get_events(pool, window)
    return MonitorEventsOut(**data)
