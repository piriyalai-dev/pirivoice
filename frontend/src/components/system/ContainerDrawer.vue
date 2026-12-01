<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AppTabs from '@/components/ui/AppTabs.vue'
import IconButton from '@/components/ui/IconButton.vue'
import LogViewer from './LogViewer.vue'
import { getMonitorContainerInspect } from '@/services/monitor'
import { containerTone, decodeExitCode, fmtBytes, fmtDuration, fmtNum, fmtPct } from '@/utils/monitorFormat'
import { fmtDateTime } from '@/datetime'
import type { MonitorContainer, MonitorInspect, MonitorTone } from '@/types/monitor'

/**
 * 🗂️ Slide-over inspector ของ container (520px เดสก์ท็อป / full-screen มือถือ)
 * แท็บ: ทรัพยากร | Log สด | ข้อมูล container — **read-only ทั้งหมด**
 */
const props = withDefaults(
  defineProps<{
    container: MonitorContainer | null
    initialTab?: 'res' | 'logs'
    live?: boolean
  }>(),
  { initialTab: 'res', live: true },
)

const emit = defineEmits<{ close: [] }>()

const tab = ref<'res' | 'logs' | 'info'>('res')
const inspect = ref<MonitorInspect | null>(null)
const inspectError = ref('')
const inspectLoading = ref(false)

const visible = computed(() => props.container !== null)

const TABS = [
  { key: 'res', label: 'ทรัพยากร' },
  { key: 'logs', label: 'Log สด' },
  { key: 'info', label: 'ข้อมูล container' },
]

const toneDot: Record<MonitorTone, string> = {
  ok: 'bg-ok-bright',
  warn: 'bg-warn',
  danger: 'bg-danger',
  neutral: 'bg-ink-3',
}

async function loadInspect(): Promise<void> {
  const c = props.container
  if (!c) return
  inspectLoading.value = true
  inspectError.value = ''
  try {
    inspect.value = await getMonitorContainerInspect(c.full_id ?? c.id)
  } catch (e) {
    inspectError.value = e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ'
  } finally {
    inspectLoading.value = false
  }
}

watch(
  () => props.container?.full_id ?? props.container?.id ?? null,
  async (id) => {
    if (!id) {
      inspect.value = null
      return
    }
    tab.value = props.initialTab
    inspect.value = null
    if (props.initialTab === 'logs') {
      // log viewer โหลดเอง — inspect ค่อยโหลดเมื่อกดแท็บ
      return
    }
    await loadInspect()
  },
  { immediate: true },
)

watch(tab, (value) => {
  if (value === 'info' && !inspect.value && !inspectLoading.value) void loadInspect()
})

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && visible.value) emit('close')
}

window.addEventListener('keydown', onKeydown)
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

const exit = computed(() => decodeExitCode(props.container?.exit_code ?? null, props.container?.oom_killed ?? false))

const restartPolicy = computed(() => {
  const name = inspect.value?.restart_policy?.Name
  return typeof name === 'string' && name ? name : '—'
})

const mountRows = computed(() =>
  (inspect.value?.mounts ?? []).map((m) => ({
    dest: typeof m.destination === 'string' ? m.destination : '—',
    source: typeof m.source === 'string' ? m.source : '',
  })),
)

const networkRows = computed(() =>
  Object.entries(inspect.value?.networks ?? {}).map(([name, cfg]) => {
    const ip =
      cfg && typeof cfg === 'object' && 'ip' in cfg && typeof (cfg as Record<string, unknown>).ip === 'string'
        ? ((cfg as Record<string, unknown>).ip as string)
        : ''
    return { name, ip }
  }),
)
</script>

