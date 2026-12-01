<script setup lang="ts">
import { computed } from 'vue'
import KpiCard from './KpiCard.vue'
import SegmentedBar from './SegmentedBar.vue'
import MonitorSparkline from './MonitorSparkline.vue'
import MountTable from './MountTable.vue'
import HostSpecCard from './HostSpecCard.vue'
import MonitorLineChart from './charts/MonitorLineChart.vue'
import type { MonitorDataset } from './charts/types'
import AppChip from '@/components/ui/AppChip.vue'
import { useChartCrosshair } from '@/composables/useChartCrosshair'
import {
  fmtBitsPerSecond,
  fmtBytes,
  fmtDuration,
  fmtNum,
  fmtPct,
} from '@/utils/monitorFormat'
import {
  CHART_DANGER,
  CHART_INK,
  CHART_SERIES_SUB,
  CHART_WARN,
  NEUTRAL_RAMP,
} from '@/constants/chart'
import type { MonitorHostSeries, MonitorSnapshot } from '@/types/monitor'

const props = defineProps<{
  snapshot: MonitorSnapshot | null
  series: MonitorHostSeries | null
  perCore: boolean
  loading: boolean
}>()

const emit = defineEmits<{ 'update:perCore': [value: boolean] }>()

const crosshair = useChartCrosshair()

const host = computed(() => props.snapshot?.host ?? null)
const info = computed(() => props.snapshot?.host_info ?? {})
const labels = computed(() => props.series?.timestamps ?? [])
const hasSeries = computed(() => labels.value.length > 0)

const topDisk = computed(() => {
  const disks = host.value?.disks ?? []
  return disks.reduce<null | (typeof disks)[number]>(
    (acc, d) => ((d.used_pct ?? 0) > (acc?.used_pct ?? -1) ? d : acc),
    null,
  )
})

const memSegments = computed(() => {
  const h = host.value
  if (!h || !h.mem_total) return []
  return [
    { label: 'ใช้งาน', value: h.mem_used ?? 0, className: 'bg-ink-1' },
    { label: 'cache', value: h.mem_cache ?? 0, className: 'bg-stone-300' },
    { label: 'ว่าง', value: h.mem_available ?? 0, className: 'bg-line' },
  ]
})

const cpuDatasets = computed<MonitorDataset[]>(() => {
  const s = props.series
  if (!s) return []
  if (props.perCore && s.per_core) {
    return Object.entries(s.per_core).map(([core, data], i) => ({
      label: `core ${core}`,
      data,
      color: NEUTRAL_RAMP[i % NEUTRAL_RAMP.length] ?? CHART_INK,
    }))
  }
  return [
    { label: 'user', data: s.cpu_user, color: CHART_INK, fillColor: 'rgba(31,35,40,0.16)' },
    { label: 'system', data: s.cpu_system, color: CHART_SERIES_SUB, fillColor: 'rgba(138,143,152,0.22)' },
    { label: 'iowait', data: s.cpu_iowait, color: CHART_WARN, fillColor: 'rgba(180,83,9,0.22)' },
    { label: 'steal', data: s.cpu_steal, color: CHART_DANGER, fillColor: 'rgba(220,38,38,0.22)' },
  ]
})

const memDatasets = computed<MonitorDataset[]>(() => {
  const s = props.series
  if (!s) return []
  return [
    { label: 'RAM ใช้งาน', data: s.mem_used, color: CHART_INK, fillColor: 'rgba(31,35,40,0.14)' },
    { label: 'cache', data: s.mem_cache, color: CHART_SERIES_SUB, fillColor: 'rgba(138,143,152,0.18)' },
    { label: 'swap', data: s.swap_used, color: CHART_DANGER, dashed: true },
  ]
})

const ioDatasets = computed<MonitorDataset[]>(() => {
  const s = props.series
  if (!s) return []
  return [
    { label: 'อ่าน (Read)', data: s.io_read_bps, color: CHART_INK, fillColor: 'rgba(31,35,40,0.12)' },
    { label: 'เขียน (Write)', data: s.io_write_bps, color: CHART_SERIES_SUB, dashed: true },
  ]
})

