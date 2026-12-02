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

export async function getMonitorHealth(): Promise<MonitorHealth> {
  return (await api.get('/api/monitor/health', NO_CACHE)) as MonitorHealth
}

export async function getMonitorSnapshot(): Promise<MonitorSnapshot> {
  return (await api.get('/api/monitor/snapshot', NO_CACHE)) as MonitorSnapshot
}

export async function getMonitorHostSeries(
  window: MonitorWindow,
  perCore = false,
): Promise<MonitorHostSeries> {
  return (await api.get('/api/monitor/host/series', {
    ...NO_CACHE,
    params: { window, per_core: perCore },
  })) as MonitorHostSeries
}

export async function getMonitorHostInfo(): Promise<MonitorHostInfo> {
  return (await api.get('/api/monitor/host/info', NO_CACHE)) as MonitorHostInfo
}

export async function getMonitorContainers(): Promise<MonitorContainers> {
  return (await api.get('/api/monitor/containers', NO_CACHE)) as MonitorContainers
}

export async function getMonitorContainerInspect(id: string): Promise<MonitorInspect> {
  return (await api.get(
    `/api/monitor/containers/${encodeURIComponent(id)}/inspect`,
    NO_CACHE,
  )) as MonitorInspect
}

export async function getMonitorContainerLogs(
  id: string,
  tail = 500,
): Promise<MonitorLogs> {
  return (await api.get(
    `/api/monitor/containers/${encodeURIComponent(id)}/logs`,
    { ...NO_CACHE, params: { tail } },
  )) as MonitorLogs
}

export async function getMonitorStorage(): Promise<MonitorStorage> {
  return (await api.get('/api/monitor/docker/storage', NO_CACHE)) as MonitorStorage
}

export async function getMonitorEvents(window: MonitorWindow = '24h'): Promise<MonitorEvents> {
  return (await api.get('/api/monitor/events', {
    ...NO_CACHE,
    params: { window },
  })) as MonitorEvents
}

// ============================================================
// 🆕 Phase 3–4
// ============================================================
export async function getMonitorApm(window: MonitorWindow): Promise<MonitorApm> {
  return (await api.get('/api/monitor/apm', { ...NO_CACHE, params: { window } })) as MonitorApm
}

export async function getMonitorSlowRequests(window: MonitorWindow): Promise<MonitorSlowRequests> {
  return (await api.get('/api/monitor/apm/slow', {
    ...NO_CACHE,
    params: { window },
  })) as MonitorSlowRequests
}

export async function getMonitorDb(window: MonitorWindow): Promise<MonitorDb> {
  return (await api.get('/api/monitor/db', { ...NO_CACHE, params: { window } })) as MonitorDb
}

export async function getMonitorDiagnostics(): Promise<MonitorDiagnostics> {
  return (await api.get('/api/monitor/diagnostics', NO_CACHE)) as MonitorDiagnostics
}

export async function getMonitorBackups(days = 30): Promise<MonitorBackups> {
  return (await api.get('/api/monitor/backups', {
    ...NO_CACHE,
    params: { days },
  })) as MonitorBackups
}

export async function getMonitorProbes(): Promise<MonitorProbes> {
  return (await api.get('/api/monitor/probes', NO_CACHE)) as MonitorProbes
}

export async function getMonitorTraffic(window: MonitorWindow = '24h'): Promise<MonitorTraffic> {
  return (await api.get('/api/monitor/traffic', {
    ...NO_CACHE,
    params: { window },
  })) as MonitorTraffic
}
