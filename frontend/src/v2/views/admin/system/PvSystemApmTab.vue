<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  fmtDecimal,
  fmtNum,
  fmtPct,
  fmtTimestampBkk,
  maskIpAddress,
  redactSensitiveText,
  windowLabelTh,
} from '@/utils/monitorFormat'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvMonitorChart, { type PvChartSeries } from './PvMonitorChart.vue'
import type {
  MonitorApm,
  MonitorSlowRequests,
  MonitorTraffic,
  MonitorWindow,
} from '@/types/monitor'

const props = withDefaults(
  defineProps<{
    range: MonitorWindow
    apm: MonitorApm | null
    slowRequests: MonitorSlowRequests | null
    traffic: MonitorTraffic | null
    healthApiP95Ms?: number | null
    loading?: boolean
    error?: string
    isStale?: boolean
  }>(),
  { healthApiP95Ms: null, loading: false, error: '', isStale: false },
)

const emit = defineEmits<{
  retry: []
  hoverStart: []
  hoverEnd: []
}>()

const slowExpandedId = ref<number | null>(null)

const totalErrors = computed(() => (props.apm ? props.apm.errors_4xx + props.apm.errors_5xx : 0))

const errorRateSub = computed(() => {
  if (!props.apm) return 'ไม่มีข้อมูล'
  if (props.apm.requests === 0) return '0 จาก 0 คำขอ'
  return `${fmtNum(totalErrors.value)} จาก ${fmtNum(props.apm.requests)} คำขอ (รวม 4xx และ 5xx)`
})

const hasChartSeries = computed(() => (props.apm?.timestamps.length ?? 0) >= 2)
const hasSingleBucket = computed(() => (props.apm?.timestamps.length ?? 0) === 1)

const latencySeries = computed<PvChartSeries[]>(() => {
  if (!props.apm) return []
  return [
    { label: 'p50', color: '#6b758a', values: props.apm.series_p50 },
    { label: 'p95', color: '#386ac5', values: props.apm.series_p95 },
    { label: 'p99', color: '#a55a19', dashed: true, values: props.apm.series_p99 },
  ]
})

const volumeSeries = computed<PvChartSeries[]>(() => {
  if (!props.apm) return []
  return [{ label: 'คำขอ/นาที', color: '#10765e', fill: true, values: props.apm.volume }]
})

const hasTrafficChart = computed(() => (props.traffic?.hourly.length ?? 0) >= 2)
const hasSingleTrafficBucket = computed(() => (props.traffic?.hourly.length ?? 0) === 1)

const trafficSeries = computed<PvChartSeries[]>(() => {
  const rows = props.traffic?.hourly ?? []
  return [
    { label: '401', color: '#a55a19', values: rows.map((h) => h.s401) },
    { label: '403', color: '#bc1e37', dashed: true, values: rows.map((h) => h.s403) },
    { label: '404', color: '#386ac5', values: rows.map((h) => h.s404) },
  ]
})

const topMaskedIps = computed(() =>
  (props.traffic?.top_ips ?? []).map((item) => ({
    masked: maskIpAddress(item.ip),
    rawKey: item.ip,
    count: item.count,
  })),
)

const slowItems = computed(() => props.slowRequests?.items ?? [])

const percentileNote = computed(() => {
  if (!props.apm) return ''
  const hours = props.apm.percentile_window_hours
  const rangeTxt = windowLabelTh(props.range)
  const healthPart =
    props.healthApiP95Ms !== null && props.healthApiP95Ms !== undefined
      ? ` · Health แจ้ง api_p95_ms แยกต่างหากที่ ${fmtDecimal(props.healthApiP95Ms, 1)} ms จึงไม่รวมเป็นตัวเลขเดียวกัน`
      : ''
  return `p50/p95/p99 ใน APM คำนวณจาก ${hours} ชม.ล่าสุด (แม้เลือกช่วง ${rangeTxt})${healthPart}`
})

function msPct(part: number, total: number): number {
  if (!total || total <= 0) return 0
  return Math.min(Math.max((part / total) * 100, 0), 100)
}
</script>

