<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  containerGroupKey,
  containerPriorityRank,
  containerTone,
  decodeExitCode,
  fmtBytes,
  fmtNum,
  fmtPct,
  fmtTimestampBkk,
  matchesContainerFilter,
  redactSensitiveText,
  summarizeContainers,
  type ContainerFilterKey,
  type ContainerSortKey,
} from '@/utils/monitorFormat'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvSegmentedBar, { type PvSegment } from './PvSegmentedBar.vue'
import type {
  MonitorContainer,
  MonitorContainers,
  MonitorEvents,
  MonitorSnapshot,
  MonitorStorage,
} from '@/types/monitor'
import type { ContainerDrawerMode } from './PvSystemContainerDrawer.vue'

const props = withDefaults(
  defineProps<{
    snapshot: MonitorSnapshot | null
    containers: MonitorContainers | null
    storage: MonitorStorage | null
    events: MonitorEvents | null
    initialFilter?: string
    loading?: boolean
    error?: string
    isStale?: boolean
  }>(),
  { initialFilter: '', loading: false, error: '', isStale: false },
)

const emit = defineEmits<{
  openContainer: [id: string, mode: ContainerDrawerMode]
  retry: []
}>()

const query = ref('')
const filter = ref<ContainerFilterKey>(
  props.initialFilter === 'odd' ||
    props.initialFilter === 'running' ||
    props.initialFilter === 'exited' ||
    props.initialFilter === 'starting' ||
    props.initialFilter === 'unhealthy'
    ? props.initialFilter
    : 'all',
)
const sortBy = ref<ContainerSortKey>('state')
const grouped = ref(true)
const groupOpenMap = ref<Record<string, boolean>>({})

watch(
  () => props.initialFilter,
  (next) => {
    if (
      next === 'odd' ||
      next === 'running' ||
      next === 'exited' ||
      next === 'starting' ||
      next === 'unhealthy'
    ) {
      filter.value = next
    } else if (!next) {
      filter.value = 'all'
    }
  },
)

/** ใช้ชุดรายการเดียว (snapshot vs /containers ตามความใหม่) และไม่นำ host_info.container_running มาบวก */
const containerSource = computed<{
  items: MonitorContainer[]
  updatedAt: string | null
  stale: boolean
}>(() => {
  const apiList = props.containers
  const snap = props.snapshot
  if (apiList && apiList.items.length > 0) {
    const snapTime = snap?.updated_at ?? ''
    const apiTime = apiList.updated_at ?? ''
    if (!snap || snap.containers.length === 0 || !snapTime || apiTime >= snapTime) {
      return {
        items: apiList.items,
        updatedAt: apiList.updated_at,
        stale: apiList.stale || props.isStale,
      }
    }
  }
  return {
    items: snap?.containers ?? apiList?.items ?? [],
    updatedAt: snap?.updated_at ?? apiList?.updated_at ?? null,
    stale: Boolean(snap?.stale || apiList?.stale || props.isStale),
  }
})

const counts = computed(() => summarizeContainers(containerSource.value.items))

const hostInfoRunning = computed(() => {
  const v = props.snapshot?.host_info?.['container_running']
  return typeof v === 'number' && Number.isFinite(v) ? v : null
})

const filteredList = computed(() => {
  const q = query.value.trim().toLowerCase()
  const list = containerSource.value.items.filter((c) => {
    if (!matchesContainerFilter(c, filter.value)) return false
    if (!q) return true
    return [c.name, c.full_id, c.id, c.image, c.stack, c.project, c.service]
      .filter((v): v is string => Boolean(v))
      .some((v) => v.toLowerCase().includes(q))
  })

  return [...list].sort((a, b) => {
    if (sortBy.value === 'state') {
      const diff = containerPriorityRank(a) - containerPriorityRank(b)
      if (diff !== 0) return diff
      return a.name.localeCompare(b.name)
    }
    if (sortBy.value === 'name') {
      return a.name.localeCompare(b.name)
    }
    const av = a[sortBy.value] ?? -1
    const bv = b[sortBy.value] ?? -1
    return bv - av
  })
})

