<script setup lang="ts">
import { computed } from 'vue'
import { containerTone, decodeExitCode, fmtBytes, fmtPct } from '@/utils/monitorFormat'
import type { MonitorContainer, MonitorTone } from '@/types/monitor'

/** การ์ด container สำหรับจอเล็ก (แทนตารางบนมือถือ) */
const props = defineProps<{ containers: MonitorContainer[] }>()
const emit = defineEmits<{ select: [c: MonitorContainer] }>()

const toneDot: Record<MonitorTone, string> = {
  ok: 'bg-ok-bright',
  warn: 'bg-warn',
  danger: 'bg-danger',
  neutral: 'bg-ink-3',
}

const groups = computed(() => {
  const map = new Map<string, MonitorContainer[]>()
  for (const c of props.containers) {
    const key = c.stack ?? c.project ?? 'standalone'
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(c)
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, items]) => ({ key, items: items.sort((a, b) => a.name.localeCompare(b.name)) }))
})
</script>

<template>
  <div class="space-y-4">
    <section v-for="g in groups" :key="g.key">
      <h3 class="mb-1.5 font-mono text-[11px] font-semibold text-ink-2">
        {{ g.key === 'standalone' ? 'container เดี่ยว' : g.key }}
        <span class="ml-1 font-sans font-normal text-ink-3">{{ g.items.length }}</span>
      </h3>
      <button
        v-for="c in g.items"
        :key="c.full_id ?? c.id"
        type="button"
        class="mb-1.5 flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left transition-colors active:bg-canvas"
        @click="emit('select', c)"
      >
        <span class="h-2 w-2 shrink-0 rounded-full" :class="toneDot[containerTone(c)]"></span>
        <span class="min-w-0 flex-1">
          <span class="block truncate font-mono text-[12px] text-ink-1">{{ c.name }}</span>
          <span class="block truncate text-[11px] text-ink-3">
            {{ decodeExitCode(c.exit_code, c.oom_killed)?.label ?? c.state }} ·
            CPU {{ fmtPct(c.cpu_pct) }} · RAM {{ fmtBytes(c.mem_used) }}
          </span>
        </span>
        <i class="bi bi-chevron-right shrink-0 text-[10px] text-ink-3" aria-hidden="true"></i>
      </button>
    </section>
    <p v-if="groups.length === 0" class="py-6 text-center text-xs text-ink-3">ไม่พบ container</p>
  </div>
</template>
