<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import KpiCard from './KpiCard.vue'
import MonitorLineChart from './charts/MonitorLineChart.vue'
import type { MonitorDataset } from './charts/types'
import { getMonitorApm, getMonitorSlowRequests } from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import { fmtNum, fmtPct } from '@/utils/monitorFormat'
import { fmtDateTime } from '@/datetime'
import { CHART_INK, CHART_SERIES_SUB, CHART_WARN } from '@/constants/chart'
import type { MonitorWindow } from '@/types/monitor'

/**
 * 📈 แท็บประสิทธิภาพเว็บ & API (Phase 3)
 * - RED metrics: Rate / Errors / Duration (p50/p95/p99) + event loop lag
 * - Slow requests พร้อมแถบสัดส่วนเวลา App vs DB + ตัวชี้ N+1
 */
const props = defineProps<{ window: MonitorWindow }>()

const apmPoll = usePolling({ fetcher: () => getMonitorApm(props.window), intervalMs: 5000 })
const slowPoll = usePolling({ fetcher: () => getMonitorSlowRequests(props.window), intervalMs: 10000 })

onMounted(() => {
  apmPoll.start()
  slowPoll.start()
})

watch(
  () => props.window,
  () => {
    void apmPoll.refresh()
    void slowPoll.refresh()
  },
)

const apm = apmPoll.data
const slow = computed(() => slowPoll.data.value?.items ?? [])
const expanded = ref<number | null>(null)

const datasets = computed<MonitorDataset[]>(() => {
  const a = apm.value
  if (!a) return []
  return [
    {
      label: 'Requests/นาที',
      data: a.volume.map((v) => v),
      color: 'rgba(95,99,104,0.35)',
      fillColor: 'rgba(95,99,104,0.10)',
      yAxisID: 'y1',
    },
    { label: 'p50', data: a.series_p50, color: CHART_SERIES_SUB },
    { label: 'p95', data: a.series_p95, color: CHART_INK },
    { label: 'p99', data: a.series_p99, color: CHART_WARN, dashed: true },
  ]
})

const hasData = computed(() => (apm.value?.timestamps.length ?? 0) > 0)
const errorTone = computed(() => ((apm.value?.error_rate ?? 0) > 2 ? 'warn' : 'neutral'))
const lagBadge = computed(() => {
  const v = apm.value?.eventloop_max_ms
  return v !== null && v !== undefined && v > 200 ? `lag ${Math.round(v)} ms` : ''
})

function pct(part: number, total: number): number {
  if (!total) return 0
  return Math.min((part / total) * 100, 100)
}

