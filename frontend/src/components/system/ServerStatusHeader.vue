<script setup lang="ts">
import AppChip from '@/components/ui/AppChip.vue'
import IconButton from '@/components/ui/IconButton.vue'
import type { MonitorWindow } from '@/types/monitor'

/**
 * 🧭 แถบควบคุม sticky ของหน้า /app/system
 * — ล็อกบริบทเวลาให้ทั้งหน้า: ช่วงเวลาเดียวกัน + สถานะ Live เดียว
 */
const props = defineProps<{
  hostname: string
  uptime: string
  window: MonitorWindow
  paused: boolean
  fetching: boolean
}>()

const emit = defineEmits<{
  'update:window': [value: MonitorWindow]
  'toggle-live': []
  refresh: []
}>()

const WINDOWS: Array<{ key: MonitorWindow; label: string }> = [
  { key: '15m', label: '15 น.' },
  { key: '1h', label: '1 ชม.' },
  { key: '24h', label: '24 ชม.' },
  { key: '7d', label: '7 วัน' },
  { key: '30d', label: '30 วัน' },
]
</script>

<template>
  <div class="sticky top-0 z-20 -mx-4 border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-surface/80 md:-mx-5 md:px-5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2">
        <i class="bi bi-hdd-network shrink-0 text-ink-2"></i>
        <span class="truncate font-mono text-sm font-semibold text-ink-1">{{ props.hostname || 'เซิร์ฟเวอร์' }}</span>
        <span class="hidden truncate text-xs text-ink-3 sm:inline">· uptime {{ props.uptime }}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors"
          :class="props.paused ? 'border-line bg-canvas text-ink-2' : 'border-ok-line bg-ok-soft text-ok-strong'"
          :aria-pressed="!props.paused"
          @click="emit('toggle-live')"
        >
          <span class="h-1.5 w-1.5 rounded-full" :class="props.paused ? 'bg-ink-3' : 'bg-ok-bright animate-pulse'"></span>
          {{ props.paused ? 'หยุดชั่วคราว' : 'สด · 5 วิ' }}
        </button>
        <div class="flex items-center gap-1 overflow-x-auto">
          <AppChip
            v-for="w in WINDOWS"
            :key="w.key"
            :label="w.label"
            :active="props.window === w.key"
            @click="emit('update:window', w.key)"
          />
        </div>
        <IconButton
          icon="bi-arrow-clockwise"
          label="รีเฟรชข้อมูล"
          :class="{ 'animate-spin': props.fetching }"
          @click="emit('refresh')"
        />
      </div>
    </div>
  </div>
</template>
