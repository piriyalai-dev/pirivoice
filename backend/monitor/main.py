"""🚀 monitor.main — HTTP surface ของ collector (service `monitor`, port 9101)

⚠️ service นี้ **ไม่ถูก expose ผ่าน Traefik** — เรียกได้เฉพาะจาก backend ผ่าน
   shared_network และต้องแนบ header `X-Monitor-Secret` (ค่าจาก MONITOR_SECRET)
   ⚠️ ถ้า MONITOR_SECRET ว่าง = endpoint ข้อมูลทั้งหมดตอบ 503 (fail closed)
      — service ยังขึ้นได้ (healthcheck ผ่าน) แต่ไม่ให้ข้อมูล
"""
from __future__ import annotations

import asyncio
import hmac
import logging
import os
from contextlib import asynccontextmanager

import asyncpg
from fastapi import FastAPI, HTTPException, Query, Request

from monitor.collector import Collector
from monitor.docker_api import DockerAPI

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
# httpx log ทุก request ที่ INFO = log ท่วมทุก 5 วิ (Docker API หลายสิบ call ต่อ tick)
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
logger = logging.getLogger("MONITOR_MAIN")

DATABASE_URL = os.environ.get("DATABASE_URL", "")
MONITOR_SECRET = os.environ.get("MONITOR_SECRET", "")
MONITOR_ENV_NAME = os.environ.get("MONITOR_ENV_NAME", "")
MONITOR_LOGS_SCOPE = os.environ.get("MONITOR_LOGS_SCOPE", "env")
DOCKER_PROXY_URL = os.environ.get("DOCKER_PROXY_URL", "http://docker_socket_proxy:2375")
PORT = int(os.environ.get("MONITOR_PORT", "9101"))

_state: dict = {"collector": None, "docker": None, "pool": None, "task": None}


@asynccontextmanager
async def lifespan(app: FastAPI):
    pool = None
    if DATABASE_URL:
        try:
            pool = await asyncpg.create_pool(DATABASE_URL, min_size=1, max_size=3)
            logger.info("✅ ต่อฐานข้อมูลได้ — collector จะเก็บประวัติ")
        except Exception as e:  # noqa: BLE001
            logger.error("❌ ต่อฐานข้อมูลไม่ได้ (จะเสิร์ฟเฉพาะ snapshot สด): %s", e)
    if not MONITOR_SECRET:
        logger.error("❌ MONITOR_SECRET ว่าง — endpoint ข้อมูลจะตอบ 503 จนกว่าจะตั้งค่า")
    docker = DockerAPI(DOCKER_PROXY_URL)
    collector = Collector(pool, docker)
    task = asyncio.create_task(collector.run_forever())
    _state.update(collector=collector, docker=docker, pool=pool, task=task)

    # 🩺 self-check: มองเห็น /proc ของ host จริงไหม (ไม่ใช่ของ container ตัวเอง)
    comm_path = os.path.join(os.environ.get("MONITOR_HOST_PROC", "/host/proc"), "1", "comm")
    try:
        with open(comm_path, "r", encoding="utf-8", errors="replace") as f:
            init_comm = f.read().strip()
        logger.info("🧪 host /proc ตรวจผ่าน — PID 1 = %s", init_comm)
    except OSError:
        logger.error("❌ อ่าน %s ไม่ได้ — host metrics จะว่าง (ตรวจ volume /proc:/host/proc:ro)", comm_path)

    yield

    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
    await docker.close()
    if pool:
        await pool.close()


app = FastAPI(title="PIRIvoice Monitor Collector", version="1.0.0", lifespan=lifespan)


def _check_secret(request: Request) -> None:
    if not MONITOR_SECRET:
        raise HTTPException(status_code=503, detail="collector ยังไม่ได้ตั้งค่า MONITOR_SECRET")
    got = request.headers.get("x-monitor-secret", "")
    if not hmac.compare_digest(got, MONITOR_SECRET):
        raise HTTPException(status_code=403, detail="forbidden")


def _collector() -> Collector:
    c = _state.get("collector")
    if c is None:
        raise HTTPException(status_code=503, detail="collector ยังไม่พร้อม")
    return c


def _find_container(cid: str) -> dict:
    snap = _collector().snapshot
    for c in snap.get("containers") or []:
        if c.get("id") == cid[:12] or c.get("full_id") == cid:
            return c
    raise HTTPException(status_code=404, detail="ไม่พบ container นี้")


