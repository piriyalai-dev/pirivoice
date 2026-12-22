/**
 * 🖥️ Types ของหน้าสถานะเซิร์ฟเวอร์ — ตรงกับ `backend/models/monitor_schemas.py`
 *
 * ⚠️ ทุกตัวเลขเป็น `number | null` — "ไม่รู้" ต้องเรนเดอร์เป็น `—` ไม่ใช่ 0
 */

export type MonitorWindow = '15m' | '1h' | '24h' | '7d' | '30d'
export type MonitorStatus = 'ok' | 'warn' | 'critical' | 'unknown'
export type MonitorTone = 'ok' | 'warn' | 'danger' | 'neutral'

export interface MonitorProbe {
  ok: boolean | null
  status: number | null
  latency_ms: number | null
  error: string | null
  ts: string | null
}

export interface MonitorDiskEntry {
  mount: string
  fstype?: string
  source?: string
  total_bytes?: number | null
  used_bytes?: number | null
  free_bytes?: number | null
  used_pct?: number | null
  inode_pct?: number | null
}

export interface MonitorNetEntry {
  iface: string
  rx_bps?: number | null
  tx_bps?: number | null
  rx_total?: number | null
  tx_total?: number | null
  rx_drops?: number | null
  tx_drops?: number | null
  rx_errs?: number | null
  tx_errs?: number | null
}

export interface MonitorTcpStates {
  established?: number
  syn_sent?: number
  syn_recv?: number
  fin_wait1?: number
  fin_wait2?: number
  time_wait?: number
  close?: number
  close_wait?: number
  last_ack?: number
  listen?: number
  closing?: number
  total?: number
  [key: string]: number | undefined
}

export interface MonitorHost {
  ts: string | null
  uptime_seconds: number | null
  cpu_pct: number | null
  per_core: Array<{ core?: number; pct?: number | null }> | null
  cpu_user: number | null
  cpu_system: number | null
  cpu_iowait: number | null
  cpu_steal: number | null
  load1: number | null
  load5: number | null
  load15: number | null
  mem_total: number | null
  mem_used: number | null
  mem_available: number | null
  mem_cache: number | null
  swap_total: number | null
  swap_used: number | null
  swap_in_bps: number | null
  swap_out_bps: number | null
  net_rx_bps: number | null
  net_tx_bps: number | null
  io_read_bps: number | null
  io_write_bps: number | null
  io_read_iops: number | null
  io_write_iops: number | null
  disks: MonitorDiskEntry[]
  net: MonitorNetEntry[]
  tcp: MonitorTcpStates
  fd_open: number | null
  fd_max: number | null
  oom_kills: number | null
  reboot_required: boolean | null
  ntp_synced: boolean | null
}

export interface MonitorContainer {
  id: string
  full_id: string | null
  name: string
  image: string | null
  image_id: string | null
  state: string
  status_text: string | null
  health: string | null
  exit_code: number | null
  oom_killed: boolean
  restart_count: number | null
  started_at: string | null
  finished_at: string | null
  stack: string | null
  project: string | null
  service: string | null
  cpu_pct: number | null
  mem_used: number | null
  mem_limit: number | null
  mem_pct: number | null
  net_rx: number | null
  net_tx: number | null
  blk_read: number | null
  blk_write: number | null
  pids: number | null
  restarts_24h: number | null
}

export interface MonitorDfItem {
  bytes: number | null
  reclaimable: number | null
  count: number | null
}

export interface MonitorDf {
  images: MonitorDfItem
  containers: MonitorDfItem
  volumes: MonitorDfItem
  build_cache: MonitorDfItem
}

export interface MonitorSnapshot {
  updated_at: string | null
  stale: boolean
  host: MonitorHost
  containers: MonitorContainer[]
  df: MonitorDf | null
  host_info: Record<string, unknown>
  probe: MonitorProbe | null
}

export interface MonitorSpark {
  cpu: Array<number | null>
  mem: Array<number | null>
  disk: Array<number | null>
  api: Array<number | null>
}

export interface MonitorHealth {
  status: MonitorStatus
  data_available: boolean
  stale: boolean
  updated_at: string | null
  cpu_pct: number | null
  mem_pct: number | null
  disk_pct: number | null
  api_p95_ms: number | null
  containers_running: number
  containers_exited: number
  containers_total: number
  issues: string[]
  spark: MonitorSpark
}

export interface MonitorHostSeries {
  window: MonitorWindow
  resolution_seconds: number | null
  timestamps: string[]
  cpu: Array<number | null>
  cpu_user: Array<number | null>
  cpu_system: Array<number | null>
  cpu_iowait: Array<number | null>
  cpu_steal: Array<number | null>
  load1: Array<number | null>
  mem_used: Array<number | null>
  mem_total: Array<number | null>
  mem_cache: Array<number | null>
  swap_used: Array<number | null>
  swap_total: Array<number | null>
  net_rx_bps: Array<number | null>
  net_tx_bps: Array<number | null>
  io_read_bps: Array<number | null>
  io_write_bps: Array<number | null>
  disk_max_used_pct: Array<number | null>
  disk_free_bytes: Array<number | null>
  per_core: Record<string, Array<number | null>> | null
  disk_forecast_days: number | null
}

