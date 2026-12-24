<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { startLiveLogs } from '@/services/liveLogs'
import { useAuthStore } from '@/stores/auth'
import {
  logEnvironments,
  logLevels,
  logSources,
  type LiveConnection,
  type LiveEvent,
} from '@/types/liveLogs'
import {
  LIVE_APP_LABELS,
  LIVE_APP_SHORT,
  LIVE_ENV_LABELS,
  LIVE_ENV_SHORT,
  LIVE_LEVEL_LABELS,
  LIVE_LEVEL_SHORT,
  LIVE_OUTCOME_LABELS,
  LIVE_SOURCE_LABELS,
  collapseLiveRows,
  fmtLiveClock,
  fmtLiveDateTime,
  liveEvidence,
  matchesLiveFilters,
  type LiveFilterState,
  type LiveMode,
  type LiveRow,
  type LiveTimelineFilter,
} from '@/utils/liveLogFormat'

const props = defineProps<{ contextSource?: string; contextTime?: number; canReturn?: boolean }>()
const emit = defineEmits<{ back: [] }>()

const LIMIT = 1500
const MAX_ROWS = 300
const BATCH_MS = 150
const auth = useAuthStore()
const events = shallowRef<LiveEvent[]>([])
const state = ref<LiveConnection>('connecting')
const sources = ref<Record<string, string>>({})
const gaps = ref(0)
const dropped = ref(0)
const pending = ref(0)
const mode = ref<LiveMode>('simple')
const text = ref('')
const source = ref('')
const useContext = ref(true)
const app = ref('')
const env = ref('')
const serverDropped = ref(0)
const level = ref('')
const since = ref('')
const full = ref(false)
const nativeFull = ref(false)
const filtersOpen = ref(false)
const following = ref(true)
const selected = shallowRef<LiveRow | null>(null)
const timeline = ref<LiveTimelineFilter | null>(null)
const stageRef = ref<HTMLElement | null>(null)
const viewport = ref<HTMLElement | null>(null)
const clock = ref(Date.now())
const lastHeartbeat = ref<number | null>(null)
let stopStream: (() => void) | undefined
let timer: number | undefined
let clockTimer: number | undefined
const batch = new Map<string, LiveEvent>()
const seen = new Set<string>()
let anchor: { key: string; offset: number } | null = null

const modes: readonly [LiveMode, string][] = [
  ['simple', 'อ่านง่าย'],
  ['activity', 'กิจกรรม'],
  ['problems', 'คำเตือนและข้อผิดพลาด'],
  ['technical', 'เทคนิค'],
]
const labels: Record<LiveConnection, string> = {
  connecting: 'กำลังเชื่อมต่อ',
  open: 'เชื่อมต่อแล้ว',
  reconnecting: 'กำลังเชื่อมต่อใหม่',
  denied: 'ไม่มีสิทธิ์ดู Live Logs',
  unavailable: 'Live Logs ยังไม่พร้อม',
}
const sourceLabels = LIVE_SOURCE_LABELS
const levelLabels = LIVE_LEVEL_LABELS
const outcomes = LIVE_OUTCOME_LABELS

const activeContextTime = computed(() =>
  useContext.value ? props.contextTime : undefined,
)
const filtered = computed(() =>
  Boolean(
    text.value ||
      source.value ||
      app.value ||
      env.value ||
      level.value ||
      since.value ||
      timeline.value ||
      mode.value !== 'simple' ||
      activeContextTime.value,
  ),
)
const filterState = computed<LiveFilterState>(() => ({
  text: text.value,
  app: app.value,
  env: env.value,
  source: source.value,
  level: level.value,
  sinceMs: since.value ? Number(since.value) : null,
  mode: mode.value,
  now: clock.value,
  timeline: timeline.value,
  contextTime: activeContextTime.value,
}))
const matching = computed(() =>
  events.value.filter((event) => matchesLiveFilters(event, filterState.value)),
)
const rows = computed(() => collapseLiveRows(matching.value, mode.value, text.value))
const displayRows = computed(() => rows.value.slice(-MAX_ROWS))
const filterSources = computed(() =>
  logSources.filter(
    (key) => key in sources.value || events.value.some((event) => event.source === key),
  ),
)
const allowedApps = computed(
  () =>
    [
      ['pirivoice', 'PIRIvoice'],
      ...(sources.value.pixel === 'ready' ? [['pixel', 'Pixel Stand']] : []),
      ...(sources.value.backup || sources.value.docker
        ? [['platform', 'โครงสร้างพื้นฐาน']]
        : []),
    ] as [string, string][],
)
const latestBySource = computed(() => {
  const latest = new Map<string, LiveEvent>()
  for (const event of events.value) {
    latest.set(event.app === 'pixel' ? 'pixel' : event.source, event)
  }
  return latest
})
const recentRate = computed(
  () =>
    (
      events.value.filter((event) => Date.parse(event.occurred_at) >= clock.value - 60000).length /
      60
    ).toFixed(1),
)
const last = computed(() => events.value[events.value.length - 1])
const originLabel = computed(() => {
  if (timeline.value) {
    const field = timeline.value.field === 'request_id' ? 'คำขอ' : 'งาน'
    return `ตาม${field} ${timeline.value.value}`
  }
  if (useContext.value && props.contextSource) {
    return sourceLabels[props.contextSource] ?? props.contextSource
  }
  if (app.value) return LIVE_APP_LABELS[app.value as LiveEvent['app']] ?? app.value
  return 'ทุกระบบที่มีสิทธิ์'
})
const evidenceText = computed(() =>
  selected.value ? JSON.stringify(liveEvidence(selected.value.event), null, 2) : '',
)

