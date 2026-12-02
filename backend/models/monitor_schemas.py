"""🖥️ Pydantic schemas ของหน้าสถานะเซิร์ฟเวอร์ (admin-only)

ทุก numeric เป็น `Optional` — ถ้า collector ยังไม่ส่งข้อมูลต้องเป็น `—` ไม่ใช่ 0
(กฎ "empty ≠ broken ≠ still-loading" ของ frontend)
"""
from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel

MonitorStatus = Literal["ok", "warn", "critical", "unknown"]


class MonitorProbeOut(BaseModel):
    ok: Optional[bool] = None
    status: Optional[int] = None
    latency_ms: Optional[float] = None
    error: Optional[str] = None
    ts: Optional[str] = None


class MonitorHostLive(BaseModel):
    ts: Optional[str] = None
    uptime_seconds: Optional[float] = None
    cpu_pct: Optional[float] = None
    per_core: Optional[list[Any]] = None
    cpu_user: Optional[float] = None
    cpu_system: Optional[float] = None
    cpu_iowait: Optional[float] = None
    cpu_steal: Optional[float] = None
    load1: Optional[float] = None
    load5: Optional[float] = None
    load15: Optional[float] = None
    mem_total: Optional[int] = None
    mem_used: Optional[int] = None
    mem_available: Optional[int] = None
    mem_cache: Optional[int] = None
    swap_total: Optional[int] = None
    swap_used: Optional[int] = None
    swap_in_bps: Optional[float] = None
    swap_out_bps: Optional[float] = None
    net_rx_bps: Optional[float] = None
    net_tx_bps: Optional[float] = None
    io_read_bps: Optional[float] = None
    io_write_bps: Optional[float] = None
    io_read_iops: Optional[float] = None
    io_write_iops: Optional[float] = None
    disks: list[dict[str, Any]] = []
    net: list[dict[str, Any]] = []
    tcp: dict[str, Any] = {}
    fd_open: Optional[int] = None
    fd_max: Optional[int] = None
    oom_kills: Optional[int] = None
    reboot_required: Optional[bool] = None
    ntp_synced: Optional[bool] = None


class MonitorContainerOut(BaseModel):
    id: str
    full_id: Optional[str] = None
    name: str
    image: Optional[str] = None
    image_id: Optional[str] = None
    state: str = "unknown"
    status_text: Optional[str] = None
    health: Optional[str] = None
    exit_code: Optional[int] = None
    oom_killed: bool = False
    restart_count: Optional[int] = None
    started_at: Optional[str] = None
    finished_at: Optional[str] = None
    stack: Optional[str] = None
    project: Optional[str] = None
    service: Optional[str] = None
    cpu_pct: Optional[float] = None
    mem_used: Optional[int] = None
    mem_limit: Optional[int] = None
    mem_pct: Optional[float] = None
    net_rx: Optional[int] = None
    net_tx: Optional[int] = None
    blk_read: Optional[int] = None
    blk_write: Optional[int] = None
    pids: Optional[int] = None
    restarts_24h: Optional[int] = None


class MonitorDfItem(BaseModel):
    bytes: Optional[int] = None
    reclaimable: Optional[int] = None
    count: Optional[int] = None


class MonitorDfOut(BaseModel):
    images: MonitorDfItem
    containers: MonitorDfItem
    volumes: MonitorDfItem
    build_cache: MonitorDfItem


class MonitorSnapshotOut(BaseModel):
    updated_at: Optional[str] = None
    stale: bool = False
    host: MonitorHostLive
    containers: list[MonitorContainerOut]
    df: Optional[MonitorDfOut] = None
    host_info: dict[str, Any] = {}
    probe: Optional[MonitorProbeOut] = None


class MonitorSparkOut(BaseModel):
    cpu: list[Optional[float]] = []
    mem: list[Optional[float]] = []
    disk: list[Optional[float]] = []
    api: list[Optional[float]] = []


class MonitorHealthOut(BaseModel):
    status: MonitorStatus = "unknown"
    data_available: bool = False
    stale: bool = False
    updated_at: Optional[str] = None
    cpu_pct: Optional[float] = None
    mem_pct: Optional[float] = None
    disk_pct: Optional[float] = None
    api_p95_ms: Optional[float] = None
    containers_running: int = 0
    containers_exited: int = 0
    containers_total: int = 0
    issues: list[str] = []
    spark: MonitorSparkOut = MonitorSparkOut()


class MonitorHostSeriesOut(BaseModel):
    window: str
    resolution_seconds: Optional[int] = None
    timestamps: list[str] = []
    cpu: list[Optional[float]] = []
    cpu_user: list[Optional[float]] = []
    cpu_system: list[Optional[float]] = []
    cpu_iowait: list[Optional[float]] = []
    cpu_steal: list[Optional[float]] = []
    load1: list[Optional[float]] = []
    mem_used: list[Optional[int]] = []
    mem_total: list[Optional[int]] = []
    mem_cache: list[Optional[int]] = []
    swap_used: list[Optional[int]] = []
    swap_total: list[Optional[int]] = []
    net_rx_bps: list[Optional[float]] = []
    net_tx_bps: list[Optional[float]] = []
    io_read_bps: list[Optional[float]] = []
    io_write_bps: list[Optional[float]] = []
    disk_max_used_pct: list[Optional[float]] = []
    disk_free_bytes: list[Optional[int]] = []
    per_core: Optional[dict[str, list[Optional[float]]]] = None
    disk_forecast_days: Optional[float] = None


class MonitorContainersOut(BaseModel):
    updated_at: Optional[str] = None
    stale: bool = False
    total: int = 0
    items: list[MonitorContainerOut] = []


