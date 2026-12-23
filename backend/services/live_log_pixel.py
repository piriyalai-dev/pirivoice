"""Bounded read adapter for the separately authorized Pixelstand log scope."""
import asyncio
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

import httpx
from jose import jwt
from pydantic import AwareDatetime, BaseModel, Field, ValidationError

from core.config import settings
from models.live_log_schemas import LiveEvent
from models.ops_activity_schemas import ActivityPage

PIXEL_LIMIT = 100
PIXEL_MAX_BYTES = 256 * 1024


class PixelPage(BaseModel):
    items: list[LiveEvent] = Field(max_length=PIXEL_LIMIT)
    checkpoint: AwareDatetime
    gap: bool


def pixel_endpoint(environment: str) -> str | None:
    value = settings.LIVE_LOGS_PIXEL_ORIGIN.rstrip("/")
    try:
        origin = urlsplit(value)
        valid_scheme = origin.scheme == "https" or (
            environment == "development" and origin.scheme == "http"
            and origin.hostname in ("127.0.0.1", "localhost", "::1")
        )
        if valid_scheme and origin.hostname and not (
            origin.username or origin.password or origin.path or origin.query or origin.fragment
        ):
            return value + "/api/v1/internal/ops/logs"
    except ValueError:
        pass
    return None


def _delegation(user_id: int, environment: str, audit_access: bool) -> tuple[str, str] | None:
    endpoint = pixel_endpoint(environment)
    secret = settings.LIVE_LOGS_PIXEL_DELEGATION_SECRET
    linked = settings.LIVE_LOGS_PIXEL_LINKED_AUDIT_VIEWERS and audit_access
    if not endpoint or not secret or not (linked or user_id in settings.LIVE_LOGS_PIXEL_VIEWERS):
        return None
    token = jwt.encode({
        "exp": datetime.now(timezone.utc) + timedelta(seconds=15), "sub": str(user_id),
        "iss": "pirivoice:ops-logs", "aud": "pixelstand:ops-logs", "environment": environment,
    }, secret, algorithm="HS256")
    return endpoint, token


async def read_pixel_activity(client: httpx.AsyncClient, user_id: int, environment: str,
                              days: int, cursor: str | None, *, audit_access: bool = False) -> ActivityPage | None:
    delegated = _delegation(user_id, environment, audit_access)
    if delegated is None:
        return None
    endpoint, token = delegated
    params: dict[str, str | int] = {"days": days}
    if cursor:
        params["cursor"] = cursor
    try:
        async with asyncio.timeout(2), client.stream(
            "GET", endpoint + "/activity", params=params,
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
        ) as response:
            if response.status_code in (401, 403, 404):
                return None
            response.raise_for_status()
            data = bytearray()
            async for chunk in response.aiter_bytes():
                if len(data) + len(chunk) > PIXEL_MAX_BYTES:
                    raise TimeoutError("Pixel history response exceeded size limit")
                data.extend(chunk)
            return ActivityPage.model_validate_json(bytes(data))
    except (httpx.HTTPError, ValidationError) as exc:
        raise TimeoutError("Pixel history unavailable") from exc


async def read_pixel(client: httpx.AsyncClient, user_id: int, environment: str,
                     checkpoint: datetime | None, *, audit_access: bool = False) -> tuple[str, PixelPage | None]:
    delegated = _delegation(user_id, environment, audit_access)
    if delegated is None:
        return "forbidden", None
    endpoint, token = delegated
    now = datetime.now(timezone.utc)
    start = now - timedelta(minutes=5) if checkpoint is None else checkpoint - timedelta(seconds=20)
    params = {"after": start.isoformat()}
    if settings.OPS_ACTIVITY_CAPTURE_ENABLED:
        params["activity"] = "true"
        if checkpoint is not None:
            params["activity_after"] = (checkpoint - timedelta(seconds=2)).isoformat()
    try:
        async with asyncio.timeout(1.5), client.stream(
            "GET", endpoint, params=params,
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
        ) as response:
            if response.status_code in (401, 403, 404):
                return "forbidden", None
            response.raise_for_status()
            data = bytearray()
            async for chunk in response.aiter_bytes():
                if len(data) + len(chunk) > PIXEL_MAX_BYTES:
                    return "unavailable", None
                data.extend(chunk)
            page = PixelPage.model_validate_json(bytes(data))
            if not all(e.visible_to("pixel", environment, frozenset({"technical", "activity"}))
                       for e in page.items):
                return "unavailable", None
            return "ready", page
    except (TimeoutError, httpx.HTTPError, ValidationError):
        return "unavailable", None
