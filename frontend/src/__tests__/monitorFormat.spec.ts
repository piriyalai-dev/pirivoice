import { describe, expect, it } from 'vitest'
import {
  bpsToKiBPerSec,
  buildTriageItems,
  containerTone,
  decodeExitCode,
  detectMonitorEnvironment,
  filterLogLine,
  fmtBitsPerSecond,
  fmtBytes,
  fmtDuration,
  fmtPct,
  fmtTimestampBkk,
  forecastDays,
  isMissingTimestamp,
  maskIpAddress,
  redactSensitiveText,
  resolveActionTab,
  summarizeProbes,
} from '@/utils/monitorFormat'

describe('monitorFormat — bytes / rates / null handling', () => {
  it('fmtBytes ใช้ฐาน 1024 และ null → —', () => {
    expect(fmtBytes(null)).toBe('—')
    expect(fmtBytes(undefined)).toBe('—')
    expect(fmtBytes(0)).toBe('0 B')
    expect(fmtBytes(1024)).toBe('1.0 KB')
    expect(fmtBytes(1536)).toBe('1.5 KB')
    expect(fmtBytes(1024 ** 3)).toBe('1.0 GB')
  })

  it('fmtBitsPerSecond ใช้ฐาน 1000 (bps → Mbps)', () => {
    expect(fmtBitsPerSecond(null)).toBe('—')
    expect(fmtBitsPerSecond(0)).toBe('0 bps')
    expect(fmtBitsPerSecond(1_500_000)).toBe('1.5 Mbps')
    expect(fmtBitsPerSecond(2_000_000_000)).toBe('2.0 Gbps')
  })

  it('fmtPct / fmtDuration', () => {
    expect(fmtPct(null)).toBe('—')
    expect(fmtPct(42.75)).toBe('42.8%')
    expect(fmtDuration(null)).toBe('—')
    expect(fmtDuration(59)).toBe('59 วินาที')
    expect(fmtDuration(3600 + 60)).toBe('1 ชม. 1 นาที')
    expect(fmtDuration(90061)).toBe('1 วัน 1 ชม.')
  })
})

describe('decodeExitCode', () => {
  it('ถอดความหมายรหัสที่พบบ่อย', () => {
    expect(decodeExitCode(null)).toBeNull()
    expect(decodeExitCode(0)).toEqual({ label: 'Exit 0', tone: 'ok' })
    expect(decodeExitCode(137, false)?.label).toContain('SIGKILL')
    expect(decodeExitCode(137, true)?.label).toContain('OOM')
    expect(decodeExitCode(137, true)?.tone).toBe('danger')
    expect(decodeExitCode(139)?.tone).toBe('danger')
    expect(decodeExitCode(143)?.tone).toBe('neutral')
    expect(decodeExitCode(42)?.label).toBe('Exit 42')
  })
})

describe('containerTone', () => {
  const base = {
    state: 'running',
    health: null as string | null,
    exit_code: null as number | null,
    oom_killed: false,
  }

  it('แยกสถานะตามความหมาย ไม่ใช่สีสุ่ม', () => {
    expect(containerTone(base)).toBe('ok')
    expect(containerTone({ ...base, health: 'unhealthy' })).toBe('danger')
    expect(containerTone({ ...base, health: 'starting' })).toBe('warn')
    expect(containerTone({ ...base, state: 'restarting' })).toBe('warn')
    expect(containerTone({ ...base, state: 'exited', exit_code: 0 })).toBe('neutral')
    expect(containerTone({ ...base, state: 'exited', exit_code: 1 })).toBe('warn')
    expect(containerTone({ ...base, state: 'exited', exit_code: 137, oom_killed: true })).toBe(
      'danger',
    )
  })
})

describe('forecastDays', () => {
  it('คำนวณวันจนเต็มเมื่อพื้นที่ลดลง', () => {
    const ts = ['2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z']
    // ลด 1 GB/วัน · เหลือ 9 GB → 9 วัน
    expect(forecastDays([10 * 1024 ** 3, 9 * 1024 ** 3], ts)).toBe(9)
  })

  it('คืน null เมื่อพื้นที่คงที่/เพิ่ม หรือข้อมูลไม่พอ', () => {
    expect(forecastDays([1, 1], ['2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'])).toBeNull()
    expect(forecastDays([1, 2], ['2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'])).toBeNull()
    expect(forecastDays([null], ['2026-12-01T00:00:00Z'])).toBeNull()
  })
})

