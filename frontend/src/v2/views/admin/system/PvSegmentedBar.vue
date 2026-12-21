<script setup lang="ts">
import { computed } from 'vue'

export interface PvSegment {
  label: string
  value: number
  tone: 'blue' | 'ink' | 'slate' | 'warn' | 'bad' | 'mint' | 'line'
}

const props = withDefaults(
  defineProps<{
    segments: PvSegment[]
    total?: number
    heightPx?: number
  }>(),
  { heightPx: 9 },
)

const sum = computed(() =>
  props.total !== undefined
    ? props.total
    : props.segments.reduce((acc, s) => acc + Math.max(s.value, 0), 0),
)

const visible = computed(() => props.segments.filter((s) => s.value > 0 && sum.value > 0))

function toneColor(tone: PvSegment['tone']): string {
  switch (tone) {
    case 'blue':
      return '#386ac5'
    case 'ink':
      return 'var(--pv-ink, #1d2130)'
    case 'slate':
      return '#9aa2b2'
    case 'warn':
      return '#a55a19'
    case 'bad':
      return 'var(--pv-red, #bc1e37)'
    case 'mint':
      return 'var(--pv-green, #10765e)'
    default:
      return 'var(--pv-line, #e3e6ed)'
  }
}

const ariaLabel = computed(() => {
  if (!visible.value.length) return 'ไม่มีสัดส่วนข้อมูล'
  return visible.value
    .map((s) => `${s.label} ${Math.round((s.value / sum.value) * 100)}%`)
    .join(' · ')
})
</script>

<template>
  <div
    class="pv-segbar"
    role="img"
    :aria-label="ariaLabel"
    :style="{
      display: 'flex',
      width: '100%',
      height: `${heightPx}px`,
      overflow: 'hidden',
      borderRadius: '999px',
      background: 'var(--pv-line, #e3e6ed)',
    }"
  >
    <span
      v-for="s in visible"
      :key="s.label"
      :style="{
        display: 'block',
        height: '100%',
        flexGrow: s.value,
        background: toneColor(s.tone),
      }"
      :title="`${s.label}: ${Math.round((s.value / sum) * 100)}%`"
    />
  </div>
</template>
