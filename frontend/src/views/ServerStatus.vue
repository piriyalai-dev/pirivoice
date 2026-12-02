<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ServerStatusHeader from '@/components/system/ServerStatusHeader.vue'
import TriageHero from '@/components/system/TriageHero.vue'
import TabsBar from '@/components/system/TabsBar.vue'
import HostTab from '@/components/system/HostTab.vue'
import DockerTab from '@/components/system/DockerTab.vue'
import ApmTab from '@/components/system/ApmTab.vue'
import DatabaseTab from '@/components/system/DatabaseTab.vue'
import OpsTab from '@/components/system/OpsTab.vue'
import ContainerDrawer from '@/components/system/ContainerDrawer.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import AppButton from '@/components/ui/AppButton.vue'
import {
  getMonitorDiagnostics,
  getMonitorHealth,
  getMonitorHostSeries,
  getMonitorSnapshot,
} from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import { fmtDuration } from '@/utils/monitorFormat'
import type {
  MonitorContainer,
  MonitorHealth,
  MonitorHostSeries,
  MonitorSnapshot,
  MonitorStatus,
  MonitorTabKey,
  MonitorWindow,
} from '@/types/monitor'

/**
 * 🖥️ หน้าสถานะเซิร์ฟเวอร์ (/app/system) — admin-only
 *
 * โครงตามสเปก Calm Observability:
 * - sticky header คุมช่วงเวลา + Live pill (pause/resume)
 * - TriageHero ตอบ "ตอนนี้พังไหม และพังเพราะอะไร" ก่อนแท็บ
 * - แท็บ 1–2 ใช้งานเต็ม · แท็บ 3–5 เตรียม seam ไว้ให้ Phase 3–4
 * - drawer ของ container เปิดทับ โดยไม่ทิ้งรายการด้านซ้าย
 */
const route = useRoute()
const router = useRouter()

const VALID_TABS: MonitorTabKey[] = ['host', 'docker', 'apm', 'db', 'jobs']
const VALID_WINDOWS: MonitorWindow[] = ['15m', '1h', '24h', '7d', '30d']

function initialTab(): MonitorTabKey {
  const q = typeof route.query.tab === 'string' ? route.query.tab : ''
  return VALID_TABS.includes(q as MonitorTabKey) ? (q as MonitorTabKey) : 'host'
}

function initialWindow(): MonitorWindow {
  const q = typeof route.query.range === 'string' ? route.query.range : ''
  return VALID_WINDOWS.includes(q as MonitorWindow) ? (q as MonitorWindow) : '15m'
}

const tab = ref<MonitorTabKey>(initialTab())
const range = ref<MonitorWindow>(initialWindow())
const perCore = ref(false)
const paused = ref(false)

const snapshotPoll = usePolling<MonitorSnapshot>({
  fetcher: getMonitorSnapshot,
  intervalMs: 5000,
})
const snapshot = snapshotPoll.data

const healthPoll = usePolling<MonitorHealth>({
  fetcher: getMonitorHealth,
  intervalMs: 5000,
})
const health = healthPoll.data

// 🧠 diagnostics (rule engine) — 30 วิพอ (ข้อมูลรวมหลายชั้น ไม่ต้องถี่เท่า snapshot)
const diagnosticsPoll = usePolling({
  fetcher: getMonitorDiagnostics,
  intervalMs: 30000,
})
const diagnostics = diagnosticsPoll.data

const series = ref<MonitorHostSeries | null>(null)
const seriesLoading = ref(false)
const seriesError = ref('')

onMounted(() => {
  snapshotPoll.start()
  healthPoll.start()
  diagnosticsPoll.start()
  void loadSeries()
})

async function loadSeries(): Promise<void> {
  seriesLoading.value = true
  seriesError.value = ''
  try {
    series.value = await getMonitorHostSeries(range.value, perCore.value)
  } catch (e) {
    seriesError.value = e instanceof Error ? e.message : 'โหลดกราฟไม่สำเร็จ'
  } finally {
    seriesLoading.value = false
  }
}

watch([range, perCore], () => {
  void loadSeries()
})

watch(paused, (value) => {
  if (value) {
    snapshotPoll.pause()
    healthPoll.pause()
    diagnosticsPoll.pause()
  } else {
    snapshotPoll.resume()
    healthPoll.resume()
    diagnosticsPoll.resume()
    void loadSeries()
  }
})

const hostname = computed(() => {
  const h = snapshot.value?.host_info
  const name = h?.['hostname']
  return typeof name === 'string' ? name : 'เซิร์ฟเวอร์'
})

const uptime = computed(() => fmtDuration(snapshot.value?.host?.uptime_seconds ?? null))
const stale = computed(() => snapshot.value?.stale === true || snapshotPoll.isStale.value)

/** สถานะรวมของ Triage — health (container/disk/probe) + diagnostics (DB/event loop/backup) */
const triageStatus = computed<MonitorStatus>(() => {
  const diags = diagnostics.value?.items ?? []
  if (diags.some((d) => d.severity === 'critical')) return 'critical'
  const base: MonitorStatus = health.value?.status ?? 'unknown'
  if (diags.some((d) => d.severity === 'warn') && base === 'ok') return 'warn'
  return base
})

const triageIssues = computed(() => {
  const list = [
    ...(health.value?.issues ?? []),
    ...(diagnostics.value?.items ?? []).map((d) => d.title),
  ]
  return [...new Set(list)].slice(0, 4)
})