<template>
  <div class="pv-mon" :class="{ 'pv-mon-stale': isStale }" data-testid="apm-tab">
    <PvEmpty v-if="error && !apm" mode="error" :message="error" @retry="emit('retry')" />

    <PvEmpty v-else-if="loading && !apm" mode="loading" message="กำลังโหลดข้อมูลประสิทธิภาพ API…" />

    <template v-else-if="apm">
      <!-- KPI หลัก -->
      <section class="pv-mon-stats">
        <div class="pv-mon-stat">
          <span>คำขอทั้งหมด ({{ windowLabelTh(range) }})</span>
          <strong>{{ fmtNum(apm.requests) }}</strong>
          <small>
            {{ apm.rps === null ? '—' : `${fmtDecimal(apm.rps, 2)} req/s` }}
            · Peak {{ apm.peak_rps === null ? '—' : `${fmtDecimal(apm.peak_rps, 1)}/s` }}
          </small>
        </div>

        <div class="pv-mon-stat">
          <span>ข้อผิดพลาด 4xx</span>
          <strong>{{ fmtNum(apm.errors_4xx) }}</strong>
          <small>คำขอจากฝั่งผู้ใช้ / ไม่พบเส้นทาง</small>
        </div>

        <div class="pv-mon-stat">
          <span>ข้อผิดพลาด 5xx</span>
          <strong>{{ fmtNum(apm.errors_5xx) }}</strong>
          <small>ข้อผิดพลาดฝั่งเซิร์ฟเวอร์</small>
        </div>

        <div class="pv-mon-stat">
          <span>อัตราผิดพลาด</span>
          <strong>{{ fmtPct(apm.error_rate, 2) }}</strong>
          <small>{{ errorRateSub }}</small>
        </div>
      </section>

      <div class="pv-mon-banner info">
        <strong>แยกความพร้อม (Health) ออกจากประสิทธิภาพ (APM)</strong>
        <span>{{ percentileNote }}</span>
      </div>

      <!-- กราฟ Latency & Request Volume (หรือเป็นตารางเมื่อมี bucket เดียว) -->
      <section class="pv-mon-grid">
        <article class="pv-mon-card">
          <div class="pv-mon-card-head">
            <div>
              <h2>ความหน่วง p50 / p95 / p99</h2>
              <span class="pv-mon-sub">
                p50 {{ apm.p50_ms === null ? '—' : `${fmtDecimal(apm.p50_ms, 1)} ms` }} · p95
                {{ apm.p95_ms === null ? '—' : `${fmtDecimal(apm.p95_ms, 1)} ms` }} · p99
                {{ apm.p99_ms === null ? '—' : `${fmtDecimal(apm.p99_ms, 1)} ms` }}
              </span>
            </div>
          </div>

          <PvMonitorChart
            v-if="hasChartSeries"
            :timestamps="apm.timestamps"
            :series="latencySeries"
            unit="ms"
            :format-value="(v: number) => `${fmtDecimal(v, 1)} ms`"
            @hover-start="emit('hoverStart')"
            @hover-end="emit('hoverEnd')"
          />

          <div v-else-if="hasSingleBucket" class="pv-mon-scroll">
            <p class="pv-mon-sub">มีข้อมูล 1 ช่วงเวลา จึงแสดงเป็นตารางแทนกราฟเส้น</p>
            <table class="pv-mon-table">
              <thead>
                <tr>
                  <th>เวลาไทย</th>
                  <th>p50</th>
                  <th>p95</th>
                  <th>p99</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ fmtTimestampBkk(apm.timestamps[0], true) }}</td>
                  <td>
                    {{
                      apm.series_p50[0] === null ? '—' : `${fmtDecimal(apm.series_p50[0], 1)} ms`
                    }}
                  </td>
                  <td>
                    {{
                      apm.series_p95[0] === null ? '—' : `${fmtDecimal(apm.series_p95[0], 1)} ms`
                    }}
                  </td>
                  <td>
                    {{
                      apm.series_p99[0] === null ? '—' : `${fmtDecimal(apm.series_p99[0], 1)} ms`
                    }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="pv-mon-sub">ไม่มีอนุกรมเวลา latency ในช่วง {{ windowLabelTh(range) }}</p>
        </article>

        <article class="pv-mon-card">
          <div class="pv-mon-card-head">
            <div>
              <h2>ปริมาณคำขอต่อนาที &amp; Event Loop</h2>
              <span class="pv-mon-sub">
                Event loop เฉลี่ย
                {{
                  apm.eventloop_avg_ms === null ? '—' : `${fmtDecimal(apm.eventloop_avg_ms, 1)} ms`
                }}
                · สูงสุด
                {{
                  apm.eventloop_max_ms === null ? '—' : `${fmtDecimal(apm.eventloop_max_ms, 1)} ms`
                }}
              </span>
            </div>
          </div>

          <PvMonitorChart
            v-if="hasChartSeries"
            :timestamps="apm.timestamps"
            :series="volumeSeries"
            unit="ครั้ง"
            :format-value="(v: number) => `${fmtNum(v)} คำขอ`"
            @hover-start="emit('hoverStart')"
            @hover-end="emit('hoverEnd')"
          />

          <div v-else-if="hasSingleBucket" class="pv-mon-scroll">
            <p class="pv-mon-sub">มีข้อมูล 1 ช่วงเวลา จึงแสดงเป็นตารางแทนกราฟเส้น</p>
            <table class="pv-mon-table">
              <thead>
                <tr>
                  <th>เวลาไทย</th>
                  <th>จำนวนคำขอ</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ fmtTimestampBkk(apm.timestamps[0], true) }}</td>
                  <td>{{ fmtNum(apm.volume[0] ?? apm.requests) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="pv-mon-sub">ไม่มีอนุกรมปริมาณคำขอในช่วง {{ windowLabelTh(range) }}</p>
        </article>
      </section>

      <!-- ปลายทางที่ถูกเรียก (Endpoints) -->
      <section class="pv-mon-card">
        <div class="pv-mon-card-head">
          <h2>ปลายทางที่ถูกเรียก ({{ fmtNum(apm.endpoints.length) }} เส้นทาง)</h2>
          <span class="pv-mon-sub">ช่วง {{ windowLabelTh(range) }}</span>
        </div>

        <div v-if="apm.endpoints.length" class="pv-mon-scroll">
          <table class="pv-mon-table">
            <thead>
              <tr>
                <th>เส้นทาง</th>
                <th>จำนวนคำขอ</th>
                <th>ผิดพลาด</th>
                <th>เวลาเฉลี่ย</th>
                <th>ช้าที่สุด</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ep in apm.endpoints" :key="ep.path">
                <td>{{ ep.path }}</td>
                <td>{{ fmtNum(ep.count) }}</td>
                <td>
                  <span v-if="ep.errors > 0" class="pv-mon-pill warn">{{ fmtNum(ep.errors) }}</span>
                  <span v-else>0</span>
                </td>
                <td>{{ ep.avg_ms === null ? '—' : `${fmtDecimal(ep.avg_ms, 1)} ms` }}</td>
                <td>{{ ep.max_ms === null ? '—' : `${fmtDecimal(ep.max_ms, 1)} ms` }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="pv-mon-sub">ยังไม่มีสถิติปลายทางในช่วง {{ windowLabelTh(range) }}</p>
      </section>

      <!-- คำขอช้า (แยกชัดเจนจาก endpoint error) -->
      <section class="pv-mon-card">
        <div class="pv-mon-card-head">
          <h2>คำขอที่ทำงานช้า ({{ fmtNum(slowItems.length) }} รายการ)</h2>
          <span class="pv-mon-sub"
            >บันทึกเฉพาะคำขอที่เข้าเกณฑ์ช้า (&gt;= 500 ms) · แยกจากตาราง endpoint ผิดพลาด</span
          >
        </div>

        <div v-if="slowItems.length" class="pv-mon-scroll">
          <table class="pv-mon-table">
            <thead>
              <tr>
                <th>เวลาไทย</th>
                <th>คำขอ</th>
                <th>สถานะ</th>
                <th>รวม (App / DB)</th>
                <th>Queries</th>
                <th>ต้นทาง (ปิดบัง IP)</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in slowItems"
                :key="r.id"
                @click="slowExpandedId = slowExpandedId === r.id ? null : r.id"
              >
                <td>{{ fmtTimestampBkk(r.ts, true) }}</td>
                <td>{{ r.method }} {{ redactSensitiveText(r.path) }}</td>
                <td>
                  <span
                    class="pv-mon-pill"
                    :class="r.status >= 500 ? 'bad' : r.status >= 400 ? 'warn' : ''"
                  >
                    {{ r.status }}
                  </span>
                </td>
                <td>
                  <div>{{ fmtDecimal(r.total_ms, 0) }} ms</div>
                  <div class="pv-mon-ratio-track" title="DB vs App">
                    <span
                      class="pv-mon-ratio-db"
                      :style="{ width: `${msPct(r.db_ms, r.total_ms)}%` }"
                    ></span>
                    <span
                      class="pv-mon-ratio-app"
                      :style="{ width: `${msPct(r.app_ms, r.total_ms)}%` }"
                    ></span>
                  </div>
                  <div class="pv-mon-sub">
                    App {{ fmtDecimal(r.app_ms, 0) }} · DB {{ fmtDecimal(r.db_ms, 0) }} ms
                  </div>
                </td>
                <td>
                  {{ fmtNum(r.query_count) }}
                  <span v-if="r.query_count > 25" class="pv-mon-pill warn">N+1</span>
                </td>
                <td>{{ maskIpAddress(r.ip) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="pv-mon-sub">ไม่มีคำขอช้าในช่วง {{ windowLabelTh(range) }}</p>
      </section>

      <!-- HTTP 401 / 403 / 404 และ Top IP แบบปิดบัง -->
      <section class="pv-mon-card">
        <div class="pv-mon-card-head">
          <h2>ทราฟฟิก HTTP 401 / 403 / 404 และแหล่งที่มา</h2>
          <span class="pv-mon-sub"
            >ข้อมูลทราฟฟิกแยกชุดจาก APM — ไม่จับคู่คำขอข้ามตารางโดยไม่มี request ID</span
          >
        </div>

        <PvMonitorChart
          v-if="hasTrafficChart"
          :timestamps="(traffic?.hourly ?? []).map((h) => h.ts)"
          :series="trafficSeries"
          unit="ครั้ง"
          :format-value="(v: number) => `${fmtNum(v)} ครั้ง`"
          @hover-start="emit('hoverStart')"
          @hover-end="emit('hoverEnd')"
        />

        <div v-else-if="hasSingleTrafficBucket" class="pv-mon-scroll">
          <p class="pv-mon-sub">มีข้อมูลทราฟฟิก 1 ชั่วโมง จึงแสดงเป็นตารางแทนกราฟเส้น</p>
          <table class="pv-mon-table">
            <thead>
              <tr>
                <th>ชั่วโมง (ไทย)</th>
                <th>401</th>
                <th>403</th>
                <th>404</th>
                <th>รวม</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="h in traffic?.hourly ?? []" :key="h.ts">
                <td>{{ fmtTimestampBkk(h.ts, false) }}</td>
                <td>{{ fmtNum(h.s401) }}</td>
                <td>{{ fmtNum(h.s403) }}</td>
                <td>{{ fmtNum(h.s404) }}</td>
                <td>{{ fmtNum(h.total) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p v-else class="pv-mon-sub">
          ไม่มีข้อมูลทราฟฟิก 401/403/404 ในช่วง {{ windowLabelTh(range) }}
        </p>

        <div style="margin-top: 14px">
          <strong>แหล่งที่มาที่มีทราฟฟิกสูงสุด (ปิดบัง IP โดยปริยาย)</strong>
          <div v-if="topMaskedIps.length" class="pv-mon-badges" style="margin-top: 8px">
            <span
              v-for="(item, idx) in topMaskedIps"
              :key="`${item.masked}-${idx}`"
              class="pv-mon-pill"
            >
              {{ item.masked }} · {{ fmtNum(item.count) }} ครั้ง
            </span>
          </div>
          <p v-else class="pv-mon-sub" style="margin-top: 4px">ไม่มีแหล่งที่มาที่ผิดปกติ</p>
        </div>
      </section>
    </template>
  </div>
</template>
