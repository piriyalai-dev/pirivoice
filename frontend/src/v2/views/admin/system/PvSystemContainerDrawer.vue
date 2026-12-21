<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { ApiError } from '@/services/api'
import { getMonitorContainerInspect } from '@/services/monitor'
import {
  containerGroupKey,
  containerTone,
  decodeExitCode,
  fmtBytes,
  fmtDuration,
  fmtNum,
  fmtPct,
  fmtTimestampBkk,
  isMissingTimestamp,
  redactSensitiveText,
} from '@/utils/monitorFormat'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvLogViewer from './PvLogViewer.vue'
import type { MonitorContainer, MonitorInspect } from '@/types/monitor'

export type ContainerDrawerMode = 'overview' | 'logs' | 'inspect'

const props = withDefaults(
  defineProps<{
    containerId: string
    container: MonitorContainer | null
    initialMode?: ContainerDrawerMode
    live?: boolean
    liveLogsEnabled?: boolean
  }>(),
  { initialMode: 'overview', live: true },
)

const emit = defineEmits<{
  close: []
  openLiveLogs: [time: string | null]
  'update:mode': [mode: ContainerDrawerMode]
}>()

const mode = ref<ContainerDrawerMode>(props.initialMode)
const inspect = ref<MonitorInspect | null>(null)
const inspectLoading = ref(false)
const inspectError = ref('')

let inspectSeq = 0
let inspectAbort: AbortController | null = null

async function loadInspect(): Promise<void> {
  if (!props.containerId) return
  inspectAbort?.abort()
  const controller = new AbortController()
  inspectAbort = controller
  const seq = ++inspectSeq
  inspectLoading.value = true
  inspectError.value = ''

  try {
    const res = await getMonitorContainerInspect(props.containerId, controller.signal)
    if (seq === inspectSeq && !controller.signal.aborted) {
      inspect.value = res
    }
  } catch (e) {
    if (seq !== inspectSeq || controller.signal.aborted) return
    const status = (e as ApiError)?.status
    if (status === 403) {
      inspectError.value =
        '403: บัญชีและขอบเขตสภาพแวดล้อมปัจจุบันไม่อนุญาตให้อ่านข้อมูล Inspect ของคอนเทนเนอร์นี้'
    } else if (status === 404) {
      inspectError.value = '404: ไม่พบคอนเทนเนอร์ (อาจถูกแทนที่หรือหยุดทำงานไปแล้ว)'
    } else {
      inspectError.value = e instanceof Error ? e.message : 'โหลดข้อมูล Inspect ไม่สำเร็จ'
    }
  } finally {
    if (seq === inspectSeq) inspectLoading.value = false
  }
}

watch(
  () => props.initialMode,
  (next) => {
    mode.value = next
    if (next === 'inspect' && props.containerId && !inspect.value && !inspectLoading.value) {
      void loadInspect()
    }
  },
)

watch(
  () => props.containerId,
  (id) => {
    inspectAbort?.abort()
    inspect.value = null
    inspectError.value = ''
    inspectLoading.value = false
    if (!id) return
    mode.value = props.initialMode
    if (mode.value === 'inspect') {
      void loadInspect()
    }
  },
  { immediate: true },
)

function selectMode(next: ContainerDrawerMode): void {
  mode.value = next
  emit('update:mode', next)
  if (next === 'inspect' && !inspect.value && !inspectLoading.value) {
    void loadInspect()
  }
}

const drawerTabOrder: readonly ContainerDrawerMode[] = ['overview', 'logs', 'inspect']
const drawerTabRefs = ref<HTMLButtonElement[]>([])

function setDrawerTabRef(el: unknown, idx: number): void {
  if (el instanceof HTMLButtonElement) {
    drawerTabRefs.value[idx] = el
  }
}

function onDrawerTabKeyDown(e: KeyboardEvent, idx: number): void {
  const len = drawerTabOrder.length
  let nextIdx: number | null = null
  if (e.key === 'ArrowRight') nextIdx = (idx + 1) % len
  else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + len) % len
  else if (e.key === 'Home') nextIdx = 0
  else if (e.key === 'End') nextIdx = len - 1
  if (nextIdx === null) return
  e.preventDefault()
  const target = drawerTabOrder[nextIdx]
  if (!target) return
  selectMode(target)
  drawerTabRefs.value[nextIdx]?.focus()
}

onBeforeUnmount(() => inspectAbort?.abort())

const exitInfo = computed(() =>
  decodeExitCode(props.container?.exit_code ?? null, props.container?.oom_killed ?? false),
)

const showExit137Caution = computed(
  () => props.container?.exit_code === 137 && !props.container?.oom_killed,
)

const uptimeLabel = computed(() => {
  const c = props.container
  if (!c || c.state !== 'running' || isMissingTimestamp(c.started_at)) return '—'
  const sec = (Date.now() - new Date(c.started_at!).getTime()) / 1000
  return sec >= 0 ? fmtDuration(sec) : '—'
})

