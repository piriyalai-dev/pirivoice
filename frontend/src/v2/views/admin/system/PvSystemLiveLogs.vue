<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { startLiveLogs } from '@/services/liveLogs'
import { useAuthStore } from '@/stores/auth'
import { logLevels, logSources, type LiveConnection, type LiveEvent } from '@/types/liveLogs'

const props = defineProps<{ contextSource?: string; contextTime?: number; canReturn?: boolean }>()
const emit = defineEmits<{ back: [] }>()

const LIMIT = 1500
const ROW_HEIGHT = 64
const BATCH_MS = 150
const auth = useAuthStore()
const events = shallowRef<LiveEvent[]>([])
const frozen = shallowRef<LiveEvent[] | null>(null)
const state = ref<LiveConnection>('connecting')
const sources = ref<Record<string, string>>({})
const gaps = ref(0)
const dropped = ref(0)
const pending = ref(0)
const mode = ref('simple')
const text = ref('')
const source = ref('')
const useContext = ref(true)
const app = ref('')
const serverDropped = ref(0)
const level = ref('')
const since = ref('')
const wrap = ref(false)
const full = ref(false)
const selected = shallowRef<LiveEvent | null>(null)
const timeline = ref<{
  field: 'request_id' | 'job_id'
  value: string
  app: LiveEvent['app']
} | null>(null)
const viewport = ref<HTMLElement | null>(null)
const scrollTop = ref(0)
const clock = ref(Date.now())
const lastHeartbeat = ref<number | null>(null)
let stopStream: (() => void) | undefined
let timer: number | undefined
let clockTimer: number | undefined
const batch = new Map<string, LiveEvent>()
const seen = new Set<string>()

const modes = [
  ['simple', 'อ่านง่าย'],
  ['activity', 'กิจกรรม'],
  ['problems', 'ปัญหา'],
  ['technical', 'เทคนิค'],
] as const
const labels = {
  connecting: 'กำลังเชื่อมต่อ',
  open: 'เชื่อมต่อแล้ว',
  reconnecting: 'กำลังเชื่อมต่อใหม่',
  denied: 'ไม่มีสิทธิ์ดู Live Logs',
  unavailable: 'Live Logs ยังไม่พร้อม',
}
const sourceLabels: Record<string, string> = {
  audit: 'ประวัติธุรกรรม',
  worker: 'งานนำเข้า',
  push: 'แจ้งเตือน',
  frontend: 'เบราว์เซอร์',
  api: 'API',
  backup: 'สำรองข้อมูล',
  docker: 'Docker',
  pixel: 'Pixelstand',
}
const levelLabels = { info: 'ข้อมูล', warn: 'เตือน', error: 'ผิดพลาด' }
const outcomes = {
  success: 'สำเร็จ',
  partial: 'สำเร็จบางส่วน',
  error: 'ผิดพลาด',
  reported: 'เบราว์เซอร์รายงาน',
  started: 'เริ่มแล้ว',
}
const timeFormat = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  dateStyle: 'short',
  timeStyle: 'medium',
})
const timeLabel = (value: string) => timeFormat.format(new Date(value))
const appLabels = { pirivoice: 'PIRIvoice', pixel: 'Pixel Stand', platform: 'โครงสร้างพื้นฐาน' }
const activeContextTime = computed(() => useContext.value ? props.contextTime : undefined)
const filtered = computed(() => Boolean(
  text.value || source.value || app.value || level.value || since.value || timeline.value ||
  mode.value !== 'simple' || activeContextTime.value,
))

