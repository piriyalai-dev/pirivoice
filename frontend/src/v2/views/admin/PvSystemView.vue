<script setup lang="ts">
import { defineAsyncComponent, computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as monitor from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import {
  detectMonitorEnvironment,
  normalizeHealth,
  normalizeHostSeries,
  normalizeSnapshot,
} from '@/utils/monitorFormat'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvSystemHeader from './system/PvSystemHeader.vue'
import PvSystemOverviewTab from './system/PvSystemOverviewTab.vue'
import PvSystemHostTab from './system/PvSystemHostTab.vue'
import PvSystemDockerTab from './system/PvSystemDockerTab.vue'
import PvSystemApmTab from './system/PvSystemApmTab.vue'
import PvSystemDbTab from './system/PvSystemDbTab.vue'
import PvSystemJobsTab from './system/PvSystemJobsTab.vue'
import PvSystemContainerDrawer, {
  type ContainerDrawerMode,
} from './system/PvSystemContainerDrawer.vue'
import {
  buildMonitorTabs,
  normalizeMonitorTab,
  normalizeMonitorWindow,
  VALID_MONITOR_WINDOWS,
} from './system/monitorTabs'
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
  MonitorProbes,
  MonitorSlowRequests,
  MonitorSnapshot,
  MonitorStorage,
  MonitorTabKey,
  MonitorTraffic,
  MonitorWindow,
} from '@/types/monitor'
import '@/v2/styles/monitor.css'

const route = useRoute()
const router = useRouter()

const liveLogsEnabled = import.meta.env.VITE_SYSTEM_LIVE_LOGS === 'true'
const LiveLogs = defineAsyncComponent(() => import('./system/PvSystemLiveLogs.vue'))
const tab = computed<MonitorTabKey>(() =>
  liveLogsEnabled && route.query.tab === 'logs' ? 'logs' : normalizeMonitorTab(route.query.tab),
)
const logSourcesByTab: Partial<Record<MonitorTabKey, string>> = {
  host: 'docker', docker: 'docker', apm: 'api', db: 'database', jobs: 'backup',
}
const logContextSource = computed(() => {
  const value = route.query.logSource
  return typeof value === 'string' && Object.values(logSourcesByTab).includes(value)
    ? value
    : undefined
})
const logContextTime = computed(() => {
  const value = route.query.logTime
  return typeof value === 'string' && /^\d{12,13}$/.test(value) ? Number(value) : undefined
})
const statusReturn = ref<{ path: string; scroll: number } | null>(null)

async function openContextLogs(source = logSourcesByTab[tab.value], time?: string | null) {
  if (!liveLogsEnabled || tab.value === 'logs') return
  statusReturn.value = { path: route.fullPath, scroll: window.scrollY }
  const moment = time ? Date.parse(time) : NaN
  await router.push({ query: {
    tab: 'logs', ...(source ? { logSource: source } : {}),
    ...(Number.isFinite(moment) ? { logTime: String(moment) } : {}),
  } })
}

async function returnFromLogs() {
  if (statusReturn.value) {
    router.back()
  } else {
    await router.replace({ query: { tab: 'overview' } })
  }
}

watch(tab, (next, previous) => {
  if (previous !== 'logs' || next === 'logs' || !statusReturn.value) return
  const saved = statusReturn.value
  statusReturn.value = null
  if (saved.path === route.fullPath) {
    requestAnimationFrame(() => {
      window.scrollTo({ top: saved.scroll, behavior: 'instant' })
      document.querySelector<HTMLElement>('[data-testid="monitor-open-logs"]')?.focus({ preventScroll: true })
    })
  }
})

const range = computed<MonitorWindow>(() => normalizeMonitorWindow(route.query.range))
const filterQuery = computed(() =>
  typeof route.query.filter === 'string' ? route.query.filter : '',
)
const containerParam = computed(() =>
  typeof route.query.container === 'string' ? route.query.container : '',
)

const perCore = ref(false)
const userPaused = ref(false)

