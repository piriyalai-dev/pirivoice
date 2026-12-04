"""🐳 docker_api — client ของ Docker Engine API ผ่าน socket proxy แบบ read-only

⚠️ collector **ไม่แตะ /var/run/docker.sock ตรง ๆ** — คุยกับ service
   `docker_socket_proxy` (tecnativa) ที่เปิดเฉพาะ GET ที่จำเป็น (CONTAINERS,
   IMAGES, INFO, SYSTEM, LOGS, VERSION) และปิด POST ทั้งหมด
   ⇒ ต่อให้ collector ถูกยึด ก็สั่ง container ไม่ได้

รูปแบบข้อมูลทุกฟังก์ชัน normalize ให้หน้าเว็บใช้ตรง ๆ (ไม่ผูกกับรุ่น API)
"""
from __future__ import annotations

import logging
from typing import Optional

import httpx

from monitor.logstream import parse_log_bytes

logger = logging.getLogger("MONITOR_DOCKER")


class DockerAPI:
    def __init__(self, base_url: str):
        self._base = base_url.rstrip("/")
        self._client = httpx.AsyncClient(base_url=self._base, timeout=15.0)

    async def close(self) -> None:
        await self._client.aclose()

    async def _get(self, path: str, params: Optional[dict] = None, timeout: Optional[float] = None):
        resp = await self._client.get(path, params=params, timeout=timeout)
        resp.raise_for_status()
        return resp

    async def list_containers(self) -> list[dict]:
        resp = await self._get("/containers/json", params={"all": "1"})
        return resp.json() or []

    async def inspect(self, container_id: str) -> Optional[dict]:
        try:
            resp = await self._get(f"/containers/{container_id}/json")
            return resp.json()
        except httpx.HTTPStatusError as e:
            # 404/409 = container ถูกลบ/หยุดระหว่าง listing → inspect (ปกติในการ rotating)
            if e.response.status_code in (404, 409):
                logger.debug("inspect %s: %s", container_id[:12], e.response.status_code)
            else:
                logger.warning("inspect %s ล้มเหลว: %s", container_id[:12], e)
            return None
        except httpx.HTTPError as e:
            logger.warning("inspect %s ล้มเหลว: %s", container_id[:12], e)
            return None

    async def stats(self, container_id: str) -> Optional[dict]:
        """stats แบบครั้งเดียว — container ที่หยุดแล้วจะได้ 409/404 ⇒ คืน None"""
        try:
            resp = await self._get(
                f"/containers/{container_id}/stats",
                params={"stream": "false", "one-shot": "true"},
            )
            return resp.json()
        except httpx.HTTPError:
            return None

    async def system_df(self) -> Optional[dict]:
        # ⚠️ Docker คำนวณขนาดทุก image/volume/build cache สด ๆ — บน host ที่มี 500+ images
        #    ใช้เวลา ~80 วิ (วัดจริง 2026-12-01) ⇒ ต้องขอ timeout ยาวและเรียกแบบ background
        #    (ห้าม await ในลูป 5 วิ — จะหยุดเก็บ sample host ทั้ง 80 วิ)
        try:
            resp = await self._get("/system/df", timeout=150.0)
            return resp.json()
        except httpx.HTTPError as e:
            logger.warning("system df ล้มเหลว: %s", e)
            return None

    async def version(self) -> Optional[dict]:
        try:
            resp = await self._get("/version")
            return resp.json()
        except httpx.HTTPError:
            return None

    async def info(self) -> Optional[dict]:
        try:
            resp = await self._get("/info")
            return resp.json()
        except httpx.HTTPError:
            return None

    async def logs(self, container_id: str, tail: int = 1000, since: Optional[str] = None) -> list[dict]:
        params = {
            "stdout": "1",
            "stderr": "1",
            "timestamps": "1",
            "tail": str(max(1, min(tail, 5000))),
        }
        if since:
            params["since"] = since
        resp = await self._get(f"/containers/{container_id}/logs", params=params)
        return parse_log_bytes(resp.content)


