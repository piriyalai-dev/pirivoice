<script setup lang="ts">
import { computed, ref } from 'vue'
import { fmtTimeShortBkk, fmtTimestampBkk, isInvalidNumber } from '@/utils/monitorFormat'

export interface PvChartSeries {
  label: string
  values: Array<number | null>
  color?: string
  dashed?: boolean
  dashArray?: string
  fill?: boolean
}

const SERIES_COLORS = ['#386ac5', '#10765e', '#a55a19', '#7850b1', '#bc1e37', '#4e5d78']
const SERIES_DASHES = ['none', '7 4', '2 4', '10 3', '5 2', '3 3']

const props = withDefaults(
  defineProps<{
    timestamps: string[]
    series: PvChartSeries[]
    unit?: string
    yMin?: number
    yMax?: number
    resolutionSeconds?: number | null
    formatValue?: (val: number) => string
    emptyText?: string
  }>(),
  {
    unit: '',
    yMin: 0,
    resolutionSeconds: null,
    emptyText: 'ไม่มีข้อมูลกราฟในช่วงเวลานี้',
  },
)

const emit = defineEmits<{
  hoverStart: []
  hoverEnd: []
}>()

const VIEW_W = 640
const VIEW_H = 192
const PAD_L = 44
const PAD_R = 14
const PAD_T = 12
const PAD_B = 26
const PLOT_W = VIEW_W - PAD_L - PAD_R
const PLOT_H = VIEW_H - PAD_T - PAD_B

const parsedTimes = computed(() =>
  props.timestamps.map((ts) => {
    const ms = Date.parse(ts)
    return Number.isNaN(ms) ? null : ms
  }),
)

const validIndices = computed(() => {
  const out: number[] = []
  parsedTimes.value.forEach((ms, i) => {
    if (ms !== null) out.push(i)
  })
  return out
})

const hasAnyValue = computed(() => {
  if (validIndices.value.length === 0) return false
  return props.series.some((s) => s.values.some((v) => !isInvalidNumber(v)))
})

const timeBounds = computed(() => {
  const idx = validIndices.value
  if (!idx.length) return { minT: 0, maxT: 1 }
  const first = parsedTimes.value[idx[0]!]!
  const last = parsedTimes.value[idx[idx.length - 1]!]!
  return { minT: first, maxT: last > first ? last : first + 1 }
})

const yBounds = computed(() => {
  const min = props.yMin
  if (props.yMax !== undefined) return { min, max: Math.max(props.yMax, min + 1) }
  let maxVal = 0
  for (const s of props.series) {
    for (const v of s.values) {
      if (!isInvalidNumber(v) && v > maxVal) maxVal = v
    }
  }
  const ceilMax = maxVal <= 5 ? Math.max(5, Math.ceil(maxVal)) : Math.ceil(maxVal / 5) * 5
  return { min, max: Math.max(ceilMax, min + 1) }
})

/** คำนวณ gap threshold ตาม resolution ของช่วงเวลา เพื่อไม่ตัดเส้นเทียมบน 24h/7d/30d */
const gapMs = computed(() => {
  const res = props.resolutionSeconds
  if (res && res > 0) return Math.max(45_000, res * 2.5 * 1000)
  const times = validIndices.value.map((i) => parsedTimes.value[i]!)
  if (times.length >= 2) {
    const diffs: number[] = []
    for (let i = 1; i < times.length; i += 1) {
      const d = times[i]! - times[i - 1]!
      if (d > 0) diffs.push(d)
    }
    if (diffs.length > 0) {
      diffs.sort((a, b) => a - b)
      const median = diffs[Math.floor(diffs.length / 2)]!
      return Math.max(45_000, median * 2.5)
    }
  }
  return 45_000
})

function xAt(index: number): number {
  const ms = parsedTimes.value[index]
  if (ms === null || ms === undefined) return PAD_L
  const { minT, maxT } = timeBounds.value
  return PAD_L + ((ms - minT) / (maxT - minT)) * PLOT_W
}

function yAt(value: number): number {
  const { min, max } = yBounds.value
  const clamped = Math.max(min, Math.min(max, value))
  return PAD_T + PLOT_H - ((clamped - min) / (max - min)) * PLOT_H
}

function fmtTickVal(v: number): string {
  if (props.formatValue) return props.formatValue(v)
  return Math.abs(v) >= 100 ? Math.round(v).toString() : v.toFixed(v % 1 === 0 ? 0 : 1)
}