function clearFilters() {
  useContext.value = false
  mode.value = 'simple'
  text.value = ''
  source.value = ''
  app.value = ''
  level.value = ''
  since.value = ''
  timeline.value = null
  resume()
}
const shown = computed(() => {
  const query = text.value.trim().toLowerCase()
  const correlation = timeline.value
  const start = since.value ? clock.value - Number(since.value) : 0
  return (frozen.value ?? events.value).filter((event) => {
    if (
      correlation &&
      (event.app !== correlation.app || event[correlation.field] !== correlation.value)
    )
      return false
    if (app.value && event.app !== app.value) return false
    if (activeContextTime.value && Math.abs(Date.parse(event.occurred_at) - activeContextTime.value) > 300000)
      return false
    if (source.value && source.value !== event.source) return false
    if (level.value && level.value !== event.level) return false
    if (Date.parse(event.occurred_at) < start) return false
    if (mode.value === 'activity' && event.kind !== 'activity') return false
    if (mode.value === 'technical' && event.kind !== 'technical') return false
    if (mode.value === 'problems' && event.level === 'info') return false
    return (
      !query ||
      [event.message, event.code, event.request_id, event.job_id].some((value) =>
        value?.toLowerCase().includes(query),
      )
    )
  })
})
const filterSources = computed(() =>
  logSources.filter(
    (key) => key in sources.value || events.value.some((event) => event.source === key),
  ),
)
const allowedApps = computed(
  () =>
    [
      ['pirivoice', 'PIRIvoice'],
      ...(sources.value.pixel === 'ready' ? [['pixel', 'Pixelstand']] : []),
      ...(sources.value.backup || sources.value.docker ? [['platform', 'โครงสร้างพื้นฐาน']] : []),
    ] as [string, string][],
)
const latestBySource = computed(() => {
  const latest = new Map<string, LiveEvent>()
  for (const event of events.value)
    latest.set(event.app === 'pixel' ? 'pixel' : event.source, event)
  return latest
})
const visibleStart = computed(() => Math.max(0, Math.floor(scrollTop.value / ROW_HEIGHT) - 4))
const visibleRows = computed(() => shown.value.slice(visibleStart.value, visibleStart.value + 40))
const recentRate = computed(() =>
  (
    events.value.filter((event) => Date.parse(event.occurred_at) >= clock.value - 60000).length / 60
  ).toFixed(1),
)
const problems = computed(() => events.value.filter((event) => event.level !== 'info').length)
const last = computed(() => events.value[events.value.length - 1])

function follow() {
  void nextTick(() => {
    const element = viewport.value
    if (!element || frozen.value) return
    element.scrollTop = element.scrollHeight
    scrollTop.value = element.scrollTop
  })
}