const tabs = computed(() => [
  { key: 'host' as const, label: 'ภาพรวมเครื่อง' },
  { key: 'docker' as const, label: 'Docker & Services', count: snapshot.value?.containers.length },
  { key: 'apm' as const, label: 'ประสิทธิภาพ API' },
  { key: 'db' as const, label: 'ฐานข้อมูล' },
  { key: 'jobs' as const, label: 'งานเบื้องหลัง' },
])

// ===== drawer =====
const selected = ref<MonitorContainer | null>(null)
const drawerTab = ref<'res' | 'logs'>('res')

const drawerContainer = computed<MonitorContainer | null>(() => {
  const cur = selected.value
  if (!cur) return null
  const key = cur.full_id ?? cur.id
  const fresh = snapshot.value?.containers.find((c) => (c.full_id ?? c.id) === key)
  return fresh ?? cur
})

function openContainer(c: MonitorContainer): void {
  drawerTab.value = 'res'
  selected.value = c
}

function openLogs(c: MonitorContainer): void {
  drawerTab.value = 'logs'
  selected.value = c
}

function closeDrawer(): void {
  selected.value = null
}

// ===== query sync =====
watch([tab, range, () => selected.value?.id], () => {
  const query: Record<string, string | string[]> = { ...(route.query as Record<string, string | string[]>) }
  delete query.container
  query.tab = tab.value
  query.range = range.value
  if (selected.value) query.container = selected.value.id
  void router.replace({ query })
})

// deep link: เปิด drawer ตาม ?container= หลัง snapshot โหลดครั้งแรก
const deepLinkHandled = ref(false)
watch(
  snapshot,
  (snap) => {
    if (!snap || deepLinkHandled.value) return
    deepLinkHandled.value = true
    const q = typeof route.query.container === 'string' ? route.query.container : ''
    if (!q) return
    const found = snap.containers.find((c) => c.id === q || (c.full_id ?? '').startsWith(q))
    if (found) selected.value = found
  },
)

function onHoverEnter(): void {
  snapshotPoll.setHoverPaused(true)
}

function onHoverLeave(): void {
  snapshotPoll.setHoverPaused(false)
}

function refreshAll(): void {
  void snapshotPoll.refresh()
  void healthPoll.refresh()
  void diagnosticsPoll.refresh()
  void loadSeries()
}
</script>

<template>
  <div>
    <ServerStatusHeader
      :hostname="hostname"
      :uptime="uptime"
      :window="range"
      :paused="paused"
      :fetching="snapshotPoll.isFetching.value || seriesLoading"
      @update:window="range = $event"
      @toggle-live="paused = !paused"
      @refresh="refreshAll"
    />

    <div class="mt-4 space-y-4">
      <TriageHero
        :status="triageStatus"
        :issues="triageIssues"
        :updated-at="health?.updated_at ?? null"
        :running="health?.containers_running ?? 0"
        :total="health?.containers_total ?? 0"
        @inspect="tab = 'docker'"
      />

      <div
        v-if="stale"
        class="rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn"
      >
        ข้อมูลอาจไม่เป็นปัจจุบัน — เชื่อมต่อ collector ไม่ได้ (ข้อมูลล่าสุดจากฐานข้อมูล)
      </div>

      <TabsBar v-model="tab" :tabs="tabs" />

      <!-- cold loading -->
      <div v-if="snapshotPoll.isLoading.value && !snapshot" class="space-y-4">
        <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div v-for="i in 4" :key="i" class="h-[112px] animate-pulse rounded-2xl border border-line bg-surface"></div>
        </div>
        <div class="h-[260px] animate-pulse rounded-2xl border border-line bg-surface"></div>
      </div>

      <!-- error ครั้งแรก -->
      <div v-else-if="snapshotPoll.error.value && !snapshot" class="rounded-2xl border border-line bg-surface">
        <AppEmptyState
          icon="bi-hdd-network"
          title="โหลดสถานะเซิร์ฟเวอร์ไม่สำเร็จ"
          :description="snapshotPoll.error.value.message"
        >
          <AppButton variant="secondary" size="sm" @click="refreshAll">
            <template #icon><i class="bi bi-arrow-clockwise" /></template>
            ลองใหม่
          </AppButton>
        </AppEmptyState>
      </div>

      <template v-else>
        <div
          :class="['transition-opacity', stale ? 'opacity-70' : '']"
          @mouseenter="onHoverEnter"
          @mouseleave="onHoverLeave"
        >
          <HostTab
            v-if="tab === 'host'"
            v-model:per-core="perCore"
            :snapshot="snapshot"
            :series="series"
            :loading="seriesLoading"
          />
          <DockerTab
            v-else-if="tab === 'docker'"
            :containers="snapshot?.containers ?? []"
            :df="snapshot?.df ?? null"
            :updated-at="snapshot?.updated_at ?? null"
            :stale="stale"
            @select="openContainer"
            @logs="openLogs"
          />
          <ApmTab v-else-if="tab === 'apm'" :window="range" />
          <DatabaseTab v-else-if="tab === 'db'" :window="range" />
          <OpsTab v-else :window="range" />
        </div>

        <p v-if="tab === 'host' && seriesError" class="text-xs text-warn">
          กราฟโหลดไม่สำเร็จ: {{ seriesError }}
        </p>
      </template>
    </div>

    <ContainerDrawer
      :container="drawerContainer"
      :initial-tab="drawerTab"
      :live="!paused"
      @close="closeDrawer"
    />
  </div>
</template>