const netDatasets = computed<MonitorDataset[]>(() => {
  const s = props.series
  if (!s) return []
  return [
    { label: 'Rx', data: s.net_rx_bps, color: CHART_INK, fillColor: 'rgba(31,35,40,0.12)' },
    { label: 'Tx', data: s.net_tx_bps, color: CHART_SERIES_SUB, dashed: true },
  ]
})

const cpuValue = computed(() => (host.value?.cpu_pct === null || host.value?.cpu_pct === undefined ? '—' : host.value.cpu_pct.toFixed(1)))
const memPct = computed(() => {
  const h = host.value
  if (!h?.mem_total || h.mem_used === null || h.mem_used === undefined) return null
  return (h.mem_used * 100) / h.mem_total
})
const stealBadge = computed(() => {
  const v = host.value?.cpu_steal
  return v !== null && v !== undefined && v >= 5 ? `Steal ${v.toFixed(1)}%` : ''
})
const swapText = computed(() => {
  const h = host.value
  if (!h || !h.swap_total) return 'swap 0'
  return `swap ${fmtBytes(h.swap_used)} / ${fmtBytes(h.swap_total)}`
})
const forecastBadge = computed(() => {
  const d = props.series?.disk_forecast_days
  if (d === null || d === undefined) return ''
  return d < 30 ? `คาดว่าเต็มใน ~${Math.round(d)} วัน` : `เต็มใน > ${Math.round(d)} วัน`
})
</script>