function timeLabel(value: string): string {
  return fmtLiveDateTime(value)
}

function rowLabel(row: LiveRow): string {
  const appLabel = LIVE_APP_LABELS[row.event.app]
  const levelLabel = LIVE_LEVEL_SHORT[row.event.level]
  const suffix = row.count > 1 ? ` รวม ${row.count} ครั้ง` : ''
  return `${appLabel} ${fmtLiveClock(row.event.occurred_at)} ${levelLabel} ${row.event.message}${suffix}`
}

function durationText(row: LiveRow): string {
  if (row.count > 1 || row.event.duration_ms === null) return '—'
  return `${row.event.duration_ms} ms`
}

function rowKey(row: LiveRow): string {
  return `${row.event.event_id}:${row.count}`
}

function findRowElement(key: string): HTMLElement | null {
  const element = viewport.value
  if (!element) return null
  const rows = element.querySelectorAll<HTMLElement>('.live-entry')
  for (const row of rows) {
    if (row.dataset.rowKey === key) return row
  }
  return null
}

function captureAnchor() {
  const element = viewport.value
  if (!element) return
  const rows = element.querySelectorAll<HTMLElement>('.live-entry')
  for (const row of rows) {
    const rect = row.getBoundingClientRect()
    const viewportRect = element.getBoundingClientRect()
    if (rect.bottom > viewportRect.top + 1) {
      anchor = {
        key: row.dataset.rowKey ?? '',
        offset: rect.top - viewportRect.top,
      }
      return
    }
  }
  anchor = null
}

function restoreAnchor() {
  const element = viewport.value
  if (!element || !anchor) return
  const row = findRowElement(anchor.key)
  if (!row) return
  const offset = row.getBoundingClientRect().top - element.getBoundingClientRect().top
  const delta = offset - anchor.offset
  if (Math.abs(delta) > 0.5) element.scrollTop += delta
}

function follow() {
  void nextTick(() => {
    const element = viewport.value
    if (!element) return
    if (following.value) {
      element.scrollTop = element.scrollHeight
    } else {
      restoreAnchor()
    }
  })
}

function scrollToLatest() {
  following.value = true
  pending.value = 0
  anchor = null
  follow()
}

function flush() {
  timer = undefined
  const additions = [...batch.values()]
  batch.clear()
  if (!additions.length) return
  const combined = [...events.value, ...additions].sort(
    (a, b) =>
      Date.parse(a.occurred_at) - Date.parse(b.occurred_at) ||
      a.event_id.localeCompare(b.event_id),
  )
  dropped.value += Math.max(0, combined.length - LIMIT)
  events.value = combined.slice(-LIMIT)
  if (!following.value) pending.value += additions.length
  follow()
}

function receive(event: LiveEvent) {
  if (seen.has(event.event_id)) return
  seen.add(event.event_id)
  if (seen.size > LIMIT * 2) {
    const oldest = seen.values().next().value
    if (oldest) seen.delete(oldest)
  }
  if (batch.size >= LIMIT) {
    dropped.value++
    return
  }
  batch.set(event.event_id, event)
  timer ??= window.setTimeout(flush, BATCH_MS)
}

function clearView() {
  window.clearTimeout(timer)
  timer = undefined
  batch.clear()
  events.value = []
  selected.value = null
  timeline.value = null
  pending.value = 0
  dropped.value = 0
  following.value = true
  anchor = null
}

function resetFilters() {
  useContext.value = false
  mode.value = 'simple'
  text.value = ''
  source.value = ''
  app.value = ''
  env.value = ''
  level.value = ''
  since.value = ''
  timeline.value = null
  scrollToLatest()
}

function clearFilters() {
  resetFilters()
}

function onScroll() {
  const element = viewport.value
  if (!element) return
  const atBottom = element.scrollHeight - element.clientHeight - element.scrollTop <= 28
  if (atBottom) {
    if (!following.value) {
      following.value = true
      pending.value = 0
      anchor = null
    }
    return
  }
  if (following.value) {
    following.value = false
  }
  captureAnchor()
}