const containerGroups = computed(() => {
  const map = new Map<string, MonitorContainer[]>()
  for (const c of filteredList.value) {
    const key = grouped.value ? containerGroupKey(c) : 'ทุก Stack'
    const bucket = map.get(key)
    if (bucket) bucket.push(c)
    else map.set(key, [c])
  }
  return Array.from(map.entries()).map(([key, items], idx) => ({
    key,
    items,
    runningCount: items.filter((c) => c.state === 'running').length,
    exitedCount: items.filter((c) => c.state === 'exited').length,
    hasOddExit: items.some(
      (c) => c.state === 'exited' && c.exit_code !== null && c.exit_code !== 0,
    ),
    hasStarting: items.some((c) => c.health === 'starting'),
    hasUnhealthy: items.some((c) => c.health === 'unhealthy' || c.state === 'restarting'),
    defaultOpen: idx === 0,
  }))
})

function isGroupOpen(key: string, defaultOpen: boolean): boolean {
  if (query.value.trim() !== '' || filter.value !== 'all') return true
  if (key in groupOpenMap.value) return Boolean(groupOpenMap.value[key])
  return defaultOpen
}

function onGroupToggle(key: string, event: Event): void {
  const el = event.currentTarget as HTMLDetailsElement | null
  if (!el) return
  groupOpenMap.value = { ...groupOpenMap.value, [key]: el.open }
}

function clearFilters(): void {
  query.value = ''
  filter.value = 'all'
}

function showOddContainers(): void {
  filter.value = 'odd'
  query.value = ''
}

// ---------- Docker Storage: แยก snapshot.df สด vs fallback เก่า ----------
const activeDf = computed(() => props.snapshot?.df ?? props.storage?.df ?? null)
const dfIsFallbackStale = computed(() => !props.snapshot?.df && Boolean(props.storage?.df))

const storageRows = computed<
  Array<{
    key: string
    item: { bytes: number | null; reclaimable: number | null; count: number | null }
    tone: PvSegment['tone']
  }>
>(() => {
  const df = activeDf.value
  if (!df) return []
  return [
    { key: 'Images', item: df.images, tone: 'blue' },
    { key: 'Containers', item: df.containers, tone: 'mint' },
    { key: 'Volumes', item: df.volumes, tone: 'warn' },
    { key: 'Build cache', item: df.build_cache, tone: 'slate' },
  ]
})

const storageTotalBytes = computed(() =>
  storageRows.value.reduce((sum, r) => sum + (r.item.bytes ?? 0), 0),
)
const storageReclaimableBytes = computed(() =>
  storageRows.value.reduce((sum, r) => sum + (r.item.reclaimable ?? 0), 0),
)
const storageSegments = computed<PvSegment[]>(() =>
  storageRows.value.map((r) => ({
    label: r.key,
    value: r.item.bytes ?? 0,
    tone: r.tone,
  })),
)

function pillClassForContainer(c: MonitorContainer): string {
  const tone = containerTone(c)
  if (tone === 'ok') return 'ok'
  if (tone === 'warn') return 'warn'
  if (tone === 'danger') return 'bad'
  return ''
}

function statusLabel(c: MonitorContainer): string {
  if (c.state === 'exited') {
    const info = decodeExitCode(c.exit_code, c.oom_killed)
    return info ? `หยุด · ${info.label}` : 'หยุดทำงาน'
  }
  return c.health ? `${c.state} · ${c.health}` : c.state
}

function eventPillClass(severity: string): string {
  if (severity === 'critical') return 'bad'
  if (severity === 'warn') return 'warn'
  return 'blue'
}

