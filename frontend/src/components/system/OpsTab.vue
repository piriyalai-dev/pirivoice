<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import MonitorLineChart from './charts/MonitorLineChart.vue'
import type { MonitorDataset } from './charts/types'
import { getMonitorBackups, getMonitorProbes, getMonitorTraffic } from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import { fmtBytes, fmtNum, fmtRelative } from '@/utils/monitorFormat'
import { CHART_DANGER, CHART_INK, CHART_WARN } from '@/constants/chart'
import type { MonitorBackupReport, MonitorWindow } from '@/types/monitor'

/**
 * 🧰 แท็บงานเบื้องหลัง & ความปลอดภัย (Phase 4)
 * - Backup heartbeat 30 วัน (เขียว/เหลือง/แดง) จาก POST /api/monitor/backup-report
 * - Synthetic probes ภายนอก + SSL countdown
 * - Traffic anomalies: 401/403/404 รายชั่วโมง + Top IP 15 นาที
 */
const props = defineProps<{ window: MonitorWindow }>()

const backupsPoll = usePolling({ fetcher: () => getMonitorBackups(30), intervalMs: 15000 })
const probesPoll = usePolling({ fetcher: getMonitorProbes, intervalMs: 15000 })
const trafficPoll = usePolling({ fetcher: () => getMonitorTraffic(props.window), intervalMs: 15000 })

onMounted(() => {
  backupsPoll.start()
  probesPoll.start()
  trafficPoll.start()
})

watch(
  () => props.window,
  () => {
    void trafficPoll.refresh()
  },
)

const backups = computed(() => backupsPoll.data.value?.items ?? [])
const probes = computed(() => probesPoll.data.value?.items ?? [])
const traffic = trafficPoll.data

function dayKey(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
}

function lastDays(n: number): string[] {
  const out: string[] = []
  const now = Date.now()
  for (let i = n - 1; i >= 0; i -= 1) {
    out.push(dayKey(new Date(now - i * 86_400_000).toISOString()))
  }
  return out
}

interface JobBlocks {
  job: string
  blocks: Array<{ day: string; report: MonitorBackupReport | null }>
}

const jobBlocks = computed<JobBlocks[]>(() => {
  const byJob = new Map<string, Map<string, MonitorBackupReport>>()
  for (const r of backups.value) {
    if (!r.ts) continue
    const key = dayKey(r.ts)
    if (!byJob.has(r.job)) byJob.set(r.job, new Map())
    const dayMap = byJob.get(r.job)!
    if (!dayMap.has(key)) dayMap.set(key, r) // รายการเรียงใหม่→เก่า ⇒ เอาตัวล่าสุดของวัน
  }
  const days = lastDays(30)
  return [...byJob.entries()].map(([job, dayMap]) => ({
    job,
    blocks: days.map((day) => ({ day, report: dayMap.get(day) ?? null })),
  }))
})

function blockClass(r: MonitorBackupReport | null): string {
  if (!r) return 'bg-line'
  const ok = r.status === 'success' || r.status === 'ok'
  if (!ok) return 'bg-danger'
  if (!r.size_bytes) return 'bg-warn'
  return 'bg-ok-bright'
}

function blockTitle(day: string, r: MonitorBackupReport | null): string {
  if (!r) return `${day} · ไม่มีรายงาน`
  return `${day} · ${r.status} · ${fmtBytes(r.size_bytes)}${r.duration_s ? ` · ${Math.round(r.duration_s)} วิ` : ''}`
}

const latestBackup = computed(() => backups.value[0] ?? null)

function probeDot(ok: boolean | null): string {
  if (ok === null) return 'bg-ink-3'
  return ok ? 'bg-ok-bright' : 'bg-danger'
}

function sslTone(days: number | null): string {
  if (days === null) return 'text-ink-3'
  if (days < 7) return 'text-danger'
  if (days < 14) return 'text-warn'
  return 'text-ok-strong'
}

const trafficDatasets = computed<MonitorDataset[]>(() => {
  const t = traffic.value
  if (!t) return []
  return [
    { label: '401', data: t.hourly.map((h) => h.s401), color: CHART_WARN },
    { label: '403', data: t.hourly.map((h) => h.s403), color: CHART_DANGER, dashed: true },
    { label: '404', data: t.hourly.map((h) => h.s404), color: CHART_INK, dashed: true },
  ]
})
</script>

