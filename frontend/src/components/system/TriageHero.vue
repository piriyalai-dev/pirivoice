<script setup lang="ts">
import { computed } from 'vue'
import { fmtRelative } from '@/utils/monitorFormat'
import type { MonitorStatus } from '@/types/monitor'

/**
 * 🩺 Triage Hero — ตอบคำถามแรกของ admin: "ตอนนี้พังไหม และพังเพราะอะไร?"
 *
 * 🔴 ใช้เส้นเน้นแนวตั้งด้านซ้าย (accent bar) แทนการทาสีแดงเต็มกล่อง —
 *    ตัวอักษรไทยยาว ๆ บนพื้นแดงอ่านยากและดูเหมือนระบบพังทั้งหน้า
 */
const props = defineProps<{
  status: MonitorStatus
  issues: string[]
  updatedAt: string | null
  running: number
  total: number
}>()

const emit = defineEmits<{ inspect: [] }>()

const isIncident = computed(() => props.status === 'warn' || props.status === 'critical')

const accentClass = computed(() =>
  props.status === 'critical'
    ? 'border-l-danger bg-danger-soft/60'
    : props.status === 'warn'
      ? 'border-l-warn bg-warn-soft/60'
      : 'border-l-ok-bright bg-surface',
)

const title = computed(() => {
  if (props.status === 'critical') return 'พบความผิดปกติของระบบ'
  if (props.status === 'warn') return 'มีสิ่งที่ควรตรวจสอบ'
  if (props.status === 'ok') return 'ระบบทำงานปกติทุกส่วน'
  return 'ยังไม่ทราบสถานะ — collector ยังไม่ส่งข้อมูล'
})

const subtitle = computed(() => {
  if (props.status === 'unknown') return 'รอการเชื่อมต่อจาก service monitor ภายในเครื่อง'
  return `${props.running}/${props.total} containers ทำงานอยู่ · อัปเดต ${fmtRelative(props.updatedAt)}`
})
</script>

<template>
  <div class="rounded-2xl border border-line border-l-4 px-4 py-3.5" :class="accentClass">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <p class="text-sm font-bold text-ink-1">{{ title }}</p>
        <p class="mt-0.5 text-xs text-ink-2 tabular-nums">{{ subtitle }}</p>
      </div>
      <button
        v-if="isIncident"
        type="button"
        class="shrink-0 rounded-full border border-brand/30 bg-surface px-3.5 py-1.5 text-xs font-semibold text-brand transition-colors hover:bg-brand-tint"
        @click="emit('inspect')"
      >
        ตรวจสอบต่อ →
      </button>
    </div>
    <ul v-if="isIncident && issues.length > 0" class="mt-2 space-y-1">
      <li v-for="issue in issues" :key="issue" class="flex items-start gap-2 text-xs text-ink-1">
        <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" :class="status === 'critical' ? 'bg-danger' : 'bg-warn'"></span>
        {{ issue }}
      </li>
    </ul>
  </div>
</template>