def _check_scope(container: dict) -> None:
    """ดู log/inspect ข้ามโปรเจกต์ได้เฉพาะเมื่อ MONITOR_LOGS_SCOPE=all"""
    if MONITOR_LOGS_SCOPE == "all" or not MONITOR_ENV_NAME:
        return
    stack = container.get("stack") or ""
    project = container.get("project") or ""
    if not (stack.startswith(MONITOR_ENV_NAME) or project.startswith(MONITOR_ENV_NAME)):
        raise HTTPException(
            status_code=403,
            detail="ไม่ได้รับอนุญาตให้ดูข้อมูลของ stack อื่น (MONITOR_LOGS_SCOPE=env)",
        )


@app.get("/health")
async def health():
    c = _state.get("collector")
    return {
        "status": "ok",
        "tick": c.tick if c else 0,
        "updated_at": (c.snapshot.get("updated_at") if c else None),
        "db": "connected" if _state.get("pool") else "unavailable",
    }


@app.get("/snapshot")
async def snapshot(request: Request):
    _check_secret(request)
    return _collector().snapshot


@app.get("/host/info")
async def host_info(request: Request):
    _check_secret(request)
    return _collector().host_info


@app.get("/df")
async def df(request: Request):
    _check_secret(request)
    return {"df": _collector().df}


@app.get("/containers/{cid}/logs")
async def container_logs(
    cid: str,
    request: Request,
    tail: int = Query(1000, ge=1, le=5000),
    since: str | None = Query(None),
):
    _check_secret(request)
    container = _find_container(cid)
    _check_scope(container)
    docker: DockerAPI = _state["docker"]
    try:
        lines = await docker.logs(container["full_id"], tail=tail, since=since)
    except Exception as e:  # noqa: BLE001
        logger.warning("อ่าน log %s ล้มเหลว: %s", cid[:12], e)
        raise HTTPException(status_code=502, detail="อ่าน log จาก Docker ไม่สำเร็จ")
    return {"container": container["name"], "lines": lines, "truncated": len(lines) >= tail}


@app.get("/containers/{cid}/inspect")
async def container_inspect(cid: str, request: Request):
    """ข้อมูล container แบบ sanitize — **ไม่ส่งค่า env ออกเด็ดขาด** (ส่งเฉพาะชื่อ key)"""
    _check_secret(request)
    container = _find_container(cid)
    _check_scope(container)
    docker: DockerAPI = _state["docker"]
    raw = await docker.inspect(container["full_id"])
    if not raw:
        raise HTTPException(status_code=502, detail="inspect จาก Docker ไม่สำเร็จ")
    config = raw.get("Config") or {}
    nets = ((raw.get("NetworkSettings") or {}).get("Networks") or {})
    return {
        "id": container["id"],
        "name": container["name"],
        "image": container.get("image"),
        "image_id": container.get("image_id"),
        "created": raw.get("Created"),
        "platform": raw.get("Platform"),
        "state": {
            "status": (raw.get("State") or {}).get("Status"),
            "running": (raw.get("State") or {}).get("Running"),
            "healthy": ((raw.get("State") or {}).get("Health") or {}).get("Status"),
            "exit_code": (raw.get("State") or {}).get("ExitCode"),
            "oom_killed": (raw.get("State") or {}).get("OOMKilled"),
            "started_at": (raw.get("State") or {}).get("StartedAt"),
            "finished_at": (raw.get("State") or {}).get("FinishedAt"),
            "restart_count": raw.get("RestartCount"),
        },
        "labels": config.get("Labels") or {},
        "env_keys": sorted(
            k.split("=", 1)[0] for k in (config.get("Env") or []) if isinstance(k, str)
        ),
        "mounts": [
            {
                "type": m.get("Type"),
                "name": m.get("Name"),
                "source": m.get("Source"),
                "destination": m.get("Destination"),
                "rw": m.get("RW"),
            }
            for m in (raw.get("Mounts") or [])
        ],
        "networks": {
            name: {
                "ip": (cfg.get("IPAddress") or None),
                "aliases": cfg.get("Aliases") or [],
            }
            for name, cfg in nets.items()
        },
        "restart_policy": (raw.get("HostConfig") or {}).get("RestartPolicy"),
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=PORT, log_level="info")