const statePillClass = computed(() => {
  if (!props.container) return ''
  const tone = containerTone(props.container)
  if (tone === 'ok') return 'ok'
  if (tone === 'warn') return 'warn'
  if (tone === 'danger') return 'bad'
  return ''
})

const restartPolicy = computed(() => {
  const name = inspect.value?.restart_policy?.Name
  return typeof name === 'string' && name ? name : '—'
})

const mountRows = computed(() =>
  (inspect.value?.mounts ?? []).map((m) => ({
    dest: typeof m.destination === 'string' ? redactSensitiveText(m.destination) : '—',
    source: typeof m.source === 'string' ? redactSensitiveText(m.source) : '',
  })),
)

const networkRows = computed(() =>
  Object.entries(inspect.value?.networks ?? {}).map(([name, cfg]) => {
    const ip =
      cfg &&
      typeof cfg === 'object' &&
      'ip' in cfg &&
      typeof (cfg as Record<string, unknown>).ip === 'string'
        ? ((cfg as Record<string, unknown>).ip as string)
        : ''
    return { name, ip }
  }),
)

const safeLabels = computed(() => {
  const entries = Object.entries(inspect.value?.labels ?? {})
  return entries.slice(0, 20).map(([k, v]) => ({
    key: k,
    val: redactSensitiveText(typeof v === 'string' ? v : JSON.stringify(v)),
  }))
})

const drawerTitle = computed(() => props.container?.name || `คอนเทนเนอร์ ${props.containerId}`)
</script>