/** นำทางด้วย router.push เพื่อให้ปุ่ม Back ของเบราว์เซอร์ย้อนแท็บ/ช่วงเวลาได้จริง */
function navigateMonitor(next: { tab?: MonitorTabKey; range?: MonitorWindow; filter?: string }) {
  const query: Record<string, string> = {}
  const targetTab = next.tab ?? tab.value
  const targetRange = next.range ?? range.value
  query.tab = targetTab
  query.range = targetRange
  if (next.filter) query.filter = next.filter
  void router.push({ query })
}

function setContainerQuery(id?: string) {
  const query = { ...route.query }
  if (id) query.container = id
  else delete query.container
  void router.push({ query })
}

// ---------- Cadence แยกตามความถี่จริงของข้อมูล ----------
const healthPoll = usePolling<MonitorHealth>({
  fetcher: (signal) => monitor.getMonitorHealth(signal),
  intervalMs: 5000,
})

const snapshotPoll = usePolling<MonitorSnapshot>({
  fetcher: (signal) => monitor.getMonitorSnapshot(signal),
  intervalMs: 5000,
  enabled: () => tab.value === 'overview' || tab.value === 'host' || tab.value === 'docker',
})

const hostInfoPoll = usePolling<MonitorHostInfo>({
  fetcher: (signal) => monitor.getMonitorHostInfo(signal),
  intervalMs: 60_000,
  enabled: () => tab.value === 'host',
})

const diagnosticsPoll = usePolling<MonitorDiagnostics>({
  fetcher: (signal) => monitor.getMonitorDiagnostics(signal),
  intervalMs: 30_000,
  enabled: () => tab.value === 'overview' || tab.value === 'jobs',
})

const probesPoll = usePolling<MonitorProbes>({
  fetcher: (signal) => monitor.getMonitorProbes(signal),
  intervalMs: 30_000,
  enabled: () => tab.value === 'overview' || tab.value === 'jobs',
})

const backupsPoll = usePolling<MonitorBackups>({
  fetcher: (signal) => monitor.getMonitorBackups(30, signal),
  intervalMs: 60_000,
  enabled: () => tab.value === 'overview' || tab.value === 'jobs',
})

// ---------- ข้อมูลที่ผูกกับแท็บ/ช่วงเวลา + Sequence & Abort Guard ----------
const seriesState = ref<{
  key: string
  data: MonitorHostSeries | null
  loading: boolean
  error: string
}>({ key: '', data: null, loading: false, error: '' })

const dockerData = ref<{
  containers: MonitorContainers | null
  storage: MonitorStorage | null
  events: MonitorEvents | null
  loading: boolean
  error: string
}>({ containers: null, storage: null, events: null, loading: false, error: '' })

const apmData = ref<{
  key: string
  apm: MonitorApm | null
  slow: MonitorSlowRequests | null
  traffic: MonitorTraffic | null
  loading: boolean
  error: string
}>({ key: '', apm: null, slow: null, traffic: null, loading: false, error: '' })

const dbData = ref<{
  key: string
  db: MonitorDb | null
  loading: boolean
  error: string
}>({ key: '', db: null, loading: false, error: '' })

let seriesSeq = 0
let seriesAbort: AbortController | null = null

let tabSeq = 0
let tabAbort: AbortController | null = null

async function loadHostSeries(): Promise<void> {
  if (tab.value !== 'overview' && tab.value !== 'host') return
  const key = `${range.value}:${perCore.value ? '1' : '0'}`
  seriesAbort?.abort()
  const controller = new AbortController()
  seriesAbort = controller
  const seq = ++seriesSeq
  seriesState.value.loading = true
  seriesState.value.error = ''

  try {
    const raw = await monitor.getMonitorHostSeries(range.value, perCore.value, controller.signal)
    if (seq !== seriesSeq || controller.signal.aborted) return
    seriesState.value = {
      key,
      data: normalizeHostSeries(raw, range.value),
      loading: false,
      error: '',
    }
  } catch (e) {
    if (seq !== seriesSeq || controller.signal.aborted) return
    seriesState.value.loading = false
    seriesState.value.error = e instanceof Error ? e.message : 'โหลดกราฟไม่สำเร็จ'
  }
}