export interface MonitorContainers {
  updated_at: string | null
  stale: boolean
  total: number
  items: MonitorContainer[]
}

export interface MonitorLogLine {
  ts: string | null
  stream: string | null
  text: string
}

export interface MonitorLogs {
  container: string
  truncated: boolean
  lines: MonitorLogLine[]
}

export interface MonitorInspect {
  id: string
  name: string
  image: string | null
  image_id: string | null
  created: string | null
  platform: string | null
  state: Record<string, unknown>
  labels: Record<string, unknown>
  env_keys: string[]
  mounts: Array<Record<string, unknown>>
  networks: Record<string, unknown>
  restart_policy: Record<string, unknown> | null
}

export interface MonitorStorage {
  stale: boolean
  df: MonitorDf | null
}

export interface MonitorEvent {
  id: number
  ts: string | null
  kind: string
  severity: string
  entity: string
  title: string
  detail: Record<string, unknown>
}

export interface MonitorEvents {
  items: MonitorEvent[]
}

export interface MonitorHostInfo {
  payload: Record<string, unknown>
  updated_at: string | null
}

export type MonitorTabKey = 'overview' | 'host' | 'docker' | 'apm' | 'db' | 'jobs' | 'logs'

export type MonitorEnvironmentKey = 'production' | 'staging' | 'unknown'

export interface MonitorEnvironmentInfo {
  key: MonitorEnvironmentKey
  label: string
}

export interface MonitorTabSpec {
  key: string
  label: string
  mobileLabel?: string
  badgeCount?: number
  badgeTone?: 'warn' | 'bad' | 'blue' | 'mint'
}

export interface MonitorTabExtension extends MonitorTabSpec {
  enabled: boolean
}

// ============================================================
// 🆕 Phase 3–4 — APM / DB / diagnostics / backup / probes / traffic
// ============================================================
export interface MonitorEndpointStat {
  path: string
  count: number
  errors: number
  avg_ms: number | null
  max_ms: number | null
}

export interface MonitorApm {
  window: MonitorWindow
  requests: number
  rps: number | null
  peak_rps: number | null
  errors_4xx: number
  errors_5xx: number
  error_rate: number | null
  p50_ms: number | null
  p95_ms: number | null
  p99_ms: number | null
  eventloop_max_ms: number | null
  eventloop_avg_ms: number | null
  percentile_window_hours: number
  timestamps: string[]
  series_p50: Array<number | null>
  series_p95: Array<number | null>
  series_p99: Array<number | null>
  volume: number[]
  endpoints: MonitorEndpointStat[]
}

export interface MonitorSlowRequest {
  id: number
  ts: string | null
  method: string
  path: string
  status: number
  total_ms: number
  db_ms: number
  app_ms: number
  query_count: number
  ip: string | null
}

export interface MonitorSlowRequests {
  items: MonitorSlowRequest[]
}

export interface MonitorDbConnections {
  active: number
  idle: number
  idle_in_transaction: number
  total: number
  max_connections: number
  pool_size: number
  pool_idle: number
  pool_max: number
}

export interface MonitorDbLock {
  pid: number
  state: string | null
  wait_ms: number | null
  blocked_by: number[]
  query: string
}

export interface MonitorDbQuery {
  query_hash: string
  sample: string
  calls: number
  total_ms: number
  mean_ms: number
  max_ms: number
  errors: number
}

export interface MonitorDbTable {
  name: string
  total_bytes: number
  seq_scan: number
  idx_scan: number
  live_tup: number
}

export interface MonitorDb {
  connections: MonitorDbConnections
  cache_hit_ratio: number | null
  locks: MonitorDbLock[]
  long_queries: MonitorDbLock[]
  top_queries: MonitorDbQuery[]
  tables: MonitorDbTable[]
}

export type MonitorDiagSeverity = 'critical' | 'warn' | 'info'

export interface MonitorDiagnostic {
  code: string
  severity: MonitorDiagSeverity
  title: string
  detail: string
  action_tab: string
}

export interface MonitorDiagnostics {
  items: MonitorDiagnostic[]
}

export interface MonitorBackupReport {
  id: number
  ts: string | null
  job: string
  status: string
  size_bytes: number | null
  duration_s: number | null
  remote: string | null
  detail: Record<string, unknown>
}

export interface MonitorBackups {
  items: MonitorBackupReport[]
}

export interface MonitorProbeTarget {
  target: string
  ts: string | null
  ok: boolean | null
  status: number | null
  latency_ms: number | null
  ssl_days_left: number | null
  error: string | null
}

export interface MonitorProbes {
  items: MonitorProbeTarget[]
}

export interface MonitorTrafficHour {
  ts: string
  total: number
  s401: number
  s403: number
  s404: number
}

export interface MonitorTrafficIp {
  ip: string
  count: number
}

export interface MonitorTraffic {
  hourly: MonitorTrafficHour[]
  top_ips: MonitorTrafficIp[]
}
