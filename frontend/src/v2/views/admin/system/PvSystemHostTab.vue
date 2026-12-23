<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  fmtBitsPerSecond,
  fmtBytes,
  fmtDecimal,
  fmtDuration,
  fmtNum,
  fmtPct,
  fmtTimestampBkk,
  windowLabelTh,
} from '@/utils/monitorFormat'
import PvMonitorChart, { type PvChartSeries } from './PvMonitorChart.vue'
import PvSegmentedBar, { type PvSegment } from './PvSegmentedBar.vue'
import type {
  MonitorHostInfo,
  MonitorHostSeries,
  MonitorSnapshot,
  MonitorWindow,
} from '@/types/monitor'

const props = defineProps<{
  range: MonitorWindow
  snapshot: MonitorSnapshot | null
  hostInfo: MonitorHostInfo | null
  series: MonitorHostSeries | null
  seriesLoading: boolean
  seriesError: string
  perCore: boolean
  isStale: boolean
}>()

const emit = defineEmits<{
  'update:perCore': [value: boolean]
  hoverStart: []
  hoverEnd: []
}>()

const host = computed(() => props.snapshot?.host ?? null)

const mergedInfo = computed<Record<string, unknown>>(() => ({
  ...props.snapshot?.host_info,
  ...props.hostInfo?.payload,
}))

function pickInfo(key: string): string {
  const val = mergedInfo.value[key]
  if (typeof val === 'string' && val.trim() !== '') return val
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  return '—'
}

/** ตรวจเฉพาะส่วนต่างบวกระหว่างรอบ poll เพื่อไม่สรุปตัวนับสะสม OOM เป็นเหตุใหม่ */
const baselineOom = ref<number | null>(null)
const oomSessionDelta = ref<number>(0)

watch(
  () => host.value?.oom_kills ?? null,
  (val) => {
    if (val === null || val === undefined || !Number.isFinite(val)) return
    if (baselineOom.value === null) {
      baselineOom.value = val
      oomSessionDelta.value = 0
      return
    }
    if (val < baselineOom.value) {
      // counter reset หลังเครื่องรีบูต — รีเซ็ตฐานใหม่แทนการคำนวณติดลบ
      baselineOom.value = val
      oomSessionDelta.value = 0
      return
    }
    oomSessionDelta.value = val - baselineOom.value
  },
  { immediate: true },
)

const fdDisplay = computed(() => {
  const open = host.value?.fd_open
  const max = host.value?.fd_max
  if (open === null || open === undefined || !Number.isFinite(open)) return '—'
  // ค่าเพดานจาก kernel บางระบบเป็นค่าสูงสุดของ signed 64-bit (ไม่จำกัดจริง) — อย่าแสดงเป็นตัวเลขยาว
  if (max === null || max === undefined || !Number.isFinite(max) || max <= 0 || max > 1_000_000_000) {
    return `${fmtNum(open)} / ไม่จำกัด`
  }
  return `${fmtNum(open)} / ${fmtNum(max)}`
})

const ntpDisplay = computed(() => {
  const val = host.value?.ntp_synced
  if (val === null || val === undefined) return { text: 'ไม่ทราบ', tone: 'grey' as const }
  return val ? { text: 'ตรงเวลา', tone: 'ok' as const } : { text: 'ไม่ตรง', tone: 'warn' as const }
})

const hostLatestTs = computed(() => host.value?.ts ?? props.snapshot?.updated_at ?? null)
const seriesLastTs = computed(() => {
  const ts = props.series?.timestamps
  return ts && ts.length > 0 ? ts[ts.length - 1]! : null
})
const hostInfoTs = computed(() => props.hostInfo?.updated_at ?? null)

const memPct = computed(() => {
  const h = host.value
  if (!h?.mem_total || h.mem_used === null || h.mem_used === undefined) return null
  return (h.mem_used * 100) / h.mem_total
})

const memSegments = computed<PvSegment[]>(() => {
  const h = host.value
  if (!h?.mem_total) return []
  return [
    { label: 'ใช้งาน', value: h.mem_used ?? 0, tone: 'blue' },
    { label: 'Cache', value: h.mem_cache ?? 0, tone: 'slate' },
    { label: 'พร้อมใช้', value: h.mem_available ?? 0, tone: 'line' },
  ]
})

