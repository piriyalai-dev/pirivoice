"""Readable activity history behind the existing PIRIvoice Live Logs permissions."""

import asyncio
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, Security
from fastapi.security import HTTPAuthorizationCredentials

from core.config import settings
from core.dependencies import bearer_auth, get_current_user
from models.ops_activity_schemas import ActivityPage, PageVisit
from routers.live_logs_router import get_transport
from services import ops_activity
from services.live_log_pixel import read_pixel_activity
from services.live_log_service import DB_FAILURES

router = APIRouter(prefix="/ops/logs", tags=["Live Logs"])


@router.post("/activity/page", status_code=204, response_class=Response)
async def page_visit(
    request: Request, body: PageVisit, auth: HTTPAuthorizationCredentials | None = Security(bearer_auth),
):
    if not settings.OPS_ACTIVITY_CAPTURE_ENABLED:
        raise HTTPException(404, "Activity capture disabled")
    actor_id = None
    if auth is not None:
        user = await get_current_user(request, x_api_key=None, auth=auth)
        actor_id = user["user_id"]
    ops_activity.capture_page(request, actor_id, body.route)
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


@router.get("/activity", response_model=ActivityPage)
async def read_activity(
    request: Request, response: Response,
    user: dict = Depends(get_current_user),
    app: Literal["pirivoice", "pixel"] = "pirivoice",
    days: int = Query(1, ge=1, le=30),
    cursor: str | None = Query(None, max_length=100),
):
    response.headers["Cache-Control"] = "private, no-store"
    transport = get_transport(request)
    if not settings.OPS_ACTIVITY_CAPTURE_ENABLED:
        raise HTTPException(404, "Activity history disabled")
    if user.get("user_id") is None:
        raise HTTPException(403, "Live Logs requires a user session")
    user_id = user["user_id"]
    writer = request.app.state.ops_activity
    try:
        ops_activity.parse_cursor(cursor)
        if app == "pixel":
            kinds = await transport.access(user_id)
            if not kinds:
                raise HTTPException(403, "Live Logs denied")
            page = await read_pixel_activity(
                transport.pixel_client, user_id, transport.environment, days, cursor, audit_access="activity" in kinds,
            )
            if page is None:
                raise HTTPException(403, "Pixel activity not enabled or denied")
            return page
        async with asyncio.timeout(3), writer.pool.acquire() as conn:
            if not await transport.permissions(conn, user_id):
                raise HTTPException(403, "Live Logs denied")
            result = await ops_activity.history(conn, days, cursor)
        result["dropped"] = writer.dropped
        return result
    except (ValueError, OverflowError) as exc:
        raise HTTPException(400, "Invalid activity cursor") from exc
    except DB_FAILURES as exc:
        raise HTTPException(503, "Activity history unavailable") from exc
