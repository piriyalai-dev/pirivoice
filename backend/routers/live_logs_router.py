from uuid import UUID
import asyncio
from collections import deque

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Security
from fastapi.responses import Response, StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials

from core.config import settings
from core.dependencies import bearer_auth, get_current_user
from services.audit_service import log_read
from services.live_log_service import (
    DB_FAILURES, POLL_SECONDS, SEND_TIMEOUT, LiveLogTransport, format_cursor, parse_cursor, sse,
)
from services.live_log_pixel import read_pixel

router = APIRouter(prefix="/ops/logs", tags=["Live Logs"])


class LiveResponse(StreamingResponse):
    def __init__(self, stream, release):
        super().__init__(stream, media_type="text/event-stream", headers={
            "Cache-Control": "private, no-store, no-transform",
            "X-Accel-Buffering": "no",
        })
        self.release = release

    async def __call__(self, scope, receive, send):
        async def bounded_send(message):
            await asyncio.wait_for(send(message), timeout=SEND_TIMEOUT)

        try:
            await super().__call__(scope, receive, bounded_send)
        finally:
            try:
                await self.body_iterator.aclose()
            finally:
                self.release()


def get_transport(request: Request) -> LiveLogTransport:
    if not settings.LIVE_LOGS_ENABLED or settings.LIVE_LOGS_ENVIRONMENT is None:
        raise HTTPException(status_code=404, detail="Live Logs disabled")
    transport = getattr(request.app.state, "live_log_transport", None)
    if transport is None:
        raise HTTPException(status_code=503, detail="Live Logs unavailable")
    return transport


@router.get("/stream", response_model=None)
async def stream(
    request: Request,
    user: dict = Depends(get_current_user),
    auth: HTTPAuthorizationCredentials | None = Security(bearer_auth),
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
):
    transport = get_transport(request)
    user_id = user.get("user_id")
    if not auth or user_id is None:
        raise HTTPException(status_code=403, detail="Live Logs requires a user session")
    if not transport.claim(user_id):
        raise HTTPException(status_code=503, detail="Live Logs capacity")
    keep_claim = False
    try:
        try:
            kinds = await transport.access(user_id)
        except DB_FAILURES as exc:
            raise HTTPException(status_code=503, detail="Live Logs unavailable") from exc
        if not kinds:
            raise HTTPException(status_code=403, detail="Live Logs denied")

        try:
            async with asyncio.timeout(0.5):
                await log_read(transport.pool, user_id, "VIEW_LIVE_LOGS", "ops_console",
                               endpoint="GET /api/ops/logs/stream")
        except TimeoutError:
            pass

        async def events():
            cursor, _, pixel_cursor = (last_event_id or "").partition("~")
            cursor = cursor or None
            pixel_kinds = frozenset({"activity", "technical"})
            pixel_checkpoint = parse_cursor(pixel_cursor.replace("1.pixel.", "1.pirivoice.", 1),
                                            transport.environment, pixel_kinds)
            seen = set()
            order = deque()
            last_sources = None
            pixel_was_allowed = False
            while settings.LIVE_LOGS_ENABLED:
                try:
                    await get_current_user(request, x_api_key=None, auth=auth)
                    result = await transport.poll(user_id, cursor)
                except HTTPException:
                    result = None
                except DB_FAILURES:
                    yield sse("unavailable", {})
                    return
                # A downgrade must wipe data already shown by the UI before resubscribing.
                if result is None or result[0] != kinds:
                    yield sse("denied", {})
                    return
                _, batch, sources, dropped, stale, cursor = result
                chunks = []
                pixel_state, pixel = await read_pixel(transport.pixel_client, user_id,
                                                      transport.environment, pixel_checkpoint,
                                                      audit_access="activity" in kinds)
                if pixel is not None:
                    pixel_checkpoint = pixel.checkpoint
                    pixel_was_allowed = True
                    batch.extend(pixel.items)
                    if pixel.gap and pixel_cursor:
                        chunks.append(sse("gap", {"reason": "pixel_replay", "dropped_at_least": 0}))
                elif pixel_was_allowed or pixel_checkpoint is not None:
                    chunks.append(sse("scope_cleared", {"app": "pixel"}))
                    seen.clear()
                    order.clear()
                    pixel_was_allowed = False
                    pixel_checkpoint = None
                if pixel_state == "ready":
                    sources["pixel"] = "ready"
                elif pixel_state == "unavailable" and last_sources and "pixel" in last_sources:
                    sources["pixel"] = "unavailable"
                elif settings.OPS_ACTIVITY_CAPTURE_ENABLED:
                    sources["pixel"] = "not_connected"
                if last_sources != sources:
                    if "unavailable" in sources.values():
                        chunks.append(sse("gap", {"reason": "source_unavailable", "dropped_at_least": 0}))
                    chunks.append(sse("source_status", {"sources": sources}))
                    last_sources = sources
                if stale or dropped:
                    chunks.append(sse("gap", {"reason": "expired" if stale else "capacity",
                                              "dropped_at_least": dropped}))
                for event in batch:
                    if event.event_id in seen:
                        continue
                    if len(order) >= 1000:
                        seen.remove(order.popleft())
                    seen.add(event.event_id)
                    order.append(event.event_id)
                    chunks.append(sse("log", event.public_data()))
                pixel_cursor = ""
                if pixel_checkpoint is not None and pixel is not None:
                    pixel_cursor = format_cursor(pixel_checkpoint, transport.environment, pixel_kinds)
                    pixel_cursor = pixel_cursor.replace("1.pirivoice.", "1.pixel.", 1)
                wire_cursor = f"{cursor}~{pixel_cursor}" if pixel_cursor else cursor
                chunks.append(sse("heartbeat", {}, wire_cursor))
                yield "".join(chunks)
                await asyncio.sleep(min(POLL_SECONDS, 2) if settings.OPS_ACTIVITY_CAPTURE_ENABLED else POLL_SECONDS)
            yield sse("unavailable", {})

        response = LiveResponse(events(), lambda: transport.release(user_id))
        keep_claim = True
        return response
    finally:
        if not keep_claim:
            transport.release(user_id)


@router.post("/browser-render", status_code=204, response_class=Response)
async def browser_render(request: Request, user: dict = Depends(get_current_user)):
    transport = get_transport(request)
    if user.get("user_id") is None:
        raise HTTPException(status_code=403, detail="Live Logs requires a user session")
    # The signal is self-reported. No payload, actor identity or content goes into the feed.
    trace_id = getattr(request.state, "audit_trace_id", None)
    if trace_id and request.headers.get("content-length", "0") == "0" and "transfer-encoding" not in request.headers:
        await transport.report_render(UUID(trace_id))
    return Response(status_code=204, headers={"Cache-Control": "no-store"})