function inspect(row: LiveRow) {
  selected.value = row
}

function hasFullscreenApi(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.fullscreenEnabled === 'boolean' &&
    document.fullscreenEnabled &&
    typeof HTMLElement !== 'undefined' &&
    typeof HTMLElement.prototype.requestFullscreen === 'function'
  )
}

async function toggleFullscreen() {
  if (full.value) {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen()
      } catch {
        // fallback ด้านล่างปิดเอง
      }
    }
    full.value = false
    nativeFull.value = false
    filtersOpen.value = false
    syncBodyScrollLock()
    return
  }
  const stage = stageRef.value
  if (stage && hasFullscreenApi()) {
    try {
      await stage.requestFullscreen()
      full.value = true
      nativeFull.value = true
      syncBodyScrollLock()
      return
    } catch {
      // ถูกปฏิเสธหรือเบราว์เซอร์ไม่รองรับ → ใช้ fallback overlay
    }
  }
  full.value = true
  nativeFull.value = false
  syncBodyScrollLock()
}

function onFullscreenChange() {
  const active = Boolean(stageRef.value && document.fullscreenElement === stageRef.value)
  nativeFull.value = active
  if (!active && full.value && document.fullscreenElement === null) {
    // ออกจาก native fullscreen (กด Esc หรือ exitFullscreen)
    full.value = false
  }
  if (!full.value) filtersOpen.value = false
  syncBodyScrollLock()
}

function syncBodyScrollLock() {
  if (typeof document === 'undefined' || !document.body) return
  document.body.style.overflow = full.value && !nativeFull.value ? 'hidden' : ''
}

function showTimeline(field: 'request_id' | 'job_id') {
  const current = selected.value?.event
  const value = current?.[field]
  if (!value || !current) return
  timeline.value = { field, value, app: current.app }
  selected.value = null
  void nextTick(() => {
    if (viewport.value) viewport.value.scrollTop = 0
  })
}

function connect() {
  stopStream?.()
  clearView()
  seen.clear()
  source.value = useContext.value ? (props.contextSource ?? '') : ''
  app.value = ''
  env.value = ''
  level.value = ''
  sources.value = {}
  serverDropped.value = 0
  gaps.value = 0
  state.value = 'connecting'
  lastHeartbeat.value = null
  stopStream = startLiveLogs(
    {
      event: receive,
      gap: (lost) => {
        gaps.value++
        serverDropped.value += lost
      },
      clearScope: (revoked) => {
        for (const [id, event] of batch) if (event.app === revoked) batch.delete(id)
        for (const event of events.value) if (event.app === revoked) seen.delete(event.event_id)
        events.value = events.value.filter((event) => event.app !== revoked)
        if (selected.value?.event.app === revoked) selected.value = null
        if (timeline.value?.app === revoked) timeline.value = null
        if (app.value === revoked) app.value = ''
        pending.value = 0
      },
      sources: (value) => {
        sources.value = value
      },
      state: (value) => {
        state.value = value
        if (value === 'open') lastHeartbeat.value = Date.now()
        if (value === 'denied') {
          seen.clear()
          clearView()
          sources.value = {}
          gaps.value = 0
        }
      },
    },
    () => auth.accessToken,
  )
}

