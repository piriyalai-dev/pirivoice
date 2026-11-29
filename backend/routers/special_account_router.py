from fastapi import APIRouter, Depends, HTTPException, Query
import asyncpg

from core.dependencies import get_db_pool, get_current_user
from core.rbac import get_access_scope
from core.exceptions import NotFoundError, ForbiddenError, ValidationError, ConflictError
from models.special_account_schemas import (
    SpecialAccountCreate, SpecialAccountUpdate, SpecialAccountOut,
    SpecialAccountListOut, SpecialAccountMeta, TemporaryPasswordOut,
)
from services import special_account_service

router = APIRouter(prefix="/special-accounts", tags=["Special Accounts"])


def _ensure_user(user_ctx: dict) -> int:
    uid = user_ctx.get("user_id")
    if not uid:
        raise HTTPException(status_code=401, detail="ต้องเข้าสู่ระบบ")
    return uid


def _err(e: Exception):
    if isinstance(e, NotFoundError):
        return HTTPException(status_code=404, detail=str(e))
    if isinstance(e, ForbiddenError):
        return HTTPException(status_code=403, detail=str(e))
    if isinstance(e, ValidationError):
        return HTTPException(status_code=400, detail=str(e))
    if isinstance(e, ConflictError):
        return HTTPException(status_code=409, detail=str(e))
    return HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาด: {e}")


async def _require_admin(pool: asyncpg.Pool, user_id: int) -> None:
    """ด่าน admin — is_admin หรือ SUPER_ADMIN_ID (ผ่าน get_access_scope ที่ครอบทั้ง special/student)"""
    async with pool.acquire() as conn:
        scope = await get_access_scope(conn, user_id)
        if not (scope["scope"] in ("super", "all") and scope["is_admin"]):
            raise HTTPException(status_code=403, detail="ต้องเป็นผู้ดูแลระบบเท่านั้น")


@router.get("", response_model=SpecialAccountListOut)
async def list_special_accounts(
    q: str | None = Query(None, description="ค้น username/full_name/email/title_position"),
    role: str | None = Query(None),
    status: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    uid = _ensure_user(user_ctx)
    await _require_admin(pool, uid)
    try:
        result = await special_account_service.list_special_accounts(
            pool, q=q, role=role, status=status, page=page, page_size=page_size
        )
    except Exception as e:
        raise _err(e)
    return SpecialAccountListOut(**result)


@router.get("/meta", response_model=SpecialAccountMeta)
async def get_meta(
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    uid = _ensure_user(user_ctx)
    await _require_admin(pool, uid)
    return SpecialAccountMeta(**special_account_service.get_meta())


@router.post("", response_model=TemporaryPasswordOut)
async def create_special_account(
    req: SpecialAccountCreate,
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    uid = _ensure_user(user_ctx)
    await _require_admin(pool, uid)
    try:
        result = await special_account_service.create_special_account(pool, uid, req)
    except Exception as e:
        raise _err(e)
    return TemporaryPasswordOut(**result)


@router.patch("/{user_id}", response_model=SpecialAccountOut)
async def update_special_account(
    user_id: int,
    req: SpecialAccountUpdate,
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    uid = _ensure_user(user_ctx)
    await _require_admin(pool, uid)
    try:
        result = await special_account_service.update_special_account(pool, uid, user_id, req)
    except Exception as e:
        raise _err(e)
    return SpecialAccountOut(**result)


@router.post("/{user_id}/reset-password", response_model=TemporaryPasswordOut)
async def reset_password(
    user_id: int,
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    uid = _ensure_user(user_ctx)
    await _require_admin(pool, uid)
    try:
        result = await special_account_service.reset_password(pool, uid, user_id)
    except Exception as e:
        raise _err(e)
    return TemporaryPasswordOut(**result)


@router.delete("/{user_id}")
async def delete_special_account(
    user_id: int,
    user_ctx: dict = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    uid = _ensure_user(user_ctx)
    await _require_admin(pool, uid)
    try:
        await special_account_service.soft_delete(pool, uid, user_id)
    except Exception as e:
        raise _err(e)
    return {"status": "ok"}
