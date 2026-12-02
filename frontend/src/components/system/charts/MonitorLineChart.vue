<script setup lang="ts">
import { computed } from 'vue'
import { Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
  type ChartOptions,
  type Plugin,
} from 'chart.js'
import { CHART_THRESHOLD, CHART_INK } from '@/constants/chart'
import { fmtDateTime } from '@/datetime'
import type { MonitorDataset, MonitorThreshold } from './types'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend)

const props = withDefaults(
  defineProps<{
    labels: string[]
    datasets: MonitorDataset[]
    stacked?: boolean
    thresholds?: MonitorThreshold[]
    yMax?: number
    dualAxis?: boolean
    crosshairIndex?: number | null
    formatValue?: (value: number) => string
    formatValueSecondary?: (value: number) => string
    formatY?: (value: number) => string
    heightClass?: string
  }>(),
  {
    stacked: false,
    thresholds: () => [],
    dualAxis: false,
    crosshairIndex: null,
    heightClass: 'h-[220px] md:h-[260px]',
  },
)

const emit = defineEmits<{ hover: [index: number | null] }>()

function timeLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = Date.now()
  const spanDays = (now - d.getTime()) / 86_400_000
  return d.toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    ...(spanDays > 2
      ? { day: '2-digit', month: '2-digit' }
      : { hour: '2-digit', minute: '2-digit' }),
  })
}

const thresholdPlugin: Plugin<'line'> = {
  id: 'monitorThresholds',
  afterDatasetsDraw(chart, _args, options) {
    const lines = (options as unknown as { lines?: MonitorThreshold[] }).lines ?? []
    if (!lines.length) return
    const { ctx, chartArea } = chart
    const yScale = chart.scales.y
    if (!ctx || !yScale) return
    ctx.save()
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = CHART_THRESHOLD
    ctx.fillStyle = CHART_THRESHOLD
    ctx.font = '10px "Noto Sans Thai", sans-serif'
    for (const line of lines) {
      const py = yScale.getPixelForValue(line.value)
      if (py < chartArea.top || py > chartArea.bottom) continue
      ctx.beginPath()
      ctx.moveTo(chartArea.left, py)
      ctx.lineTo(chartArea.right, py)
      ctx.stroke()
      if (line.label) {
        ctx.textAlign = 'right'
        ctx.fillText(line.label, chartArea.right - 4, py - 4)
      }
    }
    ctx.restore()
  },
}

const crosshairPlugin: Plugin<'line'> = {
  id: 'monitorCrosshair',
  afterDatasetsDraw(chart) {
    const index = props.crosshairIndex
    if (index === null || index < 0) return
    const xScale = chart.scales.x
    if (!xScale) return
    const { ctx, chartArea } = chart
    const px = xScale.getPixelForValue(index)
    if (px < chartArea.left || px > chartArea.right) return
    ctx.save()
    ctx.strokeStyle = 'rgba(95, 99, 104, 0.45)'
    ctx.lineWidth = 1
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(px, chartArea.top)
    ctx.lineTo(px, chartArea.bottom)
    ctx.stroke()
    ctx.restore()
  },
}

const chartData = computed(() => ({
  labels: props.labels,
  datasets: props.datasets.map((d) => ({
    label: d.label,
    data: d.data,
    borderColor: d.color,
    backgroundColor: d.fillColor ?? 'rgba(0,0,0,0)',
    fill: d.fillColor !== undefined ? ('origin' as const) : false,
    borderDash: d.dashed ? [4, 4] : undefined,
    borderWidth: 2,
    pointRadius: 0,
    pointHitRadius: 8,
    tension: 0.25,
    spanGaps: true,
    yAxisID: d.yAxisID ?? 'y',
  })),
}))

const chartOptions = computed<ChartOptions<'line'>>(() => {
  const tickFont = { size: 10 }
  const base: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: CHART_INK,
        titleFont: tickFont,
        bodyFont: { size: 12 },
        padding: 10,
        callbacks: {
          title: (items) => {
            const idx = items[0]?.dataIndex
            const ts = idx === undefined ? undefined : props.labels[idx]
            return ts ? fmtDateTime(ts) : ''
          },
          label: (item) => {
            const v = item.parsed.y
            const secondary = item.dataset.yAxisID === 'y1' && props.formatValueSecondary
            const text =
              v === null || v === undefined
                ? '—'
                : secondary
                  ? props.formatValueSecondary!(v)
                  : props.formatValue
                    ? props.formatValue(v)
                    : String(v)
            return `${item.dataset.label}: ${text}`
          },
        },
      },
    },
    scales: {
      x: {
        stacked: props.stacked,
        grid: { display: false },
        ticks: {
          maxTicksLimit: 6,
          font: tickFont,
          color: '#6B6F76',
          callback: (value) => timeLabel(props.labels[Number(value)] ?? ''),
        },
      },
      y: {
        stacked: props.stacked,
        beginAtZero: true,
        max: props.yMax,
        grid: { color: 'rgba(231, 231, 234, 0.9)' },
        ticks: {
          maxTicksLimit: 4,
          font: tickFont,
          color: '#6B6F76',
          callback: (value) =>
            props.formatY ? props.formatY(Number(value)) : String(value),
        },
      },
    },
    onHover: (_event, elements) => {
      const first = elements[0]
      emit('hover', first ? first.index : null)
    },
  }
  if (props.dualAxis) {
    ;(base.scales as Record<string, unknown>).y1 = {
      position: 'right',
      beginAtZero: true,
      grid: { display: false },
      ticks: { maxTicksLimit: 4, font: tickFont, color: '#6B6F76' },
    }
  }
  ;(base.plugins as Record<string, unknown>).monitorThresholds = {
    lines: props.thresholds,
  }
  return base
})
</script>

<template>
  <div :class="props.heightClass">
    <Line
      :data="chartData"
      :options="chartOptions"
      :plugins="[thresholdPlugin, crosshairPlugin]"
    />
  </div>
</template>
