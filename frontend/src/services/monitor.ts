import api from './api'
import type {
  MonitorApm,
  MonitorBackups,
  MonitorContainers,
  MonitorDb,
  MonitorDiagnostics,
  MonitorEvents,
  MonitorHealth,
  MonitorHostInfo,
  MonitorHostSeries,
  MonitorInspect,
  MonitorLogs,
  MonitorProbes,
  MonitorSlowRequests,
  MonitorSnapshot,
  MonitorStorage,
  MonitorTraffic,
  MonitorWindow,
} from '@/types/monitor'

/**
 * 🖥️ API ของหน้าสถานะเซิร์ฟเวอร์ (admin-only)
 *
 * 🔴 **ทุก GET ต้อง `noCache: true`** — endpoint เหล่านี้ถูก poll ทุก 5 วินาที
 *    ถ้าปล่อยให้ query cache ของ `api.ts` ตอบ จะได้ข้อมูลเก่าค้าง + ยิง revalidate
 *    ซ้อนหลังทุกครั้ง (ภาวะเดียวกับที่ ImportStudents หลีกเลี่ยง)
 */
const NO_CACHE = { noCache: true } as const

function buildGetConfig(extra?: { params?: Record<string, unknown>; signal?: AbortSignal }) {
  if (!extra) return NO_CACHE
  return {
    ...NO_CACHE,
    ...(extra.params ? { params: extra.params } : {}),
    ...(extra.signal ? { signal: extra.signal } : {}),
  }
}

export async function getMonitorHealth(signal?: AbortSignal): Promise<MonitorHealth> {
  return (await api.get(
    '/api/monitor/health',
    buildGetConfig(signal ? { signal } : undefined),
  )) as MonitorHealth
}

export async function getMonitorSnapshot(signal?: AbortSignal): Promise<MonitorSnapshot> {
  return (await api.get(
    '/api/monitor/snapshot',
    buildGetConfig(signal ? { signal } : undefined),
  )) as MonitorSnapshot
}

export async function getMonitorHostSeries(
  window: MonitorWindow,
  perCore = false,
  signal?: AbortSignal,
): Promise<MonitorHostSeries> {
  return (await api.get(
    '/api/monitor/host/series',
    buildGetConfig({ params: { window, per_core: perCore }, signal }),
  )) as MonitorHostSeries
}

export async function getMonitorHostInfo(signal?: AbortSignal): Promise<MonitorHostInfo> {
  return (await api.get(
    '/api/monitor/host/info',
    buildGetConfig(signal ? { signal } : undefined),
  )) as MonitorHostInfo
}

export async function getMonitorContainers(signal?: AbortSignal): Promise<MonitorContainers> {
  return (await api.get(
    '/api/monitor/containers',
    buildGetConfig(signal ? { signal } : undefined),
  )) as MonitorContainers
}

export async function getMonitorContainerInspect(
  id: string,
  signal?: AbortSignal,
): Promise<MonitorInspect> {
  return (await api.get(
    `/api/monitor/containers/${encodeURIComponent(id)}/inspect`,
    buildGetConfig(signal ? { signal } : undefined),
  )) as MonitorInspect
}

export async function getMonitorContainerLogs(
  id: string,
  tail = 500,
  signal?: AbortSignal,
): Promise<MonitorLogs> {
  return (await api.get(
    `/api/monitor/containers/${encodeURIComponent(id)}/logs`,
    buildGetConfig({ params: { tail }, signal }),
  )) as MonitorLogs
}

export async function getMonitorStorage(signal?: AbortSignal): Promise<MonitorStorage> {
  return (await api.get(
    '/api/monitor/docker/storage',
    buildGetConfig(signal ? { signal } : undefined),
  )) as MonitorStorage
}

export async function getMonitorEvents(
  window: MonitorWindow = '24h',
  signal?: AbortSignal,
): Promise<MonitorEvents> {
  return (await api.get(
    '/api/monitor/events',
    buildGetConfig({ params: { window }, signal }),
  )) as MonitorEvents
}

// ============================================================
// 🆕 Phase 3–4
// ============================================================
export async function getMonitorApm(
  window: MonitorWindow,
  signal?: AbortSignal,
): Promise<MonitorApm> {
  return (await api.get(
    '/api/monitor/apm',
    buildGetConfig({ params: { window }, signal }),
  )) as MonitorApm
}

export async function getMonitorSlowRequests(
  window: MonitorWindow,
  signal?: AbortSignal,
): Promise<MonitorSlowRequests> {
  return (await api.get(
    '/api/monitor/apm/slow',
    buildGetConfig({ params: { window }, signal }),
  )) as MonitorSlowRequests
}

export async function getMonitorDb(
  window: MonitorWindow,
  signal?: AbortSignal,
): Promise<MonitorDb> {
  return (await api.get(
    '/api/monitor/db',
    buildGetConfig({ params: { window }, signal }),
  )) as MonitorDb
}

export async function getMonitorDiagnostics(signal?: AbortSignal): Promise<MonitorDiagnostics> {
  return (await api.get(
    '/api/monitor/diagnostics',
    buildGetConfig(signal ? { signal } : undefined),
  )) as MonitorDiagnostics
}

export async function getMonitorBackups(days = 30, signal?: AbortSignal): Promise<MonitorBackups> {
  return (await api.get(
    '/api/monitor/backups',
    buildGetConfig({ params: { days }, signal }),
  )) as MonitorBackups
}

export async function getMonitorProbes(signal?: AbortSignal): Promise<MonitorProbes> {
  return (await api.get(
    '/api/monitor/probes',
    buildGetConfig(signal ? { signal } : undefined),
  )) as MonitorProbes
}

export async function getMonitorTraffic(
  window: MonitorWindow = '24h',
  signal?: AbortSignal,
): Promise<MonitorTraffic> {
  return (await api.get(
    '/api/monitor/traffic',
    buildGetConfig({ params: { window }, signal }),
  )) as MonitorTraffic
}