describe('filterLogLine', () => {
  it('ALL/WARN/ERROR ตรงตามข้อความ', () => {
    expect(filterLogLine('anything', 'all')).toBe(true)
    expect(filterLogLine('WARNING: disk', 'warn')).toBe(true)
    expect(filterLogLine('all good', 'warn')).toBe(false)
    expect(filterLogLine('Traceback (most recent call last)', 'error')).toBe(true)
    expect(filterLogLine('ERROR: boom', 'error')).toBe(true)
    expect(filterLogLine('starting up', 'error')).toBe(false)
  })
})

describe('monitorFormat — timestamps, env, privacy & triage helpers', () => {
  it('จัดการ 0001-01-01 และ invalid timestamp เป็น missing (—)', () => {
    expect(isMissingTimestamp('0001-01-01T00:00:00Z')).toBe(true)
    expect(isMissingTimestamp(null)).toBe(true)
    expect(isMissingTimestamp('not-a-date')).toBe(true)
    expect(fmtTimestampBkk('0001-01-01T00:00:00Z')).toBe('—')
    expect(fmtTimestampBkk('2026-12-21T12:46:11Z')).not.toBe('—')
  })

  it('ตรวจจับ environment และแปลง bits/s เป็น KiB/s อย่างถูกต้อง', () => {
    expect(detectMonitorEnvironment('staging.pirivoice.local').key).toBe('staging')
    expect(detectMonitorEnvironment('prsc-test.pirivoice.com').key).toBe('staging')
    expect(detectMonitorEnvironment('prsc-api-test.pirivoice.com').key).toBe('staging')
    expect(detectMonitorEnvironment('pirivoice.example.com').key).toBe('production')
    expect(detectMonitorEnvironment('').key).toBe('unknown')
    expect(bpsToKiBPerSec(8192)).toBe(1)
    expect(bpsToKiBPerSec(null)).toBeNull()
  })

  it('ปกปิด IP และลบ secret ออกจากข้อความ log/SQL', () => {
    expect(maskIpAddress('203.0.113.45')).toBe('203.0.113.***')
    expect(maskIpAddress('2001:db8::1')).toBe('2001:db8::***')
    expect(maskIpAddress(null)).toBe('—')

    const redacted = redactSensitiveText(
      'Authorization: Bearer abc.def.ghi postgres://u:secretpass@db:5432/app password=hunter2',
    )
    expect(redacted).not.toContain('abc.def.ghi')
    expect(redacted).not.toContain('secretpass')
    expect(redacted).not.toContain('hunter2')
    expect(redacted).toContain('[REDACTED]')
  })

  it('allowlist action_tab และรวม triage โดยแยก maintenance จาก warn', () => {
    expect(resolveActionTab('jobs')).toBe('jobs')
    expect(resolveActionTab('unknown_tab')).toBeNull()

    const items = buildTriageItems({
      healthIssues: ['backup stale warning'],
      diagnostics: [
        {
          code: 'backup_stale',
          severity: 'warn',
          title: 'สำรองข้อมูลเกินกำหนด',
          detail: '34 ชม.',
          action_tab: 'jobs',
        },
        {
          code: 'backup_stale',
          severity: 'warn',
          title: 'สำรองข้อมูลเกินกำหนด',
          detail: 'ซ้ำ',
          action_tab: 'jobs',
        },
      ],
      rebootRequired: true,
      environmentLabel: 'Staging',
    })

    // backup_stale รวมซ้ำเหลือ 1 และ backup_issue จาก health ไม่ทับซ้ำถ้า resource/code ตรงกันหรือแยกชัดเจน
    const codes = items.map((i) => i.code)
    expect(codes.filter((c) => c === 'backup_stale')).toHaveLength(1)
    const rebootItem = items.find((i) => i.code === 'reboot_required')
    expect(rebootItem?.severity).toBe('maintenance')
    expect(rebootItem?.actionTab).toBe('host')
  })

  it('summarizeProbes แยกผ่าน ล้มเหลว และไม่ทราบ', () => {
    const res = summarizeProbes([
      {
        target: 'a',
        ts: null,
        ok: true,
        status: 200,
        latency_ms: 10,
        ssl_days_left: null,
        error: null,
      },
      {
        target: 'b',
        ts: null,
        ok: null,
        status: null,
        latency_ms: null,
        ssl_days_left: null,
        error: null,
      },
      {
        target: 'c',
        ts: null,
        ok: false,
        status: 502,
        latency_ms: null,
        ssl_days_left: null,
        error: '502',
      },
    ])
    expect(res).toEqual({ available: true, total: 3, passed: 1, failed: 1, unknown: 1 })
  })
})
