import hmac

from fastapi import APIRouter, Depends, Header, HTTPException, Query
import asyncpg

from core.config import settings
from core.dependencies import get_db_pool, get_current_user
from core.exceptions import ForbiddenError, ServiceUnavailableError
from models.sso_schemas import (
    SsoExchangeRequest, SsoIdentity, SsoTicketResponse,
    InternalUserSearchOut,
)
from services import sso_service

# เส้นทางสำหรับผู้ใช้ PIRIvoice (ออก ticket) — mount ที่ /api → /api/sso/*
router = APIRouter(prefix="/sso", tags=["SSO"])

# เส้นทางภายในสำหรับ backend ของ Pixel — mount ที่ /api → /api/internal/sso/*
internal_router = APIRouter(prefix="/internal/sso", tags=["SSO Internal"])


def _verify_internal_key(x_internal_service_key: str) -> None:
    """ด่าน internal service key — secret ไม่ได้ตั้ง → 404 · key ผิด → 403 (timing-safe)"""
    if not settings.SSO_INTERNAL_SECRET:
        raise HTTPException(status_code=404, detail="SSO ไม่ได้เปิดใช้งาน")
    # ⚠️ compare_digest กัน timing attack — secret ว่างถูกดักข้างบนแล้ว
    if not hmac.compare_digest(x_internal_service_key, settings.SSO_INTERNAL_SECRET):
        raise HTTPException(status_code=403, detail="Invalid internal service key")


@router.post("/ticket", response_model=SsoTicketResponse)
async def issue_ticket(
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    """ออก SSO ticket แบบใช้ครั้งเดียว ให้ผู้ใช้ที่ล็อกอินแล้ว (สำหรับข้ามไป Pixel Stand)"""
    if not settings.SSO_INTERNAL_SECRET:
        raise HTTPException(status_code=404, detail="SSO ไม่ได้เปิดใช้งาน")

    if user_ctx.get("is_system"):
        raise HTTPException(status_code=403, detail="บัญชีระบบไม่สามารถออก ticket ได้")

    user_id = user_ctx.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="ไม่พบผู้ใช้")

    try:
        return await sso_service.issue_pixel_ticket(pool, int(user_id))
    except ForbiddenError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ServiceUnavailableError as e:
        raise HTTPException(status_code=503, detail=str(e))


@internal_router.post("/exchange", response_model=SsoIdentity)
async def exchange_ticket(
    body: SsoExchangeRequest,
    x_internal_service_key: str = Header(default="", alias="X-Internal-Service-Key"),
):
    """แลก ticket เป็น identity — เรียกโดย backend ของ Pixel เท่านั้น (ไม่ใช้ JWT)"""
    _verify_internal_key(x_internal_service_key)

    identity = await sso_service.exchange_pixel_ticket(body.ticket)
    if identity is None:
        raise HTTPException(status_code=401, detail="Invalid or expired ticket")

    return identity


@internal_router.get("/users/search", response_model=InternalUserSearchOut)
async def search_users(
    q: str = Query(..., description="คำค้น (อย่างน้อย 2 ตัวอักษร)"),
    scope: str = Query("students", description="students | all"),
    limit: int = Query(15),
    x_internal_service_key: str = Header(default="", alias="X-Internal-Service-Key"),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    """ค้นผู้ใช้ขั้นต่ำให้ Pixel (anti-dump) — ต้อง internal service key ทุกคำขอ"""
    _verify_internal_key(x_internal_service_key)

    if scope not in ("students", "all"):
        raise HTTPException(status_code=400, detail="scope ต้องเป็น 'students' หรือ 'all'")

    items = await sso_service.search_users(pool, q, scope, limit)
    return InternalUserSearchOut(items=items)


@internal_router.get("/users/{pirivoice_user_id}", response_model=SsoIdentity)
async def get_user_identity(
    pirivoice_user_id: int,
    x_internal_service_key: str = Header(default="", alias="X-Internal-Service-Key"),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    """ตรวจตัวตนจริงของ user (Pixel ใช้ก่อน pre-provision) — ถูกลบ/ระงับ → 404"""
    _verify_internal_key(x_internal_service_key)

    try:
        return await sso_service.get_identity_by_user_id(pool, pirivoice_user_id)
    except ForbiddenError:
        raise HTTPException(status_code=404, detail="ไม่พบผู้ใช้")
