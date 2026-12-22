<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { usePolling } from '@/composables/usePolling'
import type { ApiError } from '@/services/api'
import { getMonitorContainerLogs } from '@/services/monitor'
import { filterLogLine, redactSensitiveText, type LogLevel } from '@/utils/monitorFormat'
import type { MonitorLogs } from '@/types/monitor'

const props = withDefaults(
  defineProps<{
    containerId: string
    live?: boolean
  }>(),
  { live: true },
)

const level = ref<LogLevel>('all')
const tail = ref(500)
const logQuery = ref('')
const autoScroll = ref(true)
const scroller = ref<HTMLElement | null>(null)
const copyMsg = ref('')
const blockedStatus = ref<number | null>(null)
let copyTimer: number | null = null

const polling = usePolling<MonitorLogs>({
  fetcher: async (signal) => {
    try {
      const res = await getMonitorContainerLogs(props.containerId, tail.value, signal)
      blockedStatus.value = null
      return res
    } catch (e) {
      const status = (e as ApiError)?.status
      if (status === 403 || status === 404) {
        blockedStatus.value = status
      }
      throw e
    }
  },
  intervalMs: 2500,
  enabled: () => props.live && blockedStatus.value === null,
})

const data = polling.data
const lines = computed(() => data.value?.lines ?? [])

const filteredLines = computed(() => {
  const q = logQuery.value.trim().toLowerCase()
  return lines.value.filter((line) => {
    if (!filterLogLine(line.text, level.value)) return false
    if (!q) return true
    const clean = redactSensitiveText(line.text).toLowerCase()
    return clean.includes(q)
  })
})

const errorText = computed(() => {
  const err = polling.error.value
  if (!err) return ''
  const status = blockedStatus.value ?? (err as ApiError)?.status
  if (status === 403) {
    return '403: บัญชีและขอบเขตสภาพแวดล้อมปัจจุบันไม่อนุญาตให้อ่าน Logs ของคอนเทนเนอร์นี้'
  }
  if (status === 404) {
    return '404: ไม่พบคอนเทนเนอร์นี้ (อาจถูกแทนที่หรือหยุดทำงานไปแล้ว)'
  }
  return err.message || 'โหลด Logs ไม่สำเร็จ'
})

async function retryLogs(): Promise<void> {
  blockedStatus.value = null
  await polling.refresh(true)
}

watch(
  () => props.containerId,
  () => {
    blockedStatus.value = null
    logQuery.value = ''
    level.value = 'all'
    autoScroll.value = true
    void polling.refresh(true)
  },
)

watch(
  () => filteredLines.value.length,
  async () => {
    if (!autoScroll.value) return
    await nextTick()
    const el = scroller.value
    if (el) el.scrollTop = el.scrollHeight
  },
)

function onScroll(): void {
  const el = scroller.value
  if (!el) return
  const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24
  autoScroll.value = atBottom
}

function toLatest(): void {
  autoScroll.value = true
  const el = scroller.value
  if (el) el.scrollTop = el.scrollHeight
}

function setCopyStatus(msg: string): void {
  copyMsg.value = msg
  if (copyTimer !== null) window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copyMsg.value = ''
  }, 2000)
}

function formatSafeExport(): string {
  return filteredLines.value
    .map((line) => `${line.ts ? `${line.ts} ` : ''}${redactSensitiveText(line.text)}`)
    .join('\n')
}

async function copyLog(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(formatSafeExport())
      setCopyStatus('คัดลอกแล้ว (ปกปิดค่าลับ)')
    } else {
      setCopyStatus('เบราว์เซอร์ไม่รองรับการคัดลอก')
    }
  } catch {
    setCopyStatus('คัดลอกไม่สำเร็จ')
  }
}

function downloadLog(): void {
  const blob = new Blob([formatSafeExport()], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `container-${props.containerId.slice(0, 12)}-${Date.now()}.log`
  a.click()
  URL.revokeObjectURL(url)
}

const LEVELS: Array<{ key: LogLevel; label: string }> = [
  { key: 'all', label: 'ALL' },
  { key: 'warn', label: 'WARN' },
  { key: 'error', label: 'ERROR' },
]

onMounted(() => polling.start())
onBeforeUnmount(() => {
  polling.stop()
  if (copyTimer !== null) window.clearTimeout(copyTimer)
})
</script>

<template>
  <div class="pv-mon-terminal" data-testid="pv-log-viewer">
    <div class="pv-mon-terminal-bar">
      <button
        v-for="lv in LEVELS"
        :key="lv.key"
        type="button"
        class="pv-mon-terminal-btn"
        :class="{ active: level === lv.key }"
        @click="level = lv.key"
      >
        {{ lv.label }}
      </button>

      <input
        v-model="logQuery"
        type="search"
        class="pv-mon-terminal-search"
        aria-label="ค้นหาข้อความใน Log"
        placeholder="ค้นหาใน Log…"
      />

      <select
        v-model.number="tail"
        aria-label="จำนวนบรรทัดล่าสุด"
        data-testid="log-tail-select"
        class="pv-mon-terminal-btn"
        @change="polling.refresh(true)"
      >
        <option :value="200">200 บรรทัด</option>
        <option :value="500">500 บรรทัด</option>
        <option :value="1000">1000 บรรทัด</option>
      </select>

      <span class="pv-mon-terminal-btn">{{ filteredLines.length }} แสดงผล</span>

      <button
        type="button"
        class="pv-mon-terminal-btn"
        :class="{ active: autoScroll }"
        @click="autoScroll ? (autoScroll = false) : toLatest()"
      >
        {{ autoScroll ? 'เลื่อนตาม: เปิด' : 'ไปล่าสุด' }}
      </button>

      <button type="button" class="pv-mon-terminal-btn" @click="copyLog">คัดลอก</button>
      <button type="button" class="pv-mon-terminal-btn" @click="downloadLog">ดาวน์โหลด</button>
      <span v-if="copyMsg" class="pv-mon-terminal-btn active">{{ copyMsg }}</span>
    </div>

    <div ref="scroller" class="pv-mon-terminal-body" @scroll="onScroll">
      <div v-if="errorText && !data">
        <p>{{ errorText }}</p>
        <button type="button" class="pv-mon-terminal-btn active" @click="retryLogs">ลองใหม่</button>
      </div>
      <p v-else-if="!data">กำลังโหลด Log…</p>
      <p v-else-if="filteredLines.length === 0">ไม่มีบรรทัด Log ตรงกับตัวกรองนี้</p>
      <template v-else>
        <div
          v-for="(line, i) in filteredLines"
          :key="`${line.ts ?? ''}-${i}`"
          class="pv-mon-terminal-line"
          :class="{ stderr: line.stream === 'stderr' }"
        >
          {{ line.ts ? `${line.ts} ` : '' }}{{ redactSensitiveText(line.text) }}
        </div>
      </template>
    </div>

    <div v-if="data?.truncated" class="pv-mon-terminal-bar">
      <span class="pv-mon-terminal-btn"
        >แสดง {{ data.lines.length }} บรรทัดล่าสุด (ข้อความถูกตัดทอน)</span
      >
    </div>
    <div v-if="polling.isStale.value && data" class="pv-mon-terminal-bar">
      <span class="pv-mon-terminal-btn">ขาดการเชื่อมต่อ — Log อาจไม่เป็นปัจจุบัน</span>
    </div>
  </div>
</template>