async function loadScopedTab(): Promise<void> {
  const curTab = tab.value
  const curRange = range.value
  const key = `${curTab}:${curRange}`

  tabAbort?.abort()
  const controller = new AbortController()
  tabAbort = controller
  const seq = ++tabSeq

  try {
    if (curTab === 'overview') {
      const [apmRes, dbRes] = await Promise.allSettled([
        monitor.getMonitorApm(curRange, controller.signal),
        monitor.getMonitorDb(curRange, controller.signal),
      ])
      if (seq !== tabSeq || controller.signal.aborted) return
      if (apmRes.status === 'fulfilled') {
        apmData.value = { ...apmData.value, key, apm: apmRes.value }
      }
      if (dbRes.status === 'fulfilled') {
        dbData.value = { key, db: dbRes.value, loading: false, error: '' }
      }
      return
    }

    if (curTab === 'docker') {
      dockerData.value.loading = true
      const [cRes, sRes, eRes] = await Promise.allSettled([
        monitor.getMonitorContainers(controller.signal),
        monitor.getMonitorStorage(controller.signal),
        monitor.getMonitorEvents(curRange, controller.signal),
      ])
      if (seq !== tabSeq || controller.signal.aborted) return
      const errMsgs: string[] = []
      if (cRes.status === 'rejected') errMsgs.push('รายการคอนเทนเนอร์')
      if (sRes.status === 'rejected') errMsgs.push('พื้นที่ Docker')
      if (eRes.status === 'rejected') errMsgs.push('เหตุการณ์ย้อนหลัง')
      dockerData.value = {
        containers: cRes.status === 'fulfilled' ? cRes.value : dockerData.value.containers,
        storage: sRes.status === 'fulfilled' ? sRes.value : dockerData.value.storage,
        events: eRes.status === 'fulfilled' ? eRes.value : dockerData.value.events,
        loading: false,
        error: errMsgs.length ? `โหลดไม่สำเร็จ: ${errMsgs.join(', ')}` : '',
      }
      return
    }

    if (curTab === 'apm') {
      apmData.value.loading = true
      const [aRes, sRes, tRes] = await Promise.allSettled([
        monitor.getMonitorApm(curRange, controller.signal),
        monitor.getMonitorSlowRequests(curRange, controller.signal),
        monitor.getMonitorTraffic(curRange, controller.signal),
      ])
      if (seq !== tabSeq || controller.signal.aborted) return
      const errMsgs: string[] = []
      if (aRes.status === 'rejected') errMsgs.push('APM')
      if (sRes.status === 'rejected') errMsgs.push('คำขอช้า')
      if (tRes.status === 'rejected') errMsgs.push('ทราฟฟิก')
      apmData.value = {
        key,
        apm: aRes.status === 'fulfilled' ? aRes.value : null,
        slow: sRes.status === 'fulfilled' ? sRes.value : null,
        traffic: tRes.status === 'fulfilled' ? tRes.value : null,
        loading: false,
        error: errMsgs.length ? `โหลดไม่สำเร็จ: ${errMsgs.join(', ')}` : '',
      }
      return
    }

    if (curTab === 'db') {
      dbData.value.loading = true
      const res = await monitor.getMonitorDb(curRange, controller.signal)
      if (seq !== tabSeq || controller.signal.aborted) return
      dbData.value = { key, db: res, loading: false, error: '' }
    }
  } catch (e) {
    if (seq !== tabSeq || controller.signal.aborted) return
    if (curTab === 'db') {
      dbData.value = {
        key,
        db: dbData.value.key === key ? dbData.value.db : null,
        loading: false,
        error: e instanceof Error ? e.message : 'โหลดข้อมูลฐานข้อมูลไม่สำเร็จ',
      }
    }
  }
}

function startAll() {
  healthPoll.start()
  snapshotPoll.start()
  hostInfoPoll.start()
  diagnosticsPoll.start()
  probesPoll.start()
  backupsPoll.start()
}

