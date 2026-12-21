<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  buildTriageItems,
  fmtBytes,
  fmtDecimal,
  fmtNum,
  fmtPct,
  fmtRelative,
  fmtTimestampBkk,
  summarizeProbes,
  windowLabelTh,
  type MonitorTriageItem,
} from '@/utils/monitorFormat'
import PvSparkline from './PvSparkline.vue'
import PvMonitorChart, { type PvChartSeries } from './PvMonitorChart.vue'
import type {
  MonitorApm,
  MonitorBackupReport,
  MonitorDb,
  MonitorDiagnostic,
  MonitorEnvironmentInfo,
  MonitorHealth,
  MonitorHostSeries,
  MonitorProbeTarget,
  MonitorSnapshot,
  MonitorTabKey,
  MonitorWindow,
} from '@/types/monitor'

const props = defineProps<{
  environment: MonitorEnvironmentInfo
  range: MonitorWindow
  health: MonitorHealth | null
  snapshot: MonitorSnapshot | null
  series: MonitorHostSeries | null
  seriesLoading: boolean
  seriesError: string
  diagnostics: MonitorDiagnostic[]
  probes: MonitorProbeTarget[] | null
  backups: MonitorBackupReport[] | null
  apm: MonitorApm | null
  db: MonitorDb | null
  isStale: boolean
  loading: boolean
}>()

const emit = defineEmits<{
  navigate: [target: { tab: MonitorTabKey; range?: MonitorWindow; filter?: string }]
  hoverStart: []
  hoverEnd: []
}>()

const selectedMetric = ref<'cpu' | 'mem' | 'disk' | 'swap'>('cpu')
const expandedTriageId = ref<string | null>(null)

const host = computed(() => props.snapshot?.host ?? null)
const probeSummary = computed(() => summarizeProbes(props.probes))

const triageItems = computed(() =>
  buildTriageItems({
    healthIssues: props.health?.issues ?? [],
    diagnostics: props.diagnostics,
    rebootRequired: host.value?.reboot_required ?? null,
    environmentLabel: props.environment.label,
  }),
)

const criticalCount = computed(
  () => triageItems.value.filter((i) => i.severity === 'critical').length,
)
const warnCount = computed(() => triageItems.value.filter((i) => i.severity === 'warn').length)
const maintCount = computed(
  () => triageItems.value.filter((i) => i.severity === 'maintenance').length,
)

