import type {
  MonitorTabExtension,
  MonitorTabKey,
  MonitorTabSpec,
  MonitorWindow,
} from '@/types/monitor'

export const VALID_MONITOR_TABS: readonly MonitorTabKey[] = [
  'overview',
  'host',
  'docker',
  'apm',
  'db',
  'jobs',
]

export const VALID_MONITOR_WINDOWS: readonly MonitorWindow[] = ['15m', '1h', '24h', '7d', '30d']

export const DEFAULT_MONITOR_TAB: MonitorTabKey = 'overview'
export const DEFAULT_MONITOR_WINDOW: MonitorWindow = '15m'

export interface BuildTabsOptions {
  jobsBadgeCount?: number
  jobsBadgeTone?: 'warn' | 'bad'
  /** จุดต่อขยายสำหรับ Part B (Live Logs) — ใน Part A ต้องปิดไว้เสมอ (enabled: false) */
  extraTabs?: readonly MonitorTabExtension[]
}

export function buildMonitorTabs(options: BuildTabsOptions = {}): MonitorTabSpec[] {
  const base: MonitorTabSpec[] = [
    { key: 'overview', label: 'ภาพรวม' },
    { key: 'host', label: 'เครื่องเซิร์ฟเวอร์', mobileLabel: 'เครื่อง' },
    { key: 'docker', label: 'Docker' },
    { key: 'apm', label: 'API' },
    { key: 'db', label: 'ฐานข้อมูล' },
    {
      key: 'jobs',
      label: 'งานระบบ',
      badgeCount:
        options.jobsBadgeCount && options.jobsBadgeCount > 0 ? options.jobsBadgeCount : undefined,
      badgeTone: options.jobsBadgeTone ?? 'warn',
    },
  ]
  const enabledExtras = (options.extraTabs ?? []).filter((t) => t.enabled)
  return [...base, ...enabledExtras]
}

export function normalizeMonitorTab(raw: unknown): MonitorTabKey {
  if (typeof raw !== 'string') return DEFAULT_MONITOR_TAB
  return (VALID_MONITOR_TABS as readonly string[]).includes(raw)
    ? (raw as MonitorTabKey)
    : DEFAULT_MONITOR_TAB
}

export function normalizeMonitorWindow(raw: unknown): MonitorWindow {
  if (typeof raw !== 'string') return DEFAULT_MONITOR_WINDOW
  return (VALID_MONITOR_WINDOWS as readonly string[]).includes(raw)
    ? (raw as MonitorWindow)
    : DEFAULT_MONITOR_WINDOW
}
