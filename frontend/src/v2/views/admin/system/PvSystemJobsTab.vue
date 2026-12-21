<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  fmtBytes,
  fmtDecimal,
  fmtNum,
  fmtRelative,
  fmtTimestampBkk,
  maskRemoteDestination,
  redactSensitiveText,
  resolveActionTab,
} from '@/utils/monitorFormat'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import type {
  MonitorBackupReport,
  MonitorBackups,
  MonitorDiagnostic,
  MonitorDiagnostics,
  MonitorProbes,
  MonitorTabKey,
} from '@/types/monitor'

const props = withDefaults(
  defineProps<{
    backups: MonitorBackups | null
    probes: MonitorProbes | null
    diagnostics: MonitorDiagnostics | null
    loading?: boolean
    error?: string
    isStale?: boolean
    liveLogsEnabled?: boolean
  }>(),
  { loading: false, error: '', isStale: false },
)

const emit = defineEmits<{
  navigate: [next: { tab?: MonitorTabKey; filter?: string }]
  retry: []
  openBackupLogs: [time: string | null]
}>()

const expandedDiagId = ref<string | null>(null)

function dayKeyBkk(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
}

function buildRecentDays(n = 30): string[] {
  const out: string[] = []
  const now = Date.now()
  for (let i = n - 1; i >= 0; i -= 1) {
    out.push(dayKeyBkk(new Date(now - i * 86_400_000).toISOString()))
  }
  return out
}

function isBackupSuccess(status: string): boolean {
  const s = status.toLowerCase()
  return s === 'ok' || s === 'success'
}

interface BackupJobSummary {
  key: string
  job: string
  envLabel: string
  scheduleHint: string
  lastAttempt: MonitorBackupReport | null
  lastSuccess: MonitorBackupReport | null
  items: MonitorBackupReport[]
  heartbeat: Array<{ day: string; report: MonitorBackupReport | null }>
}

const jobSummaries = computed<BackupJobSummary[]>(() => {
  const items = props.backups?.items ?? []
  const byJob = new Map<string, MonitorBackupReport[]>()
  for (const item of items) {
    const envRaw =
      typeof item.detail?.environment === 'string'
        ? item.detail.environment
        : typeof item.detail?.env === 'string'
          ? item.detail.env
          : ''
    const key = envRaw ? `${item.job}::${envRaw}` : item.job
    const list = byJob.get(key)
    if (list) list.push(item)
    else byJob.set(key, [item])
  }

  const days = buildRecentDays(30)
  return Array.from(byJob.entries()).map(([key, rawList]) => {
    const sorted = [...rawList].sort((a, b) => {
      const ta = a.ts ? new Date(a.ts).getTime() : 0
      const tb = b.ts ? new Date(b.ts).getTime() : 0
      return tb - ta
    })
    const first = sorted[0] ?? null
    const lastSuccess = sorted.find((r) => isBackupSuccess(r.status)) ?? null
    const envRaw =
      typeof first?.detail?.environment === 'string'
        ? first.detail.environment
        : typeof first?.detail?.env === 'string'
          ? first.detail.env
          : ''
    const cron =
      typeof first?.detail?.cron === 'string'
        ? first.detail.cron
        : typeof first?.detail?.schedule === 'string'
          ? first.detail.schedule
          : ''

    const dayMap = new Map<string, MonitorBackupReport>()
    for (const r of sorted) {
      if (!r.ts) continue
      const k = dayKeyBkk(r.ts)
      if (!dayMap.has(k)) dayMap.set(k, r)
    }

    return {
      key,
      job: first?.job ?? key,
      envLabel: envRaw,
      scheduleHint: cron
        ? `ตารางที่รายงาน: ${cron}`
        : 'ไม่มีข้อมูล cron ในรายงาน — ตรวจตารางจากระบบจริงก่อนปรับเกณฑ์',
      lastAttempt: first,
      lastSuccess,
      items: sorted,
      heartbeat: days.map((day) => ({ day, report: dayMap.get(day) ?? null })),
    }
  })
})