/** แยกความพร้อมของแอปจากภาระเครื่อง และไม่สรุป "ปกติ" จาก health.status เพียงอย่างเดียว */
const summaryHeadline = computed(() => {
  if (props.loading && !props.health && !props.snapshot) {
    return {
      tone: 'grey' as const,
      title: 'กำลังตรวจสถานะระบบ…',
      subtitle: 'กำลังดึงผลตรวจปลายทางและภาระเครื่องล่าสุด',
    }
  }
  if (!props.health && !props.snapshot) {
    return {
      tone: 'warn' as const,
      title: 'ยังยืนยันสถานะปัจจุบันไม่ได้',
      subtitle: 'ยังไม่มีข้อมูลจากตัวตรวจสอบ กรุณากดรีเฟรชหรือตรวจ Backend/Collector',
    }
  }
  if (props.isStale || props.health?.stale || props.snapshot?.stale) {
    return {
      tone: 'warn' as const,
      title: 'ข้อมูลเก่า · ยังยืนยันสถานะปัจจุบันไม่ได้',
      subtitle: 'ค่าที่แสดงเป็นข้อมูลเดิมก่อนขาดการติดต่อ',
    }
  }

  const p = probeSummary.value
  if (criticalCount.value > 0 || p.failed > 0 || props.health?.status === 'critical') {
    return {
      tone: 'bad' as const,
      title:
        p.failed > 0
          ? `พบปลายทางไม่ตอบสนอง ${p.failed} จาก ${p.total} จุด`
          : 'พบความผิดปกติระดับรุนแรง',
      subtitle: 'ตรวจสอบรายการหลักฐานด้านล่างเพื่อเปิดดูแท็บที่เกี่ยวข้อง',
    }
  }

  if (!p.available || p.total === 0) {
    return {
      tone: 'warn' as const,
      title: 'ยังไม่มีผลตรวจปลายทาง',
      subtitle:
        warnCount.value > 0
          ? `พบเรื่องติดตาม ${warnCount.value} รายการ · ยังไม่ทราบสถานะการตอบสนองของปลายทาง`
          : 'ยังไม่ได้รับรายงาน Probe แต่ภาระเครื่องยังอ่านได้',
    }
  }

  if (p.unknown > 0) {
    return {
      tone: 'warn' as const,
      title: `ตรวจได้ ${p.passed} จาก ${p.total} จุด · ยังไม่ทราบ ${p.unknown} จุด`,
      subtitle:
        warnCount.value > 0 || maintCount.value > 0
          ? `มีเรื่องติดตาม ${warnCount.value} รายการ และแผนบำรุงรักษา ${maintCount.value} รายการ`
          : 'มีปลายทางที่ผลตรวจยังไม่ยืนยัน',
    }
  }

  if (warnCount.value > 0 || props.health?.status === 'warn') {
    return {
      tone: 'warn' as const,
      title: `บริการตอบสนองครบทั้ง ${p.total} จุด · มีเรื่องต้องติดตาม`,
      subtitle: 'ผลตรวจ HTTP ผ่านครบ แต่มีคำเตือนจากระบบวินิจฉัยหรือข้อมูลสำรอง',
    }
  }

  if (maintCount.value > 0) {
    return {
      tone: 'blue' as const,
      title: `จุดตรวจทั้งหมด ${p.total} จุดตอบสนอง`,
      subtitle: `มีงานวางแผนบำรุงรักษา ${maintCount.value} รายการ (ไม่กระทบการตอบสนองปัจจุบัน)`,
    }
  }

  return {
    tone: 'ok' as const,
    title: `จุดตรวจทั้งหมด ${p.total} จุดตอบสนอง`,
    subtitle: 'เฉพาะปลายทางที่ระบบตรวจสอบอยู่ (ไม่ได้ทดสอบทุกขั้นตอนการใช้งาน)',
  }
})

function onTriageClick(item: MonitorTriageItem) {
  if (item.actionTab) {
    emit('navigate', {
      tab: item.actionTab,
      ...(item.actionFilter ? { filter: item.actionFilter } : {}),
    })
    return
  }
  expandedTriageId.value = expandedTriageId.value === item.id ? null : item.id
}

const memPctVal = computed(() => {
  if (props.health?.mem_pct !== null && props.health?.mem_pct !== undefined) {
    return props.health.mem_pct
  }
  const h = host.value
  if (!h?.mem_total || h.mem_used === null || h.mem_used === undefined) return null
  return (h.mem_used * 100) / h.mem_total
})

const swapPctVal = computed(() => {
  const h = host.value
  if (!h || h.swap_total === null || h.swap_total === undefined || h.swap_total === 0) return null
  if (h.swap_used === null || h.swap_used === undefined) return null
  return (h.swap_used * 100) / h.swap_total
})

const memPctSeries = computed<Array<number | null>>(() => {
  const s = props.series
  if (!s) return []
  return s.mem_used.map((used, i) => {
    const total = s.mem_total[i]
    if (used === null || used === undefined || !total) return null
    return (used * 100) / total
  })
})

const swapPctSeries = computed<Array<number | null>>(() => {
  const s = props.series
  if (!s) return []
  return s.swap_used.map((used, i) => {
    const total = s.swap_total[i]
    if (used === null || used === undefined || !total) return null
    return (used * 100) / total
  })
})