const yTicks = computed(() => {
  const { min, max } = yBounds.value
  return [0, 0.25, 0.5, 0.75, 1].map((r) => {
    const v = min + (max - min) * r
    return { v, y: yAt(v), label: fmtTickVal(v) }
  })
})

const xTicks = computed(() => {
  const idxs = validIndices.value
  if (idxs.length === 0) return []
  if (idxs.length === 1) {
    const idx = idxs[0]!
    return [
      { idx, x: xAt(idx), label: fmtTimeShortBkk(props.timestamps[idx]), anchor: 'start' as const },
    ]
  }
  const count = Math.min(5, idxs.length)
  const out: Array<{ idx: number; x: number; label: string; anchor: 'start' | 'middle' | 'end' }> =
    []
  for (let i = 0; i < count; i += 1) {
    const pos = Math.round((i * (idxs.length - 1)) / (count - 1))
    const idx = idxs[pos]!
    out.push({
      idx,
      x: xAt(idx),
      label: fmtTimeShortBkk(props.timestamps[idx]),
      anchor: i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle',
    })
  }
  return out
})

const renderedSeries = computed(() =>
  props.series.map((s, sIdx) => {
    const color = s.color ?? SERIES_COLORS[sIdx % SERIES_COLORS.length]!
    const dashArray =
      s.dashArray ??
      (s.dashed ? SERIES_DASHES[(sIdx % 3) + 1] : SERIES_DASHES[sIdx % SERIES_DASHES.length])

    let path = ''
    let prevValidIdx: number | null = null
    let lastPoint: { x: number; y: number } | null = null
    let hasBreak = false

    for (const idx of validIndices.value) {
      const val = s.values[idx]
      if (isInvalidNumber(val)) {
        if (prevValidIdx !== null) hasBreak = true
        prevValidIdx = null
        continue
      }
      const x = Number(xAt(idx).toFixed(1))
      const y = Number(yAt(val).toFixed(1))
      const prevMs = prevValidIdx !== null ? parsedTimes.value[prevValidIdx]! : null
      const curMs = parsedTimes.value[idx]!
      const isGap = prevMs === null || curMs - prevMs > gapMs.value
      if (prevValidIdx !== null && isGap) hasBreak = true
      path += `${isGap ? 'M' : 'L'}${x} ${y} `
      prevValidIdx = idx
      lastPoint = { x, y }
    }

    const canFill =
      (s.fill ?? props.series.length === 1) &&
      path.length > 0 &&
      !hasBreak &&
      lastPoint !== null &&
      validIndices.value.length >= 2
    const firstX = validIndices.value.length
      ? Number(xAt(validIndices.value[0]!).toFixed(1))
      : PAD_L
    const areaPath =
      canFill && lastPoint ? `${path}L${lastPoint.x} ${PAD_T + PLOT_H} H${firstX} Z` : ''

    return { label: s.label, color, dashArray, path: path.trim(), areaPath, lastPoint }
  }),
)

const activeIndex = ref<number | null>(null)
const svgRef = ref<SVGSVGElement | null>(null)

function pickNearestIndex(clientX: number): number | null {
  const el = svgRef.value
  const idxs = validIndices.value
  if (!el || idxs.length === 0) return null
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0) return idxs[idxs.length - 1] ?? null
  const svgX = ((clientX - rect.left) / rect.width) * VIEW_W
  let best = idxs[0]!
  let bestDist = Infinity
  for (const idx of idxs) {
    const dist = Math.abs(xAt(idx) - svgX)
    if (dist < bestDist) {
      bestDist = dist
      best = idx
    }
  }
  return best
}

function onPointerMove(e: PointerEvent) {
  emit('hoverStart')
  activeIndex.value = pickNearestIndex(e.clientX)
}

function onPointerLeave() {
  activeIndex.value = null
  emit('hoverEnd')
}

function onKeyDown(e: KeyboardEvent) {
  const idxs = validIndices.value
  if (!idxs.length) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(e.key)) return
  e.preventDefault()
  if (e.key === 'Escape') {
    activeIndex.value = null
    return
  }
  if (e.key === 'Home') {
    activeIndex.value = idxs[0]!
    return
  }
  if (e.key === 'End') {
    activeIndex.value = idxs[idxs.length - 1]!
    return
  }
  const currentPos = activeIndex.value === null ? idxs.length - 1 : idxs.indexOf(activeIndex.value)
  const basePos = currentPos < 0 ? idxs.length - 1 : currentPos
  const nextPos = Math.max(0, Math.min(idxs.length - 1, basePos + (e.key === 'ArrowLeft' ? -1 : 1)))
  activeIndex.value = idxs[nextPos]!
}