function onStorage(event: StorageEvent) {
  if (event.key === 'access_token' && event.newValue !== auth.accessToken) {
    stopStream?.()
    clearView()
    sources.value = {}
    gaps.value = 0
    state.value = 'denied'
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (selected.value) selected.value = null
  else if (full.value && !nativeFull.value) void toggleFullscreen()
}

watch(() => auth.accessToken, connect)
watch(
  () => [props.contextSource, props.contextTime],
  () => {
    useContext.value = true
    source.value = props.contextSource ?? ''
  },
)
watch([mode, text, source, app, env, level, since], () => {
  scrollToLatest()
})

onMounted(() => {
  connect()
  clockTimer = window.setInterval(() => {
    clock.value = Date.now()
  }, 1000)
  window.addEventListener('storage', onStorage)
  window.addEventListener('keydown', onKeyDown)
  document.addEventListener('fullscreenchange', onFullscreenChange)
})
onBeforeUnmount(() => {
  stopStream?.()
  window.clearTimeout(timer)
  window.clearInterval(clockTimer)
  window.removeEventListener('storage', onStorage)
  window.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
  document.body.style.overflow = ''
})
</script>

<template>
  <section class="live-console" :class="{ 'live-fallback-full': full && !nativeFull }" aria-label="Live Logs">
    <div ref="stageRef" class="live-stage">
      <div class="live-toolbar live-chrome">
        <button v-if="canReturn" type="button" class="live-btn live-back" @click="emit('back')">
          ← กลับหน้าสถานะ
        </button>
        <b class="live-origin">{{ originLabel }}</b>
        <span class="live-stats">{{ events.length }} / {{ LIMIT }} รายการในหน่วยความจำ</span>
        <span class="live-fill"></span>
        <button
          v-if="state !== 'open' && state !== 'connecting'"
          type="button"
          class="live-btn"
          @click="connect"
        >
          ลองใหม่
        </button>
      </div>
      <p class="live-hint live-chrome">
        เหตุการณ์สดตามสิทธิ์ของบัญชีนี้ · เวลาไทยถึงมิลลิวินาที · ระบบรับข้อมูลใหม่ตลอดเวลา ·
        เลื่อนขึ้นเพื่ออ่านย้อนหลัง หรือเลื่อนถึงล่างเพื่อตามล่าสุด
      </p>
      <div class="live-modes live-chrome" role="group" aria-label="โหมดการแสดง">
        <button
          v-for="[key, label] in modes"
          :key="key"
          type="button"
          class="live-mode"
          :class="{ on: mode === key }"
          :aria-pressed="mode === key"
          @click="mode = key"
        >
          {{ label }}
        </button>
        <button
          v-if="filtered"
          type="button"
          class="live-btn live-reset-link"
          @click="clearFilters"
        >
          ดูทุกเหตุการณ์
        </button>
      </div>
      <div class="live-filters live-chrome">
        <select v-if="allowedApps.length > 1" v-model="app" class="live-select" aria-label="ระบบ">
          <option value="">ทุกระบบ</option>
          <option v-for="[key, label] in allowedApps" :key="key" :value="key">{{ label }}</option>
        </select>
        <select v-model="env" class="live-select" aria-label="สภาพแวดล้อม">
          <option value="">ทุกสภาพแวดล้อม</option>
          <option v-for="key in logEnvironments" :key="key" :value="key">
            {{ LIVE_ENV_LABELS[key] }}
          </option>
        </select>
        <select v-model="source" class="live-select" aria-label="แหล่ง">
          <option value="">ทุกแหล่ง</option>
          <option v-for="key in filterSources" :key="key" :value="key">
            {{ sourceLabels[key] }}
          </option>
        </select>
        <select v-model="level" class="live-select" aria-label="ระดับ">
          <option value="">ทุกระดับ</option>
          <option v-for="key in logLevels" :key="key" :value="key">{{ levelLabels[key] }}</option>
        </select>
        <select v-model="since" class="live-select" aria-label="เวลา">
          <option value="">ในบัฟเฟอร์</option>
          <option value="60000">1 นาทีล่าสุด</option>
          <option value="300000">5 นาทีล่าสุด</option>
        </select>
        <input
          v-model="text"
          type="search"
          class="live-search"
          maxlength="100"
          aria-label="ค้นหา"
          placeholder="ค้นหาข้อความ, ชื่อเหตุการณ์ หรือ Request ID"
        />
        <button type="button" class="live-btn" @click="clearView">ล้างจอ</button>
        <button type="button" class="live-btn" @click="resetFilters">คืนค่า</button>
      </div>
      <div v-if="timeline" class="live-timeline-bar live-chrome">
        <span
          >กำลังกรองตาม{{ timeline.field === 'request_id' ? 'คำขอ' : 'งาน' }}
          {{ timeline.value }} · {{ matching.length }} เหตุการณ์</span
        >
        <button type="button" class="live-btn" @click="timeline = null">
          กลับรายการ · {{ timeline.value }}
        </button>
      </div>
      <p v-if="gaps" class="live-alert" role="status">
        มีข้อมูลขาด {{ gaps }} ช่วง<span v-if="serverDropped">
          · เกินเพดานอย่างน้อย {{ serverDropped }} รายการ</span
        >
      </p>
      <p v-if="activeContextTime" class="live-context live-chrome">
        ช่วง ±5 นาทีจาก {{ timeLabel(new Date(activeContextTime).toISOString()) }} ·
        สตรีมอ่านย้อนหลังได้สูงสุด 5 นาที
      </p>
      <p
        v-if="
          useContext &&
          contextSource &&
          !filterSources.includes(contextSource as (typeof logSources)[number])
        "
        class="live-context live-chrome"
      >
        ไม่มีแหล่งเหตุการณ์ที่ได้รับอนุญาตสำหรับมุมมองนี้
      </p>
      <p v-if="sources.pixel === 'not_connected'" class="live-context live-chrome">
        Pixel Stand ยังไม่ได้เชื่อมต่อ หรือบัญชีนี้ยังไม่มีสิทธิ์ดูข้ามระบบ
      </p>
      <details v-if="Object.keys(sources).length" class="live-sources live-chrome">
        <summary>สถานะแหล่งข้อมูล</summary>
        <p v-if="lastHeartbeat" class="live-meta">
          heartbeat ล่าสุด {{ timeLabel(new Date(lastHeartbeat).toISOString()) }}
        </p>
        <ul>
          <li v-for="(value, key) in sources" :key="key">
            {{ sourceLabels[String(key)] ?? key }} ·
            {{
              value === 'ready'
                ? 'อ่านแหล่งข้อมูลได้'
                : value === 'not_connected'
                  ? 'ยังอ่านไม่ได้ด้วยสิทธิ์ของบัญชีนี้'
                  : 'อ่านแหล่งข้อมูลไม่ได้'
            }}
            <span v-if="latestBySource.get(String(key))">
              · ล่าสุด {{ timeLabel(latestBySource.get(String(key))!.occurred_at) }}
            </span>
          </li>
        </ul>
      </details>
      <template v-for="(value, key) in sources" :key="key">
        <p v-if="value === 'unavailable'" class="live-alert live-chrome" role="status">
          {{ sourceLabels[String(key)] ?? key }} ไม่พร้อม
        </p>
      </template>

      <div class="live-shell">
        <div class="live-shell-top">
          <span class="live-dot" :class="state" aria-hidden="true"></span>
          <strong class="live-state">{{ labels[state] }}</strong>
          <span class="live-rate">{{ recentRate }} events/s</span>
          <span v-if="last" class="live-last">
            {{ LIVE_ENV_SHORT[last.environment] ?? last.environment }} · ล่าสุด
            {{ timeLabel(last.occurred_at) }}
          </span>
          <span v-if="full" class="live-origin live-origin-dark">{{ originLabel }}</span>
          <span class="live-fill"></span>
          <button
            v-if="full"
            type="button"
            class="live-shell-btn"
            :aria-pressed="filtersOpen"
            @click="filtersOpen = !filtersOpen"
          >
            ตัวกรอง
          </button>
          <button
            type="button"
            class="live-shell-btn"
            :aria-pressed="full"
            @click="toggleFullscreen"
          >
            {{ full ? 'ออกจากเต็มจอ' : 'เต็มจอ' }}
          </button>
        </div>

        <div v-if="full && filtersOpen" class="live-full-filters">
          <div class="live-modes live-modes-dark" role="group" aria-label="โหมดการแสดง (เต็มจอ)">
            <button
              v-for="[key, label] in modes"
              :key="key"
              type="button"
              class="live-mode"
              :class="{ on: mode === key }"
              :aria-pressed="mode === key"
              @click="mode = key"
            >
              {{ label }}
            </button>
            <button
              v-if="filtered"
              type="button"
              class="live-btn live-reset-link"
              @click="clearFilters"
            >
              ดูทุกเหตุการณ์
            </button>
          </div>
          <div class="live-filters live-filters-dark">
            <select v-if="allowedApps.length > 1" v-model="app" class="live-select" aria-label="ระบบ">
              <option value="">ทุกระบบ</option>
              <option v-for="[key, label] in allowedApps" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
            <select v-model="env" class="live-select" aria-label="สภาพแวดล้อม">
              <option value="">ทุกสภาพแวดล้อม</option>
              <option v-for="key in logEnvironments" :key="key" :value="key">
                {{ LIVE_ENV_LABELS[key] }}
              </option>
            </select>
            <select v-model="source" class="live-select" aria-label="แหล่ง">
              <option value="">ทุกแหล่ง</option>
              <option v-for="key in filterSources" :key="key" :value="key">
                {{ sourceLabels[key] }}
              </option>
            </select>
            <select v-model="level" class="live-select" aria-label="ระดับ">
              <option value="">ทุกระดับ</option>
              <option v-for="key in logLevels" :key="key" :value="key">
                {{ levelLabels[key] }}
              </option>
            </select>
            <select v-model="since" class="live-select" aria-label="เวลา">
              <option value="">ในบัฟเฟอร์</option>
              <option value="60000">1 นาทีล่าสุด</option>
              <option value="300000">5 นาทีล่าสุด</option>
            </select>
            <input
              v-model="text"
              type="search"
              class="live-search"
              maxlength="100"
              aria-label="ค้นหา"
              placeholder="ค้นหาข้อความ, ชื่อเหตุการณ์ หรือ Request ID"
            />
            <button type="button" class="live-btn" @click="clearView">ล้างจอ</button>
            <button type="button" class="live-btn" @click="resetFilters">คืนค่า</button>
          </div>
        </div>

        <div class="live-columns" aria-hidden="true">
          <span>เวลาไทย</span>
          <span>ระดับ</span>
          <span>ระบบ</span>
          <span>ขอบเขต</span>
          <span>เหตุการณ์</span>
          <span class="live-col-duration">ระยะเวลา</span>
        </div>
        <div
          ref="viewport"
          class="live-list"
          tabindex="0"
          aria-label="เหตุการณ์"
          @scroll.passive="onScroll"
        >
          <p v-if="!displayRows.length && state === 'open'" class="live-empty">
            {{
              filtered && events.length
                ? 'ไม่มีเหตุการณ์ที่ตรงกับตัวกรอง · กดดูทุกเหตุการณ์หรือคืนค่าเพื่อดูทั้งหมด'
                : 'กำลังรอเหตุการณ์จากระบบที่เชื่อมต่อ'
            }}
          </p>
          <button
            v-for="row in displayRows"
            :key="rowKey(row)"
            type="button"
            :data-log-id="row.event.event_id"
            :data-log-time="row.event.occurred_at"
            :data-row-key="rowKey(row)"
            class="live-entry"
            :class="'level-' + row.event.level"
            :aria-label="rowLabel(row)"
            :title="row.event.message"
            @click="inspect(row)"
          >
            <time>{{ fmtLiveClock(row.event.occurred_at) }}</time>
            <b>{{ LIVE_LEVEL_SHORT[row.event.level] }}</b>
            <span class="live-app" :class="'app-' + row.event.app">
              {{ LIVE_APP_SHORT[row.event.app] }}
            </span>
            <span
              class="live-env"
              :class="{ 'env-nonprod': row.event.environment !== 'production' }"
            >
              {{ LIVE_ENV_SHORT[row.event.environment] ?? row.event.environment }}
            </span>
            <span class="live-msg">
              {{ row.event.message }}<em v-if="row.count > 1"> ×{{ row.count }}</em>
            </span>
            <span class="live-dur">{{ durationText(row) }}</span>
          </button>
        </div>
        <div class="live-shell-bottom">
          <span>{{ displayRows.length }} บรรทัดล่าสุด จาก {{ matching.length }} เหตุการณ์ที่ตรงกัน</span>
          <span v-if="!following" class="live-pending">
            {{ pending ? `+${pending} รายการใหม่` : 'อ่านย้อนหลัง · ระบบยังรับข้อมูลใหม่' }}
          </span>
          <span class="live-fill"></span>
          <span class="live-bottom-hint">กดบรรทัดเพื่อดูหลักฐาน</span>
          <button
            type="button"
            class="live-shell-btn live-resume"
            :class="{ active: !following }"
            @click="scrollToLatest"
          >
            ↓ ล่าสุด
          </button>
        </div>
      </div>

      <div v-if="selected" class="live-modal-backdrop" @click.self="selected = null">
        <section class="live-modal" role="dialog" aria-modal="true" aria-label="รายละเอียดเหตุการณ์">
          <div class="live-modal-head">
            <b>รายละเอียดเหตุการณ์</b>
            <button type="button" class="live-shell-btn" @click="selected = null">ปิด ✕</button>
          </div>
          <h3>
            {{ selected.event.message }}
            <span v-if="selected.count > 1"> · รวม {{ selected.count }} ครั้งใน 1 วินาที</span>
          </h3>
          <p class="live-modal-meta">
            {{ fmtLiveDateTime(selected.event.occurred_at) }} (เวลาไทย) ·
            {{ LIVE_APP_LABELS[selected.event.app] }} · {{ LIVE_LEVEL_LABELS[selected.event.level] }} ·
            {{ outcomes[selected.event.outcome] }}
          </p>
          <p v-if="selected.event.duration_ms !== null" class="live-modal-meta">
            ใช้เวลา {{ selected.event.duration_ms }} ms
          </p>
          <pre>{{ evidenceText }}</pre>
          <div class="live-modal-actions">
            <button
              v-if="selected.event.request_id"
              type="button"
              class="live-shell-btn"
              @click="showTimeline('request_id')"
            >
              ตามคำขอ {{ selected.event.request_id }}
            </button>
            <button
              v-if="selected.event.job_id"
              type="button"
              class="live-shell-btn"
              @click="showTimeline('job_id')"
            >
              ตามงาน {{ selected.event.job_id }}
            </button>
          </div>
        </section>
      </div>
    </div>
  </section>
</template>

<style scoped>
.live-console {
  min-width: 0;
  color: #202231;
}

.live-stage {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.live-console.live-fallback-full {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: block;
  background: #101622;
}

.live-fallback-full .live-stage {
  width: 100%;
  height: 100dvh;
  background: #101622;
  overflow: hidden;
}

.live-fallback-full .live-chrome,
.live-stage:fullscreen .live-chrome {
  display: none;
}

.live-stage:fullscreen {
  display: flex;
  flex-direction: column;
  width: 100vw;
  height: 100dvh;
  gap: 0;
  background: #101622;
  color: #d9e4f5;
  overflow: hidden;
}

.live-stage:fullscreen .live-shell,
.live-fallback-full .live-shell {
  flex: 1 1 auto;
  height: 100dvh;
  min-height: 0;
  border-radius: 0;
  box-shadow: none;
}

.live-origin-dark {
  color: #ff9aa9;
  font-size: 13px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.live-full-filters {
  display: grid;
  gap: 8px;
  padding: 10px 14px;
  background: #141d2d;
  border-bottom: 1px solid #293348;
}

.live-modes-dark {
  gap: 6px;
}

.live-modes-dark .live-mode,
.live-filters-dark .live-btn,
.live-filters-dark .live-select,
.live-filters-dark .live-search {
  border-color: #38455c;
  background: #1b2638;
  color: #d9e4f5;
}

.live-modes-dark .live-mode.on {
  border-color: #bc2339;
  background: rgba(188, 35, 57, 0.25);
  color: #ffb3bd;
}

.live-filters-dark .live-btn:hover,
.live-filters-dark .live-select:hover,
.live-filters-dark .live-mode:hover,
.live-modes-dark .live-mode:hover {
  border-color: #ff9aa9;
  color: #ffffff;
}

.live-filters-dark .live-select option {
  background: #141d2d;
  color: #d9e4f5;
}

.live-filters-dark .live-reset-link {
  border-color: transparent;
  background: transparent;
  color: #ffb3bd;
}

.live-toolbar,
.live-modes,
.live-filters,
.live-timeline-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.live-origin {
  font-size: 15px;
  font-weight: 700;
}

.live-stats,
.live-hint,
.live-context,
.live-meta {
  margin: 0;
  font-size: 13px;
  color: #686c7b;
}

.live-fill {
  flex: 1 1 auto;
}

.live-console .live-btn,
.live-console .live-select,
.live-console .live-search,
.live-console .live-mode {
  box-sizing: border-box;
  min-height: 38px;
  border: 1px solid #dfe2e9;
  border-radius: 9px;
  padding: 7px 10px;
  background: #ffffff;
  color: #202231;
  font: 13px/1.3 'Noto Sans Thai', Tahoma, sans-serif;
}

.live-console .live-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}

.live-console .live-select {
  width: auto;
  max-width: 100%;
  cursor: pointer;
}

.live-console .live-search {
  flex: 1 1 170px;
  min-width: 140px;
  width: auto;
  cursor: text;
}

.live-console .live-btn:hover,
.live-console .live-select:hover,
.live-console .live-mode:hover {
  border-color: #bc2339;
  color: #bc2339;
}

.live-console .live-mode.on {
  color: #ae1831;
  background: #ffedf1;
  border-color: #f6cdd5;
  font-weight: 700;
}

.live-console .live-reset-link {
  border-color: transparent;
  background: transparent;
  color: #bc2339;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.live-alert {
  margin: 0;
  padding: 9px 12px;
  border-radius: 9px;
  background: #fff2d8;
  color: #613a04;
  font-size: 13px;
}

.live-timeline-bar {
  justify-content: space-between;
  padding: 8px 12px;
  border-radius: 9px;
  background: #e7f1ff;
  color: #245798;
  font-size: 13px;
}

.live-sources {
  font-size: 13px;
  color: #405470;
}

.live-sources summary {
  cursor: pointer;
  font-weight: 600;
}

.live-sources ul {
  margin: 6px 0 0;
  padding-left: 20px;
}

.live-stage .live-shell {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: clamp(380px, calc(100dvh - 430px), 820px);
  border-radius: 16px;
  overflow: hidden;
  background: #101622;
  color: #d9e4f5;
  box-shadow: 0 6px 18px rgba(24, 38, 57, 0.1);
}

.live-shell-top,
.live-shell-bottom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 11px 16px;
  background: #192232;
  color: #b7c5db;
  font-size: 13px;
}

.live-shell-bottom {
  padding: 9px 16px;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: none;
  background: #f4ae32;
}

.live-dot.open {
  background: #56e9bb;
}

.live-dot.denied,
.live-dot.unavailable {
  background: #ff8795;
}

.live-state {
  color: #56e9bb;
  font-weight: 700;
}

.live-dot.denied + .live-state,
.live-dot.unavailable + .live-state,
.live-dot.reconnecting + .live-state {
  color: #ffcd73;
}

.live-rate,
.live-last {
  color: #99adc9;
  font-size: 12px;
}

.live-console .live-shell-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #38455c;
  border-radius: 8px;
  padding: 6px 11px;
  background: transparent;
  color: inherit;
  font: 13px/1.3 'Noto Sans Thai', Tahoma, sans-serif;
  cursor: pointer;
}