const resourceCards = computed(() => {
  const h = host.value
  const cpuPct = props.health?.cpu_pct ?? h?.cpu_pct ?? null
  const diskPct = props.health?.disk_pct ?? null
  const spark = props.health?.spark
  const diskCount = h?.disks?.length ?? 0

  return [
    {
      key: 'cpu' as const,
      label: 'CPU',
      value: fmtPct(cpuPct),
      sub:
        h?.load1 !== null && h?.load1 !== undefined
          ? `Load ${fmtDecimal(h.load1, 2)}`
          : 'ภาระเครื่องรวม',
      spark: spark?.cpu?.length ? spark.cpu : (props.series?.cpu ?? []),
    },
    {
      key: 'mem' as const,
      label: 'RAM',
      value: fmtPct(memPctVal.value),
      sub:
        h?.mem_used !== null && h?.mem_total
          ? `${fmtBytes(h.mem_used)} / ${fmtBytes(h.mem_total)}`
          : 'หน่วยความจำหลัก',
      spark: spark?.mem?.length ? spark.mem : memPctSeries.value,
    },
    {
      key: 'disk' as const,
      label: 'พื้นที่ดิสก์',
      value: fmtPct(diskPct),
      sub: diskCount > 0 ? `สูงสุดใน ${diskCount} จุดเมานต์` : 'พื้นที่จัดเก็บ',
      spark: spark?.disk?.length ? spark.disk : (props.series?.disk_max_used_pct ?? []),
    },
    {
      key: 'swap' as const,
      label: 'Swap',
      value: h?.swap_total === 0 ? 'ไม่มี Swap' : fmtPct(swapPctVal.value),
      sub:
        h?.swap_total === 0
          ? 'เครื่องไม่ได้เปิด Swap'
          : h?.swap_used !== null && h?.swap_total
            ? `${fmtBytes(h.swap_used)} / ${fmtBytes(h.swap_total)}`
            : 'หน่วยความจำสำรอง',
      spark: swapPctSeries.value,
    },
  ]
})

const chartDatasets = computed<PvChartSeries[]>(() => {
  const s = props.series
  if (!s) return []
  switch (selectedMetric.value) {
    case 'cpu':
      return [{ label: 'CPU รวม (%)', values: s.cpu, fill: true }]
    case 'mem':
      return [{ label: 'RAM ใช้งาน (%)', values: memPctSeries.value, fill: true }]
    case 'disk':
      return [{ label: 'ดิสก์สูงสุด (%)', values: s.disk_max_used_pct, fill: true }]
    case 'swap':
      return [{ label: 'Swap ใช้งาน (%)', values: swapPctSeries.value, fill: true }]
    default:
      return []
  }
})

const dockerInspectLink = computed(() => {
  const list = props.snapshot?.containers ?? []
  const total = list.length || props.health?.containers_total || 0
  const running =
    list.length > 0
      ? list.filter((c) => c.state === 'running').length
      : (props.health?.containers_running ?? 0)
  const oddCount = list.filter((c) => c.state === 'exited' && c.exit_code !== 0).length
  const unhealthyCount = list.filter((c) => c.health === 'unhealthy').length
  return {
    total,
    running,
    oddCount,
    unhealthyCount,
    hasAnomaly: oddCount > 0 || unhealthyCount > 0,
  }
})

const latestBackup = computed(() => (props.backups && props.backups[0]) ?? null)
</script>