class MonitorLogLineOut(BaseModel):
    ts: Optional[str] = None
    stream: Optional[str] = None
    text: str


class MonitorLogsOut(BaseModel):
    container: str
    truncated: bool = False
    lines: list[MonitorLogLineOut] = []


class MonitorInspectOut(BaseModel):
    id: str
    name: str
    image: Optional[str] = None
    image_id: Optional[str] = None
    created: Optional[str] = None
    platform: Optional[str] = None
    state: dict[str, Any] = {}
    labels: dict[str, Any] = {}
    env_keys: list[str] = []
    mounts: list[dict[str, Any]] = []
    networks: dict[str, Any] = {}
    restart_policy: Optional[dict[str, Any]] = None


class MonitorStorageOut(BaseModel):
    stale: bool = False
    df: Optional[MonitorDfOut] = None


class MonitorEventOut(BaseModel):
    id: int
    ts: Optional[str] = None
    kind: str
    severity: str
    entity: str
    title: str
    detail: dict[str, Any] = {}


class MonitorEventsOut(BaseModel):
    items: list[MonitorEventOut] = []


class MonitorHostInfoOut(BaseModel):
    payload: dict[str, Any] = {}
    updated_at: Optional[str] = None


# ============================================================
# 🆕 Phase 3–4 — APM / DB / diagnostics / backup / probes / traffic
# ============================================================
class MonitorEndpointStat(BaseModel):
    path: str
    count: int = 0
    errors: int = 0
    avg_ms: Optional[float] = None
    max_ms: Optional[float] = None


class MonitorApmOut(BaseModel):
    window: str
    requests: int = 0
    rps: Optional[float] = None
    peak_rps: Optional[float] = None
    errors_4xx: int = 0
    errors_5xx: int = 0
    error_rate: Optional[float] = None
    p50_ms: Optional[float] = None
    p95_ms: Optional[float] = None
    p99_ms: Optional[float] = None
    eventloop_max_ms: Optional[float] = None
    eventloop_avg_ms: Optional[float] = None
    percentile_window_hours: int = 24
    timestamps: list[str] = []
    series_p50: list[Optional[float]] = []
    series_p95: list[Optional[float]] = []
    series_p99: list[Optional[float]] = []
    volume: list[int] = []
    endpoints: list[MonitorEndpointStat] = []


class MonitorSlowRequestOut(BaseModel):
    id: int
    ts: Optional[str] = None
    method: str
    path: str
    status: int
    total_ms: float
    db_ms: float
    app_ms: float
    query_count: int
    ip: Optional[str] = None


class MonitorSlowRequestsOut(BaseModel):
    items: list[MonitorSlowRequestOut] = []


class MonitorDbConnectionsOut(BaseModel):
    active: int = 0
    idle: int = 0
    idle_in_transaction: int = 0
    total: int = 0
    max_connections: int = 0
    pool_size: int = 0
    pool_idle: int = 0
    pool_max: int = 0


class MonitorDbLockOut(BaseModel):
    pid: int
    state: Optional[str] = None
    wait_ms: Optional[float] = None
    blocked_by: list[int] = []
    query: str = ''


class MonitorDbQueryOut(BaseModel):
    query_hash: str
    sample: str
    calls: int = 0
    total_ms: float = 0
    mean_ms: float = 0
    max_ms: float = 0
    errors: int = 0


class MonitorDbTableOut(BaseModel):
    name: str
    total_bytes: int = 0
    seq_scan: int = 0
    idx_scan: int = 0
    live_tup: int = 0


class MonitorDbOut(BaseModel):
    connections: MonitorDbConnectionsOut
    cache_hit_ratio: Optional[float] = None
    locks: list[MonitorDbLockOut] = []
    long_queries: list[MonitorDbLockOut] = []
    top_queries: list[MonitorDbQueryOut] = []
    tables: list[MonitorDbTableOut] = []


class MonitorDiagnosticOut(BaseModel):
    code: str
    severity: Literal["critical", "warn", "info"]
    title: str
    detail: str = ''
    action_tab: str = 'host'


class MonitorDiagnosticsOut(BaseModel):
    items: list[MonitorDiagnosticOut] = []


class MonitorBackupReportIn(BaseModel):
    job: str
    status: str
    size_bytes: Optional[int] = None
    duration_s: Optional[float] = None
    remote: Optional[str] = None
    detail: dict[str, Any] = {}


class MonitorBackupReportOut(BaseModel):
    id: int
    ts: Optional[str] = None
    job: str
    status: str
    size_bytes: Optional[int] = None
    duration_s: Optional[float] = None
    remote: Optional[str] = None
    detail: dict[str, Any] = {}


class MonitorBackupsOut(BaseModel):
    items: list[MonitorBackupReportOut] = []


class MonitorProbeTargetOut(BaseModel):
    target: str
    ts: Optional[str] = None
    ok: Optional[bool] = None
    status: Optional[int] = None
    latency_ms: Optional[float] = None
    ssl_days_left: Optional[int] = None
    error: Optional[str] = None


class MonitorProbesOut(BaseModel):
    items: list[MonitorProbeTargetOut] = []


class MonitorTrafficHourOut(BaseModel):
    ts: str
    total: int = 0
    s401: int = 0
    s403: int = 0
    s404: int = 0


class MonitorTrafficIpOut(BaseModel):
    ip: str
    count: int = 0


class MonitorTrafficOut(BaseModel):
    hourly: list[MonitorTrafficHourOut] = []
    top_ips: list[MonitorTrafficIpOut] = []