<template>
  <div class="space-y-4">
    <!-- แถว KPI -->
    <div class="grid grid-cols-2 gap-3 xl:grid-cols-12">
      <div class="xl:col-span-3">
        <KpiCard
          label="CPU"
          :value="cpuValue"
          unit="%"
          :badge="stealBadge"
          :badge-tone="'warn'"
          :sub="`Load ${host?.load1?.toFixed(2) ?? '—'} / ${host?.load5?.toFixed(2) ?? '—'} / ${host?.load15?.toFixed(2) ?? '—'}`"
        >
          <MonitorSparkline :values="series?.cpu ?? []" />
        </KpiCard>
      </div>
      <div class="xl:col-span-3">
        <KpiCard
          label="RAM (ไม่รวม cache)"
          :value="fmtBytes(host?.mem_used)"
          :sub="`รวม ${fmtBytes(host?.mem_total)} · ${fmtPct(memPct)}`"
        >
          <template #footer>
            <div class="mt-2 space-y-1">
              <SegmentedBar :segments="memSegments" heightClass="h-1.5" />
              <p class="text-[11px] text-ink-3 tabular-nums">{{ swapText }}</p>
            </div>
          </template>
        </KpiCard>
      </div>
      <div class="xl:col-span-3">
        <KpiCard
          label="ดิสก์"
          :value="topDisk ? fmtPct(topDisk.used_pct) : '—'"
          :sub="topDisk ? `เหลือ ${fmtBytes(topDisk.free_bytes)} ที่ ${topDisk.mount}` : 'ไม่มี mount ที่อ่านได้'"
          :badge="forecastBadge"
          :badge-tone="(series?.disk_forecast_days ?? 999) < 30 ? 'warn' : 'neutral'"
        >
          <MonitorSparkline :values="series?.disk_max_used_pct ?? []" :tone="(topDisk?.used_pct ?? 0) >= 80 ? 'warn' : 'ink'" />
        </KpiCard>
      </div>
      <div class="xl:col-span-3">
        <KpiCard
          label="เครือข่าย"
          :value="fmtBitsPerSecond(host?.net_rx_bps)"
          sub=""
        >
          <MonitorSparkline :values="series?.net_rx_bps ?? []" />
          <template #footer>
            <p class="text-[11px] text-ink-3 tabular-nums">
              Tx {{ fmtBitsPerSecond(host?.net_tx_bps) }} ·
              EST {{ fmtNum(host?.tcp?.established ?? null) }} ·
              CLOSE_WAIT {{ fmtNum(host?.tcp?.close_wait ?? null) }}
            </p>
          </template>
        </KpiCard>
      </div>
    </div>

    <!-- แถวกราฟ CPU / Memory -->
    <div class="grid gap-4 xl:grid-cols-12">
      <section class="rounded-2xl border border-line bg-surface p-4 xl:col-span-7">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-bold text-ink-1">CPU แยกสาเหตุ</h2>
          <div class="flex items-center gap-1">
            <AppChip label="รวมทุกคอร์" :active="!perCore" @click="emit('update:perCore', false)" />
            <AppChip label="แยกคอร์" :active="perCore" @click="emit('update:perCore', true)" />
          </div>
        </div>
        <MonitorLineChart
          v-if="hasSeries"
          :labels="labels"
          :datasets="cpuDatasets"
          :stacked="!perCore"
          :crosshair-index="crosshair.hoverIndex.value"
          :format-value="(v: number) => `${v.toFixed(1)}%`"
          :format-y="(v: number) => `${v.toFixed(0)}%`"
          @hover="crosshair.bind"
        />
        <p v-else class="py-12 text-center text-xs text-ink-3">ยังไม่มีข้อมูลย้อนหลัง — collector เพิ่งเริ่มเก็บ</p>
      </section>

      <section class="rounded-2xl border border-line bg-surface p-4 xl:col-span-5">
        <h2 class="mb-3 text-sm font-bold text-ink-1">Memory &amp; Swap</h2>
        <MonitorLineChart
          v-if="hasSeries"
          :labels="labels"
          :datasets="memDatasets"
          :crosshair-index="crosshair.hoverIndex.value"
          :format-value="(v: number) => fmtBytes(v)"
          :format-y="(v: number) => fmtBytes(v)"
          @hover="crosshair.bind"
        />
        <p v-else class="py-12 text-center text-xs text-ink-3">ยังไม่มีข้อมูลย้อนหลัง</p>
      </section>
    </div>

    <!-- แถว Disk I/O / Network -->
    <div class="grid gap-4 xl:grid-cols-12">
      <section class="rounded-2xl border border-line bg-surface p-4 xl:col-span-7">
        <div class="mb-3 flex items-baseline justify-between gap-2">
          <h2 class="text-sm font-bold text-ink-1">ดิสก์ I/O</h2>
          <span class="text-[11px] text-ink-3 tabular-nums">
            อ่าน {{ fmtBytes(host?.io_read_bps) }}/s · เขียน {{ fmtBytes(host?.io_write_bps) }}/s
          </span>
        </div>
        <MonitorLineChart
          v-if="hasSeries"
          :labels="labels"
          :datasets="ioDatasets"
          :crosshair-index="crosshair.hoverIndex.value"
          :format-value="(v: number) => `${fmtBytes(v)}/s`"
          :format-y="(v: number) => `${fmtBytes(v)}/s`"
          @hover="crosshair.bind"
        />
        <p v-else class="py-12 text-center text-xs text-ink-3">ยังไม่มีข้อมูลย้อนหลัง</p>
      </section>

      <section class="rounded-2xl border border-line bg-surface p-4 xl:col-span-5">
        <h2 class="mb-3 text-sm font-bold text-ink-1">เครือข่าย</h2>
        <MonitorLineChart
          v-if="hasSeries"
          :labels="labels"
          :datasets="netDatasets"
          :crosshair-index="crosshair.hoverIndex.value"
          :format-value="(v: number) => fmtBitsPerSecond(v)"
          :format-y="(v: number) => fmtBitsPerSecond(v)"
          @hover="crosshair.bind"
        />
        <p v-else class="py-12 text-center text-xs text-ink-3">ยังไม่มีข้อมูลย้อนหลัง</p>
      </section>
    </div>

    <!-- Mount + Spec -->
    <div class="grid gap-4 xl:grid-cols-12">
      <section class="rounded-2xl border border-line bg-surface p-4 xl:col-span-7">
        <h2 class="mb-3 text-sm font-bold text-ink-1">พื้นที่ดิสก์</h2>
        <MountTable :disks="host?.disks ?? []" />
      </section>
      <section class="rounded-2xl border border-line bg-surface p-4 xl:col-span-5">
        <h2 class="mb-1 text-sm font-bold text-ink-1">ข้อมูลเครื่อง</h2>
        <p class="mb-2 text-[11px] text-ink-3 tabular-nums">uptime {{ fmtDuration(host?.uptime_seconds) }}</p>
        <HostSpecCard :host="host" :info="info" />
      </section>
    </div>
  </div>
</template>
