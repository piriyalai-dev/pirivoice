import { describe, expect, it } from 'vitest'
import {
  collapseLiveRows,
  fmtLiveClock,
  liveEvidence,
  matchesLiveFilters,
  type LiveFilterState,
} from '@/utils/liveLogFormat'
import type { LiveEvent } from '@/types/liveLogs'

function event(overrides: Partial<LiveEvent> = {}): LiveEvent {
  return {
    version: 1,
    event_id: '11111111-1111-4111-8111-111111111111',
    occurred_at: '2026-12-21T13:51:02.124Z',
    ingested_at: '2026-12-21T13:51:02.200Z',
    app: 'pirivoice',
    environment: 'staging',
    source: 'audit',
    kind: 'activity',
    level: 'info',
    outcome: 'success',
    code: 'pirivoice.issue.created',
    message: 'รับเรื่องแจ้งปัญหาแล้ว',
    request_id: null,
    job_id: null,
    duration_ms: 17,
    ...overrides,
  }
}

function filters(overrides: Partial<LiveFilterState> = {}): LiveFilterState {
  return {
    text: '',
    app: '',
    env: '',
    source: '',
    level: '',
    sinceMs: null,
    mode: 'simple',
    now: Date.parse('2026-12-21T13:51:10.000Z'),
    timeline: null,
    contextTime: undefined,
    ...overrides,
  }
}

describe('liveLogFormat', () => {
  it('แสดงเวลาไทยถึงมิลลิวินาที (UTC+7)', () => {
    expect(fmtLiveClock('2026-12-21T13:51:02.124Z')).toBe('20:51:02.124')
    expect(fmtLiveClock('2026-12-21T13:51:02.004Z')).toBe('20:51:02.004')
    expect(fmtLiveClock('not-a-date')).toBe('—')
  })

  it('สร้างหลักฐานตามสัญญาโดยไม่ส่งฟิลด์ว่าง', () => {
    const evidence = liveEvidence(
      event({ request_id: 'req-1', job_id: 'import:12', duration_ms: 5 }),
    )
    expect(evidence.schema_version).toBe(1)
    expect(evidence.event).toBe('pirivoice.issue.created')
    expect(evidence.request_id).toBe('req-1')
    expect(evidence.job_id).toBe('import:12')
    expect(evidence.duration_ms).toBe(5)
    expect(liveEvidence(event({ duration_ms: null }))).not.toHaveProperty('duration_ms')
  })

  it('กรองตามโหมด ตัวกรอง และช่วงเวลาตามสัญญา', () => {
    const technical = event({
      event_id: '22222222-2222-4222-8222-222222222222',
      kind: 'technical',
      source: 'push',
      code: 'pirivoice.push.accepted',
      message: 'ผู้ให้บริการรับคำขอแจ้งเตือนแล้ว',
    })
    expect(matchesLiveFilters(technical, filters())).toBe(false)
    expect(matchesLiveFilters(technical, filters({ mode: 'technical' }))).toBe(true)
    expect(matchesLiveFilters(technical, filters({ mode: 'activity' }))).toBe(false)
    expect(matchesLiveFilters(event(), filters({ app: 'pixel' }))).toBe(false)
    expect(matchesLiveFilters(event(), filters({ env: 'staging' }))).toBe(true)
    expect(matchesLiveFilters(event(), filters({ text: 'issue' }))).toBe(true)
    expect(matchesLiveFilters(event(), filters({ sinceMs: 5000 }))).toBe(false)
    expect(
      matchesLiveFilters(
        event(),
        filters({ timeline: { field: 'request_id', value: 'req-1', app: 'pirivoice' } }),
      ),
    ).toBe(false)
    expect(
      matchesLiveFilters(event({ request_id: 'req-1' }), filters({
        timeline: { field: 'request_id', value: 'req-1', app: 'pirivoice' },
      })),
    ).toBe(true)
  })

  it('รวมเหตุการณ์ซ้ำในวินาทีเดียวกันเฉพาะโหมดอ่านง่าย และไม่รวม warn/error', () => {
    const a = event()
    const b = event({
      event_id: '22222222-2222-4222-8222-222222222222',
      occurred_at: '2026-12-21T13:51:02.900Z',
    })
    const c = event({
      event_id: '33333333-3333-4333-8333-333333333333',
      occurred_at: '2026-12-21T13:51:03.010Z',
    })
    const errors = [1, 2].map((n) =>
      event({
        event_id: `44444444-4444-4444-8444-44444444444${n}`,
        occurred_at: `2026-12-21T13:51:03.10${n}Z`,
        level: 'error',
        outcome: 'error',
        message: 'ผิดพลาด',
      }),
    )
    const rows = collapseLiveRows([a, b, c, ...errors], 'simple', '')
    expect(rows).toHaveLength(4)
    expect(rows[0]?.count).toBe(2)
    expect(rows[1]?.count).toBe(1)
    expect(rows[2]?.count).toBe(1)
    expect(rows[3]?.count).toBe(1)
    expect(collapseLiveRows([a, b], 'activity', '')).toHaveLength(2)
    expect(collapseLiveRows([a, b], 'simple', 'รับเรื่อง')).toHaveLength(2)
  })
})