.live-console .live-shell-btn:hover {
  background: #233148;
  color: #ffffff;
  border-color: #465672;
}

.live-console .live-shell-btn.active {
  border-color: #38455c;
}

.live-resume {
  color: #66e2c1;
}

.live-columns,
.live-entry {
  display: grid;
  grid-template-columns: 108px 64px 104px 56px minmax(0, 1fr) 80px;
  gap: 8px;
  align-items: baseline;
  width: 100%;
  text-align: left;
  padding: 5px 18px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: 13px/1.65 'JetBrains Mono', Consolas, ui-monospace, monospace, 'Noto Sans Thai',
    sans-serif;
}

.live-columns {
  color: #91a4c0;
  font: 12px/1.4 'Noto Sans Thai', Tahoma, sans-serif;
  padding-block: 9px;
  border-bottom: 1px solid #293348;
}

.live-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  scrollbar-color: #465672 #111723;
  overflow-anchor: none;
}

.live-entry {
  cursor: pointer;
}

.live-console .live-entry:hover {
  background: #1a2436;
  color: inherit;
}

.live-entry time,
.live-entry small,
.live-dur {
  color: #99adc9;
  font-size: 12px;
}

.live-entry b {
  color: #8dc4ff;
  font-weight: 700;
}

.live-entry.level-warn {
  background: rgba(244, 174, 50, 0.05);
}

