<script setup lang="ts">
import { computed, useId } from 'vue'
import { isInvalidNumber } from '@/utils/monitorFormat'

const props = withDefaults(
  defineProps<{
    values: Array<number | null>
    tone?: 'blue' | 'ink' | 'warn' | 'bad' | 'mint'
    yMin?: number
    yMax?: number
    width?: number
    height?: number
  }>(),
  {
    tone: 'blue',
    width: 90,
    height: 31,
  },
)

const gradientId = useId()

const strokeColor = computed(() => {
  switch (props.tone) {
    case 'warn':
      return '#a55a19'
    case 'bad':
      return 'var(--pv-red, #bc1e37)'
    case 'mint':
      return 'var(--pv-green, #10765e)'
    case 'ink':
      return 'var(--pv-ink, #1d2130)'
    default:
      return '#386ac5'
  }
})

const fillColor = computed(() => {
  switch (props.tone) {
    case 'warn':
      return '#fff0da'
    case 'bad':
      return '#ffedef'
    case 'mint':
      return '#e3f5ed'
    case 'ink':
      return '#eff1f6'
    default:
      return '#e8f0ff'
  }
})

const geometry = computed(() => {
  const w = props.width
  const h = props.height
  const pad = 2
  const valid: Array<{ idx: number; val: number }> = []
  props.values.forEach((v, idx) => {
    if (!isInvalidNumber(v)) valid.push({ idx, val: v })
  })
  if (valid.length < 2) return null

  const nums = valid.map((p) => p.val)
  const minVal = props.yMin ?? Math.min(...nums)
  const rawMax = props.yMax ?? Math.max(...nums)
  const span = rawMax - minVal || 1
  const totalCount = Math.max(props.values.length - 1, 1)

  const coords = valid.map((p) => {
    const x = (p.idx / totalCount) * w
    const ratio = (p.val - minVal) / span
    const y = h - pad - Math.max(0, Math.min(1, ratio)) * (h - pad * 2)
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) }
  })

  const pointsAttr = coords.map((c) => `${c.x},${c.y}`).join(' ')
  const first = coords[0]!
  const last = coords[coords.length - 1]!
  const polygonAttr = `${first.x},${h} ${pointsAttr} ${last.x},${h}`
  return { pointsAttr, polygonAttr }
})
</script>

<template>
  <svg
    class="pv-sparkline"
    :viewBox="`0 0 ${width} ${height}`"
    preserveAspectRatio="none"
    aria-hidden="true"
    style="width: 76px; height: 31px; flex: none"
  >
    <template v-if="geometry">
      <defs>
        <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" :stop-color="fillColor" stop-opacity="0.9" />
          <stop offset="100%" :stop-color="fillColor" stop-opacity="0.1" />
        </linearGradient>
      </defs>
      <polygon :fill="`url(#${gradientId})`" :points="geometry.polygonAttr" />
      <polyline
        fill="none"
        :stroke="strokeColor"
        stroke-width="1.7"
        stroke-linejoin="round"
        stroke-linecap="round"
        :points="geometry.pointsAttr"
      />
    </template>
    <line
      v-else
      x1="2"
      :y1="height / 2"
      :x2="width - 2"
      :y2="height / 2"
      stroke="var(--pv-line, #e3e6ed)"
      stroke-dasharray="3 3"
      stroke-width="1.5"
    />
  </svg>
</template>