<template>
  <div class="pv-mon" :class="{ 'pv-mon-stale': isStale }" data-testid="overview-tab">
    <!-- A2.1 Summary Hero (แยกความพร้อมแอปจากภาระเครื่อง) -->
    <section class="pv-mon-card" data-testid="overview-summary-hero">
      <div class="pv-mon-card-head">
        <div>
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
            <span class="pv-mon-pill" :class="summaryHeadline.tone">
              {{ summaryHeadline.title }}
            </span>
            <span class="pv-mon-pill">{{ environment.label }}</span>
          </div>
          <p class="pv-mon-sub" style="margin-top: 6px">
            {{ summaryHeadline.subtitle }}
          </p>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 6px">
          <span
            class="pv-mon-pill"
            :class="
              probeSummary.failed > 0
                ? 'bad'
                : probeSummary.unknown > 0 || !probeSummary.available
                  ? 'warn'
                  : 'ok'
            "
          >
            <template v-if="probeSummary.available && probeSummary.total > 0">
              Probe ผ่าน {{ probeSummary.passed }}/{{ probeSummary.total }}
              <template v-if="probeSummary.unknown > 0">
                (ไม่ทราบ {{ probeSummary.unknown }})
              </template>
            </template>
            <template v-else>ยังไม่มีข้อมูล Probe</template>
          </span>
          <span
            v-if="criticalCount + warnCount > 0"
            class="pv-mon-pill"
            :class="criticalCount > 0 ? 'bad' : 'warn'"
          >
            ติดตาม {{ criticalCount + warnCount }} เรื่อง
          </span>
          <span v-if="maintCount > 0" class="pv-mon-pill blue">
            บำรุงรักษา {{ maintCount }} เรื่อง
          </span>
        </div>
      </div>

      <!-- แยกแถวความพร้อมแอป vs ภาระเครื่องชัดเจน -->
      <dl class="pv-mon-pairs">
        <div>
          <dt>ความพร้อมแอป (HTTP Probe /health)</dt>
          <dd>
            <template v-if="probeSummary.available && probeSummary.total > 0">
              ผ่าน {{ probeSummary.passed }}/{{ probeSummary.total }} จุด
            </template>
            <template v-else>ยังไม่ยืนยัน</template>
            · p95
            {{
              health?.api_p95_ms === null || health?.api_p95_ms === undefined
                ? '—'
                : `${fmtDecimal(health.api_p95_ms, 1)} ms`
            }}
          </dd>
        </div>
        <div>
          <dt>ภาระเครื่อง (CPU / RAM / ดิสก์)</dt>
          <dd>
            {{ fmtPct(health?.cpu_pct ?? host?.cpu_pct) }} · {{ fmtPct(memPctVal) }} ·
            {{ fmtPct(health?.disk_pct) }}
          </dd>
        </div>
        <div>
          <dt>เวลาข้อมูลสุขภาพ vs เครื่อง</dt>
          <dd>
            {{ fmtTimestampBkk(health?.updated_at ?? null, true) }}
            <span class="pv-mon-sub">
              (เครื่อง {{ fmtRelative(snapshot?.updated_at ?? null) }})
            </span>
          </dd>
        </div>
      </dl>
    </section>

    <!-- A2.2 ต้องติดตาม (Triage) & จุดตรวจปลายทาง (Probes) -->
    <div class="pv-mon-grid">
      <section class="pv-mon-card" data-testid="overview-triage-card">
        <div class="pv-mon-card-head">
          <h2>ต้องติดตาม</h2>
          <span class="pv-mon-sub"> {{ triageItems.length }} รายการ </span>
        </div>

        <div v-if="triageItems.length === 0" class="pv-mon-sub">
          ไม่มีคำเตือนหรืองานบำรุงรักษาที่ค้างอยู่ในข้อมูลรอบล่าสุด
        </div>

        <div v-else>
          <div
            v-for="item in triageItems"
            :key="item.id"
            class="pv-mon-list-item"
            :data-triage-code="item.code"
          >
            <div style="min-width: 0; display: grid; gap: 4px">
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px">
                <span
                  class="pv-mon-pill"
                  :class="
                    item.severity === 'critical'
                      ? 'bad'
                      : item.severity === 'warn'
                        ? 'warn'
                        : 'blue'
                  "
                >
                  {{
                    item.severity === 'critical'
                      ? 'รุนแรง'
                      : item.severity === 'warn'
                        ? 'ต้องตรวจสอบ'
                        : 'วางแผนบำรุงรักษา'
                  }}
                </span>
                <b>{{ item.title }}</b>
              </div>
              <p class="pv-mon-sub">{{ item.detail }}</p>
              <p
                v-if="expandedTriageId === item.id"
                class="note"
                style="margin-top: 4px; font-size: 12px"
              >
                รหัส: <code>{{ item.code }}</code> · สภาพแวดล้อม: {{ item.environment }}
                <template v-if="item.rawActionTab">
                  · action_tab ที่ไม่รองรับใน allowlist: {{ item.rawActionTab }}
                </template>
              </p>
            </div>

            <button
              type="button"
              class="pv-mon-btn"
              style="flex-shrink: 0"
              @click="onTriageClick(item)"
            >
              {{
                item.actionTab
                  ? item.actionTab === 'jobs'
                    ? 'เปิดงานระบบ →'
                    : item.actionTab === 'host'
                      ? 'ดูข้อมูลเครื่อง →'
                      : 'ตรวจสอบต่อ →'
                  : expandedTriageId === item.id
                    ? 'ซ่อนรายละเอียด'
                    : 'ดูรายละเอียด'
              }}
            </button>
          </div>
        </div>
      </section>

      <section class="pv-mon-card" data-testid="overview-probes-card">
        <div class="pv-mon-card-head">
          <h2>จุดตรวจปลายทาง (Probes)</h2>
          <span class="pv-mon-sub">
            {{
              latestBackup ? `สำรองล่าสุด ${fmtRelative(latestBackup.ts)}` : 'ยังไม่มีข้อมูลสำรอง'
            }}
          </span>
        </div>

        <div v-if="!probes || probes.length === 0" class="pv-mon-sub">
          ยังไม่มีข้อมูลผลตรวจปลายทาง
        </div>

        <div v-else>
          <div v-for="p in probes" :key="p.target" class="pv-mon-list-item">
            <div style="min-width: 0">
              <b>{{ p.target }}</b>
              <div class="pv-mon-sub">
                {{ fmtTimestampBkk(p.ts, true) }} · SSL
                {{ p.ssl_days_left === null ? '—' : `${p.ssl_days_left} วัน` }}
                <template v-if="p.error"> · {{ p.error }}</template>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0">
              <span
                class="pv-mon-pill"
                :class="p.ok === true ? 'ok' : p.ok === false ? 'bad' : 'warn'"
              >
                {{
                  p.ok === true
                    ? `HTTP ${p.status ?? 'OK'}`
                    : p.ok === false
                      ? `ล้มเหลว ${p.status ?? ''}`.trim()
                      : 'ไม่ทราบ'
                }}
              </span>
              <b style="font-size: 13px">
                {{ p.latency_ms === null ? '—' : `${fmtDecimal(p.latency_ms, 1)} ms` }}
              </b>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- A2.3 ทรัพยากรเครื่อง + Sparklines + Interactive Chart -->
    <section class="pv-mon-card" data-testid="overview-resources-card">
      <div class="pv-mon-card-head">
        <h2>ทรัพยากรเครื่อง</h2>
        <span class="pv-mon-sub">
          ช่วง {{ windowLabelTh(range) }} · แตะหรือกดการ์ดเพื่อสลับกราฟ
        </span>
      </div>

      <div class="pv-mon-stats">
        <button
          v-for="card in resourceCards"
          :key="card.key"
          type="button"
          class="pv-mon-stat"
          :class="{ active: selectedMetric === card.key }"
          :data-metric-card="card.key"
          @click="selectedMetric = card.key"
        >
          <span class="pv-mon-sub">{{ card.label }}</span>
          <div class="pv-mon-stat-val-row">
            <strong>{{ card.value }}</strong>
            <PvSparkline
              :values="card.spark"
              :y-max="100"
              :tone="card.key === 'disk' && (health?.disk_pct ?? 0) >= 85 ? 'warn' : 'blue'"
            />
          </div>
          <span class="pv-mon-sub">{{ card.sub }}</span>
        </button>
      </div>

      <div v-if="seriesLoading && !series" class="pv-mon-sub">กำลังโหลดแนวโน้ม…</div>
      <div v-else-if="seriesError && !series" class="note private">
        โหลดกราฟแนวโน้มไม่สำเร็จ · {{ seriesError }}
      </div>
      <PvMonitorChart
        v-else
        :timestamps="series?.timestamps ?? []"
        :series="chartDatasets"
        unit="%"
        :y-min="0"
        :y-max="100"
        :resolution-seconds="series?.resolution_seconds ?? null"
        :format-value="(v) => `${v.toFixed(1)}%`"
        :empty-text="`ไม่มีข้อมูลกราฟในช่วง ${windowLabelTh(range)}`"
        @hover-start="emit('hoverStart')"
        @hover-end="emit('hoverEnd')"
      />
    </section>

    <!-- A2.3 ตรวจเพิ่มเติม (Deep Links ไป Docker, API, DB พร้อมส่งช่วงเวลา/ตัวกรอง) -->
    <section class="pv-mon-card" data-testid="overview-deep-links">
      <div class="pv-mon-card-head">
        <h2>ตรวจเพิ่มเติม</h2>
        <span class="pv-mon-sub">เปิดดูรายละเอียดรายหมวด</span>
      </div>

      <div>
        <div class="pv-mon-list-item">
          <div style="min-width: 0">
            <b>
              Docker · ทำงาน {{ fmtNum(dockerInspectLink.running) }} จาก
              {{ fmtNum(dockerInspectLink.total) }} ตัว
            </b>
            <div class="pv-mon-sub">
              <template v-if="dockerInspectLink.oddCount > 0">
                พบคอนเทนเนอร์ Exit ไม่ใช่ 0 จำนวน {{ dockerInspectLink.oddCount }} ตัว
              </template>
              <template v-else>
                หยุดแล้ว {{ fmtNum(health?.containers_exited ?? 0) }} ตัว
              </template>
            </div>
          </div>
          <button
            type="button"
            class="pv-mon-btn"
            @click="
              emit('navigate', {
                tab: 'docker',
                ...(dockerInspectLink.hasAnomaly ? { filter: 'odd' } : {}),
              })
            "
          >
            {{ dockerInspectLink.hasAnomaly ? 'ดูรายการ Exit ผิดปกติ →' : 'เปิดแท็บ Docker →' }}
          </button>
        </div>

        <div class="pv-mon-list-item">
          <div style="min-width: 0">
            <b>
              API ·
              <template v-if="apm">
                4xx {{ fmtNum(apm.errors_4xx) }} / 5xx {{ fmtNum(apm.errors_5xx) }} จาก
                {{ fmtNum(apm.requests) }} คำขอ
              </template>
              <template v-else> ยังไม่มีสรุปคำขอในช่วง {{ windowLabelTh(range) }} </template>
            </b>
            <div class="pv-mon-sub">
              ช่วง {{ windowLabelTh(range) }}
              <template v-if="apm">
                · APM p95 {{ apm.p95_ms === null ? '—' : `${fmtDecimal(apm.p95_ms, 1)} ms` }} (ฐาน
                {{ apm.percentile_window_hours }} ชม.)
              </template>
            </div>
          </div>
          <button type="button" class="pv-mon-btn" @click="emit('navigate', { tab: 'apm', range })">
            ดู APM ({{ windowLabelTh(range) }}) →
          </button>
        </div>

        <div class="pv-mon-list-item">
          <div style="min-width: 0">
            <b>
              ฐานข้อมูล ·
              <template v-if="db?.connections">
                ใช้ {{ fmtNum(db.connections.total) }} จาก
                {{ fmtNum(db.connections.max_connections) }} การเชื่อมต่อ
              </template>
              <template v-else> ตรวจสถานะ Pool, Lock และคำสั่งช้า </template>
            </b>
            <div class="pv-mon-sub">
              <template v-if="db?.connections">
                Lock {{ fmtNum(db.locks?.length ?? 0) }} · Query ค้าง
                {{ fmtNum(db.long_queries?.length ?? 0) }} · Cache hit
                {{ fmtPct(db.cache_hit_ratio, 2) }}
              </template>
              <template v-else> ช่วง {{ windowLabelTh(range) }} </template>
            </div>
          </div>
          <button type="button" class="pv-mon-btn" @click="emit('navigate', { tab: 'db', range })">
            ดูฐานข้อมูล ({{ windowLabelTh(range) }}) →
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
