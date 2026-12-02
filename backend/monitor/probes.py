"""🌐 probes — synthetic probe ภายนอก + SSL countdown (Phase 4)

ตั้งปลายทางผ่าน env `MONITOR_PROBE_TARGETS="web=https://...,api=https://..."`
collector ยิงทุก 60 วิ เก็บ status / TTFB / วันหมดอายุใบรับรอง — ผลลง
`monitor_probe_samples` (target = ชื่อที่ตั้ง) พร้อมคอลัมน์ `ssl_days_left`
"""
from __future__ import annotations

import asyncio
import socket
import ssl
import time
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urlparse

import httpx


def parse_targets(raw: Optional[str]) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for part in (raw or "").split(","):
        part = part.strip()
        if not part or "=" not in part:
            continue
        name, url = part.split("=", 1)
        name, url = name.strip()[:40], url.strip()
        if name and url.startswith(("http://", "https://")):
            out.append((name, url))
    return out


def _ssl_days_sync(url: str) -> Optional[int]:
    u = urlparse(url)
    if u.scheme != "https" or not u.hostname:
        return None
    port = u.port or 443
    ctx = ssl.create_default_context()
    with socket.create_connection((u.hostname, port), timeout=8) as sock:
        with ctx.wrap_socket(sock, server_hostname=u.hostname) as ss:
            cert = ss.getpeercert()
    not_after = (cert or {}).get("notAfter")
    if not not_after:
        return None
    try:
        exp = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
    except ValueError:
        return None
    return int((exp - datetime.now(timezone.utc)).total_seconds() // 86400)


async def ssl_days_left(url: str) -> Optional[int]:
    try:
        return await asyncio.to_thread(_ssl_days_sync, url)
    except Exception:  # noqa: BLE001 — cert อ่านไม่ได้ = ไม่ทราบ ไม่ใช่ล้มทั้ง probe
        return None


async def probe_url(url: str) -> dict:
    started = time.perf_counter()
    ok = False
    status: Optional[int] = None
    error: Optional[str] = None
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            resp = await client.get(url)
        status = resp.status_code
        ok = 200 <= status < 400
    except httpx.HTTPError as e:
        error = str(e)[:200]
    latency = round((time.perf_counter() - started) * 1000, 1)
    return {
        "ok": ok,
        "status": status,
        "latency_ms": latency,
        "error": error,
        "ssl_days_left": await ssl_days_left(url),
    }