.live-entry.level-warn b {
  color: #ffcd73;
}

.live-entry.level-error {
  background: rgba(252, 79, 102, 0.1);
}

.live-entry.level-error b {
  color: #ff8795;
}

.live-app.app-pirivoice {
  color: #ff9aa9;
}

.live-app.app-pixel {
  color: #75e4cd;
}

.live-app.app-platform {
  color: #bda9fc;
}

.live-env {
  color: #7790b0;
  font-size: 12px;
}

.live-env.env-nonprod {
  color: #ffcd73;
}

.live-msg {
  font: 14px/1.6 'Noto Sans Thai', Tahoma, sans-serif;
  overflow-wrap: anywhere;
}

.live-msg em {
  font-style: normal;
  color: #ffcd73;
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-size: 12px;
}

.live-dur {
  text-align: right;
  white-space: nowrap;
}

.live-empty {
  margin: 0;
  padding: 40px 20px;
  text-align: center;
  color: #abbcd3;
  font-size: 14px;
}

.live-pending {
  color: #ffcd73;
}

.live-bottom-hint {
  color: #647188;
  font-size: 12px;
}

.live-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 18px;
  background: rgba(5, 10, 21, 0.6);
}

.live-modal {
  width: min(100%, 620px);
  max-height: min(90dvh, 720px);
  overflow: auto;
  padding: 20px 22px;
  border: 1px solid #39455d;
  border-radius: 15px;
  background: #172133;
  color: #dce6fa;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
}