function refreshActive() {
  void healthPoll.refresh(true)
  if (tab.value === 'overview' || tab.value === 'host' || tab.value === 'docker') {
    void snapshotPoll.refresh(true)
  }
  if (tab.value === 'host') void hostInfoPoll.refresh(true)
  if (tab.value === 'overview' || tab.value === 'jobs') {
    void diagnosticsPoll.refresh(true)
    void probesPoll.refresh(true)
    void backupsPoll.refresh(true)
  }
  void loadHostSeries()
  void loadScopedTab()
}

const allPollers = [
  healthPoll,
  snapshotPoll,
  hostInfoPoll,
  diagnosticsPoll,
  probesPoll,
  backupsPoll,
]

function togglePause() {
  userPaused.value = !userPaused.value
  for (const p of allPollers) {
    if (userPaused.value) p.pause()
    else p.resume()
  }
  if (!userPaused.value) {
    void loadHostSeries()
    void loadScopedTab()
  }
}

function onHoverPause(active: boolean) {
  for (const p of allPollers) p.setHoverPaused(active)
}

function isPollStaleOrEmpty(last: Date | null, maxAgeMs = 3000): boolean {
  return !last || Date.now() - last.getTime() > maxAgeMs
}

watch(perCore, () => {
  if (tab.value === 'host') void loadHostSeries()
})

watch(range, () => {
  void loadHostSeries()
  void loadScopedTab()
})

watch(tab, (next) => {
  if (next === 'host' && isPollStaleOrEmpty(hostInfoPoll.lastSuccessAt.value)) {
    void hostInfoPoll.refresh()
  }
  if (next === 'jobs') {
    if (isPollStaleOrEmpty(diagnosticsPoll.lastSuccessAt.value)) void diagnosticsPoll.refresh()
    if (isPollStaleOrEmpty(probesPoll.lastSuccessAt.value)) void probesPoll.refresh()
    if (isPollStaleOrEmpty(backupsPoll.lastSuccessAt.value)) void backupsPoll.refresh()
  }
  if (
    (next === 'overview' || next === 'host' || next === 'docker') &&
    isPollStaleOrEmpty(snapshotPoll.lastSuccessAt.value)
  ) {
    void snapshotPoll.refresh()
  }
  const expectedSeriesKey = `${range.value}:${perCore.value ? '1' : '0'}`
  if ((next === 'overview' || next === 'host') && seriesState.value.key !== expectedSeriesKey) {
    void loadHostSeries()
  }
  if (next !== 'host' && next !== 'jobs') {
    void loadScopedTab()
  }
})

onMounted(() => {
  startAll()
  void loadHostSeries()
  void loadScopedTab()
})

onBeforeUnmount(() => {
  seriesAbort?.abort()
  tabAbort?.abort()
})

const health = computed(() => normalizeHealth(healthPoll.data.value))
const snapshot = computed(() => normalizeSnapshot(snapshotPoll.data.value))
const activeSeries = computed(() => {
  const expectedKey = `${range.value}:${perCore.value ? '1' : '0'}`
  return seriesState.value.key === expectedKey ? seriesState.value.data : null
})

const environment = computed(() => {
  const originHost = typeof window !== 'undefined' ? window.location.hostname : ''
  const detected = detectMonitorEnvironment(originHost, snapshot.value?.host_info)
  if (import.meta.env.VITE_APP_ENV === 'staging' && detected.key !== 'staging') {
    return { key: 'staging' as const, label: 'Staging' }
  }
  return detected
})

const hostname = computed(() => {
  const info = snapshot.value?.host_info
  const name = info?.['hostname']
  return typeof name === 'string' ? name : ''
})

const jobsWarnCount = computed(() => {
  const items = diagnosticsPoll.data.value?.items ?? []
  return items.filter((d) => d.severity === 'critical' || d.severity === 'warn').length
})