function flush() {
  timer = undefined
  const additions = [...batch.values()]
  batch.clear()
  if (!additions.length) return
  const combined = [...events.value, ...additions].sort(
    (a, b) =>
      Date.parse(a.occurred_at) - Date.parse(b.occurred_at) || a.event_id.localeCompare(b.event_id),
  )
  dropped.value += Math.max(0, combined.length - LIMIT)
  events.value = combined.slice(-LIMIT)
  if (frozen.value) pending.value += additions.length
  else follow()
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

function pause() {
  frozen.value ??= events.value
}

function resume() {
  selected.value = null
  timeline.value = null
  frozen.value = null
  pending.value = 0
  follow()
}

function clearView() {
  window.clearTimeout(timer)
  timer = undefined
  batch.clear()
  events.value = []
  frozen.value = null
  selected.value = null
  timeline.value = null
  pending.value = 0
  dropped.value = 0
  scrollTop.value = 0
}

function onScroll() {
  const element = viewport.value
  if (!element) return
  scrollTop.value = element.scrollTop
  if (element.scrollHeight - element.clientHeight - element.scrollTop > ROW_HEIGHT) pause()
}

function inspect(event: LiveEvent) {
  pause()
  selected.value = event
}

function showTimeline(field: 'request_id' | 'job_id') {
  const value = selected.value?.[field]
  if (!value) return
  const eventApp = selected.value?.app
  if (!eventApp) return
  timeline.value = { field, value, app: eventApp }
  selected.value = null
  scrollTop.value = 0
  if (viewport.value) viewport.value.scrollTop = 0
}

function connect() {
  stopStream?.()
  clearView()
  seen.clear()
  source.value = useContext.value ? props.contextSource ?? '' : ''
  app.value = ''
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
        if (frozen.value) frozen.value = frozen.value.filter((event) => event.app !== revoked)
        if (selected.value?.app === revoked) selected.value = null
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

watch(() => auth.accessToken, connect)
watch(() => [props.contextSource, props.contextTime], () => {
  useContext.value = true
  source.value = props.contextSource ?? ''
})
watch([mode, text, source, app, level, since], () => {
  scrollTop.value = 0
  if (viewport.value) viewport.value.scrollTop = 0
  follow()
})

onMounted(() => {
  connect()
  clockTimer = window.setInterval(() => {
    clock.value = Date.now()
  }, 1000)
  window.addEventListener('storage', onStorage)
})
onBeforeUnmount(() => {
  stopStream?.()
  window.clearTimeout(timer)
  window.clearInterval(clockTimer)
  window.removeEventListener('storage', onStorage)
})
</script>

<template>
  <section class="live-console" :class="{ 'live-full': full }" aria-label="Live Logs">
    <div class="live-bar">
      <button v-if="canReturn" type="button" @click="emit('back')">กลับหน้าสถานะ</button>
      <h2>Live Logs</h2>
      <span role="status">{{ labels[state] }}</span>
      <span v-if="last">{{ last.environment }} · ล่าสุด {{ timeLabel(last.occurred_at) }}</span>
      <button v-if="state !== 'open' && state !== 'connecting'" type="button" @click="connect">
        ลองใหม่
      </button>
      <button type="button" :aria-pressed="full" @click="full = !full" @keydown.esc="full = false">
        {{ full ? 'ออกจากเต็มจอ' : 'เต็มจอ' }}
      </button>
    </div>
    <div class="live-bar">
      <button
        v-for="[key, label] in modes"
        :key="key"
        type="button"
        :aria-pressed="mode === key"
        @click="mode = key"
      >
        {{ label }}
      </button>
      <button v-if="frozen" type="button" @click="resume">
        ดูต่อ<span v-if="pending"> · ใหม่ {{ pending }}</span>
      </button>
      <button v-else type="button" @click="pause">พัก</button>
      <button type="button" :aria-pressed="wrap" @click="wrap = !wrap">ตัดบรรทัด</button>
      <button type="button" @click="clearView">ล้างหน้าจอ</button>
    </div>
    <div class="live-bar">
      <label v-if="allowedApps.length > 1"
        >ระบบ
        <select v-model="app">
          <option value="">ทุกระบบที่มีสิทธิ์</option>
          <option v-for="[key, label] in allowedApps" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <label
        >ค้นหา <input v-model="text" maxlength="100" placeholder="ข้อความ / Request ID / Job ID"
      /></label>
      <label
        >แหล่ง
        <select v-model="source">
          <option value="">ทุกแหล่งที่มีสิทธิ์</option>
          <option v-for="key in filterSources" :key="key" :value="key">
            {{ sourceLabels[key] }}
          </option>
        </select></label
      >
      <label
        >ระดับ
        <select v-model="level">
          <option value="">ทุกระดับ</option>
          <option v-for="key in logLevels" :key="key" :value="key">{{ levelLabels[key] }}</option>
        </select></label
      >
      <label
        >เวลา
        <select v-model="since">
          <option value="">ในบัฟเฟอร์</option>
          <option value="60000">1 นาทีล่าสุด</option>
          <option value="300000">5 นาทีล่าสุด</option>
        </select></label
      >
    </div>
    <div v-if="state === 'open' || last" class="live-bar live-meta">
      <button v-if="filtered" type="button" @click="clearFilters">ดูทุกเหตุการณ์</button>
      <span>{{ shown.length }} / {{ events.length }} เหตุการณ์</span
      ><span>{{ recentRate }} events/s ในบัฟเฟอร์ (เฉลี่ย 1 นาที)</span
      ><span>เตือน/ผิดพลาด {{ problems }}</span>
      <span v-if="dropped">ออกจากบัฟเฟอร์ {{ dropped }} รายการ</span>
      <button v-if="timeline" type="button" @click="timeline = null">
        กลับรายการ · {{ timeline.value }}
      </button>
    </div>
    <p v-if="gaps" class="live-alert" role="status">
      มีข้อมูลขาด {{ gaps }} ช่วง<span v-if="serverDropped">
        · เกินเพดานอย่างน้อย {{ serverDropped }} รายการ</span
      >
    </p>
    <p v-if="activeContextTime" class="live-meta">
      ช่วง ±5 นาทีจาก {{ timeLabel(new Date(activeContextTime).toISOString()) }} ·
      สตรีมอ่านย้อนหลังได้สูงสุด 5 นาที
    </p>
    <p
      v-if="useContext && contextSource && !filterSources.includes(contextSource as (typeof logSources)[number])"
      class="live-meta"
    >
      ไม่มีแหล่งเหตุการณ์ที่ได้รับอนุญาตสำหรับมุมมองนี้
    </p>
    <p v-if="sources.pixel === 'not_connected'" class="live-meta">
      Pixel Stand ยังไม่ได้เชื่อมต่อ หรือบัญชีนี้ยังไม่มีสิทธิ์ดูข้ามระบบ
    </p>
    <details v-if="Object.keys(sources).length">
      <summary>สถานะแหล่งข้อมูล</summary>
      <p v-if="lastHeartbeat" class="live-meta">
        heartbeat ล่าสุด {{ timeLabel(new Date(lastHeartbeat).toISOString()) }}
      </p>
      <ul>
        <li v-for="(value, key) in sources" :key="key">
          {{ sourceLabels[String(key)] ?? key }} ·
          {{ value === 'ready' ? 'อ่านแหล่งข้อมูลได้' : value === 'not_connected' ? 'ยังอ่านไม่ได้ด้วยสิทธิ์ของบัญชีนี้' : 'อ่านแหล่งข้อมูลไม่ได้' }}
          <span v-if="latestBySource.get(String(key))">
            · ล่าสุด {{ timeLabel(latestBySource.get(String(key))!.occurred_at) }}
          </span>
        </li>
      </ul>
    </details>
    <template v-for="(value, key) in sources" :key="key">
      <p v-if="value === 'unavailable'" class="live-alert" role="status">
        {{ sourceLabels[String(key)] ?? key }} ไม่พร้อม
      </p>
    </template>
    <div
      ref="viewport"
      class="live-list"
      tabindex="0"
      aria-label="เหตุการณ์"
      @scroll.passive="onScroll"
    >
      <p v-if="!shown.length && state === 'open'" class="live-empty">
        {{ filtered && events.length ? 'ไม่มีเหตุการณ์ที่ตรงกับตัวกรอง' : 'กำลังรอเหตุการณ์จากระบบที่เชื่อมต่อ' }}
      </p>
      <div v-else :style="{ height: shown.length * ROW_HEIGHT + 'px' }" class="live-spacer">
        <div :style="{ transform: 'translateY(' + visibleStart * ROW_HEIGHT + 'px)' }">
          <button
            v-for="event in visibleRows"
            :key="event.event_id"
            type="button"
            :data-log-id="event.event_id"
            :data-log-time="event.occurred_at"
            class="live-row"
            :class="{ 'live-wrap': wrap }"
            @focus="pause"
            @click="inspect(event)"
          >
            <span class="live-row-meta"
              >{{ timeLabel(event.occurred_at) }} · {{ appLabels[event.app] }} · {{ sourceLabels[event.source] }} ·
              {{ levelLabels[event.level] }}</span
            >
            <span class="live-message">{{ event.message }}</span>
          </button>
        </div>
      </div>
    </div>
    <section v-if="selected" class="live-details" aria-label="รายละเอียดเหตุการณ์">
      <div class="live-bar">
        <strong>{{ selected.message }}</strong
        ><button type="button" @click="selected = null">ปิดรายละเอียด</button>
      </div>
      <p>{{ timeLabel(selected.occurred_at) }} (เวลาไทย) · {{ outcomes[selected.outcome] }}</p>
      <p v-if="selected.duration_ms !== null">เวลา ณ จุดบันทึก {{ selected.duration_ms }} ms</p>
      <div class="live-bar">
        <button v-if="selected.request_id" type="button" @click="showTimeline('request_id')">
          ตามคำขอ {{ selected.request_id }}
        </button>
        <button v-if="selected.job_id" type="button" @click="showTimeline('job_id')">
          ตามงาน {{ selected.job_id }}
        </button>
      </div>
    </section>
  </section>
</template>

<style scoped>
.live-console {
  display: grid;
  gap: 0.65rem;
  min-width: 0;
  padding: 1rem;
  border: 1px solid #dbe3ee;
  border-radius: 0.85rem;
  background: #f6f8fc;
  color: #172033;
}
.live-full {
  position: fixed;
  inset: 0;
  z-index: 70;
  overflow: auto;
  align-content: start;
  border-radius: 0;
}
.live-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.live-bar h2 {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
}
.live-bar button,
.live-bar input,
.live-bar select {
  min-height: 2rem;
  border: 1px solid #c3cddd;
  border-radius: 0.4rem;
  padding: 0.2rem 0.5rem;
  background: white;
  color: inherit;
}
.live-bar button[aria-pressed='true'] {
  background: #173b65;
  color: white;
}
.live-meta,
.live-row-meta {
  font-size: 0.8rem;
  color: #405470;
}
.live-list {
  height: clamp(15rem, 48vh, 42rem);
  overflow: auto;
  background: white;
  border: 1px solid #dbe3ee;
  border-radius: 0.5rem;
}
.live-spacer {
  overflow: clip;
}
.live-row {
  box-sizing: border-box;
  display: grid;
  align-content: center;
  gap: 0.12rem;
  height: 64px;
  width: 100%;
  min-width: 0;
  text-align: left;
  padding: 0.2rem 0.65rem;
  border-bottom: 1px solid #e3e9f2;
}
.live-row:hover {
  background: #ecf4ff;
}
.live-row span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.live-row.live-wrap .live-message {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  white-space: normal;
}
.live-alert,
.live-empty,
.live-details {
  margin: 0;
  padding: 0.65rem;
}
.live-alert {
  background: #fff2d8;
  color: #613a04;
  border-radius: 0.4rem;
}
.live-details {
  background: white;
  overflow-wrap: anywhere;
}
</style>