const swapStatus = computed(() => {
  const h = host.value
  if (!h || h.swap_total === null || h.swap_total === undefined) {
    return { kind: 'unknown' as const, label: '—', sub: 'ยังไม่ทราบสถานะ Swap' }
  }
  if (h.swap_total === 0) {
    return { kind: 'none' as const, label: 'ไม่มี Swap', sub: 'swap_total = 0' }
  }
  const used = h.swap_used ?? 0
  const pct = (used * 100) / h.swap_total
  return {
    kind: 'ok' as const,
    label: fmtPct(pct),
    sub: `${fmtBytes(used)} / ${fmtBytes(h.swap_total)}`,
  }
})

const hasPerCoreSeries = computed(() => {
  const pc = props.series?.per_core
  return Boolean(pc && Object.keys(pc).length > 0)
})

const cpuSeries = computed<PvChartSeries[]>(() => {
  const s = props.series
  if (!s) return []
  if (props.perCore && hasPerCoreSeries.value && s.per_core) {
    return Object.entries(s.per_core).map(([core, values]) => ({
      label: `Core ${core}`,
      values,
    }))
  }
  return [
    { label: 'CPU รวม', values: s.cpu, fill: true },
    { label: 'User', values: s.cpu_user },
    { label: 'System', values: s.cpu_system },
    { label: 'I/O wait', values: s.cpu_iowait },
    { label: 'Steal', values: s.cpu_steal },
  ]
})

const memSeries = computed<PvChartSeries[]>(() => {
  const s = props.series
  if (!s) return []
  const usedPct = s.mem_used.map((u, i) => {
    const t = s.mem_total[i]
    return u === null || u === undefined || !t ? null : (u * 100) / t
  })
  const cachePct = s.mem_cache.map((c, i) => {
    const t = s.mem_total[i]
    return c === null || c === undefined || !t ? null : (c * 100) / t
  })
  const swapPct = s.swap_used.map((u, i) => {
    const t = s.swap_total[i]
    return u === null || u === undefined || !t ? null : (u * 100) / t
  })
  const list: PvChartSeries[] = [
    { label: 'RAM ใช้งาน (%)', values: usedPct, fill: true },
    { label: 'Cache (%)', values: cachePct },
  ]
  if (swapPct.some((v) => v !== null && v > 0)) {
    list.push({ label: 'Swap (%)', values: swapPct, dashed: true })
  }
  return list
})

const netSeries = computed<PvChartSeries[]>(() => {
  const s = props.series
  if (!s) return []
  return [
    { label: 'รับ (Rx)', values: s.net_rx_bps },
    { label: 'ส่ง (Tx)', values: s.net_tx_bps, dashed: true },
  ]
})

const ioSeries = computed<PvChartSeries[]>(() => {
  const s = props.series
  if (!s) return []
  return [
    { label: 'อ่าน (Read)', values: s.io_read_bps },
    { label: 'เขียน (Write)', values: s.io_write_bps, dashed: true },
  ]
})

const tcpEntries = computed(() => {
  const tcp = host.value?.tcp
  if (!tcp) return []
  return Object.entries(tcp).filter(([, v]) => v !== undefined && v !== null)
})

const forecastNote = computed(() => {
  const days = props.series?.disk_forecast_days
  if (days === null || days === undefined) {
    return ['24h', '7d', '30d'].includes(props.range)
      ? 'ยังไม่มีแนวโน้มพื้นที่ลดลงชัดเจนพอคาดการณ์วันเต็ม'
      : 'ไม่มีข้อมูลคาดการณ์วันเต็มในหน้าต่างสั้น (ดูได้ที่ 24 ชั่วโมงขึ้นไป)'
  }
  return days < 30
    ? `คาดว่าพื้นที่ดิสก์อาจเต็มใน ~${Math.round(days)} วัน`
    : `พื้นที่ดิสก์ยังใช้งานได้อีก > ${Math.round(days)} วัน`
})
</script>

