<script setup lang="ts">
import { computed } from 'vue'

/**
 * 📈 sparkline เล็ก ๆ ด้วย SVG ล้วน (ไม่เพิ่ม library)
 * — ใช้ในแถบ System Health และ KPI card · ไม่มีแกน/ไม่มี tooltip (aria-hidden)
 */
const props = withDefaults(
  defineProps<{
    values: Array<number | null>
    tone?: 'ink' | 'ok' | 'warn' | 'danger'
    width?: number
    height?: number
  }>(),
  { tone: 'ink', width: 100, height: 28 },
)

const points = computed(() => {
  const raw = props.values
  if (raw.length < 2) return ''
  // carry-forward ค่า null (ช่องว่างจาก sample ที่หลุด) แล้วค่อยคำนวณช่วง
  const carried: number[] = []
  let last: number | null = null
  for (const v of raw) {
    if (v !== null && !Number.isNaN(v)) last = v
    if (last !== null) carried.push(last)
  }
  if (carried.length < 2) return ''
  const min = Math.min(...carried)
  let max = Math.max(...carried)
  if (max === min) max = min + 1
  const n = carried.length
  const coords: string[] = []
  carried.forEach((v, i) => {
    const x = (i / (n - 1)) * props.width
    const y = props.height - ((v - min) / (max - min)) * props.height
    coords.push(`${x.toFixed(1)},${y.toFixed(1)}`)
  })
  return coords.join(' ')
})

const toneClass = computed(
  () =>
    ({
      ink: 'text-ink-3',
      ok: 'text-ok-strong',
      warn: 'text-warn',
      danger: 'text-danger',
    })[props.tone],
)
</script>

<template>
  <svg
    :viewBox="`0 0 ${props.width} ${props.height}`"
    preserveAspectRatio="none"
    class="block h-6 w-14"
    :class="toneClass"
    aria-hidden="true"
  >
    <polyline
      v-if="points"
      :points="points"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linejoin="round"
      stroke-linecap="round"
      vector-effect="non-scaling-stroke"
    />
  </svg>
</template>