const activeTooltip = computed(() => {
  const idx = activeIndex.value
  if (idx === null) return null
  const ts = props.timestamps[idx]
  if (!ts) return null
  const x = xAt(idx)
  const leftPct = Math.max(4, Math.min(72, (x / VIEW_W) * 100))
  const rows = props.series.map((s, sIdx) => {
    const raw = s.values[idx]
    const formatted = isInvalidNumber(raw)
      ? '—'
      : props.formatValue
        ? props.formatValue(raw)
        : `${raw.toFixed(2)}${props.unit ? ` ${props.unit}` : ''}`
    return {
      label: s.label,
      color: s.color ?? SERIES_COLORS[sIdx % SERIES_COLORS.length]!,
      formatted,
    }
  })
  return {
    x,
    leftPct,
    timeLabel: fmtTimestampBkk(ts, true),
    rows,
  }
})
</script>

<template>
  <div v-if="hasAnyValue" class="pv-mon-chart-wrap">
    <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 12px">
      <span
        v-for="item in renderedSeries"
        :key="item.label"
        style="display: inline-flex; align-items: center; gap: 6px"
      >
        <i
          :style="{
            display: 'inline-block',
            width: '10px',
            height: '3px',
            borderRadius: '2px',
            background: item.color,
          }"
        />
        <span>{{ item.label }}</span>
      </span>
      <span class="pv-mon-sub" style="margin-left: auto">
        {{ timestamps.length }} จุด<template v-if="unit"> · {{ unit }}</template>
      </span>
    </div>

    <div style="position: relative">
      <svg
        ref="svgRef"
        class="pv-mon-chart-svg"
        :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
        tabindex="0"
        role="img"
        :aria-label="`${series.map((s) => s.label).join(', ')} ใช้ลูกศรซ้ายขวาเพื่อดูค่าแต่ละจุดเวลา`"
        @pointermove="onPointerMove"
        @pointerdown="onPointerMove"
        @pointerleave="onPointerLeave"
        @blur="onPointerLeave"
        @keydown="onKeyDown"
      >
        <g font-size="11" fill="#666e7c">
          <template v-for="t in yTicks" :key="t.v">
            <line
              :x1="PAD_L"
              :y1="t.y"
              :x2="VIEW_W - PAD_R"
              :y2="t.y"
              stroke="#e6e7ed"
              stroke-dasharray="4 3"
            />
            <text :x="PAD_L - 6" :y="t.y + 4" text-anchor="end">{{ t.label }}</text>
          </template>

          <text
            v-for="xt in xTicks"
            :key="xt.idx"
            :x="xt.x"
            :y="VIEW_H - 6"
            :text-anchor="xt.anchor"
          >
            {{ xt.label }}
          </text>
        </g>

        <template v-for="item in renderedSeries" :key="item.label">
          <path v-if="item.areaPath" :d="item.areaPath" fill="#386ac5" fill-opacity="0.12" />
          <path
            v-if="item.path"
            :d="item.path"
            fill="none"
            :stroke="item.color"
            stroke-width="2.1"
            stroke-linejoin="round"
            :stroke-dasharray="item.dashArray === 'none' ? undefined : item.dashArray"
          />
          <circle
            v-if="item.lastPoint"
            :cx="item.lastPoint.x"
            :cy="item.lastPoint.y"
            r="3"
            :fill="item.color"
          />
        </template>

        <line
          v-if="activeTooltip"
          :x1="activeTooltip.x"
          :y1="PAD_T"
          :x2="activeTooltip.x"
          :y2="PAD_T + PLOT_H"
          stroke="#666e7c"
          stroke-dasharray="3 2"
          stroke-width="1"
        />
      </svg>

      <div
        v-if="activeTooltip"
        class="pv-mon-tip"
        role="status"
        :style="{ left: `${activeTooltip.leftPct}%` }"
      >
        <div style="font-weight: 700; margin-bottom: 2px">{{ activeTooltip.timeLabel }}</div>
        <div v-for="r in activeTooltip.rows" :key="r.label">
          {{ r.label }} · <b>{{ r.formatted }}</b>
        </div>
      </div>
    </div>
  </div>
  <p v-else class="pv-mon-sub" style="padding: 20px 0; text-align: center">{{ emptyText }}</p>
</template>