<template>
  <Teleport to="body">
    <div v-if="container" class="fixed inset-0 z-[60]">
      <div class="absolute inset-0 bg-black/30" @click="emit('close')"></div>
      <aside
        class="absolute inset-y-0 right-0 flex w-full max-w-[520px] flex-col bg-surface shadow-sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="`รายละเอียด container ${container.name}`"
      >
        <!-- Header -->
        <div class="flex items-start gap-3 border-b border-line px-4 py-3">
          <span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" :class="toneDot[containerTone(container)]"></span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-mono text-sm font-semibold text-ink-1">{{ container.name }}</p>
            <p class="truncate font-mono text-[11px] text-ink-3">{{ container.image ?? '—' }}</p>
            <p class="mt-0.5 truncate text-[11px] text-ink-3">
              {{ container.stack ?? container.project ?? 'standalone' }}
              <span v-if="container.service"> · {{ container.service }}</span>
            </p>
          </div>
          <IconButton icon="bi-x-lg" label="ปิด" @click="emit('close')" />
        </div>

        <div class="px-4 pt-2">
          <AppTabs :tabs="TABS" v-model="tab" />
        </div>

        <div class="flex-1 overflow-y-auto p-4">
          <!-- ทรัพยากร -->
          <div v-if="tab === 'res'" class="space-y-3">
            <div class="grid grid-cols-2 gap-2 text-xs">
              <div class="rounded-xl border border-line p-3">
                <p class="text-ink-3">CPU</p>
                <p class="text-lg font-bold text-ink-1 tabular-nums">{{ fmtPct(container.cpu_pct) }}</p>
              </div>
              <div class="rounded-xl border border-line p-3">
                <p class="text-ink-3">RAM</p>
                <p class="text-lg font-bold text-ink-1 tabular-nums">{{ fmtBytes(container.mem_used) }}</p>
                <p class="text-[11px] text-ink-3 tabular-nums">
                  {{ container.mem_limit && container.mem_limit < 1 << 60 ? `limit ${fmtBytes(container.mem_limit)} · ${fmtPct(container.mem_pct)}` : 'ไม่มี limit' }}
                </p>
              </div>
              <div class="rounded-xl border border-line p-3">
                <p class="text-ink-3">Network</p>
                <p class="text-sm font-semibold text-ink-1 tabular-nums">↓ {{ fmtBytes(container.net_rx) }} · ↑ {{ fmtBytes(container.net_tx) }}</p>
              </div>
              <div class="rounded-xl border border-line p-3">
                <p class="text-ink-3">PIDs / Restarts</p>
                <p class="text-sm font-semibold text-ink-1 tabular-nums">
                  {{ fmtNum(container.pids) }} · ↻ {{ fmtNum(container.restart_count) }}
                </p>
              </div>
            </div>
            <div class="rounded-xl border border-line p-3 text-xs">
              <div class="flex justify-between gap-2 py-0.5">
                <span class="text-ink-3">สถานะ</span>
                <span class="font-medium text-ink-1">{{ container.state }}<span v-if="container.health"> · {{ container.health }}</span></span>
              </div>
              <div class="flex justify-between gap-2 py-0.5">
                <span class="text-ink-3">เริ่มทำงาน</span>
                <span class="font-medium text-ink-1 tabular-nums">{{ container.started_at ? fmtDateTime(container.started_at) : '—' }}</span>
              </div>
              <div v-if="exit" class="flex justify-between gap-2 py-0.5">
                <span class="text-ink-3">Exit code</span>
                <span class="font-medium tabular-nums" :class="exit.tone === 'danger' ? 'text-danger' : 'text-ink-1'">{{ exit.label }}</span>
              </div>
              <div class="flex justify-between gap-2 py-0.5">
                <span class="text-ink-3">อัปไทม์</span>
                <span class="font-medium text-ink-1 tabular-nums">
                  {{ container.state === 'running' && container.started_at ? fmtDuration((Date.now() - new Date(container.started_at).getTime()) / 1000) : '—' }}
                </span>
              </div>
            </div>
          </div>

          <!-- Log สด -->
          <div v-else-if="tab === 'logs'">
            <LogViewer :container-id="container.full_id ?? container.id" :live="live && visible" />
          </div>

          <!-- ข้อมูล container -->
          <div v-else class="space-y-3 text-xs">
            <p v-if="inspectLoading" class="text-ink-3">กำลังโหลด…</p>
            <p v-else-if="inspectError" class="rounded-lg bg-warn-soft px-3 py-2 text-warn">{{ inspectError }}</p>
            <template v-else-if="inspect">
              <div class="rounded-xl border border-line p-3">
                <div class="flex justify-between gap-2 py-0.5"><span class="text-ink-3">Image</span><span class="truncate font-mono text-ink-1">{{ inspect.image ?? '—' }}</span></div>
                <div class="flex justify-between gap-2 py-0.5"><span class="text-ink-3">สร้างเมื่อ</span><span class="text-ink-1 tabular-nums">{{ inspect.created ? fmtDateTime(inspect.created) : '—' }}</span></div>
                <div class="flex justify-between gap-2 py-0.5"><span class="text-ink-3">Platform</span><span class="text-ink-1">{{ inspect.platform ?? '—' }}</span></div>
                <div class="flex justify-between gap-2 py-0.5"><span class="text-ink-3">Restart policy</span><span class="font-mono text-ink-1">{{ restartPolicy }}</span></div>
              </div>

              <div v-if="mountRows.length" class="rounded-xl border border-line p-3">
                <p class="mb-1 font-semibold text-ink-1">Mounts</p>
                <div v-for="(m, i) in mountRows" :key="i" class="border-t border-line/60 py-1 first:border-0">
                  <p class="font-mono text-[11px] text-ink-1">{{ m.dest }}</p>
                  <p class="truncate font-mono text-[10px] text-ink-3">{{ m.source }}</p>
                </div>
              </div>

              <div v-if="networkRows.length" class="rounded-xl border border-line p-3">
                <p class="mb-1 font-semibold text-ink-1">Networks</p>
                <p v-for="n in networkRows" :key="n.name" class="font-mono text-[11px] text-ink-2">
                  {{ n.name }} <span class="text-ink-3">{{ n.ip }}</span>
                </p>
              </div>

              <div v-if="inspect.env_keys.length" class="rounded-xl border border-line p-3">
                <p class="mb-1 font-semibold text-ink-1">Environment (ชื่อ key เท่านั้น)</p>
                <div class="flex flex-wrap gap-1">
                  <span v-for="k in inspect.env_keys" :key="k" class="rounded bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-2">{{ k }}</span>
                </div>
                <p class="mt-1 text-[10px] text-ink-3">ซ่อนค่าโดยเจตนา — กัน secret รั่วผ่านหน้าเว็บ</p>
              </div>
            </template>
          </div>
        </div>
      </aside>
    </div>
  </Teleport>
</template>