# ---------------------------------------------------------------------------
# สูตรเดียวกับ `docker stats`
# ---------------------------------------------------------------------------
def compute_cpu_pct(stats: Optional[dict]) -> Optional[float]:
    if not stats:
        return None
    cpu = stats.get("cpu_stats") or {}
    pre = stats.get("precpu_stats") or {}
    try:
        total = cpu["cpu_usage"]["total_usage"]
        prev = pre["cpu_usage"]["total_usage"]
    except (KeyError, TypeError):
        return None
    sys_total = cpu.get("system_cpu_usage")
    sys_prev = pre.get("system_cpu_usage")
    if sys_total is None or not sys_prev or prev is None:
        return None
    cpu_delta = total - prev
    sys_delta = sys_total - sys_prev
    if cpu_delta < 0 or sys_delta <= 0:
        return None
    online = cpu.get("online_cpus") or len(cpu.get("cpu_usage", {}).get("percpu_usage") or []) or 1
    return round((cpu_delta / sys_delta) * online * 100, 2)


def compute_cpu_pct_with_prev(
    stats: Optional[dict],
    prev: Optional[tuple[int, int]],
) -> tuple[Optional[float], Optional[tuple[int, int]]]:
    """คำนวณ CPU% รองรับทั้ง 2-sample ปกติและ one-shot=true (เทียบกับ tick ก่อนหน้า)"""
    if not stats:
        return None, prev
    cpu = stats.get("cpu_stats") or {}
    total = (cpu.get("cpu_usage") or {}).get("total_usage")
    sys_total = cpu.get("system_cpu_usage")
    cur_sample = (total, sys_total) if (total is not None and sys_total is not None) else prev

    pct = compute_cpu_pct(stats)
    if pct is not None:
        return pct, cur_sample
    if prev is None or total is None or sys_total is None:
        return None, cur_sample
    prev_total, prev_sys = prev
    cpu_delta = total - prev_total
    sys_delta = sys_total - prev_sys
    if cpu_delta < 0 or sys_delta <= 0:
        return None, cur_sample
    online = cpu.get("online_cpus") or len((cpu.get("cpu_usage") or {}).get("percpu_usage") or []) or 1
    return round((cpu_delta / sys_delta) * online * 100, 2), cur_sample


def compute_memory(stats: Optional[dict]) -> tuple[Optional[int], Optional[int], Optional[float]]:
    """คืน (used, limit, pct) — used หัก cache/inactive_file ตาม cgroup v1/v2"""
    if not stats:
        return None, None, None
    mem = stats.get("memory_stats") or {}
    usage = mem.get("usage")
    limit = mem.get("limit")
    if usage is None:
        return None, limit, None
    inner = mem.get("stats") or {}
    cache = inner.get("cache")
    if cache is None:
        cache = inner.get("inactive_file") or 0
    used = max(usage - (cache or 0), 0)
    # limit มหาศาล (~1<<62) = ไม่ได้ตั้งเพดาน → pct ไม่มีความหมาย
    pct = round(used / limit * 100, 2) if limit and limit < (1 << 60) else None
    return used, limit, pct


def compute_net(stats: Optional[dict]) -> tuple[int, int]:
    if not stats:
        return 0, 0
    rx = tx = 0
    for item in (stats.get("networks") or {}).values():
        rx += item.get("rx_bytes") or 0
        tx += item.get("tx_bytes") or 0
    return rx, tx


def compute_blkio(stats: Optional[dict]) -> tuple[int, int]:
    if not stats:
        return 0, 0
    read = write = 0
    for entry in (stats.get("blkio_stats") or {}).get("io_service_bytes_recursive") or []:
        op = (entry.get("op") or "").lower()
        if op == "read":
            read += entry.get("value") or 0
        elif op == "write":
            write += entry.get("value") or 0
    return read, write


def _parse_health(inspect: Optional[dict], status_text: str, state: str) -> Optional[str]:
    # container ที่หยุดแล้วยังพก Health.Status ล่าสุด (เช่น "unhealthy") ติดมาใน inspect
    # ⇒ ถ้าไม่กรองด้วย state จะเอาเรื่องของรอบก่อนมารายงานว่าตอนนี้ผิดปกติ
    if state != "running":
        return None
    if inspect:
        health = ((inspect.get("State") or {}).get("Health") or {}).get("Status")
        if health:
            return health
    if "(healthy)" in status_text:
        return "healthy"
    if "(unhealthy)" in status_text:
        return "unhealthy"
    if "(health: starting)" in status_text:
        return "starting"
    return None