const hasBackupStaleDiag = computed(() =>
  (props.diagnostics?.items ?? []).some((d) => d.code.toLowerCase().includes('backup')),
)

function hbClass(r: MonitorBackupReport | null): string {
  if (!r) return ''
  if (!isBackupSuccess(r.status)) return 'bad'
  if (!r.size_bytes) return 'warn'
  return 'ok'
}

function hbTitle(day: string, r: MonitorBackupReport | null): string {
  if (!r) return `${day} · ไม่มีรายงาน`
  return `${day} · ${r.status} · ${fmtBytes(r.size_bytes)}`
}

function detailMediaBytes(r: MonitorBackupReport): number | null {
  const v = r.detail?.media_bytes
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function detailExitCode(r: MonitorBackupReport): number | null {
  const v = r.detail?.exit_code ?? r.detail?.exit
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function diagPillClass(sev: MonitorDiagnostic['severity']): string {
  if (sev === 'critical') return 'bad'
  if (sev === 'warn') return 'warn'
  return 'blue'
}

function handleDiagAction(d: MonitorDiagnostic, idx: number): void {
  const target = resolveActionTab(d.action_tab)
  if (target && target !== 'jobs') {
    emit('navigate', { tab: target })
    return
  }
  const key = `${d.code}-${idx}`
  expandedDiagId.value = expandedDiagId.value === key ? null : key
}

const probeItems = computed(() => props.probes?.items ?? [])
const diagItems = computed(() => props.diagnostics?.items ?? [])
</script>

<template>
  <div class="pv-mon" :class="{ 'pv-mon-stale': isStale }" data-testid="jobs-tab">
    <PvEmpty
      v-if="error && !backups && !probes && !diagnostics"
      mode="error"
      :message="error"
      @retry="emit('retry')"
    />

    <PvEmpty
      v-else-if="loading && !backups && !probes && !diagnostics"
      mode="loading"
      message="กำลังโหลดข้อมูลงานระบบและจุดตรวจบริการ…"
    />

    <template v-else>
      <div class="pv-mon-banner info">
        <strong>โหมดอ่านอย่างเดียว</strong>
        <span>
          หน้างานระบบแสดงหลักฐานล่าสุดจาก API เท่านั้น — ห้ามแก้ cron หรือ threshold จากหน้านี้
        </span>
      </div>

      <div v-if="hasBackupStaleDiag" class="pv-mon-banner warn">
        <strong>ตรวจพบการแจ้งเตือนรอบสำรองข้อมูล</strong>
        <span>
          หากประวัติรอบก่อนหน้าห่างกันหลายวัน ให้เทียบตาราง cron และระยะผ่อนผันจากสคริปต์ระบบจริง
          โดยไม่ด่วนสรุปรอบอัตโนมัติจากประวัติอย่างเดียว
        </span>
      </div>

      <!-- ประวัติ Backup แยกตาม Job -->
      <section class="pv-mon-card">
        <div class="pv-mon-card-head">
          <h2>งานสำรองข้อมูล (30 วันล่าสุด · {{ fmtNum(jobSummaries.length) }} งาน)</h2>
          <span class="pv-mon-sub">แสดงครั้งล่าสุดและครั้งที่สำเร็จล่าสุดแยกตามงาน</span>
        </div>

        <div v-if="jobSummaries.length" class="pv-mon" style="margin-top: 10px">
          <article
            v-for="js in jobSummaries"
            :key="js.key"
            class="pv-mon-stack-group"
            style="padding: 14px"
            :data-testid="`backup-job-${js.job}`"
          >
            <div class="pv-mon-card-head">
              <div>
                <strong>{{ js.job }}</strong>
                <span v-if="js.envLabel" class="pv-mon-pill blue" style="margin-left: 6px">
                  {{ js.envLabel }}
                </span>
                <div class="pv-mon-sub">{{ js.scheduleHint }}</div>
              </div>
              <div class="pv-mon-badges">
                <span
                  class="pv-mon-pill"
                  :class="js.lastAttempt && isBackupSuccess(js.lastAttempt.status) ? 'ok' : 'bad'"
                >
                  ล่าสุด: {{ js.lastAttempt?.status ?? '—' }}
                </span>
              </div>
            </div>

            <button
              v-if="liveLogsEnabled && js.lastAttempt"
              type="button"
              class="pv-mon-btn-sm"
              @click="emit('openBackupLogs', js.lastAttempt.ts ?? null)"
            >เหตุการณ์สำรองข้อมูล</button>
            <dl class="pv-mon-pairs" style="margin: 10px 0">
              <div>
                <dt>ความพยายามล่าสุด</dt>
                <dd>
                  {{ fmtTimestampBkk(js.lastAttempt?.ts, true) }}
                  <span v-if="js.lastAttempt?.ts" class="pv-mon-sub">
                    ({{ fmtRelative(js.lastAttempt.ts) }})
                  </span>
                </dd>
              </div>
              <div>
                <dt>สำเร็จล่าสุด</dt>
                <dd>
                  <template v-if="js.lastSuccess">
                    {{ fmtTimestampBkk(js.lastSuccess.ts, true) }}
                  </template>
                  <template v-else>ไม่พบประวัติสำเร็จในช่วง 30 วัน</template>
                </dd>
              </div>
              <div>
                <dt>ปลายทาง (ปิดบังข้อมูลลับ)</dt>
                <dd>{{ maskRemoteDestination(js.lastAttempt?.remote) }}</dd>
              </div>
            </dl>

            <div class="pv-mon-hb-strip" aria-label="แถบสถานะสำรองข้อมูล 30 วัน">
              <span
                v-for="cell in js.heartbeat"
                :key="cell.day"
                class="pv-mon-hb-cell"
                :class="hbClass(cell.report)"
                :title="hbTitle(cell.day, cell.report)"
              ></span>
            </div>

            <div class="pv-mon-scroll" style="margin-top: 10px">
              <table class="pv-mon-table">
                <thead>
                  <tr>
                    <th>เวลาไทย</th>
                    <th>ผลลัพธ์</th>
                    <th>ขนาด DB</th>
                    <th>ขนาดสื่อ</th>
                    <th>ระยะเวลา</th>
                    <th>Exit</th>
                    <th>ปลายทาง (ปกปิด)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="b in js.items" :key="b.id">
                    <td>{{ fmtTimestampBkk(b.ts, true) }}</td>
                    <td>
                      <span class="pv-mon-pill" :class="isBackupSuccess(b.status) ? 'ok' : 'bad'">
                        {{ b.status }}
                      </span>
                    </td>
                    <td>{{ fmtBytes(b.size_bytes) }}</td>
                    <td>{{ fmtBytes(detailMediaBytes(b)) }}</td>
                    <td>
                      {{ b.duration_s === null ? '—' : `${fmtDecimal(b.duration_s, 0)} วินาที` }}
                    </td>
                    <td>{{ detailExitCode(b) === null ? '—' : detailExitCode(b) }}</td>
                    <td>{{ maskRemoteDestination(b.remote) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>

          <div class="pv-mon-hb-legend">
            <span><i class="pv-mon-hb-dot pv-mon-hb-cell ok"></i>สำเร็จ</span>
            <span><i class="pv-mon-hb-dot pv-mon-hb-cell warn"></i>ขนาด 0 / ผิดสังเกต</span>
            <span><i class="pv-mon-hb-dot pv-mon-hb-cell bad"></i>ล้มเหลว</span>
            <span><i class="pv-mon-hb-dot pv-mon-hb-cell"></i>ไม่มีรายงาน</span>
          </div>
        </div>
        <p v-else class="pv-mon-sub">ยังไม่มีประวัติงานสำรองข้อมูลในช่วง 30 วัน</p>
      </section>

      <!-- จุดตรวจบริการ HTTP & SSL -->
      <section class="pv-mon-card">
        <div class="pv-mon-card-head">
          <h2>จุดตรวจบริการ HTTP และใบรับรอง SSL ({{ fmtNum(probeItems.length) }} จุด)</h2>
          <span class="pv-mon-sub">ตรวจสอบทุก 30 วินาที</span>
        </div>

        <div v-if="probeItems.length" class="pv-mon-scroll">
          <table class="pv-mon-table">
            <thead>
              <tr>
                <th>บริการปลายทาง</th>
                <th>ผลตรวจ</th>
                <th>Latency</th>
                <th>SSL คงเหลือ</th>
                <th>เวลาตรวจล่าสุด</th>
                <th>ข้อความผิดพลาด</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in probeItems" :key="p.target">
                <td>{{ p.target }}</td>
                <td>
                  <span class="pv-mon-pill" :class="p.ok ? 'ok' : p.ok === false ? 'bad' : ''">
                    {{ p.status === null ? (p.ok ? 'ผ่าน' : 'ล้มเหลว') : `HTTP ${p.status}` }}
                  </span>
                </td>
                <td>{{ p.latency_ms === null ? '—' : `${fmtDecimal(p.latency_ms, 1)} ms` }}</td>
                <td>
                  <span
                    v-if="p.ssl_days_left !== null"
                    class="pv-mon-pill"
                    :class="p.ssl_days_left < 7 ? 'bad' : p.ssl_days_left < 14 ? 'warn' : 'ok'"
                  >
                    {{ fmtNum(p.ssl_days_left) }} วัน
                  </span>
                  <span v-else>—</span>
                </td>
                <td>{{ fmtTimestampBkk(p.ts, true) }}</td>
                <td>{{ p.error ? redactSensitiveText(p.error) : '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="pv-mon-sub">ยังไม่มีรายการ HTTP probe ที่ตั้งค่าไว้</p>
      </section>

      <!-- รายการวินิจฉัยทั้งหมด (Diagnostics) -->
      <section class="pv-mon-card" data-testid="jobs-diagnostics-card">
        <div class="pv-mon-card-head">
          <h2>ผลการวินิจฉัยระบบ ({{ fmtNum(diagItems.length) }} รายการ)</h2>
          <span class="pv-mon-sub"
            >แสดงรหัสปัญหา ระดับความรุนแรง และทางลัดไปยังแท็บที่เกี่ยวข้อง</span
          >
        </div>

        <div v-if="diagItems.length">
          <div v-for="(d, idx) in diagItems" :key="`${d.code}-${idx}`" class="pv-mon-list-item">
            <div>
              <div class="pv-mon-badges">
                <span class="pv-mon-pill" :class="diagPillClass(d.severity)">{{ d.severity }}</span>
                <span class="pv-mon-pill">{{ d.code }}</span>
                <strong>{{ d.title }}</strong>
              </div>
              <div class="pv-mon-sub">{{ d.detail }}</div>
              <pre v-if="expandedDiagId === `${d.code}-${idx}`" class="pv-mon-code-block">{{
                redactSensitiveText(JSON.stringify(d, null, 2))
              }}</pre>
            </div>
            <button type="button" class="pv-mon-btn-sm" @click="handleDiagAction(d, idx)">
              {{
                resolveActionTab(d.action_tab) && resolveActionTab(d.action_tab) !== 'jobs'
                  ? `เปิดแท็บ ${resolveActionTab(d.action_tab)}`
                  : 'ดูรายละเอียด'
              }}
            </button>
          </div>
        </div>
        <p v-else class="pv-mon-sub">ไม่พบคำเตือนจากการวินิจฉัยระบบ</p>
      </section>
    </template>
  </div>
</template>