.live-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.live-modal h3 {
  margin: 14px 0 8px;
  font-size: 17px;
  line-height: 1.5;
  color: #ffffff;
  overflow-wrap: anywhere;
}

.live-modal-meta {
  margin: 4px 0;
  font-size: 13px;
  color: #a9bdd9;
}

.live-modal pre {
  margin: 14px 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: #0d1522;
  border: 1px solid #293348;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: #90e4d7;
  font: 12px/1.6 'JetBrains Mono', Consolas, ui-monospace, monospace;
}

.live-modal-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 850px) {
  .live-columns {
    display: none;
  }

  .live-shell-top,
  .live-shell-bottom {
    padding: 9px 10px;
    font-size: 12px;
  }

  .live-bottom-hint,
  .live-last,
  .live-hint,
  .live-stats {
    display: none;
  }

  .live-console .live-btn,
  .live-console .live-select,
  .live-console .live-search,
  .live-console .live-mode {
    min-height: 34px;
    padding: 5px 9px;
    font-size: 12px;
  }

  .live-console .live-select {
    flex: 1 1 calc(33% - 6px);
    min-width: 0;
  }

  .live-toolbar {
    flex-wrap: nowrap;
  }

  .live-origin {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
  }

  .live-modes {
    gap: 5px;
  }

  .live-entry {
    grid-template-columns: 92px 40px 76px 34px minmax(0, 1fr);
    gap: 3px 6px;
    padding: 8px 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    font-size: 12px;
  }

  .live-entry .live-msg {
    grid-column: 1 / -1;
    grid-row: 2;
    font-size: 13px;
  }

  .live-entry .live-dur {
    grid-column: 5;
    grid-row: 1;
    text-align: right;
    font-size: 11px;
  }

  .live-entry time,
  .live-entry b,
  .live-entry .live-app,
  .live-entry .live-env {
    font-size: 11px;
  }

  .live-stage .live-shell {
    height: 60dvh;
    min-height: 340px;
  }

  .live-stage:fullscreen .live-shell,
  .live-fallback-full .live-shell {
    height: 100dvh;
  }

  .live-full-filters {
    max-height: 45dvh;
    overflow: auto;
    padding: 8px 10px;
  }

  .live-console .live-search {
    flex-basis: 100%;
  }
}
</style>