function toggle(id: number): void {
  expanded.value = expanded.value === id ? null : id
}
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
      <KpiCard
        label="Request rate"
        :value="apm?.rps === null || apm?.rps === undefined ? '—' : apm.rps.toFixed(2)"
        unit="req/s"
        :sub="`รวม ${fmtNum(apm?.requests)} requests${apm?.peak_rps ? ` · peak ${apm.peak_rps.toFixed(1)}/s` : ''}`"
      />
      <KpiCard
        label="Error rate"
        :value="fmtPct(apm?.error_rate, 2)"
        :badge="apm && (apm.errors_4xx + apm.errors_5xx) > 0 ? 'มี error' : ''"
        :badge-tone="errorTone"
        :sub="`4xx ${fmtNum(apm?.errors_4xx)} · 5xx ${fmtNum(apm?.errors_5xx)}`"
      />
      <KpiCard
        label="Latency (p95)"
        :value="apm?.p95_ms === null || apm?.p95_ms === undefined ? '—' : apm.p95_ms.toFixed(0)"
        unit="ms"
        :badge="lagBadge"
        :badge-tone="lagBadge ? 'warn' : 'neutral'"
        :sub="`p50 ${apm?.p50_ms ?? '—'} ms · p99 ${apm?.p99_ms ?? '—'} ms`"
      />
    </div>

    <section class="rounded-2xl border border-line bg-surface p-4">
      <div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-sm font-bold text-ink-1">Percentile &amp; ปริมาณ request</h2>
        <p class="text-[11px] text-ink-3">
          <span v-if="(apm?.percentile_window_hours ?? 24) < 24">
            p50/p95/p99 จาก {{ apm?.percentile_window_hours }} ชม.ล่าสุด
          </span>
          <span v-else>p50/p95/p99 จาก 24 ชม.ล่าสุด</span>
        </p>
      </div>
      <MonitorLineChart
        v-if="hasData"
        :labels="apm?.timestamps ?? []"
        :datasets="datasets"
        dual-axis
        :format-value="(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`)"
        :format-value-secondary="(v: number) => `${Math.round(v)} req`"
        :format-y="(v: number) => `${v} ms`"
      />
      <p v-else class="py-12 text-center text-xs text-ink-3">
        ยังไม่มีข้อมูล APM — collector จะเริ่มสรุปหลังมี traffic อย่างน้อย 1 นาที
      </p>
    </section>

    <section class="rounded-2xl border border-line bg-surface p-4">
      <div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-sm font-bold text-ink-1">Request ที่ช้าที่สุด</h2>
        <p class="text-[11px] text-ink-3">ช้า ≥ 500ms หรือ 5xx · มี breakdown App vs DB</p>
      </div>
      <div v-if="slow.length" class="overflow-x-auto">
        <table class="w-full min-w-[720px] text-left text-xs">
          <thead>
            <tr class="border-b border-line text-ink-3">
              <th class="py-2 pr-3 font-medium">Endpoint</th>
              <th class="py-2 pr-3 font-medium">Status</th>
              <th class="py-2 pr-3 text-right font-medium">รวม</th>
              <th class="py-2 pr-3 font-medium">สัดส่วนเวลา</th>
              <th class="py-2 pr-3 text-right font-medium">DB queries</th>
              <th class="py-2 font-medium">เวลา</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="r in slow" :key="r.id">
              <tr class="cursor-pointer border-b border-line/60 last:border-0 hover:bg-canvas" @click="toggle(r.id)">
                <td class="max-w-[280px] py-2 pr-3">
                  <span class="font-mono text-[11px] text-ink-1">{{ r.method }} {{ r.path }}</span>
                </td>
                <td class="py-2 pr-3" :class="r.status >= 500 ? 'text-danger' : 'text-ink-2'">{{ r.status }}</td>
                <td class="py-2 pr-3 text-right font-semibold text-ink-1 tabular-nums">{{ r.total_ms.toFixed(0) }} ms</td>
                <td class="py-2 pr-3">
                  <span class="flex h-2 w-full min-w-[160px] overflow-hidden rounded-full bg-line">
                    <span class="h-full bg-ink-2" :style="{ width: `${pct(r.app_ms, r.total_ms)}%` }" title="App"></span>
                    <span class="h-full bg-warn" :style="{ width: `${pct(r.db_ms, r.total_ms)}%` }" title="DB"></span>
                  </span>
                  <span class="mt-0.5 block text-[10px] text-ink-3 tabular-nums">
                    DB {{ r.db_ms.toFixed(0) }} ms · App {{ r.app_ms.toFixed(0) }} ms
                  </span>
                </td>
                <td class="py-2 pr-3 text-right tabular-nums">
                  <span :class="r.query_count > 25 ? 'font-semibold text-warn' : 'text-ink-2'">{{ r.query_count }}</span>
                  <span v-if="r.query_count > 25" class="ml-1 rounded bg-warn-soft px-1 py-0.5 text-[10px] font-semibold text-warn">⚠ N+1?</span>
                </td>
                <td class="py-2 whitespace-nowrap text-ink-3 tabular-nums">{{ r.ts ? fmtDateTime(r.ts) : '—' }}</td>
              </tr>
              <tr v-if="expanded === r.id" class="border-b border-line/60 bg-canvas/60">
                <td colspan="6" class="px-3 py-3 text-[11px] text-ink-2">
                  <div class="grid gap-2 sm:grid-cols-3">
                    <span>IP: <b class="font-mono">{{ r.ip ?? '—' }}</b></span>
                    <span>Query count: <b class="tabular-nums">{{ r.query_count }}</b></span>
                    <span>สัดส่วน DB: <b class="tabular-nums">{{ pct(r.db_ms, r.total_ms).toFixed(0) }}%</b></span>
                  </div>
                  <p class="mt-2 text-ink-3">
                    ถ้า DB share สูงพร้อม query count มาก ⇒ ตรวจ index / N+1 ที่ endpoint นี้ (แท็บฐานข้อมูล)
                  </p>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <p v-else class="py-8 text-center text-xs text-ink-3">
        ไม่พบ Request ที่ช้ากว่า 500ms ในช่วงเวลานี้
      </p>
    </section>
  </div>
</template>