<template>
  <div class="space-y-4">
    <!-- Backup heartbeat -->
    <section class="rounded-2xl border border-line bg-surface p-4">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-sm font-bold text-ink-1">Backup heartbeat (30 วัน)</h2>
        <p class="text-[11px] text-ink-3">
          <span v-if="latestBackup">ล่าสุด {{ fmtRelative(latestBackup.ts) }} · {{ fmtBytes(latestBackup.size_bytes) }}</span>
          <span v-else>ยังไม่มีรายงาน — สคริปต์ backup ต้อง POST /api/monitor/backup-report ด้วย X-API-Key</span>
        </p>
      </div>
      <div v-if="jobBlocks.length" class="space-y-3">
        <div v-for="j in jobBlocks" :key="j.job">
          <p class="mb-1 font-mono text-[11px] font-semibold text-ink-2">{{ j.job }}</p>
          <div class="flex flex-wrap gap-1">
            <span
              v-for="b in j.blocks"
              :key="b.day"
              class="h-5 w-2.5 rounded-sm"
              :class="blockClass(b.report)"
              :title="blockTitle(b.day, b.report)"
            ></span>
          </div>
        </div>
        <p class="text-[11px] text-ink-3">
          <span class="mr-3 inline-flex items-center gap-1"><span class="h-2 w-2 rounded-sm bg-ok-bright"></span>สำเร็จ</span>
          <span class="mr-3 inline-flex items-center gap-1"><span class="h-2 w-2 rounded-sm bg-warn"></span>ขนาดผิดปกติ</span>
          <span class="mr-3 inline-flex items-center gap-1"><span class="h-2 w-2 rounded-sm bg-danger"></span>ล้มเหลว</span>
          <span class="inline-flex items-center gap-1"><span class="h-2 w-2 rounded-sm bg-line"></span>ไม่มีรายงาน</span>
        </p>
      </div>
    </section>

    <!-- Probes / SSL -->
    <section class="rounded-2xl border border-line bg-surface p-4">
      <h2 class="mb-2 text-sm font-bold text-ink-1">Endpoints &amp; SSL</h2>
      <div v-if="probes.length" class="divide-y divide-line/70">
        <div v-for="p in probes" :key="p.target" class="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-xs">
          <span class="inline-flex min-w-[160px] items-center gap-1.5">
            <span class="h-2 w-2 rounded-full" :class="probeDot(p.ok)"></span>
            <span class="font-mono text-ink-1">{{ p.target }}</span>
          </span>
          <span class="text-ink-2 tabular-nums">{{ p.status ?? '—' }}</span>
          <span class="text-ink-3 tabular-nums">{{ p.latency_ms === null ? '—' : `${p.latency_ms} ms` }}</span>
          <span v-if="p.ssl_days_left !== null" class="tabular-nums" :class="sslTone(p.ssl_days_left)">
            SSL เหลือ {{ p.ssl_days_left }} วัน
          </span>
          <span v-if="p.error" class="truncate text-[11px] text-danger">{{ p.error }}</span>
          <span class="ml-auto text-[11px] text-ink-3">{{ fmtRelative(p.ts) }}</span>
        </div>
      </div>
      <p v-else class="text-xs text-ink-3">
        ยังไม่มี probe — ตั้ง `MONITOR_PROBE_TARGETS="web=https://…,api=https://…"` ใน .env
      </p>
    </section>

    <!-- Traffic anomalies -->
    <section class="rounded-2xl border border-line bg-surface p-4">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-sm font-bold text-ink-1">Traffic anomalies</h2>
        <p class="text-[11px] text-ink-3">นับเฉพาะ 401 / 403 / 404 ต่อชั่วโมง</p>
      </div>
      <MonitorLineChart
        v-if="(traffic?.hourly.length ?? 0) > 0"
        :labels="traffic?.hourly.map((h) => h.ts) ?? []"
        :datasets="trafficDatasets"
        height-class="h-[200px]"
        :format-value="(v: number) => `${fmtNum(v)} ครั้ง`"
        :format-y="(v: number) => fmtNum(v)"
      />
      <p v-else class="py-6 text-center text-xs text-ink-3">ยังไม่มีข้อมูล traffic ผิดปกติ</p>
      <div class="mt-3">
        <p class="mb-1 text-[11px] font-semibold text-ink-2">Top IP 15 นาทีล่าสุด</p>
        <div v-if="(traffic?.top_ips.length ?? 0) > 0" class="flex flex-wrap gap-2">
          <span v-for="ip in traffic?.top_ips ?? []" :key="ip.ip" class="rounded-full bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink-2 tabular-nums">
            {{ ip.ip }} · {{ fmtNum(ip.count) }}
          </span>
        </div>
        <p v-else class="text-[11px] text-ink-3">ไม่มี</p>
      </div>
    </section>
  </div>
</template>