const tabs = computed(() =>
  buildMonitorTabs({
    jobsBadgeCount: jobsWarnCount.value,
    jobsBadgeTone: (diagnosticsPoll.data.value?.items ?? []).some((d) => d.severity === 'critical')
      ? 'bad'
      : 'warn',
    extraTabs: [{ key: 'logs', label: 'Live Logs', enabled: liveLogsEnabled }],
  }),
)

const isStale = computed(
  () =>
    healthPoll.isStale.value ||
    snapshotPoll.isStale.value ||
    Boolean(health.value?.stale) ||
    Boolean(snapshot.value?.stale),
)

const partialErrors = computed(() => {
  const errs: string[] = []
  if (healthPoll.error.value && health.value) errs.push('Health')
  if (snapshotPoll.error.value && snapshot.value) errs.push('เครื่องเซิร์ฟเวอร์')
  if (diagnosticsPoll.error.value) errs.push('การวินิจฉัย')
  if (probesPoll.error.value) errs.push('Probes')
  if (backupsPoll.error.value) errs.push('สำรองข้อมูล')
  if (dockerData.value.error && tab.value === 'docker') errs.push(dockerData.value.error)
  if (apmData.value.error && tab.value === 'apm') errs.push(apmData.value.error)
  if (dbData.value.error && tab.value === 'db') errs.push('ฐานข้อมูล')
  return errs
})

const isFatalError = computed(() =>
  Boolean(healthPoll.error.value && !health.value && !snapshot.value),
)

// ---------- Docker Container Drawer ----------
const drawerMode = ref<ContainerDrawerMode>('overview')

const activeDrawerContainer = computed(() => {
  const cid = containerParam.value
  if (!cid) return null
  const pool = [
    ...(dockerData.value.containers?.items ?? []),
    ...(snapshot.value?.containers ?? []),
  ]
  return pool.find((c) => c.full_id === cid || c.id === cid) ?? null
})

watch(containerParam, (cid, prev) => {
  if (!cid) drawerMode.value = 'overview'
  else if (!prev) {
    // เปิดจาก URL ตรง ให้เริ่มที่ overview เสมอถ้าไม่ได้เปิดผ่านปุ่มในตาราง
  }
})

function openDrawerFromTab(id: string, mode: ContainerDrawerMode) {
  drawerMode.value = mode
  setContainerQuery(id)
}

const activeApmData = computed(() => {
  const prefix = `apm:${range.value}`
  return apmData.value.key === prefix
    ? apmData.value
    : {
        apm: null,
        slow: null,
        traffic: null,
        loading: apmData.value.loading,
        error: apmData.value.error,
      }
})

const activeDbData = computed(() => {
  const prefix = `db:${range.value}`
  return dbData.value.key === prefix
    ? dbData.value
    : { db: null, loading: dbData.value.loading, error: dbData.value.error }
})

const jobsError = computed(() => {
  if (backupsPoll.error.value && probesPoll.error.value && diagnosticsPoll.error.value) {
    return backupsPoll.error.value.message || 'โหลดข้อมูลงานระบบไม่สำเร็จ'
  }
  return ''
})
</script>

