/**
 * 🖥️ ตัวจัดรูปแบบของหน้า monitoring — pure functions (unit test ครอบ)
 *
 * กฎ: ค่า `null`/`undefined` ต้องได้ `—` เสมอ (ห้ามแทนด้วย 0 ซึ่งโกหก)
 */
import type { MonitorContainer, MonitorTone } from '@/types/monitor'

const DASH = '—'

export function fmtBytes(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return DASH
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

/** bits/วินาที → หน่วยอ่านง่าย (Kbps/Mbps/Gbps) — network ใน /proc เป็นไบต์ ⇒ ×8 ก่อนส่งเข้า */
export function fmtBitsPerSecond(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || Number.isNaN(bps)) return DASH
  const units = ['bps', 'Kbps', 'Mbps', 'Gbps']
  let v = Math.abs(bps)
  let i = 0
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000
    i += 1
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export function fmtPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return DASH
  return `${value.toFixed(digits)}%`
}

export function fmtNum(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return DASH
  return value.toLocaleString('en-US')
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
  if (!iso) return DASH
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return DASH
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
export function containerTone(c: Pick<MonitorContainer, 'state' | 'health' | 'exit_code' | 'oom_killed'>): MonitorTone {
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
export function forecastDays(
  free: Array<number | null>,
  timestamps: string[],
): number | null {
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
