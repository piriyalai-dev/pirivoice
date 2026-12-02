"""Internal roster API สำหรับ Pixel — ระดับชั้น/ห้อง/รายชื่อนักเรียน

mount ที่ /api → /api/internal/roster/*
ทุก route ผ่าน shared-secret gate (X-Internal-Service-Key) เหมือน internal SSO
"""
import asyncpg
from fastapi import APIRouter, Depends, Query

from core.dependencies import get_db_pool, require_internal_service_key
from models.internal_roster_schemas import InternalGradeOut, InternalLevelsOut
from services import internal_roster_service

router = APIRouter(
    prefix="/internal/roster",
    tags=["Internal Roster"],
    dependencies=[Depends(require_internal_service_key)],
)


@router.get("/levels", response_model=InternalLevelsOut)
async def list_levels(pool: asyncpg.Pool = Depends(get_db_pool)):
    """ระดับชั้นที่มีนักเรียน active ในปีปัจจุบัน"""
    return {"levels": await internal_roster_service.list_levels(pool)}


@router.get("/grade", response_model=InternalGradeOut)
async def list_grade(
    level: str = Query(..., min_length=1, max_length=50, description="ระดับชั้น เช่น ม.4"),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    """ห้องทั้งหมดของระดับชั้น + รายชื่อนักเรียนในแต่ละห้อง"""
    return await internal_roster_service.list_grade(pool, level.strip())
