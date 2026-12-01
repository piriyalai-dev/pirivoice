<script setup lang="ts">
/**
 * 🔢 การ์ด KPI ของหน้า monitoring
 * — ตัวเลขหลัก `tabular-nums` (ไม่สั่นเวลาอัปเดต) + หน่วยจางลง + ช่อง sparkline ด้านขวา
 */
withDefaults(
  defineProps<{
    label: string
    value: string
    unit?: string
    sub?: string
    badge?: string
    badgeTone?: 'neutral' | 'ok' | 'warn' | 'danger'
  }>(),
  { unit: '', sub: '', badge: '', badgeTone: 'neutral' },
)
</script>

<template>
  <div class="rounded-2xl border border-line bg-surface p-4">
    <div class="mb-1 flex items-center justify-between gap-2">
      <span class="truncate text-xs text-ink-3">{{ label }}</span>
      <span
        v-if="badge"
        class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
        :class="{
          'bg-warn-soft text-warn': badgeTone === 'warn',
          'bg-danger-soft text-danger': badgeTone === 'danger',
          'bg-ok-tint text-ok-strong': badgeTone === 'ok',
          'bg-canvas text-ink-2': badgeTone === 'neutral',
        }"
      >
        {{ badge }}
      </span>
    </div>
    <div class="flex items-end justify-between gap-2">
      <p class="font-display text-2xl font-bold text-ink-1 tabular-nums">
        {{ value }}<span v-if="unit" class="ml-0.5 text-[13px] font-medium text-ink-3">{{ unit }}</span>
      </p>
      <slot />
    </div>
    <p class="mt-1 truncate text-[11px] text-ink-3 tabular-nums">{{ sub }}</p>
    <slot name="footer" />
  </div>
</template>
