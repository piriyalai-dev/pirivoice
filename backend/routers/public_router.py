"""Public Router — ข้อมูลสาธารณะ (ไม่ต้องล็อกอิน) สำหรับ Landing Page และ Share Link

ติดตั้งที่ prefix /api/v1 ใน main.py → เส้นทางจริง: /api/v1/public/...
"""
import html
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import HTMLResponse
import asyncpg

from core.config import settings
from core.dependencies import get_db_pool
from core.exceptions import NotFoundError
from models.board_schemas import BoardDetailOut
from models.public_schemas import (
    SystemStatsOut,
    ResolvedCaseOut,
    AnnouncementOut,
    StatTrendPoint,
)
from services import board_service, public_service

router = APIRouter(prefix="/public", tags=["Public"])


@router.get("/stats", response_model=SystemStatsOut)
async def get_system_stats(pool: asyncpg.Pool = Depends(get_db_pool)):
    return await public_service.get_system_stats(pool)


@router.get("/stats/trend", response_model=list[StatTrendPoint])
async def get_stats_trend(
    days: int = Query(14, ge=3, le=90),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    """แนวโน้มเรื่องใหม่ต่อวัน (ย้อนหลัง N วัน) — ข้อมูลจริงสำหรับ sparkline"""
    return await public_service.get_stats_trend(pool, days)


@router.get("/resolved-cases", response_model=list[ResolvedCaseOut])
async def get_resolved_cases(
    limit: int = Query(5, ge=1, le=50),
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    return await public_service.get_resolved_cases(pool, limit)


@router.get("/announcements", response_model=list[AnnouncementOut])
async def get_announcements(pool: asyncpg.Pool = Depends(get_db_pool)):
    return await public_service.get_announcements(pool)


@router.get("/boards/{board_id}", response_model=BoardDetailOut)
async def get_public_board_detail(
    board_id: int,
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    """🔍 อ่านรายละเอียดบอร์ดสาธารณะโดยไม่ต้องล็อกอิน (read-only ไม่นับ view_count)"""
    try:
        detail = await board_service.get_board_detail(pool, None, board_id)
    except NotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    return BoardDetailOut(**detail)


@router.get("/boards/{board_id}/share", response_class=HTMLResponse)
async def share_board_og_page(
    board_id: int,
    request: Request,
    pool: asyncpg.Pool = Depends(get_db_pool),
):
    """🔗 หน้า Open Graph สำหรับแอพแชท (LINE/Facebook/Discord) + redirect คนเปิดจริงไปหน้าเว็บ"""
    web_origin = settings.WEB_ORIGIN.rstrip("/") if settings.WEB_ORIGIN else str(request.base_url).rstrip("/")
    target_url = f"{web_origin}/boards/{board_id}"

    try:
        detail = await board_service.get_board_detail(pool, None, board_id)
    except NotFoundError:
        safe_home = html.escape(web_origin or "/", quote=True)
        return HTMLResponse(
            content=(
                "<!doctype html><html lang='th'><head><meta charset='utf-8'>"
                "<title>ไม่พบบอร์ด — PIRIvoice</title>"
                f"<meta http-equiv='refresh' content='0;url={safe_home}'></head>"
                f"<body><script>window.location.replace({safe_home!r});</script></body></html>"
            ),
            status_code=404,
        )

    title = html.escape(detail["title"], quote=True)
    desc_raw = (detail.get("description") or "").strip().replace("\n", " ")
    desc = html.escape(desc_raw[:160] + ("…" if len(desc_raw) > 160 else ""), quote=True)

    cover = detail.get("cover_image")
    og_image_tag = ""
    if cover and cover.get("url"):
        api_base = str(request.base_url).rstrip("/")
        img_url = cover["url"]
        if img_url.startswith("/"):
            img_url = f"{api_base}{img_url}"
        og_image_tag = (
            f'<meta property="og:image" content="{html.escape(img_url, quote=True)}" />'
            '<meta name="twitter:card" content="summary_large_image" />'
        )
    elif detail.get("cover_image_url"):
        og_image_tag = (
            f'<meta property="og:image" content="{html.escape(detail["cover_image_url"], quote=True)}" />'
            '<meta name="twitter:card" content="summary_large_image" />'
        )

    safe_target = html.escape(target_url, quote=True)
    html_body = f"""<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>{title} — PIRIvoice</title>
  <meta name="description" content="{desc}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="PIRIvoice" />
  <meta property="og:title" content="{title}" />
  <meta property="og:description" content="{desc}" />
  <meta property="og:url" content="{safe_target}" />
  {og_image_tag}
  <meta http-equiv="refresh" content="0;url={safe_target}" />
</head>
<body>
  <p>กำลังเปิดบอร์ด: <a href="{safe_target}">{title}</a></p>
  <script>window.location.replace({target_url!r});</script>
</body>
</html>"""
    return HTMLResponse(content=html_body, status_code=200)