function formatEventDetail(detail: Record<string, unknown>): string {
  const fromState = typeof detail?.from === 'string' ? detail.from : ''
  const toState = typeof detail?.to === 'string' ? detail.to : ''
  if (fromState && toState) return `${fromState} → ${toState}`
  const entries = Object.entries(detail ?? {}).slice(0, 4)
  if (!entries.length) return ''
  return redactSensitiveText(
    entries.map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' · '),
  )
}
</script>

<template>
  <div class="pv-mon" :class="{ 'pv-mon-stale': containerSource.stale }" data-testid="docker-tab">
    <PvEmpty
      v-if="error && containerSource.items.length === 0"
      mode="error"
      :message="error"
      @retry="emit('retry')"
    />

    <PvEmpty
      v-else-if="loading && containerSource.items.length === 0"
      mode="loading"
      message="กำลังโหลดรายการคอนเทนเนอร์…"
    />

    <template v-else>
      <!-- ยอดสรุปตาม scope จริง (ไม่อ่านจาก host_info.container_running) -->
      <section class="pv-mon-stats">
        <div class="pv-mon-stat">
          <span>ทำงาน</span>
          <strong>{{ fmtNum(counts.running) }}</strong>
          <small>
            ตรวจผ่าน {{ fmtNum(counts.healthy) }} · กำลังเริ่ม {{ fmtNum(counts.starting) }}
            <template v-if="counts.unhealthy > 0">
              · ผิดปกติ {{ fmtNum(counts.unhealthy) }}</template
            >
          </small>
        </div>

        <div class="pv-mon-stat">
          <span>ไม่มีผล Health Check</span>
          <strong>{{ fmtNum(counts.noHealth) }}</strong>
          <small>อยู่ในกลุ่มที่ทำงาน ({{ fmtNum(counts.running) }} ตัว)</small>
        </div>

        <div class="pv-mon-stat">
          <span>หยุดแล้ว</span>
          <strong>{{ fmtNum(counts.exited) }}</strong>
          <small>จบด้วยรหัส 0 จำนวน {{ fmtNum(counts.exitedClean) }} ตัว</small>
        </div>

        <div class="pv-mon-stat">
          <span>รหัสออกผิดปกติ</span>
          <strong>{{ fmtNum(counts.exitedOdd) }}</strong>
          <small>
            <template v-if="counts.exitedOdd > 0 && counts.oomCount === 0">
              Exit ≠ 0 · ไม่พบธง OOM
            </template>
            <template v-else
              >OOM {{ fmtNum(counts.oomCount) }} · รีสตาร์ท
              {{ fmtNum(counts.restarting) }}</template
            >
          </small>
        </div>
      </section>

      <div class="pv-mon-banner info">
        <strong>
          รายการตามสิทธิ์ที่ได้รับ ({{ fmtNum(counts.total) }} ตัว · เก็บเมื่อ
          {{ fmtTimestampBkk(containerSource.updatedAt, true) }})
        </strong>
        <span>
          คำนวณยอดจากรายการคอนเทนเนอร์ตามสิทธิ์จริง ไม่รวมบริการที่อยู่นอกขอบเขตสิทธิ์
          <template v-if="hostInfoRunning !== null && hostInfoRunning !== counts.running">
            · ข้อมูลสเปก host_info รายงานทำงาน {{ fmtNum(hostInfoRunning) }} ตัว (คนละรอบเก็บข้อมูล)
          </template>
        </span>
      </div>

      <!-- แถบค้นหา กรอง เรียง และแบ่งกลุ่ม -->
      <section class="pv-mon-card">
        <div class="pv-mon-tools">
          <input
            v-model="query"
            type="search"
            class="pv-mon-input"
            data-testid="docker-search-input"
            aria-label="ค้นหาคอนเทนเนอร์"
            placeholder="ค้นหาบริการ, Stack, Image หรือ ID…"
          />

          <select
            v-model="filter"
            class="pv-mon-select"
            data-testid="docker-filter-select"
            aria-label="กรองสถานะคอนเทนเนอร์"
          >
            <option value="all">ทุกสถานะ</option>
            <option value="running">ทำงาน</option>
            <option value="exited">หยุดแล้ว</option>
            <option value="odd">Exit ไม่ใช่ 0</option>
            <option value="starting">กำลังเริ่ม</option>
            <option value="unhealthy">Health ผิดปกติ</option>
          </select>

          <select
            v-model="sortBy"
            class="pv-mon-select"
            data-testid="docker-sort-select"
            aria-label="เรียงลำดับคอนเทนเนอร์"
          >
            <option value="state">สถานะก่อน (ปัญหา → ทำงาน → หยุด)</option>
            <option value="cpu_pct">CPU สูงสุด</option>
            <option value="mem_used">RAM สูงสุด</option>
            <option value="name">ชื่อ A–Z</option>
          </select>

          <label class="pv-mon-check">
            <input v-model="grouped" type="checkbox" />
            <span>แยก Stack</span>
          </label>
        </div>

        <div class="pv-mon-card-head" style="margin-top: 12px">
          <span class="pv-mon-sub">
            แสดง {{ fmtNum(filteredList.length) }} จาก {{ fmtNum(counts.total) }} ตัว
          </span>
          <div class="pv-mon-actions-inline">
            <button
              v-if="counts.exitedOdd > 0"
              type="button"
              class="pv-mon-btn-sm"
              @click="showOddContainers"
            >
              ดู Exit ≠ 0
            </button>
            <button
              v-if="query || filter !== 'all'"
              type="button"
              class="pv-mon-btn-sm"
              @click="clearFilters"
            >
              ล้างตัวกรอง
            </button>
          </div>
        </div>

        <div v-if="containerGroups.length" class="pv-mon" style="margin-top: 12px">
          <details
            v-for="grp in containerGroups"
            :key="grp.key"
            class="pv-mon-stack-group"
            :open="isGroupOpen(grp.key, grp.defaultOpen)"
            @toggle="onGroupToggle(grp.key, $event)"
          >
            <summary class="pv-mon-stack-summary">
              <span>{{ grp.key }}</span>
              <span v-if="grp.hasUnhealthy" class="pv-mon-pill bad">Health ผิดปกติ</span>
              <span v-if="grp.hasOddExit" class="pv-mon-pill warn">มี Exit ≠ 0</span>
              <span v-if="grp.hasStarting" class="pv-mon-pill blue">กำลังเริ่ม</span>
              <span class="pv-mon-sub">
                ทำงาน {{ grp.runningCount }} · หยุด {{ grp.exitedCount }}
              </span>
            </summary>

            <div class="pv-mon-sticky-scroll">
              <table class="pv-mon-table">
                <thead>
                  <tr>
                    <th>บริการ / ID</th>
                    <th>สถานะ</th>
                    <th>CPU</th>
                    <th>RAM</th>
                    <th>เริ่มใหม่ 24 ชม.</th>
                    <th>เริ่มเมื่อ</th>
                    <th>หยุดเมื่อ</th>
                    <th>ตรวจสอบ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="c in grp.items" :key="c.full_id ?? c.id">
                    <td>
                      <button
                        type="button"
                        class="pv-mon-link-btn"
                        @click="emit('openContainer', c.full_id ?? c.id, 'overview')"
                      >
                        {{ c.name }}
                      </button>
                      <div class="pv-mon-sub">
                        {{ c.id }}<template v-if="!grouped"> · {{ containerGroupKey(c) }}</template>
                      </div>
                    </td>
                    <td>
                      <span class="pv-mon-pill" :class="pillClassForContainer(c)">
                        {{ statusLabel(c) }}
                      </span>
                    </td>
                    <td>{{ fmtPct(c.cpu_pct) }}</td>
                    <td>
                      {{ fmtBytes(c.mem_used) }}
                      <div v-if="c.mem_pct !== null" class="pv-mon-sub">
                        {{ fmtPct(c.mem_pct) }}
                      </div>
                    </td>
                    <td>{{ fmtNum(c.restarts_24h) }}</td>
                    <td>{{ fmtTimestampBkk(c.started_at, true) }}</td>
                    <td>{{ fmtTimestampBkk(c.finished_at, true) }}</td>
                    <td>
                      <div class="pv-mon-actions-inline">
                        <button
                          type="button"
                          class="pv-mon-btn-sm"
                          :data-testid="`docker-logs-btn-${c.id}`"
                          @click="emit('openContainer', c.full_id ?? c.id, 'logs')"
                        >
                          Logs
                        </button>
                        <button
                          type="button"
                          class="pv-mon-btn-sm"
                          :data-testid="`docker-inspect-btn-${c.id}`"
                          @click="emit('openContainer', c.full_id ?? c.id, 'inspect')"
                        >
                          Inspect
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <PvEmpty
          v-else
          mode="empty"
          message="ไม่พบคอนเทนเนอร์ที่ตรงกัน ลองค้นหาด้วยชื่อสั้น ID หรือล้างตัวกรอง"
          style="margin-top: 12px"
        />
      </section>

      <!-- Docker Storage & Events -->
      <section class="pv-mon-grid">
        <article class="pv-mon-card">
          <div class="pv-mon-card-head">
            <div>
              <h2>พื้นที่ Docker (system df)</h2>
              <span class="pv-mon-sub">
                รวม {{ fmtBytes(storageTotalBytes) }} · คืนพื้นที่ได้
                {{ fmtBytes(storageReclaimableBytes) }}
              </span>
            </div>
            <span v-if="dfIsFallbackStale" class="pv-mon-pill warn">
              Snapshot ล่าสุดไม่มี df · แสดงข้อมูลเก่ากว่า
            </span>
            <span v-else-if="activeDf" class="pv-mon-pill ok">จาก Snapshot ปัจจุบัน</span>
          </div>

          <template v-if="activeDf">
            <PvSegmentedBar :segments="storageSegments" style="margin: 10px 0" />
            <div class="pv-mon-scroll">
              <table class="pv-mon-table">
                <thead>
                  <tr>
                    <th>ประเภท</th>
                    <th>จำนวน</th>
                    <th>ขนาดที่ใช้</th>
                    <th>คืนพื้นที่ได้</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in storageRows" :key="row.key">
                    <td>{{ row.key }}</td>
                    <td>{{ fmtNum(row.item.count) }}</td>
                    <td>{{ fmtBytes(row.item.bytes) }}</td>
                    <td>{{ fmtBytes(row.item.reclaimable) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <p v-else class="pv-mon-sub">
            ยังไม่มีข้อมูลพื้นที่ Docker ใน snapshot หรือ storage endpoint
          </p>
        </article>

        <article class="pv-mon-card">
          <div class="pv-mon-card-head">
            <h2>เหตุการณ์ Docker ล่าสุด</h2>
            <span class="pv-mon-sub">{{ fmtNum(events?.items.length ?? 0) }} รายการ</span>
          </div>

          <div v-if="(events?.items.length ?? 0) > 0">
            <div v-for="ev in events?.items ?? []" :key="ev.id" class="pv-mon-list-item">
              <div>
                <div class="pv-mon-badges">
                  <span class="pv-mon-pill" :class="eventPillClass(ev.severity)">{{
                    ev.kind
                  }}</span>
                  <strong>{{ ev.title }}</strong>
                </div>
                <div class="pv-mon-sub">
                  {{ ev.entity }}
                  <template v-if="formatEventDetail(ev.detail)">
                    · {{ formatEventDetail(ev.detail) }}
                  </template>
                </div>
              </div>
              <span class="pv-mon-sub">{{ fmtTimestampBkk(ev.ts, true) }}</span>
            </div>
          </div>
          <p v-else class="pv-mon-sub">ไม่มีการเปลี่ยนแปลงหรือเหตุการณ์ Docker ในช่วงเวลานี้</p>
        </article>
      </section>
    </template>
  </div>
</template>
