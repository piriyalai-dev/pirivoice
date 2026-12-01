<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { getMonitorContainerLogs } from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import { filterLogLine, type LogLevel } from '@/utils/monitorFormat'
import type { MonitorLogs } from '@/types/monitor'

/**
 * 🧾 Log viewer แบบ read-only — พื้น terminal สีเข้ม (ข้อยกเว้นเดียวของทั้งแอป)
 * - poll ทุก 2.5 วิ (เฉพาะตอนเปิดแท็บ + ไม่ pause) โดยดึง 500 บรรทัดล่าสุด
 * - กรองฝั่ง client (ALL/WARN/ERROR) · auto-scroll เฉพาะตอนผู้ใช้อยู่ล่างสุด
 */
const props = defineProps<{ containerId: string; live: boolean }>()

const polling = usePolling<MonitorLogs>({
  fetcher: () => getMonitorContainerLogs(props.containerId, 500),
  intervalMs: 2500,
  enabled: () => props.live,
})
const data = polling.data

onMounted(polling.start)
watch(
  () => props.containerId,
  () => {
    void polling.refresh()
  },
)

const level = ref<LogLevel>('all')
const autoScroll = ref(true)
const scroller = ref<HTMLElement | null>(null)
const copyMsg = ref('')

const lines = computed(() => data.value?.lines ?? [])
const filtered = computed(() => lines.value.filter((l) => filterLogLine(l.text, level.value)))

watch(
  () => filtered.value.length,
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

async function copyLog(): Promise<void> {
  try {
    await navigator.clipboard.writeText(filtered.value.map((l) => l.text).join('\n'))
    copyMsg.value = 'คัดลอกแล้ว'
  } catch {
    copyMsg.value = 'คัดลอกไม่สำเร็จ'
  }
  window.setTimeout(() => {
    copyMsg.value = ''
  }, 2000)
}

function downloadLog(): void {
  const blob = new Blob([filtered.value.map((l) => l.text).join('\n')], {
    type: 'text/plain;charset=utf-8',
  })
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
</script>

<template>
  <div class="overflow-hidden rounded-xl bg-terminal">
    <div class="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-2.5 py-2">
      <button
        v-for="lv in LEVELS"
        :key="lv.key"
        type="button"
        class="rounded px-2 py-1 font-mono text-[11px] font-semibold transition-colors"
        :class="level === lv.key ? 'bg-white/15 text-white' : 'text-terminal-dim hover:text-white'"
        @click="level = lv.key"
      >
        {{ lv.label }}
      </button>
      <span class="ml-1 font-mono text-[10px] text-terminal-dim tabular-nums">{{ filtered.length }} lines</span>
      <span class="flex-1"></span>
      <button
        type="button"
        class="rounded px-2 py-1 font-mono text-[10px] transition-colors"
        :class="autoScroll ? 'bg-white/15 text-white' : 'text-terminal-dim hover:text-white'"
        @click="autoScroll ? (autoScroll = false) : toLatest()"
      >
        {{ autoScroll ? 'auto-scroll: on' : 'เลื่อนไปล่าสุด' }}
      </button>
      <button type="button" class="rounded px-2 py-1 font-mono text-[10px] text-terminal-dim hover:text-white" @click="copyLog">
        copy
      </button>
      <button type="button" class="rounded px-2 py-1 font-mono text-[10px] text-terminal-dim hover:text-white" @click="downloadLog">
        download
      </button>
      <span v-if="copyMsg" class="font-mono text-[10px] text-ok-bright">{{ copyMsg }}</span>
    </div>

    <div
      ref="scroller"
      class="h-[320px] overflow-y-auto px-2.5 py-2 font-mono text-[12px] leading-5"
      @scroll="onScroll"
    >
      <p v-if="polling.error.value && !data" class="text-warn">
        อ่าน log ไม่สำเร็จ — {{ polling.error.value.message }}
      </p>
      <p v-else-if="!data" class="text-terminal-dim">กำลังโหลด log…</p>
      <p v-else-if="filtered.length === 0" class="text-terminal-dim">
        ไม่มี log ตรงกับตัวกรองนี้
      </p>
      <template v-else>
        <div
          v-for="(line, i) in filtered"
          :key="i"
          class="whitespace-pre-wrap break-words"
          :class="line.stream === 'stderr' ? 'text-[#F87171]' : 'text-terminal-fg'"
        >{{ line.text }}</div>
      </template>
    </div>

    <div v-if="data?.truncated" class="border-t border-white/10 px-2.5 py-1.5 font-mono text-[10px] text-terminal-dim">
      แสดง {{ data.lines.length }} บรรทัดล่าสุด (อาจถูกตัด)
    </div>
    <div v-if="polling.isStale.value" class="border-t border-white/10 px-2.5 py-1.5 font-mono text-[10px] text-warn">
      ขาดการเชื่อมต่อ — log อาจไม่เป็นปัจจุบัน
    </div>
  </div>
</template>
