/**
 * 🖥️ ตัวจัดรูปแบบของหน้า monitoring — pure functions (unit test ครอบ)
 *
 * กฎ: ค่า `null`/`undefined` ต้องได้ `—` เสมอ (ห้ามแทนด้วย 0 ซึ่งโกหก)
 */
import { fmtDateTime, fmtDateTimeSec } from '@/datetime'
import type {
  MonitorContainer,
  MonitorDiagnostic,
  MonitorEnvironmentInfo,
  MonitorHealth,
  MonitorHost,
  MonitorHostSeries,
  MonitorProbeTarget,
  MonitorSnapshot,
  MonitorTabKey,
  MonitorTone,
  MonitorWindow,
} from '@/types/monitor'

const DASH = '—'

export const ALLOWED_ACTION_TABS: readonly MonitorTabKey[] = [
  'overview',
  'host',
  'docker',
  'apm',
  'db',
  'jobs',
]

export function isInvalidNumber(value: number | null | undefined): value is null | undefined {
  return value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)
}

export function isMissingTimestamp(iso: string | null | undefined): boolean {
  if (!iso || typeof iso !== 'string') return true
  const trimmed = iso.trim()
  if (!trimmed || trimmed.startsWith('0001-01-01')) return true
  return Number.isNaN(new Date(trimmed).getTime())
}

export function fmtTimestampBkk(iso: string | null | undefined, withSeconds = true): string {
  if (isMissingTimestamp(iso)) return DASH
  return withSeconds ? fmtDateTimeSec(iso!) : fmtDateTime(iso!)
}

export function fmtTimeShortBkk(iso: string | null | undefined): string {
  if (isMissingTimestamp(iso)) return DASH
  const d = new Date(iso!)
  return d.toLocaleTimeString('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function fmtBytes(value: number | null | undefined, digits = 1): string {
  if (isInvalidNumber(value)) return DASH
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let v = Math.abs(value)
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i += 1
  }
  const sign = value < 0 ? '-' : ''
  return `${sign}${v.toFixed(i === 0 ? 0 : digits)} ${units[i]}`
}

/**
 * bits/วินาที → หน่วยอ่านง่าย (bps / Kbps / Mbps / Gbps)
 * ⚠️ backend `procs.py` คูณ 8 เป็น bit/s แล้ว ดังนั้นใช้ตัวนี้ตรง ๆ ไม่ต้องคูณซ้ำ
 */