<template>
  <PvSheet
    :model-value="Boolean(containerId)"
    :title="drawerTitle"
    @update:model-value="emit('close')"
  >
    <div class="pv-mon" data-testid="pv-container-drawer">
      <div class="pv-mon-card-head">
        <div>
          <span v-if="container" class="pv-mon-pill" :class="statePillClass">
            {{ container.state
            }}<template v-if="container.health"> · {{ container.health }}</template>
          </span>
          <div class="pv-mon-sub">
            {{ container ? `${containerGroupKey(container)} · ` : ''
            }}{{ container?.image ?? containerId }}
          </div>
        </div>
      </div>

      <div class="pv-mon-tabs" role="tablist" aria-label="ส่วนรายละเอียดคอนเทนเนอร์">
        <button
          :ref="(el) => setDrawerTabRef(el, 0)"
          type="button"
          role="tab"
          :aria-selected="mode === 'overview'"
          :tabindex="mode === 'overview' ? 0 : -1"
          :class="{ active: mode === 'overview' }"
          @click="selectMode('overview')"
          @keydown="onDrawerTabKeyDown($event, 0)"
        >
          รายละเอียด
        </button>
        <button
          :ref="(el) => setDrawerTabRef(el, 1)"
          type="button"
          role="tab"
          :aria-selected="mode === 'logs'"
          :tabindex="mode === 'logs' ? 0 : -1"
          :class="{ active: mode === 'logs' }"
          @click="selectMode('logs')"
          @keydown="onDrawerTabKeyDown($event, 1)"
        >
          Logs
        </button>
        <button
          :ref="(el) => setDrawerTabRef(el, 2)"
          type="button"
          role="tab"
          :aria-selected="mode === 'inspect'"
          :tabindex="mode === 'inspect' ? 0 : -1"
          :class="{ active: mode === 'inspect' }"
          @click="selectMode('inspect')"
          @keydown="onDrawerTabKeyDown($event, 2)"
        >
          Inspect
        </button>
      </div>

      <button
        v-if="liveLogsEnabled && container"
        type="button"
        class="pv-mon-btn-sm"
        @click="emit('openLiveLogs', container.finished_at ?? null)"
      >เหตุการณ์ Docker ใน Live Logs</button>

      <!-- แท็บ 1: รายละเอียดและทรัพยากร -->
      <div v-if="mode === 'overview'" class="pv-mon">
        <div v-if="showExit137Caution" class="pv-mon-banner warn">
          <strong>Exit 137 · ยังไม่สรุปว่าเป็น OOM อัตโนมัติ</strong>
          <span>
            ค่า OOMKilled ของคอนเทนเนอร์เป็น false จึงอาจเป็นการสั่งหยุดหรือหมดเวลา ให้ตรวจ Docker
            Events และ Logs เพิ่มเติม
          </span>
        </div>

        <template v-if="container">
          <dl class="pv-mon-pairs">
            <div>
              <dt>Stack / Service</dt>
              <dd>{{ containerGroupKey(container) }} · {{ container.service ?? '—' }}</dd>
            </div>
            <div>
              <dt>สถานะข้อความ</dt>
              <dd>{{ container.status_text ?? container.state }}</dd>
            </div>
            <div>
              <dt>CPU / RAM %</dt>
              <dd>{{ fmtPct(container.cpu_pct) }} · {{ fmtPct(container.mem_pct) }}</dd>
            </div>
            <div>
              <dt>RAM ที่ใช้ / Limit</dt>
              <dd>{{ fmtBytes(container.mem_used) }} / {{ fmtBytes(container.mem_limit) }}</dd>
            </div>
            <div>
              <dt>PIDs / OOMKilled</dt>
              <dd>{{ fmtNum(container.pids) }} · {{ container.oom_killed ? 'true' : 'false' }}</dd>
            </div>
            <div>
              <dt>Restart (ทั้งหมด / 24 ชม.)</dt>
              <dd>{{ fmtNum(container.restart_count) }} / {{ fmtNum(container.restarts_24h) }}</dd>
            </div>
            <div>
              <dt>Network รับ / ส่ง</dt>
              <dd>{{ fmtBytes(container.net_rx) }} / {{ fmtBytes(container.net_tx) }}</dd>
            </div>
            <div>
              <dt>Block I/O อ่าน / เขียน</dt>
              <dd>{{ fmtBytes(container.blk_read) }} / {{ fmtBytes(container.blk_write) }}</dd>
            </div>
            <div>
              <dt>เริ่มเมื่อ / อัปไทม์</dt>
              <dd>{{ fmtTimestampBkk(container.started_at, true) }} ({{ uptimeLabel }})</dd>
            </div>
            <div>
              <dt>หยุดเมื่อ / Exit code</dt>
              <dd>
                {{ fmtTimestampBkk(container.finished_at, true) }}
                <template v-if="exitInfo"> · {{ exitInfo.label }}</template>
              </dd>
            </div>
            <div>
              <dt>Full ID</dt>
              <dd>{{ container.full_id ?? container.id }}</dd>
            </div>
            <div>
              <dt>Image</dt>
              <dd>{{ container.image ?? '—' }}</dd>
            </div>
          </dl>
        </template>

        <PvEmpty
          v-else
          mode="empty"
          message="ไม่พบข้อมูลเมตริกสดของรหัสนี้ในรายการล่าสุด — เปิดแท็บ Logs หรือ Inspect เพื่อตรวจสอบตามสิทธิ์"
        />
      </div>

      <!-- แท็บ 2: Logs ดิบตามสิทธิ์ -->
      <PvLogViewer
        v-else-if="mode === 'logs'"
        :container-id="containerId"
        :live="live && Boolean(containerId)"
      />

      <!-- แท็บ 3: Inspect (เฉพาะข้อมูลที่ปลอดภัยและชื่อ env key) -->
      <div v-else class="pv-mon" data-testid="pv-container-inspect">
        <PvEmpty v-if="inspectError" mode="error" :message="inspectError" @retry="loadInspect" />
        <p v-else-if="inspectLoading" class="pv-mon-sub">กำลังโหลดข้อมูล Inspect…</p>
        <template v-else-if="inspect">
          <dl class="pv-mon-pairs">
            <div>
              <dt>Image</dt>
              <dd>{{ inspect.image ?? '—' }}</dd>
            </div>
            <div>
              <dt>สร้างเมื่อ</dt>
              <dd>{{ fmtTimestampBkk(inspect.created, true) }}</dd>
            </div>
            <div>
              <dt>Platform</dt>
              <dd>{{ inspect.platform ?? '—' }}</dd>
            </div>
            <div>
              <dt>Restart policy</dt>
              <dd>{{ restartPolicy }}</dd>
            </div>
          </dl>

          <div v-if="mountRows.length">
            <strong>Mounts ({{ mountRows.length }})</strong>
            <div v-for="(m, i) in mountRows" :key="i" class="pv-mon-list-item">
              <div>
                <div>{{ m.dest }}</div>
                <div class="pv-mon-sub">{{ m.source || '—' }}</div>
              </div>
            </div>
          </div>

          <div v-if="networkRows.length">
            <strong>Networks</strong>
            <div v-for="n in networkRows" :key="n.name" class="pv-mon-list-item">
              <span>{{ n.name }}</span>
              <span class="pv-mon-sub">{{ n.ip || '—' }}</span>
            </div>
          </div>

          <div v-if="inspect.env_keys.length">
            <strong>Environment keys (ซ่อนค่าเพื่อป้องกันข้อมูลลับ)</strong>
            <div class="pv-mon-badges" style="margin-top: 6px">
              <span v-for="key in inspect.env_keys" :key="key" class="pv-mon-pill">
                {{ key }}
              </span>
            </div>
          </div>

          <div v-if="safeLabels.length">
            <strong>Labels</strong>
            <div v-for="lb in safeLabels" :key="lb.key" class="pv-mon-list-item">
              <span>{{ lb.key }}</span>
              <span class="pv-mon-sub">{{ lb.val }}</span>
            </div>
          </div>
        </template>
      </div>
    </div>
  </PvSheet>
</template>
