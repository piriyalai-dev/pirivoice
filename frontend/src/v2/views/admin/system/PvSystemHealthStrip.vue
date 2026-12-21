<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getMonitorHealth } from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import { fmtPct, fmtRelative, normalizeHealth } from '@/utils/monitorFormat'
import PvSparkline from './PvSparkline.vue'
import type { MonitorHealth } from '@/types/monitor'
import '@/v2/styles/monitor.css'

/**
 * 🩺 แถบสถานะเซิร์ฟเวอร์แบบย่อสำหรับผู้ดูแลบน Dashboard (admin-only)
 */
const router = useRouter()
const polling = usePolling<MonitorHealth>({
  fetcher: (signal) => getMonitorHealth(signal),
  intervalMs: 5000,
})

const systemHref = computed(() =>
  router.hasRoute('server-status') ? router.resolve({ name: 'server-status' }).href : '/app/system',
)

function openSystem() {
  if (router.hasRoute('server-status')) {
    void router.push({ name: 'server-status' })
    return
  }
  void router.push('/app/system')
}

const health = computed(() => normalizeHealth(polling.data.value))

onMounted(() => polling.start())

const statusLabel = computed(() => {
  if (
    !health.value ||
    !health.value.data_available ||
    health.value.stale ||
    polling.isStale.value
  ) {
    return 'ยังยืนยันสถานะไม่ได้'
  }
  switch (health.value.status) {
    case 'critical':
      return 'พบความผิดปกติ'
    case 'warn':
      return 'ต้องตรวจสอบ'
    case 'ok':
      return 'บริการตอบสนองครบ'
    default:
      return 'ไม่ทราบสถานะ'
  }
})

const dotTone = computed(() => {
  if (!health.value || !health.value.data_available) return ''
  if (health.value.status === 'critical') return 'critical'
  if (health.value.status === 'warn' || health.value.stale || polling.isStale.value) return 'warn'
  if (health.value.status === 'ok') return 'ok'
  return ''
})

const stripClass = computed(() => {
  if (health.value?.status === 'critical') return 'critical'
  if (health.value?.status === 'warn' || health.value?.stale || polling.isStale.value) return 'warn'
  return ''
})

const lastSeen = computed(() => fmtRelative(health.value?.updated_at ?? null))
</script>

<template>
  <a
    :href="systemHref"
    class="pv-health-strip"
    :class="stripClass"
    data-testid="system-health-strip"
    @click.prevent="openSystem"
  >
    <div v-if="polling.isLoading.value && !health" class="pv-health-strip-grid" aria-busy="true">
      <div v-for="i in 5" :key="i" class="pv-health-strip-cell">
        <span class="pv-mon-sub">กำลังตรวจสถานะ…</span>
      </div>
    </div>

    <div
      v-else-if="polling.error.value && !health"
      class="pv-health-strip-cell"
      style="min-height: 70px"
    >
      <div style="display: flex; align-items: center; gap: 8px">
        <span class="pv-health-dot" />
        <span class="pv-mon-sub">สถานะเซิร์ฟเวอร์ยังไม่พร้อม</span>
      </div>
      <span class="pv-mon-sub">เปิดดู →</span>
    </div>

    <div v-else-if="health" class="pv-health-strip-grid">
      <div class="pv-health-strip-cell">
        <div style="min-width: 0">
          <div style="display: flex; align-items: center; gap: 7px">
            <span class="pv-health-dot" :class="dotTone" />
            <b style="font-size: 13px">{{ statusLabel }}</b>
          </div>
          <div class="pv-mon-sub">
            {{ health.containers_running }}/{{ health.containers_total }} ตัว · {{ lastSeen }}
          </div>
        </div>
      </div>

      <div class="pv-health-strip-cell">
        <div>
          <div class="pv-mon-sub">CPU</div>
          <b>{{ fmtPct(health.cpu_pct) }}</b>
        </div>
        <PvSparkline :values="health.spark.cpu" :y-max="100" />
      </div>

      <div class="pv-health-strip-cell">
        <div>
          <div class="pv-mon-sub">RAM</div>
          <b>{{ fmtPct(health.mem_pct) }}</b>
        </div>
        <PvSparkline :values="health.spark.mem" :y-max="100" />
      </div>

      <div class="pv-health-strip-cell">
        <div>
          <div class="pv-mon-sub">ดิสก์สูงสุด</div>
          <b>{{ fmtPct(health.disk_pct) }}</b>
        </div>
        <PvSparkline
          :values="health.spark.disk"
          :y-max="100"
          :tone="(health.disk_pct ?? 0) >= 85 ? 'warn' : 'blue'"
        />
      </div>

      <div class="pv-health-strip-cell">
        <div>
          <div class="pv-mon-sub">Probe /health p95</div>
          <b>{{ health.api_p95_ms === null ? '—' : `${health.api_p95_ms.toFixed(1)} ms` }}</b>
        </div>
        <PvSparkline
          :values="health.spark.api"
          :tone="health.status === 'critical' ? 'bad' : health.status === 'warn' ? 'warn' : 'blue'"
        />
      </div>
    </div>
  </a>
</template>