def normalize_container(
    listing: dict,
    inspect: Optional[dict],
    stats: Optional[dict],
    cpu_pct_override: Optional[float] = None,
) -> dict:
    """รวมข้อมูล listing + inspect + stats → รูปแบบที่หน้าเว็บใช้ (ทุก container บนเครื่อง)"""
    cid = listing.get("Id") or ""
    labels = listing.get("Labels") or {}
    state = listing.get("State") or "unknown"
    status_text = listing.get("Status") or ""
    name = (listing.get("Names") or [""])[0].lstrip("/") or cid[:12]
    st = (inspect or {}).get("State") or {}
    stack = labels.get("com.docker.stack.namespace")
    project = labels.get("com.docker.compose.project")
    service = labels.get("com.docker.swarm.service.name") or labels.get("com.docker.compose.service")
    cpu = cpu_pct_override if cpu_pct_override is not None else compute_cpu_pct(stats)
    mem_used, mem_limit, mem_pct = compute_memory(stats)
    net_rx, net_tx = compute_net(stats)
    blk_read, blk_write = compute_blkio(stats)
    return {
        "id": cid[:12],
        "full_id": cid,
        "name": name,
        "image": listing.get("Image"),
        "image_id": listing.get("ImageID"),
        "state": state,
        "status_text": status_text,
        "health": _parse_health(inspect, status_text, state),
        "exit_code": st.get("ExitCode") if inspect else None,
        "oom_killed": bool(st.get("OOMKilled")) if inspect else False,
        "restart_count": (inspect or {}).get("RestartCount"),
        "started_at": st.get("StartedAt") if inspect else None,
        "finished_at": st.get("FinishedAt") if inspect else None,
        "stack": stack,
        "project": project,
        "service": service,
        "cpu_pct": cpu,
        "mem_used": mem_used,
        "mem_limit": mem_limit,
        "mem_pct": mem_pct,
        "net_rx": net_rx,
        "net_tx": net_tx,
        "blk_read": blk_read,
        "blk_write": blk_write,
        "pids": ((stats or {}).get("pids_stats") or {}).get("current"),
    }


def parse_system_df(data: Optional[dict]) -> Optional[dict]:
    """docker system df → 4 ก้อน (รองรับ usage block + legacy lists)

    ⚠️ Docker 29 ตอบ key **เอกพจน์** (`ImageUsage`/`ContainerUsage`/`VolumeUsage`/
       `BuildCacheUsage`) ไม่ใช่พหูพจน์แบบที่เอกสาร 1.52 เขียน — เจอของจริง 1 ธ.ค. 2026
       (อ่านแค่พหูพจน์ ⇒ ตกไป legacy ที่บวก Size ของทุก image ซ้ำ layer = 290 GB แทน 47 GB)
    """
    if not data:
        return None

    def _usage(key: str, legacy_size, legacy_reclaim, legacy_count):
        u = data.get(key) or data.get(key.replace("Usage", "sUsage"))  # ImageUsage / ImagesUsage
        if isinstance(u, dict) and u:
            return {
                "bytes": u.get("TotalSize"),
                "reclaimable": u.get("Reclaimable"),
                "count": u.get("TotalCount"),
            }
        return {"bytes": legacy_size, "reclaimable": legacy_reclaim, "count": legacy_count}

    images = data.get("Images") or []
    containers = data.get("Containers") or []
    volumes = data.get("Volumes") or []
    build = data.get("BuildCache") or []

    # legacy: LayersSize คือขนาดรวมหลังหัก layer ที่แชร์กัน (ห้ามบวก Size ทุก image)
    images_size = data.get("LayersSize") or sum(i.get("Size") or 0 for i in images)
    images_reclaim = min(
        sum(i.get("Size") or 0 for i in images if (i.get("Containers") in (0, -1)) or (i.get("Containers") or 0) <= 0),
        images_size,
    )
    containers_size = sum(c.get("SizeRw") or 0 for c in containers)
    containers_reclaim = sum(c.get("SizeRw") or 0 for c in containers if c.get("State") != "running")
    volumes_size = sum((v.get("UsageData") or {}).get("Size") or 0 for v in volumes)
    volumes_reclaim = sum(
        (v.get("UsageData") or {}).get("Size") or 0
        for v in volumes if ((v.get("UsageData") or {}).get("RefCount") == 0)
    )
    build_size = sum(b.get("Size") or 0 for b in build)
    build_reclaim = sum(b.get("Size") or 0 for b in build if not b.get("InUse"))

    return {
        "images": _usage("ImageUsage", images_size, images_reclaim, len(images)),
        "containers": _usage("ContainerUsage", containers_size, containers_reclaim, len(containers)),
        "volumes": _usage("VolumeUsage", volumes_size, volumes_reclaim, len(volumes)),
        "build_cache": _usage("BuildCacheUsage", build_size, build_reclaim, len(build)),
    }