<template>
  <div class="pv-mon">
    <PvSystemHeader
      :environment="environment"
      :hostname="hostname"
      :tabs="tabs"
      :active-tab="tab"
      :range="range"
      :ranges="VALID_MONITOR_WINDOWS"
      :updated-at="health?.updated_at ?? snapshot?.updated_at ?? null"
      :last-success-at="healthPoll.lastSuccessAt.value"
      :is-paused="userPaused"
      :is-fetching="healthPoll.isFetching.value || seriesState.loading"
      :is-stale="isStale"
      :partial-errors="partialErrors"
      :show-controls="tab !== 'logs'"
      @update:active-tab="navigateMonitor({ tab: $event as MonitorTabKey })"
      @update:range="navigateMonitor({ range: $event })"
      @toggle-pause="togglePause"
      @refresh="refreshActive"
    />

    <div v-if="liveLogsEnabled && tab !== 'logs'" class="pv-mon-card-head">
      <button type="button" class="pv-mon-btn-sm" data-testid="monitor-open-logs" @click="openContextLogs()">
        เหตุการณ์ใน Live Logs
      </button>
    </div>
    <LiveLogs
      v-if="tab === 'logs'"
      :context-source="logContextSource"
      :context-time="logContextTime"
      :can-return="true"
      @back="returnFromLogs"
    />

    <PvEmpty
      v-else-if="isFatalError"
      mode="error"
      message="โหลดสถานะล่าสุดไม่สำเร็จ"
      @retry="refreshActive"
    />

    <PvEmpty
      v-else-if="healthPoll.isLoading.value && !health && !snapshot"
      mode="loading"
      message="กำลังอ่านสถานะเซิร์ฟเวอร์…"
    />

    <template v-else>
      <PvSystemOverviewTab
        v-if="tab === 'overview'"
        :environment="environment"
        :range="range"
        :health="health"
        :snapshot="snapshot"
        :series="activeSeries"
        :series-loading="seriesState.loading"
        :series-error="seriesState.error"
        :diagnostics="diagnosticsPoll.data.value?.items ?? []"
        :probes="probesPoll.data.value?.items ?? null"
        :backups="backupsPoll.data.value?.items ?? null"
        :apm="apmData.apm"
        :db="dbData.db"
        :is-stale="isStale"
        :loading="healthPoll.isLoading.value"
        @navigate="navigateMonitor"
        @hover-start="onHoverPause(true)"
        @hover-end="onHoverPause(false)"
      />

      <PvSystemHostTab
        v-else-if="tab === 'host'"
        v-model:per-core="perCore"
        :range="range"
        :snapshot="snapshot"
        :host-info="hostInfoPoll.data.value"
        :series="activeSeries"
        :series-loading="seriesState.loading"
        :series-error="seriesState.error"
        :is-stale="isStale"
        @hover-start="onHoverPause(true)"
        @hover-end="onHoverPause(false)"
      />

      <PvSystemDockerTab
        v-else-if="tab === 'docker'"
        :snapshot="snapshot"
        :containers="dockerData.containers"
        :storage="dockerData.storage"
        :events="dockerData.events"
        :initial-filter="filterQuery"
        :loading="dockerData.loading"
        :error="dockerData.error"
        :is-stale="isStale"
        @open-container="openDrawerFromTab"
        @retry="loadScopedTab"
      />

      <PvSystemApmTab
        v-else-if="tab === 'apm'"
        :range="range"
        :apm="activeApmData.apm"
        :slow-requests="activeApmData.slow"
        :traffic="activeApmData.traffic"
        :health-api-p95-ms="health?.api_p95_ms ?? null"
        :loading="activeApmData.loading"
        :error="activeApmData.error"
        :is-stale="isStale"
        @retry="loadScopedTab"
        @hover-start="onHoverPause(true)"
        @hover-end="onHoverPause(false)"
      />

      <PvSystemDbTab
        v-else-if="tab === 'db'"
        :range="range"
        :db="activeDbData.db"
        :loading="activeDbData.loading"
        :error="activeDbData.error"
        :is-stale="isStale"
        @retry="loadScopedTab"
      />

      <PvSystemJobsTab
        v-else
        :backups="backupsPoll.data.value"
        :probes="probesPoll.data.value"
        :diagnostics="diagnosticsPoll.data.value"
        :loading="backupsPoll.isLoading.value && probesPoll.isLoading.value"
        :error="jobsError"
        :is-stale="isStale"
        @navigate="navigateMonitor"
        :live-logs-enabled="liveLogsEnabled"
        @open-backup-logs="openContextLogs('backup', $event)"
        @retry="refreshActive"
      />
    </template>

    <PvSystemContainerDrawer
      :container-id="containerParam"
      :container="activeDrawerContainer"
      :initial-mode="drawerMode"
      :live="!userPaused"
      :live-logs-enabled="liveLogsEnabled"
      @open-live-logs="openContextLogs('docker', $event)"
      @update:mode="drawerMode = $event"
      @close="setContainerQuery()"
    />
  </div>
</template>