export function fmtBitsPerSecond(bps: number | null | undefined): string {
  if (isInvalidNumber(bps)) return DASH
  const units = ['bps', 'Kbps', 'Mbps', 'Gbps']
  let v = Math.abs(bps)
  let i = 0
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000
    i += 1
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

/** แปลง bits/s → KiB/s อย่างซื่อสัตย์ (ต้องหารทั้ง 8 บิตและ 1024 ไบต์) */
export function bpsToKiBPerSec(bps: number | null | undefined): number | null {
  if (isInvalidNumber(bps)) return null
  return bps / 8 / 1024
}

export function fmtPct(value: number | null | undefined, digits = 1): string {
  if (isInvalidNumber(value)) return DASH
  return `${value.toFixed(digits)}%`
}

export function fmtNum(value: number | null | undefined): string {
  if (isInvalidNumber(value)) return DASH
  return value.toLocaleString('en-US')
}

export function fmtDecimal(value: number | null | undefined, digits = 2): string {
  if (isInvalidNumber(value)) return DASH
  return value.toFixed(digits)
}

export function windowLabelTh(w: MonitorWindow): string {
  const labels: Record<MonitorWindow, string> = {
    '15m': '15 นาที',
    '1h': '1 ชั่วโมง',
    '24h': '24 ชั่วโมง',
    '7d': '7 วัน',
    '30d': '30 วัน',
  }
  return labels[w]
}

function hostLooksStaging(host: string): boolean {
  if (!host) return false
  if (
    host.includes('staging') ||
    host.includes('stg') ||
    host.includes('dev') ||
    host.includes('localhost') ||
    host.includes('127.0.0.1')
  ) {
    return true
  }
  return host
    .split(/[.:]/)
    .some((label) => label === 'test' || label.endsWith('-test') || label.startsWith('test-'))
}

export function detectMonitorEnvironment(
  hostOrOrigin?: string | null,
  hostInfo?: Record<string, unknown> | null,
): MonitorEnvironmentInfo {
  const hint = (
    typeof hostInfo?.environment === 'string'
      ? hostInfo.environment
      : typeof hostInfo?.env === 'string'
        ? hostInfo.env
        : ''
  )
    .toLowerCase()
    .trim()
  if (hint) {
    if (hint.includes('staging') || hint.includes('stg') || hint.includes('dev')) {
      return { key: 'staging', label: 'Staging' }
    }
    if (hint.includes('prod')) return { key: 'production', label: 'Production' }
  }
  const host = (hostOrOrigin ?? '').toLowerCase().trim()
  if (!hint && !host) return { key: 'unknown', label: 'ไม่ทราบสภาพแวดล้อม' }
  if (hostLooksStaging(host)) return { key: 'staging', label: 'Staging' }
  if (host.includes('prod') || host.includes('pirivoice') || host.includes('prsc')) {
    return { key: 'production', label: 'Production' }
  }
  return { key: 'unknown', label: 'ไม่ทราบสภาพแวดล้อม' }
}

/** ปกปิด IP บางส่วนโดยปริยายเพื่อความเป็นส่วนตัว */
export function maskIpAddress(ip: string | null | undefined): string {
  if (!ip || typeof ip !== 'string' || !ip.trim()) return DASH
  const clean = ip.trim()
  if (clean.includes(':')) {
    const parts = clean.split(':').filter(Boolean)
    return parts.length >= 2 ? `${parts[0]}:${parts[1]}::***` : '***'
  }
  const octets = clean.split('.')
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.${octets[2]}.***`
  }
  return '***'
}

/** ปิดบัง secret/token/credential ก่อนแสดงหรือคัดลอก */
export function redactSensitiveText(text: string): string {
  if (!text) return ''
  return text
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]')
    .replace(
      /((?:postgres|postgresql|redis|amqp|mysql):\/\/[^:\s/]+:)[^@\s]+(@)/gi,
      '$1[REDACTED]$2',
    )
    .replace(
      /(\b(?:password|passwd|secret|token|api[_-]?key|authorization|cookie)\s*[:=]\s*)([^\s,;]+)/gi,
      '$1[REDACTED]',
    )
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_JWT]')
}

export function resolveActionTab(actionTab: string | null | undefined): MonitorTabKey | null {
  if (!actionTab) return null
  const trimmed = actionTab.trim()
  return (ALLOWED_ACTION_TABS as readonly string[]).includes(trimmed)
    ? (trimmed as MonitorTabKey)
    : null
}

export interface MonitorTriageItem {
  id: string
  code: string
  severity: 'critical' | 'warn' | 'maintenance'
  title: string
  detail: string
  resource: string
  environment: string
  actionTab: MonitorTabKey | null
  actionFilter?: string
  rawActionTab?: string
}

function inferDiagMeta(d: MonitorDiagnostic): {
  resource: string
  actionTab: MonitorTabKey | null
  actionFilter?: string
} {
  const code = (d.code || '').toLowerCase()
  const title = `${d.title} ${d.detail}`.toLowerCase()
  let actionTab = resolveActionTab(d.action_tab)
  let actionFilter: string | undefined
  let resource = 'system'

  if (code.includes('backup') || title.includes('สำรอง')) {
    resource = 'backup'
    if (!actionTab) actionTab = 'jobs'
  } else if (code.includes('reboot') || title.includes('รีบูต')) {
    resource = 'host-reboot'
    if (!actionTab) actionTab = 'host'
  } else if (code.includes('probe')) {
    resource = 'probes'
    if (!actionTab) actionTab = 'jobs'
  } else if (
    code.includes('disk') ||
    code.includes('cpu') ||
    code.includes('mem') ||
    code.includes('oom')
  ) {
    resource = code.includes('disk') ? 'host-disk' : code.includes('mem') ? 'host-mem' : 'host-cpu'
    if (!actionTab) actionTab = 'host'
  } else if (code.includes('db') || code.includes('lock') || code.includes('pool')) {
    resource = 'database'
    if (!actionTab) actionTab = 'db'
  } else if (
    code.includes('apm') ||
    code.includes('5xx') ||
    code.includes('latency') ||
    code.includes('eventloop')
  ) {
    resource = 'apm'
    if (!actionTab) actionTab = 'apm'
  } else if (code.includes('container') || code.includes('docker') || code.includes('exit')) {
    resource = 'docker'
    if (!actionTab) actionTab = 'docker'
    actionFilter = 'odd'
  }

  return { resource, actionTab, actionFilter }
}

function inferHealthIssueMeta(issue: string): {
  code: string
  resource: string
  severity: 'critical' | 'warn'
  actionTab: MonitorTabKey | null
  actionFilter?: string
} {
  const lower = issue.toLowerCase()
  if (lower.includes('probe') || lower.includes('http') || lower.includes('ปลายทาง')) {
    return { code: 'probe_issue', resource: 'probes', severity: 'critical', actionTab: 'jobs' }
  }
  if (lower.includes('backup') || lower.includes('สำรอง')) {
    return { code: 'backup_issue', resource: 'backup', severity: 'warn', actionTab: 'jobs' }
  }
  if (lower.includes('disk') || lower.includes('ดิสก์')) {
    return { code: 'disk_high', resource: 'host-disk', severity: 'warn', actionTab: 'host' }
  }
  if (lower.includes('cpu')) {
    return { code: 'cpu_high', resource: 'host-cpu', severity: 'warn', actionTab: 'host' }
  }
  if (lower.includes('mem') || lower.includes('ram') || lower.includes('หน่วยความจำ')) {
    return { code: 'mem_high', resource: 'host-mem', severity: 'warn', actionTab: 'host' }
  }
  if (
    lower.includes('unhealthy') ||
    lower.includes('restarting') ||
    lower.includes('container') ||
    lower.includes('exit')
  ) {
    return {
      code: 'container_issue',
      resource: 'docker',
      severity: lower.includes('unhealthy') ? 'critical' : 'warn',
      actionTab: 'docker',
      actionFilter: 'odd',
    }
  }
  return {
    code: `issue:${lower.slice(0, 32)}`,
    resource: 'system',
    severity: 'warn',
    actionTab: null,
  }
}

/** รวมและตัดซ้ำเหตุการณ์จาก health + diagnostics + reboot flag โดยคง maintenance แยกจาก warn */
export function buildTriageItems(input: {
  healthIssues?: readonly string[]
  diagnostics?: readonly MonitorDiagnostic[]
  rebootRequired?: boolean | null
  environmentLabel: string
}): MonitorTriageItem[] {
  const env = input.environmentLabel || 'unknown'
  const byKey = new Map<string, MonitorTriageItem>()

  const rank: Record<MonitorTriageItem['severity'], number> = {
    critical: 0,
    warn: 1,
    maintenance: 2,
  }

  for (const d of input.diagnostics ?? []) {
    const meta = inferDiagMeta(d)
    const sev: MonitorTriageItem['severity'] =
      d.severity === 'critical' ? 'critical' : d.severity === 'info' ? 'maintenance' : 'warn'
    const code = d.code || d.title.toLowerCase()
    const key = `${code}::${meta.resource}::${env}`
    if (!byKey.has(key)) {
      byKey.set(key, {
        id: key,
        code,
        severity: sev,
        title: d.title,
        detail: d.detail,
        resource: meta.resource,
        environment: env,
        actionTab: meta.actionTab,
        actionFilter: meta.actionFilter,
        rawActionTab: d.action_tab,
      })
    }
  }

  for (const issue of input.healthIssues ?? []) {
    const meta = inferHealthIssueMeta(issue)
    const key = `${meta.code}::${meta.resource}::${env}`
    if (!byKey.has(key)) {
      byKey.set(key, {
        id: key,
        code: meta.code,
        severity: meta.severity,
        title: issue,
        detail: 'ตรวจพบจากสรุปสุขภาพระบบ',
        resource: meta.resource,
        environment: env,
        actionTab: meta.actionTab,
        actionFilter: meta.actionFilter,
      })
    }
  }

  if (input.rebootRequired) {
    const key = `reboot_required::host-reboot::${env}`
    if (!byKey.has(key)) {
      byKey.set(key, {
        id: key,
        code: 'reboot_required',
        severity: 'maintenance',
        title: 'เครื่องแจ้งว่าต้องรีบูต',
        detail: 'วางแผนช่วงบำรุงรักษาและตรวจบริการที่ใช้เครื่องร่วมกันก่อนรีบูต',
        resource: 'host-reboot',
        environment: env,
        actionTab: 'host',
      })
    }
  }

  return Array.from(byKey.values()).sort((a, b) => rank[a.severity] - rank[b.severity])
}

export function normalizeHealth(
  raw: Partial<MonitorHealth> | null | undefined,
): MonitorHealth | null {
  if (!raw) return null
  return {
    status: raw.status ?? 'unknown',
    data_available: Boolean(raw.data_available),
    stale: Boolean(raw.stale),
    updated_at: raw.updated_at ?? null,
    cpu_pct: isInvalidNumber(raw.cpu_pct) ? null : raw.cpu_pct,
    mem_pct: isInvalidNumber(raw.mem_pct) ? null : raw.mem_pct,
    disk_pct: isInvalidNumber(raw.disk_pct) ? null : raw.disk_pct,
    api_p95_ms: isInvalidNumber(raw.api_p95_ms) ? null : raw.api_p95_ms,
    containers_running: raw.containers_running ?? 0,
    containers_exited: raw.containers_exited ?? 0,
    containers_total: raw.containers_total ?? 0,
    issues: Array.isArray(raw.issues) ? raw.issues : [],
    spark: {
      cpu: Array.isArray(raw.spark?.cpu) ? raw.spark.cpu : [],
      mem: Array.isArray(raw.spark?.mem) ? raw.spark.mem : [],
      disk: Array.isArray(raw.spark?.disk) ? raw.spark.disk : [],
      api: Array.isArray(raw.spark?.api) ? raw.spark.api : [],
    },
  }
}

export function normalizeSnapshot(
  raw: Partial<MonitorSnapshot> | null | undefined,
): MonitorSnapshot | null {
  if (!raw) return null
  const host = (raw.host ?? {}) as Partial<MonitorHost>
  return {
    updated_at: raw.updated_at ?? null,
    stale: Boolean(raw.stale),
    host: {
      ts: host.ts ?? null,
      uptime_seconds: host.uptime_seconds ?? null,
      cpu_pct: host.cpu_pct ?? null,
      per_core: Array.isArray(host.per_core) ? host.per_core : null,
      cpu_user: host.cpu_user ?? null,
      cpu_system: host.cpu_system ?? null,
      cpu_iowait: host.cpu_iowait ?? null,
      cpu_steal: host.cpu_steal ?? null,
      load1: host.load1 ?? null,
      load5: host.load5 ?? null,
      load15: host.load15 ?? null,
      mem_total: host.mem_total ?? null,
      mem_used: host.mem_used ?? null,
      mem_available: host.mem_available ?? null,
      mem_cache: host.mem_cache ?? null,
      swap_total: host.swap_total ?? null,
      swap_used: host.swap_used ?? null,
      swap_in_bps: host.swap_in_bps ?? null,
      swap_out_bps: host.swap_out_bps ?? null,
      net_rx_bps: host.net_rx_bps ?? null,
      net_tx_bps: host.net_tx_bps ?? null,
      io_read_bps: host.io_read_bps ?? null,
      io_write_bps: host.io_write_bps ?? null,
      io_read_iops: host.io_read_iops ?? null,
      io_write_iops: host.io_write_iops ?? null,
      disks: Array.isArray(host.disks) ? host.disks : [],
      net: Array.isArray(host.net) ? host.net : [],
      tcp: host.tcp ?? {},
      fd_open: host.fd_open ?? null,
      fd_max: host.fd_max ?? null,
      oom_kills: host.oom_kills ?? null,
      reboot_required: host.reboot_required ?? null,
      ntp_synced: host.ntp_synced ?? null,
    },
    containers: Array.isArray(raw.containers) ? raw.containers : [],
    df: raw.df ?? null,
    host_info: raw.host_info ?? {},
    probe: raw.probe ?? null,
  }
}

export function normalizeHostSeries(
  raw: Partial<MonitorHostSeries> | null | undefined,
  fallbackWindow: MonitorWindow = '15m',
): MonitorHostSeries | null {
  if (!raw) return null
  return {
    window: raw.window ?? fallbackWindow,
    resolution_seconds: raw.resolution_seconds ?? null,
    timestamps: Array.isArray(raw.timestamps) ? raw.timestamps : [],
    cpu: Array.isArray(raw.cpu) ? raw.cpu : [],
    cpu_user: Array.isArray(raw.cpu_user) ? raw.cpu_user : [],
    cpu_system: Array.isArray(raw.cpu_system) ? raw.cpu_system : [],
    cpu_iowait: Array.isArray(raw.cpu_iowait) ? raw.cpu_iowait : [],
    cpu_steal: Array.isArray(raw.cpu_steal) ? raw.cpu_steal : [],
    load1: Array.isArray(raw.load1) ? raw.load1 : [],
    mem_used: Array.isArray(raw.mem_used) ? raw.mem_used : [],
    mem_total: Array.isArray(raw.mem_total) ? raw.mem_total : [],
    mem_cache: Array.isArray(raw.mem_cache) ? raw.mem_cache : [],
    swap_used: Array.isArray(raw.swap_used) ? raw.swap_used : [],
    swap_total: Array.isArray(raw.swap_total) ? raw.swap_total : [],
    net_rx_bps: Array.isArray(raw.net_rx_bps) ? raw.net_rx_bps : [],
    net_tx_bps: Array.isArray(raw.net_tx_bps) ? raw.net_tx_bps : [],
    io_read_bps: Array.isArray(raw.io_read_bps) ? raw.io_read_bps : [],
    io_write_bps: Array.isArray(raw.io_write_bps) ? raw.io_write_bps : [],
    disk_max_used_pct: Array.isArray(raw.disk_max_used_pct) ? raw.disk_max_used_pct : [],
    disk_free_bytes: Array.isArray(raw.disk_free_bytes) ? raw.disk_free_bytes : [],
    per_core: raw.per_core ?? null,
    disk_forecast_days: raw.disk_forecast_days ?? null,
  }
}

export function summarizeProbes(items: readonly MonitorProbeTarget[] | null | undefined) {
  if (!items) {
    return { available: false, total: 0, passed: 0, failed: 0, unknown: 0 }
  }
  let passed = 0
  let failed = 0
  let unknown = 0
  for (const p of items) {
    if (p.ok === true) passed += 1
    else if (p.ok === false) failed += 1
    else unknown += 1
  }
  return { available: true, total: items.length, passed, failed, unknown }
}

/** ความยาวเวลาแบบไทยสั้น: 42 วัน 6 ชม. */
export function fmtDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) return DASH
  const s = Math.floor(seconds)
  const days = Math.floor(s / 86400)
  const hours = Math.floor((s % 86400) / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  if (days > 0) return `${days} วัน ${hours} ชม.`
  if (hours > 0) return `${hours} ชม. ${minutes} นาที`
  if (minutes > 0) return `${minutes} นาที`
  return `${s} วินาที`
}

/** เวลาสัมพัทธ์ภาษาไทยจาก ISO string (UTC) — ใช้แสดง "ล่าสุดเมื่อ …" */
export function fmtRelative(iso: string | null | undefined, now: Date = new Date()): string {
  if (isMissingTimestamp(iso)) return DASH
  const t = new Date(iso!).getTime()
  const diff = Math.max(0, Math.floor((now.getTime() - t) / 1000))
  if (diff < 60) return 'เมื่อสักครู่'
  if (diff < 3600) return `${Math.floor(diff / 60)} นาทีที่แล้ว`
  if (diff < 86400) return `${Math.floor(diff / 3600)} ชม.ที่แล้ว`
  return `${Math.floor(diff / 86400)} วันที่แล้ว`
}

export interface ExitCodeInfo {
  label: string
  tone: MonitorTone
}

/** แปล exit code เป็นภาษาคน (137 = SIGKILL — มักเป็น OOM หรือถูกสั่ง kill) */
export function decodeExitCode(
  code: number | null | undefined,
  oomKilled = false,
): ExitCodeInfo | null {
  if (code === null || code === undefined) return null
  if (code === 0) return { label: 'Exit 0', tone: 'ok' }
  const map: Record<number, ExitCodeInfo> = {
    1: { label: 'Exit 1 (error ทั่วไป)', tone: 'warn' },
    126: { label: 'Exit 126 (เรียกคำสั่งไม่ได้)', tone: 'warn' },
    127: { label: 'Exit 127 (ไม่พบคำสั่ง)', tone: 'warn' },
    130: { label: 'Exit 130 (Ctrl+C)', tone: 'neutral' },
    137: { label: oomKilled ? 'Exit 137 (OOM)' : 'Exit 137 (SIGKILL)', tone: 'danger' },
    139: { label: 'Exit 139 (segfault)', tone: 'danger' },
    143: { label: 'Exit 143 (SIGTERM)', tone: oomKilled ? 'danger' : 'neutral' },
    255: { label: 'Exit 255', tone: 'warn' },
  }
  return map[code] ?? { label: `Exit ${code}`, tone: 'warn' }
}

/** สีของแถว/จุดสถานะ container — ใช้เฉพาะความหมายสถานะเท่านั้น */
export function containerTone(
  c: Pick<MonitorContainer, 'state' | 'health' | 'exit_code' | 'oom_killed'>,
): MonitorTone {
  if (c.oom_killed) return 'danger'
  if (c.state === 'running') {
    if (c.health === 'unhealthy') return 'danger'
    if (c.health === 'starting') return 'warn'
    return 'ok'
  }
  if (c.state === 'restarting' || c.state === 'paused') return 'warn'
  if (c.state === 'exited') {
    if (c.exit_code === 0) return 'neutral'
    return 'warn'
  }
  return 'neutral'
}

/**
 * พยากรณ์วันจนดิสก์เต็มจากอนุกรม free bytes — คืน null ถ้าแนวโน้มไม่ชัด/ไม่ลด
 * (backend คำนวณให้แล้ว; ตัวนี้เป็น fallback ให้กราฟที่โหลดจาก raw)
 */
export function forecastDays(free: Array<number | null>, timestamps: string[]): number | null {
  const pairs: Array<[number, number]> = []
  for (let i = 0; i < free.length; i += 1) {
    const v = free[i]
    const ts = timestamps[i]
    if (v === null || v === undefined || !ts) continue
    const t = new Date(ts).getTime()
    if (Number.isNaN(t)) continue
    pairs.push([t, v])
  }
  if (pairs.length < 2) return null
  const first = pairs[0]
  const last = pairs[pairs.length - 1]
  if (!first || !last) return null
  const [t0, v0] = first
  const [t1, v1] = last
  const days = (t1 - t0) / 86_400_000
  if (days <= 0) return null
  const slope = (v1 - v0) / days
  if (slope >= 0 || v1 <= 0) return null
  return Math.round((v1 / -slope) * 10) / 10
}

export type LogLevel = 'all' | 'warn' | 'error'

const WARN_RE = /warn|warning/i
const ERROR_RE = /error|err\b|fatal|panic|exception|traceback/i

export function filterLogLine(text: string, level: LogLevel): boolean {
  if (level === 'all') return true
  if (level === 'warn') return WARN_RE.test(text)
  return ERROR_RE.test(text)
}

export type ContainerFilterKey = 'all' | 'running' | 'exited' | 'odd' | 'starting' | 'unhealthy'

export type ContainerSortKey = 'state' | 'cpu_pct' | 'mem_used' | 'name'

export interface ContainerSummaryCounts {
  total: number
  running: number
  healthy: number
  unhealthy: number
  starting: number
  noHealth: number
  restarting: number
  exited: number
  exitedClean: number
  exitedOdd: number
  oomCount: number
}

export function containerGroupKey(c: MonitorContainer): string {
  return c.stack?.trim() || c.project?.trim() || 'ไม่มี Stack'
}

/**
 * สรุปจำนวนคอนเทนเนอร์จากรายการจริงตาม scope ที่ได้รับ (ไม่ปนกับ host_info.container_running)
 */
export function summarizeContainers(items: readonly MonitorContainer[]): ContainerSummaryCounts {
  let running = 0
  let healthy = 0
  let unhealthy = 0
  let starting = 0
  let noHealth = 0
  let restarting = 0
  let exited = 0
  let exitedClean = 0
  let exitedOdd = 0
  let oomCount = 0

  for (const c of items) {
    if (c.oom_killed) oomCount += 1
    if (c.state === 'running') {
      running += 1
      if (c.health === 'healthy') healthy += 1
      else if (c.health === 'unhealthy') unhealthy += 1
      else if (c.health === 'starting') starting += 1
      else noHealth += 1
    } else if (c.state === 'restarting') {
      restarting += 1
    } else if (c.state === 'exited') {
      exited += 1
      if (c.exit_code === 0) exitedClean += 1
      else if (c.exit_code !== null) exitedOdd += 1
    }
  }

  return {
    total: items.length,
    running,
    healthy,
    unhealthy,
    starting,
    noHealth,
    restarting,
    exited,
    exitedClean,
    exitedOdd,
    oomCount,
  }
}

/** จัดลำดับความสำคัญของคอนเทนเนอร์: ปัญหาก่อน -> กำลังเริ่ม -> ทำงานปกติ -> หยุดแล้ว */
export function containerPriorityRank(c: MonitorContainer): number {
  if (c.health === 'unhealthy' || c.state === 'restarting') return 0
  if (c.state === 'exited' && c.exit_code !== null && c.exit_code !== 0) return 1
  if (c.health === 'starting') return 2
  if (c.state === 'running') return 3
  if (c.state === 'exited') return 4
  return 5
}

export function matchesContainerFilter(c: MonitorContainer, filter: ContainerFilterKey): boolean {
  if (filter === 'all') return true
  if (filter === 'odd') return c.state === 'exited' && c.exit_code !== null && c.exit_code !== 0
  if (filter === 'starting') return c.health === 'starting'
  if (filter === 'unhealthy') return c.health === 'unhealthy' || c.state === 'restarting'
  return c.state === filter
}

/** ปิดบังข้อมูลปลายทางสำรองข้อมูล (credential, IP, user@host) ก่อนแสดงผล */
export function maskRemoteDestination(remote: string | null | undefined): string {
  if (!remote || typeof remote !== 'string' || !remote.trim()) return DASH
  let clean = redactSensitiveText(remote.trim())
  clean = clean.replace(/([A-Za-z0-9._-]+@)([^\s:/]+)/g, '***@$2')
  clean = clean.replace(/\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g, '$1.$2.$3.***')
  return clean
}
