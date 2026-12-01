<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import MonitorSparkline from './MonitorSparkline.vue'
import { getMonitorHealth } from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import { fmtPct, fmtRelative } from '@/utils/monitorFormat'
import type { MonitorHealth } from '@/types/monitor'

/**
 * 🩺 แถบ System Health บน dashboard — admin-only (พ่อเป็นคน `v-if="authStore.isAdmin"`)
 *
 * 🔴 นี่คือ **ข้อมูลฉากหลัง** ไม่ใช่พระเอกของหน้า: ต้องเตี้ย (~76px) นิ่ง อ่านจบใน 3 วิ
 *    และเปลี่ยนพื้นเป็นโทนอุ่น/แดงเฉพาะตอนมีปัญหา — ห้ามแย่งพื้นที่แถบ KPI เรื่องร้องเรียน
 */
const polling = usePolling<MonitorHealth>({ fetcher: getMonitorHealth, intervalMs: 5000 })
const health = polling.data

onMounted(polling.start)

const statusText = computed(() => {
  const s = health.value?.status ?? 'unknown'
  return { ok: 'เซิร์ฟเวอร์ปกติ', warn: 'ต้องตรวจสอบ', critical: 'พบความผิดปกติ', unknown: 'ไม่ทราบสถานะ' }[s]
})

const dotClass = computed(() => {
  const s = health.value?.status ?? 'unknown'
  return {
    ok: 'bg-ok-bright',
    warn: 'bg-warn',
    critical: 'bg-danger',
    unknown: 'bg-ink-3',
  }[s]
})

const escalated = computed(
  () => health.value?.status === 'critical' || health.value?.status === 'warn',
)

const stripClass = computed(() => {
  if (health.value?.status === 'critical') return 'bg-danger-soft border-danger/30'
  if (health.value?.status === 'warn') return 'bg-warn-soft border-warn/30'
  return 'bg-surface border-line hover:border-ink-3/40'
})

const lastSeen = computed(() => fmtRelative(health.value?.updated_at ?? null))
</script>

<template>
  <RouterLink
    :to="{ name: 'server-status' }"
    class="block overflow-hidden rounded-2xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    :class="stripClass"
  >
    <!-- skeleton: ความสูงเท่าของจริง (กัน layout shift) -->
    <div v-if="polling.isLoading.value && !health" class="grid grid-cols-2 gap-px bg-line md:grid-cols-5">
      <div v-for="i in 5" :key="i" class="flex h-[74px] flex-col justify-center gap-2 bg-surface px-4">
        <div class="h-2.5 w-16 animate-pulse rounded bg-line"></div>
        <div class="h-4 w-20 animate-pulse rounded bg-line"></div>
      </div>
    </div>

    <!-- error ครั้งแรก — แถวเงียบ ๆ ไม่ทำให้ dashboard พัง -->
    <div v-else-if="polling.error.value && !health" class="flex h-[74px] items-center justify-between gap-3 px-4">
      <div class="flex items-center gap-2 text-sm text-ink-3">
        <span class="h-2 w-2 rounded-full bg-ink-3"></span>
        สถานะเซิร์ฟเวอร์ยังไม่พร้อม
      </div>
      <span class="text-xs text-ink-3">เปิดดู →</span>
    </div>

    <template v-else-if="health">
      <div class="grid grid-cols-2 gap-px bg-line/70 md:grid-cols-5">
        <div class="flex flex-col justify-center gap-1 px-4 py-3">
          <div class="flex items-center gap-2">
            <span class="h-2 w-2 shrink-0 rounded-full" :class="dotClass"></span>
            <span class="truncate text-xs font-semibold text-ink-1">{{ statusText }}</span>
          </div>
          <p class="truncate text-[11px] text-ink-3 tabular-nums">
            {{ health.containers_running }}/{{ health.containers_total }} containers ·
            {{ lastSeen }}
          </p>
        </div>
        <div class="flex items-center justify-between gap-2 px-4 py-3">
          <div>
            <p class="text-[11px] text-ink-3">CPU</p>
            <p class="text-sm font-semibold text-ink-1 tabular-nums">{{ fmtPct(health.cpu_pct) }}</p>
          </div>
          <MonitorSparkline :values="health.spark.cpu" />
        </div>
        <div class="flex items-center justify-between gap-2 px-4 py-3">
          <div>
            <p class="text-[11px] text-ink-3">RAM</p>
            <p class="text-sm font-semibold text-ink-1 tabular-nums">{{ fmtPct(health.mem_pct) }}</p>
          </div>
          <MonitorSparkline :values="health.spark.mem" />
        </div>
        <div class="flex items-center justify-between gap-2 px-4 py-3">
          <div>
            <p class="text-[11px] text-ink-3">ดิสก์</p>
            <p class="text-sm font-semibold tabular-nums"
              :class="(health.disk_pct ?? 0) >= 80 ? 'text-warn' : 'text-ink-1'">
              {{ fmtPct(health.disk_pct) }}
            </p>
          </div>
          <Sparkline
            :values="health.spark.disk"
            :tone="(health.disk_pct ?? 0) >= 80 ? 'warn' : 'ink'"
          />
        </div>
        <div class="flex items-center justify-between gap-2 px-4 py-3">
          <div>
            <p class="text-[11px] text-ink-3">API p95</p>
            <p class="text-sm font-semibold text-ink-1 tabular-nums">
              {{ health.api_p95_ms === null ? '—' : `${health.api_p95_ms} ms` }}
            </p>
          </div>
          <MonitorSparkline :values="health.spark.api" :tone="escalated ? 'warn' : 'ink'" />
        </div>
      </div>
      <div v-if="health.issues.length > 0" class="border-t px-4 py-2 text-xs text-ink-1" :class="health.status === 'critical' ? 'border-danger/20' : 'border-warn/20'">
        {{ health.issues[0] }} <span class="ml-1 text-ink-3">· ดูรายละเอียด →</span>
      </div>
      <div v-else-if="polling.isStale.value" class="border-t border-warn/20 px-4 py-2 text-xs text-warn">
        ขาดการเชื่อมต่อกับ collector — ข้อมูลอาจไม่เป็นปัจจุบัน (ล่าสุด {{ lastSeen }})
      </div>
    </template>
  </RouterLink>
</template>