<template>
  <div class="pv-mon" :class="{ 'pv-mon-stale': isStale }" data-testid="host-tab">
    <!-- แจ้งเตือนวางแผนบำรุงรักษาเมื่อต้องรีบูต (ไม่มีปุ่มรีบูตจากหน้าอ่านสถานะ) -->
    <div
      v-if="host?.reboot_required"
      class="note private"
      role="status"
      data-testid="host-reboot-banner"
    >
      <b>เครื่องแจ้งว่าต้องรีบูต</b> ·
      โปรดตรวจสอบบริการที่ใช้เครื่องร่วมกันและกำหนดช่วงเวลาบำรุงรักษา
      (หน้านี้เป็นโหมดอ่านอย่างเดียว)
    </div>

    <!-- A3.3 ข้อมูลจำเพาะและเวลาแต่ละแหล่ง -->
    <section class="pv-mon-card" data-testid="host-spec-card">
      <div class="pv-mon-card-head">
        <h2>
          {{ pickInfo('hostname') !== '—' ? pickInfo('hostname') : 'ข้อมูลจำเพาะของเครื่อง' }}
        </h2>
        <span class="pv-mon-pill">{{ pickInfo('cpu_cores') }} คอร์</span>
      </div>

      <dl class="pv-mon-pairs">
        <div>
          <dt>ระบบปฏิบัติการ / สถาปัตยกรรม</dt>
          <dd>{{ pickInfo('os_name') }} · {{ pickInfo('arch') }}</dd>
        </div>
        <div>
          <dt>Kernel / Docker</dt>
          <dd>{{ pickInfo('kernel') }} · Docker {{ pickInfo('docker_version') }}</dd>
        </div>
        <div>
          <dt>หน่วยประมวลผล</dt>
          <dd>{{ pickInfo('cpu_model') }}</dd>
        </div>
        <div>
          <dt>อัปไทม์ (Uptime)</dt>
          <dd>{{ fmtDuration(host?.uptime_seconds) }}</dd>
        </div>
        <div>
          <dt>เวลาเครื่อง (NTP)</dt>
          <dd>
            <span class="pv-mon-pill" :class="ntpDisplay.tone">{{ ntpDisplay.text }}</span>
          </dd>
        </div>
        <div>
          <dt>Reboot ที่ต้องทำ</dt>
          <dd>
            <span class="pv-mon-pill" :class="host?.reboot_required ? 'warn' : ''">
              {{
                host?.reboot_required === null || host?.reboot_required === undefined
                  ? 'ไม่ทราบ'
                  : host.reboot_required
                    ? 'ต้องรีบูต'
                    : 'ไม่ต้อง'
              }}
            </span>
          </dd>
        </div>
        <div>
          <dt>OOM kills (ตัวนับสะสม)</dt>
          <dd>
            {{ fmtNum(host?.oom_kills) }}
            <span v-if="oomSessionDelta > 0" class="pv-mon-pill bad" style="margin-left: 6px">
              +{{ oomSessionDelta }} รอบนี้
            </span>
          </dd>
        </div>
        <div>
          <dt>File descriptors (เปิด / เพดาน)</dt>
          <dd>{{ fdDisplay }}</dd>
        </div>
      </dl>

      <div class="pv-mon-sub" style="display: flex; flex-wrap: wrap; gap: 12px">
        <span
          >เวลาค่าบนการ์ด (host.ts): <b>{{ fmtTimestampBkk(hostLatestTs, true) }}</b></span
        >
        <span
          >จุดสุดท้ายในกราฟ ({{ windowLabelTh(range) }}):
          <b>{{ fmtTimestampBkk(seriesLastTs, true) }}</b></span
        >
        <span
          >เวลาสเปกเครื่อง: <b>{{ fmtTimestampBkk(hostInfoTs, true) }}</b></span
        >
      </div>
    </section>

    <!-- A3.1 CPU, Load, Per-Core, RAM & Swap -->
    <div class="pv-mon-stats">
      <div class="pv-mon-stat">
        <span class="pv-mon-sub">CPU รวมล่าสุด</span>
        <strong>{{ fmtPct(host?.cpu_pct) }}</strong>
        <span class="pv-mon-sub">
          Load {{ fmtDecimal(host?.load1, 2) }} / {{ fmtDecimal(host?.load5, 2) }} /
          {{ fmtDecimal(host?.load15, 2) }}
        </span>
      </div>

      <div class="pv-mon-stat">
        <span class="pv-mon-sub">สัดส่วน CPU (User / Sys / IO / Steal)</span>
        <strong style="font-size: 16px">
          {{ fmtPct(host?.cpu_user) }} / {{ fmtPct(host?.cpu_system) }}
        </strong>
        <span class="pv-mon-sub">
          I/O wait {{ fmtPct(host?.cpu_iowait) }} · Steal {{ fmtPct(host?.cpu_steal) }}
        </span>
      </div>

      <div class="pv-mon-stat">
        <span class="pv-mon-sub">RAM ใช้งาน</span>
        <strong>{{ fmtPct(memPct) }}</strong>
        <span class="pv-mon-sub">
          {{ fmtBytes(host?.mem_used) }} / {{ fmtBytes(host?.mem_total) }}
        </span>
      </div>

      <div class="pv-mon-stat" data-testid="host-swap-card">
        <span class="pv-mon-sub">Swap</span>
        <strong>{{ swapStatus.label }}</strong>
        <span class="pv-mon-sub">
          {{ swapStatus.sub }} · In/Out {{ fmtBytes(host?.swap_in_bps) }}/s /
          {{ fmtBytes(host?.swap_out_bps) }}/s
        </span>
      </div>
    </div>

    <!-- กราฟ CPU + toggle แยกคอร์ + กราฟ RAM/Swap -->
    <div class="pv-mon-grid equal">
      <section class="pv-mon-card" data-testid="host-cpu-chart-card">
        <div class="pv-mon-card-head">
          <h2>แนวโน้ม CPU · {{ windowLabelTh(range) }}</h2>
          <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 13px">
            <input
              type="checkbox"
              :checked="perCore"
              data-testid="host-percore-toggle"
              @change="emit('update:perCore', ($event.target as HTMLInputElement).checked)"
            />
            แยก CPU รายแกน
          </label>
        </div>

        <p
          v-if="perCore && !hasPerCoreSeries"
          class="note"
          style="font-size: 13px"
          data-testid="host-percore-unavailable"
        >
          ช่วง <b>{{ windowLabelTh(range) }}</b> ไม่มีข้อมูลอนุกรมรายคอร์จากตัวเก็บข้อมูล
          (ดูอนุกรมรายคอร์ได้ใน 15 นาที หรือ 1 ชั่วโมง · หรือดูค่าล่าสุดด้านล่าง)
        </p>

        <div v-if="seriesLoading && !series" class="pv-mon-sub">กำลังโหลดกราฟ CPU…</div>
        <div v-else-if="seriesError && !series" class="note private">
          โหลดกราฟ CPU ไม่สำเร็จ · {{ seriesError }}
        </div>
        <PvMonitorChart
          v-else-if="!perCore || hasPerCoreSeries"
          :timestamps="series?.timestamps ?? []"
          :series="cpuSeries"
          unit="%"
          :y-min="0"
          :y-max="100"
          :resolution-seconds="series?.resolution_seconds ?? null"
          :format-value="(v) => `${v.toFixed(1)}%`"
          :empty-text="`ไม่มีข้อมูล CPU ในช่วง ${windowLabelTh(range)} (ไม่แทนด้วยช่วงอื่น)`"
          @hover-start="emit('hoverStart')"
          @hover-end="emit('hoverEnd')"
        />
      </section>

      <section class="pv-mon-card" data-testid="host-mem-chart-card">
        <div class="pv-mon-card-head">
          <h2>RAM &amp; Swap · {{ windowLabelTh(range) }}</h2>
          <span class="pv-mon-sub">
            Cache {{ fmtBytes(host?.mem_cache) }} · พร้อมใช้ {{ fmtBytes(host?.mem_available) }}
          </span>
        </div>

        <PvSegmentedBar :segments="memSegments" />

        <div v-if="seriesLoading && !series" class="pv-mon-sub">กำลังโหลดกราฟหน่วยความจำ…</div>
        <div v-else-if="seriesError && !series" class="note private">
          โหลดกราฟหน่วยความจำไม่สำเร็จ · {{ seriesError }}
        </div>
        <PvMonitorChart
          v-else
          :timestamps="series?.timestamps ?? []"
          :series="memSeries"
          unit="%"
          :y-min="0"
          :y-max="100"
          :resolution-seconds="series?.resolution_seconds ?? null"
          :format-value="(v) => `${v.toFixed(1)}%`"
          :empty-text="`ไม่มีข้อมูลหน่วยความจำในช่วง ${windowLabelTh(range)}`"
          @hover-start="emit('hoverStart')"
          @hover-end="emit('hoverEnd')"
        />
      </section>
    </div>

    <!-- CPU รายคอร์ล่าสุด -->
    <section class="pv-mon-card" data-testid="host-percore-bars">
      <div class="pv-mon-card-head">
        <h2>CPU รายคอร์ (ค่าล่าสุด)</h2>
        <span class="pv-mon-sub">{{ fmtTimestampBkk(hostLatestTs, true) }}</span>
      </div>
      <div v-if="host?.per_core && host.per_core.length > 0" class="pv-mon-pairs">
        <div v-for="(c, idx) in host.per_core" :key="c.core ?? idx" style="display: grid; gap: 6px">
          <div style="display: flex; justify-content: space-between; font-size: 13px">
            <span>Core {{ c.core ?? idx }}</span>
            <b>{{ fmtPct(c.pct) }}</b>
          </div>
          <div class="pv-mon-meter">
            <i
              :class="(c.pct ?? 0) >= 85 ? 'bad' : (c.pct ?? 0) >= 70 ? 'warn' : ''"
              :style="{ width: `${Math.min(Math.max(c.pct ?? 0, 0), 100)}%` }"
            />
          </div>
        </div>
      </div>
      <p v-else class="pv-mon-sub">ยังไม่มีข้อมูล CPU รายคอร์ล่าสุด</p>
    </section>

    <!-- A3.2 พื้นที่จัดเก็บ (Mount table โดยไม่รวมความจุซ้ำ) -->
    <section class="pv-mon-card" data-testid="host-disks-card">
      <div class="pv-mon-card-head">
        <h2>พื้นที่จัดเก็บรายจุดเมานต์</h2>
        <span class="pv-mon-sub">{{ forecastNote }}</span>
      </div>

      <div class="pv-mon-scroll">
        <table class="pv-mon-table">
          <thead>
            <tr>
              <th>จุดเมานต์</th>
              <th>อุปกรณ์ · ระบบไฟล์</th>
              <th>ใช้ไป</th>
              <th>ใช้แล้ว</th>
              <th>เหลือ</th>
              <th>ทั้งหมด</th>
              <th>Inode</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(d, idx) in host?.disks ?? []" :key="`${d.mount}-${d.source ?? ''}-${idx}`">
              <td>
                <code>{{ d.mount }}</code>
              </td>
              <td>{{ d.source ?? '—' }} · {{ d.fstype ?? '—' }}</td>
              <td>
                <div style="display: flex; align-items: center; gap: 8px">
                  <div class="pv-mon-meter" style="width: 72px">
                    <i
                      :class="
                        (d.used_pct ?? 0) >= 85 ? 'bad' : (d.used_pct ?? 0) >= 70 ? 'warn' : ''
                      "
                      :style="{ width: `${Math.min(Math.max(d.used_pct ?? 0, 0), 100)}%` }"
                    />
                  </div>
                  <span>{{ fmtPct(d.used_pct) }}</span>
                </div>
              </td>
              <td>{{ fmtBytes(d.used_bytes) }}</td>
              <td>{{ fmtBytes(d.free_bytes) }}</td>
              <td>{{ fmtBytes(d.total_bytes) }}</td>
              <td>{{ fmtPct(d.inode_pct) }}</td>
            </tr>
            <tr v-if="!host?.disks || host.disks.length === 0">
              <td colspan="7" class="pv-mon-sub" style="text-align: center">
                ยังไม่มีข้อมูลจุดเมานต์ดิสก์
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="pv-mon-sub">
        หลายจุดเมานต์อาจชี้อุปกรณ์จริงตัวเดียวกัน จึงแสดงแยกแถวและไม่นำความจุมาบวกรวมกัน
      </p>
    </section>

    <!-- A3.2 เครือข่าย (bits/s) & ดิสก์ I/O (bytes/s + IOPS) -->
    <div class="pv-mon-grid equal">
      <section class="pv-mon-card" data-testid="host-network-card">
        <div class="pv-mon-card-head">
          <h2>เครือข่าย (bits/s) · {{ windowLabelTh(range) }}</h2>
          <span class="pv-mon-sub">
            Rx {{ fmtBitsPerSecond(host?.net_rx_bps) }} · Tx
            {{ fmtBitsPerSecond(host?.net_tx_bps) }}
          </span>
        </div>

        <PvMonitorChart
          :timestamps="series?.timestamps ?? []"
          :series="netSeries"
          unit="bit/s"
          :resolution-seconds="series?.resolution_seconds ?? null"
          :format-value="(v) => fmtBitsPerSecond(v)"
          :empty-text="`ไม่มีข้อมูลเครือข่ายในช่วง ${windowLabelTh(range)}`"
          @hover-start="emit('hoverStart')"
          @hover-end="emit('hoverEnd')"
        />
      </section>

      <section class="pv-mon-card" data-testid="host-io-card">
        <div class="pv-mon-card-head">
          <h2>ดิสก์ I/O (Bytes/s) · {{ windowLabelTh(range) }}</h2>
          <span class="pv-mon-sub">
            อ่าน {{ fmtBytes(host?.io_read_bps) }}/s ({{ fmtDecimal(host?.io_read_iops, 1) }} IOPS)
            · เขียน {{ fmtBytes(host?.io_write_bps) }}/s ({{
              fmtDecimal(host?.io_write_iops, 1)
            }}
            IOPS)
          </span>
        </div>

        <PvMonitorChart
          :timestamps="series?.timestamps ?? []"
          :series="ioSeries"
          unit="B/s"
          :resolution-seconds="series?.resolution_seconds ?? null"
          :format-value="(v) => `${fmtBytes(v)}/s`"
          :empty-text="`ไม่มีข้อมูล Disk I/O ในช่วง ${windowLabelTh(range)}`"
          @hover-start="emit('hoverStart')"
          @hover-end="emit('hoverEnd')"
        />
      </section>
    </div>

    <!-- Interface สะสม & TCP States -->
    <section class="pv-mon-card" data-testid="host-ifaces-card">
      <div class="pv-mon-card-head">
        <h2>Interface เครือข่าย (อัตราปัจจุบันและยอดสะสม)</h2>
        <span class="pv-mon-sub">ยอดสะสมนับตั้งแต่เปิดเครื่อง</span>
      </div>

      <div class="pv-mon-scroll">
        <table class="pv-mon-table">
          <thead>
            <tr>
              <th>Interface</th>
              <th>Rx ปัจจุบัน</th>
              <th>Tx ปัจจุบัน</th>
              <th>รับสะสม</th>
              <th>ส่งสะสม</th>
              <th>Drops ↓ / ↑</th>
              <th>Errors ↓ / ↑</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="iface in host?.net ?? []" :key="iface.iface">
              <td>
                <b>{{ iface.iface }}</b>
              </td>
              <td>{{ fmtBitsPerSecond(iface.rx_bps) }}</td>
              <td>{{ fmtBitsPerSecond(iface.tx_bps) }}</td>
              <td>{{ fmtBytes(iface.rx_total) }}</td>
              <td>{{ fmtBytes(iface.tx_total) }}</td>
              <td>{{ fmtNum(iface.rx_drops) }} / {{ fmtNum(iface.tx_drops) }}</td>
              <td>{{ fmtNum(iface.rx_errs) }} / {{ fmtNum(iface.tx_errs) }}</td>
            </tr>
            <tr v-if="!host?.net || host.net.length === 0">
              <td colspan="7" class="pv-mon-sub" style="text-align: center">
                ยังไม่มีข้อมูล Interface
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <details v-if="tcpEntries.length > 0">
        <summary style="cursor: pointer; font-weight: 600; font-size: 14px">
          สถานะ TCP Sockets · รวม {{ fmtNum(host?.tcp?.total ?? 0) }} รายการ
        </summary>
        <dl class="pv-mon-pairs" style="margin-top: 10px">
          <div v-for="[stateKey, count] in tcpEntries" :key="stateKey">
            <dt>{{ stateKey }}</dt>
            <dd>{{ fmtNum(count) }}</dd>
          </div>
        </dl>
      </details>
    </section>
  </div>
</template>
