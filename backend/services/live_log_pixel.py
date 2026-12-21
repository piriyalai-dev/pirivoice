"""Bounded read adapter for the separately authorized Pixelstand log scope."""
import asyncio
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

import httpx
from jose import jwt
from pydantic import AwareDatetime, BaseModel, Field, ValidationError

from core.config import settings
from models.live_log_schemas import LiveEvent

PIXEL_LIMIT = 100
PIXEL_MAX_BYTES = 128 * 1024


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


async def read_pixel(client: httpx.AsyncClient, user_id: int, environment: str,
                     checkpoint: datetime | None) -> tuple[str, PixelPage | None]:
    endpoint = pixel_endpoint(environment)
    secret = settings.LIVE_LOGS_PIXEL_DELEGATION_SECRET
    if not endpoint or not secret or user_id not in settings.LIVE_LOGS_PIXEL_VIEWERS:
        return "forbidden", None
    now = datetime.now(timezone.utc)
    start = now - timedelta(minutes=5) if checkpoint is None else checkpoint - timedelta(seconds=20)
    token = jwt.encode({
        "exp": now + timedelta(seconds=15), "sub": str(user_id), "iss": "pirivoice:ops-logs",
        "aud": "pixelstand:ops-logs", "environment": environment,
    }, secret, algorithm="HS256")
    try:
        async with asyncio.timeout(1.5), client.stream(
            "GET", endpoint, params={"after": start.isoformat()},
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
