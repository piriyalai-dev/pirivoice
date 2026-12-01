"""🔌 Dependency: HTTP client ของ collector (`monitor` service)

⚠️ คืน `None` เมื่อยังไม่ได้ตั้งค่า `MONITOR_COLLECTOR_URL`/`MONITOR_SECRET`
   — service ต้อง fallback ไปอ่านจาก DB (พร้อม stale flag) ไม่ใช่ตอบ 500
   (หน้าเว็บต้องใช้งานได้แม้ collector ตาย)

เทสต์ override dependency นี้ด้วย `httpx.MockTransport` ได้เลย:
    app.dependency_overrides[get_monitor_client] = fake_client
"""
from typing import AsyncIterator, Optional

import httpx

from core.config import settings


async def get_monitor_client() -> AsyncIterator[Optional[httpx.AsyncClient]]:
    client: Optional[httpx.AsyncClient] = None
    if settings.MONITOR_COLLECTOR_URL and settings.MONITOR_SECRET:
        client = httpx.AsyncClient(
            base_url=settings.MONITOR_COLLECTOR_URL.rstrip("/"),
            headers={"X-Monitor-Secret": settings.MONITOR_SECRET},
            timeout=6.0,
        )
    try:
        yield client
    finally:
        if client is not None:
            await client.aclose()
