<script setup lang="ts">
import { computed } from 'vue'
import { containerTone, decodeExitCode, fmtBytes, fmtDuration, fmtNum, fmtPct } from '@/utils/monitorFormat'
import type { MonitorContainer, MonitorTone } from '@/types/monitor'

/**
 * 📋 ตาราง container แบบ high-density (เดสก์ท็อป) — **ทุก container บนเครื่อง**
 * จัดกลุ่มตาม stack namespace (pirivoice_production_app / pixelstand_* / global_proxy …)
 * ⚠️ ไม่กรองเฉพาะ stack ของเรา — ผู้ใช้ต้องการเห็น "ทั้งลูกหลาน" รวมตัวที่ exited
 */
const props = defineProps<{ containers: MonitorContainer[] }>()

const emit = defineEmits<{ select: [c: MonitorContainer]; logs: [c: MonitorContainer] }>()

const toneDot: Record<MonitorTone, string> = {
  ok: 'bg-ok-bright',
  warn: 'bg-warn',
  danger: 'bg-danger',
  neutral: 'bg-ink-3',
}

interface Group {
  key: string
  label: string
  items: MonitorContainer[]
}

const groups = computed<Group[]>(() => {
  const map = new Map<string, Group>()
  for (const c of props.containers) {
    const key = c.stack ?? c.project ?? 'standalone'
    if (!map.has(key)) map.set(key, { key, label: key === 'standalone' ? 'container เดี่ยว' : key, items: [] })
    map.get(key)!.items.push(c)
  }
  return [...map.values()]
    .map((g) => ({ ...g, items: [...g.items].sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => a.key.localeCompare(b.key))
})

function uptime(c: MonitorContainer): string {
  if (c.state !== 'running' || !c.started_at) return c.state === 'exited' ? 'หยุดแล้ว' : '—'
  const started = new Date(c.started_at).getTime()
  if (Number.isNaN(started)) return '—'
  return fmtDuration((Date.now() - started) / 1000)
}

function ramText(c: MonitorContainer): string {
  if (c.mem_used === null || c.mem_used === undefined) return '—'
  const limit = c.mem_limit && c.mem_limit < 1 << 60 ? ` / ${fmtBytes(c.mem_limit)}` : ''
  return `${fmtBytes(c.mem_used)}${limit}`
}
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full min-w-[980px] text-left text-xs">
      <thead>
        <tr class="border-b border-line text-ink-3">
          <th class="py-2 pr-3 font-medium">สถานะ</th>
          <th class="py-2 pr-3 font-medium">Container</th>
          <th class="py-2 pr-3 font-medium">อัปไทม์</th>
          <th class="py-2 pr-3 font-medium">Exit / Health</th>
          <th class="py-2 pr-3 text-right font-medium">CPU</th>
          <th class="py-2 pr-3 text-right font-medium">RAM</th>
          <th class="py-2 pr-3 text-right font-medium">Net</th>
          <th class="py-2 pr-3 text-right font-medium">PIDs</th>
          <th class="py-2 text-right font-medium">การทำงาน</th>
        </tr>
      </thead>
      <template v-for="g in groups" :key="g.key">
        <tbody>
          <tr class="bg-canvas/70">
            <td colspan="9" class="px-1 py-1.5 font-mono text-[11px] font-semibold text-ink-2">
              {{ g.label }}
              <span class="ml-1 font-sans text-[11px] font-normal text-ink-3">{{ g.items.length }}</span>
            </td>
          </tr>
          <tr
            v-for="c in g.items"
            :key="c.full_id ?? c.id"
            class="cursor-pointer border-b border-line/60 transition-colors last:border-0 hover:bg-canvas"
            @click="emit('select', c)"
          >
            <td class="py-2 pr-3">
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2 w-2 shrink-0 rounded-full" :class="toneDot[containerTone(c)]"></span>
                <span class="text-ink-2">{{ c.state }}</span>
              </span>
            </td>
            <td class="max-w-[260px] py-2 pr-3">
              <p class="truncate font-mono text-[12px] text-ink-1" :title="c.name">{{ c.name }}</p>
              <p class="truncate text-[11px] text-ink-3" :title="c.image ?? ''">{{ c.image ?? '—' }}</p>
            </td>
            <td class="py-2 pr-3 whitespace-nowrap text-ink-2 tabular-nums">
              {{ uptime(c) }}
              <span
                v-if="(c.restarts_24h ?? 0) > 0"
                class="ml-1 rounded-full bg-warn-soft px-1.5 py-0.5 text-[10px] font-semibold text-warn"
              >↻ {{ c.restarts_24h }}</span>
            </td>
            <td class="py-2 pr-3 whitespace-nowrap">
              <span
                v-if="decodeExitCode(c.exit_code, c.oom_killed)"
                class="rounded px-1.5 py-0.5 text-[11px] font-medium"
                :class="{
                  'bg-ok-tint text-ok-strong': decodeExitCode(c.exit_code, c.oom_killed)?.tone === 'ok',
                  'bg-warn-soft text-warn': decodeExitCode(c.exit_code, c.oom_killed)?.tone === 'warn',
                  'bg-danger-soft text-danger': decodeExitCode(c.exit_code, c.oom_killed)?.tone === 'danger',
                  'bg-canvas text-ink-2': decodeExitCode(c.exit_code, c.oom_killed)?.tone === 'neutral',
                }"
              >{{ decodeExitCode(c.exit_code, c.oom_killed)?.label }}</span>
              <span v-else-if="c.health" class="text-[11px]" :class="c.health === 'healthy' ? 'text-ok-strong' : c.health === 'unhealthy' ? 'text-danger' : 'text-warn'">
                {{ c.health }}
              </span>
              <span v-else class="text-[11px] text-ink-3">—</span>
            </td>
            <td class="py-2 pr-3 text-right tabular-nums">
              <span class="inline-flex items-center justify-end gap-1.5">
                <span class="h-1 w-10 overflow-hidden rounded-full bg-line">
                  <span
                    class="block h-full rounded-full bg-ink-2"
                    :style="{ width: `${Math.min(c.cpu_pct ?? 0, 100)}%` }"
                  ></span>
                </span>
                <span class="w-10 text-right text-ink-1">{{ fmtPct(c.cpu_pct) }}</span>
              </span>
            </td>
            <td class="py-2 pr-3 text-right tabular-nums">
              <span :class="(c.mem_pct ?? 0) >= 85 ? 'font-semibold text-danger' : 'text-ink-1'">{{ ramText(c) }}</span>
              <span v-if="c.mem_pct !== null" class="block text-[10px] text-ink-3">{{ fmtPct(c.mem_pct) }}</span>
            </td>
            <td class="py-2 pr-3 text-right text-ink-2 tabular-nums whitespace-nowrap">
              ↓{{ fmtBytes(c.net_rx) }} ↑{{ fmtBytes(c.net_tx) }}
            </td>
            <td class="py-2 pr-3 text-right text-ink-2 tabular-nums">{{ fmtNum(c.pids) }}</td>
            <td class="py-2 text-right">
              <button
                type="button"
                class="mr-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-canvas hover:text-ink-1"
                :aria-label="`ดู log ของ ${c.name}`"
                @click.stop="emit('logs', c)"
              >
                <i class="bi bi-terminal"></i>
              </button>
              <i class="bi bi-chevron-right text-[10px] text-ink-3" aria-hidden="true"></i>
            </td>
          </tr>
        </tbody>
      </template>
      <tbody v-if="groups.length === 0">
        <tr>
          <td colspan="9" class="py-6 text-center text-ink-3">ไม่พบ container</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
