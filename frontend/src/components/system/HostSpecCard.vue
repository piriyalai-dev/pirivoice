<script setup lang="ts">
import { computed } from 'vue'
import { fmtDuration, fmtNum } from '@/utils/monitorFormat'
import type { MonitorHost } from '@/types/monitor'

/**
 * 🗄️ ข้อมูลจำเพาะของเครื่อง (OS/kernel/CPU/uptime/NTP/FD/reboot)
 * — ค่าที่ "ไม่ทราบ" ต้องเขียนว่าไม่ทราบ ห้ามเดาว่าปกติ
 */
const props = defineProps<{
  host: MonitorHost | null
  info: Record<string, unknown>
}>()

function pick(key: string): string {
  const value = props.info[key]
  if (typeof value === 'string' && value.trim() !== '') return value
  if (typeof value === 'number') return String(value)
  return '—'
}

interface SpecRow {
  label: string
  value: string
  mono?: boolean
  tone?: 'ok' | 'warn' | 'muted'
}

const rows = computed<SpecRow[]>(() => {
  const h = props.host
  const ntp =
    h?.ntp_synced === null || h?.ntp_synced === undefined
      ? { value: 'ไม่ทราบ', tone: 'muted' as const }
      : h.ntp_synced
        ? { value: 'ตรงเวลา', tone: 'ok' as const }
        : { value: 'ไม่ตรง', tone: 'warn' as const }
  return [
    { label: 'ระบบปฏิบัติการ', value: pick('os_name') },
    { label: 'Kernel', value: pick('kernel'), mono: true },
    { label: 'CPU', value: `${pick('cpu_model')} · ${pick('cpu_cores')} คอร์` },
    { label: 'Docker', value: pick('docker_version'), mono: true },
    { label: 'อัปไทม์', value: fmtDuration(h?.uptime_seconds) },
    { label: 'NTP', value: ntp.value, tone: ntp.tone },
    {
      label: 'Open FDs',
      value:
        h?.fd_open === null || h?.fd_open === undefined
          ? '—'
          : `${fmtNum(h.fd_open)} / ${fmtNum(h.fd_max)}`,
      mono: true,
    },
    {
      label: 'Reboot ที่ต้องทำ',
      value: h?.reboot_required ? 'ต้องรีบูต' : 'ไม่ต้อง',
      tone: h?.reboot_required ? 'warn' : 'muted',
    },
  ]
})
</script>

<template>
  <dl class="divide-y divide-line/70">
    <div v-for="row in rows" :key="row.label" class="flex items-baseline justify-between gap-3 py-2">
      <dt class="shrink-0 text-xs text-ink-3">{{ row.label }}</dt>
      <dd
        class="min-w-0 truncate text-right text-xs font-medium"
        :class="[
          row.mono ? 'font-mono' : '',
          row.tone === 'warn' ? 'text-warn' : row.tone === 'ok' ? 'text-ok-strong' : 'text-ink-1',
        ]"
        :title="row.value"
      >
        {{ row.value }}
      </dd>
    </div>
  </dl>
</template>
