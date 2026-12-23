import type { LiveEvent } from '@/types/liveLogs'

export type LiveMode = 'simple' | 'activity' | 'problems' | 'technical'

export interface LiveTimelineFilter {
  field: 'request_id' | 'job_id'
  value: string
  app: LiveEvent['app']
}

export interface LiveFilterState {
  text: string
  app: string
  env: string
  source: string
  level: string
  sinceMs: number | null
  mode: LiveMode
  now: number
  timeline: LiveTimelineFilter | null
  contextTime: number | undefined
}

export interface LiveRow {
  event: LiveEvent
  count: number
}

export const LIVE_APP_LABELS: Record<LiveEvent['app'], string> = {
  pirivoice: 'PIRIvoice',
  pixel: 'Pixel Stand',
  platform: 'โครงสร้างพื้นฐาน',
}

export const LIVE_APP_SHORT: Record<LiveEvent['app'], string> = {
  pirivoice: 'PIRIvoice',
  pixel: 'Pixel Stand',
  platform: 'Platform',
}

export const LIVE_ENV_LABELS: Record<string, string> = {
  production: 'Production',
  staging: 'Staging',
  development: 'Development',
}

export const LIVE_ENV_SHORT: Record<string, string> = {
  production: 'PROD',
  staging: 'STG',
  development: 'DEV',
}

export const LIVE_LEVEL_SHORT: Record<LiveEvent['level'], string> = {
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
}

export const LIVE_LEVEL_LABELS: Record<LiveEvent['level'], string> = {
  info: 'ข้อมูล',
  warn: 'เตือน',
  error: 'ผิดพลาด',
}

export const LIVE_SOURCE_LABELS: Record<string, string> = {
  audit: 'ประวัติธุรกรรม',
  worker: 'งานนำเข้า',
  push: 'การแจ้งเตือน',
  frontend: 'เบราว์เซอร์',
  api: 'คำขอ API',
  backup: 'สำรองข้อมูล',
  docker: 'Docker',
  pixel: 'Pixel Stand',
}

export const LIVE_OUTCOME_LABELS: Record<LiveEvent['outcome'], string> = {
  success: 'สำเร็จ',
  partial: 'สำเร็จบางส่วน',
  error: 'ผิดพลาด',
  reported: 'รายงานจากเบราว์เซอร์',
  started: 'เริ่มแล้ว',
}

const dateTimeFormat = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  dateStyle: 'short',
  timeStyle: 'medium',
})

const clockFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok',
  hour12: false,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

export function fmtLiveDateTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormat.format(date)
}

/** เวลาไทยถึงมิลลิวินาทีสำหรับคอลัมน์ในตาราง log */
export function fmtLiveClock(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${clockFormat.format(date)}.${String(date.getMilliseconds()).padStart(3, '0')}`
}

/** หลักฐานสำหรับแผงรายละเอียด — เฉพาะฟิลด์ตามสัญญา ไม่มีข้อมูลดิบจากเซิร์ฟเวอร์ */
export function liveEvidence(event: LiveEvent): Record<string, unknown> {
  const evidence: Record<string, unknown> = {
    schema_version: event.version,
    event_id: event.event_id,
    occurred_at: event.occurred_at,
    ingested_at: event.ingested_at,
    app: event.app,
    environment: event.environment,
    source: event.source,
    kind: event.kind,
    level: event.level,
    outcome: event.outcome,
    event: event.code,
    message: event.message,
  }
  if (event.request_id) evidence.request_id = event.request_id
  if (event.job_id) evidence.job_id = event.job_id
  if (event.duration_ms !== null) evidence.duration_ms = event.duration_ms
  return evidence
}

export function matchesLiveFilters(event: LiveEvent, filter: LiveFilterState): boolean {
  const correlation = filter.timeline
  if (
    correlation &&
    (event.app !== correlation.app || event[correlation.field] !== correlation.value)
  ) {
    return false
  }
  if (filter.app && event.app !== filter.app) return false
  if (filter.env && event.environment !== filter.env) return false
  if (filter.source && event.source !== filter.source) return false
  if (filter.level && event.level !== filter.level) return false
  if (
    filter.contextTime !== undefined &&
    Math.abs(Date.parse(event.occurred_at) - filter.contextTime) > 300000
  ) {
    return false
  }
  if (filter.sinceMs !== null && Date.parse(event.occurred_at) < filter.now - filter.sinceMs) {
    return false
  }
  if (filter.mode === 'activity' && event.kind !== 'activity') return false
  if (filter.mode === 'technical' && event.kind !== 'technical') return false
  if (filter.mode === 'problems' && event.level === 'info') return false
  if (filter.mode === 'simple' && event.kind === 'technical' && event.level === 'info') {
    return false
  }
  const query = filter.text.trim().toLowerCase()
  if (!query) return true
  return [event.message, event.code, event.request_id, event.job_id].some((value) =>
    value?.toLowerCase().includes(query),
  )
}

/**
 * รวมเหตุการณ์ซ้ำในวินาทีเดียวกันเฉพาะโหมดอ่านง่าย (ไม่รวม warn/error และไม่รวมเมื่อค้นหา)
 * เพื่อไม่ให้การเรียกซ้ำถี่ ๆ กลบเหตุการณ์สำคัญ
 */
export function collapseLiveRows(
  events: readonly LiveEvent[],
  mode: LiveMode,
  query: string,
): LiveRow[] {
  if (mode !== 'simple' || query.trim()) return events.map((event) => ({ event, count: 1 }))
  const grouped = new Map<string, LiveRow>()
  for (const event of events) {
    if (event.level !== 'info') {
      grouped.set(event.event_id, { event, count: 1 })
      continue
    }
    const key = [
      Math.floor(Date.parse(event.occurred_at) / 1000),
      event.app,
      event.environment,
      event.code,
      event.level,
      event.message,
    ].join('|')
    const previous = grouped.get(key)
    if (previous) {
      grouped.delete(key)
      grouped.set(key, { event, count: previous.count + 1 })
    } else {
      grouped.set(key, { event, count: 1 })
    }
  }
  return [...grouped.values()]
}
