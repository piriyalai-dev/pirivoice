<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  fmtBytes,
  fmtDecimal,
  fmtNum,
  fmtPct,
  redactSensitiveText,
  windowLabelTh,
} from '@/utils/monitorFormat'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvSegmentedBar, { type PvSegment } from './PvSegmentedBar.vue'
import type { MonitorDb, MonitorWindow } from '@/types/monitor'

type QuerySortKey = 'total_ms' | 'mean_ms' | 'max_ms' | 'calls' | 'errors'

const props = withDefaults(
  defineProps<{
    range: MonitorWindow
    db: MonitorDb | null
    loading?: boolean
    error?: string
    isStale?: boolean
  }>(),
  { loading: false, error: '', isStale: false },
)

const emit = defineEmits<{ retry: [] }>()

const sortKey = ref<QuerySortKey>('total_ms')
const expandedHash = ref<string | null>(null)

const conn = computed(() => props.db?.connections ?? null)

const connSegments = computed<PvSegment[]>(() => {
  const c = conn.value
  if (!c) return []
  const free = Math.max(c.max_connections - c.total, 0)
  return [
    { label: 'Active', value: c.active, tone: 'blue' },
    { label: 'Idle in tx', value: c.idle_in_transaction, tone: 'bad' },
    { label: 'Idle', value: c.idle, tone: 'slate' },
    { label: 'ว่าง', value: free, tone: 'line' },
  ]
})

const cacheWarn = computed(() => {
  const r = props.db?.cache_hit_ratio
  return r !== null && r !== undefined && r < 98
})

const sortedQueries = computed(() => {
  const items = [...(props.db?.top_queries ?? [])]
  return items.sort((a, b) => (b[sortKey.value] ?? 0) - (a[sortKey.value] ?? 0))
})

const sortedTables = computed(() =>
  [...(props.db?.tables ?? [])].sort((a, b) => b.total_bytes - a.total_bytes),
)

const hasLockOrLong = computed(
  () => (props.db?.locks.length ?? 0) > 0 || (props.db?.long_queries.length ?? 0) > 0,
)

function needsIndexCheck(seqScan: number, idxScan: number, liveTup: number): boolean {
  return liveTup > 1000 && idxScan < seqScan
}

function toggleQuery(hash: string): void {
  expandedHash.value = expandedHash.value === hash ? null : hash
}
</script>

<template>
  <div class="pv-mon" :class="{ 'pv-mon-stale': isStale }" data-testid="db-tab">
    <PvEmpty v-if="error && !db" mode="error" :message="error" @retry="emit('retry')" />

    <PvEmpty
      v-else-if="loading && !db"
      mode="loading"
      message="กำลังโหลดข้อมูลฐานข้อมูล PostgreSQL…"
    />

    <template v-else-if="db">
      <!-- KPI Cards -->
      <section class="pv-mon-stats">
        <div class="pv-mon-stat">
          <span>การเชื่อมต่อ DB</span>
          <strong>{{
            conn ? `${fmtNum(conn.total)} / ${fmtNum(conn.max_connections)}` : '—'
          }}</strong>
          <small v-if="conn">
            Active {{ fmtNum(conn.active) }} · Idle {{ fmtNum(conn.idle) }} · Idle-in-tx
            {{ fmtNum(conn.idle_in_transaction) }}
          </small>
          <PvSegmentedBar v-if="conn" :segments="connSegments" style="margin-top: 6px" />
        </div>

        <div class="pv-mon-stat">
          <span>App Connection Pool (ต่อ 1 Replica)</span>
          <strong>{{ conn ? `${fmtNum(conn.pool_size)} / ${fmtNum(conn.pool_max)}` : '—' }}</strong>
          <small v-if="conn">
            ว่างใน pool {{ fmtNum(conn.pool_idle) }} · วัดจาก backend replica ที่ตอบคำขอนี้
          </small>
        </div>

        <div class="pv-mon-stat">
          <span>Buffer Cache Hit</span>
          <strong>{{ fmtPct(db.cache_hit_ratio, 2) }}</strong>
          <small>
            <span v-if="cacheWarn" class="pv-mon-pill warn">ต่ำกว่า 98%</span>
            เทียบกับพฤติกรรมปกติของระบบ
          </small>
        </div>

        <div class="pv-mon-stat">
          <span>Locks / คำสั่งค้างนาน</span>
          <strong>{{ fmtNum(db.locks.length) }} / {{ fmtNum(db.long_queries.length) }}</strong>
          <small
            >Lock {{ fmtNum(db.locks.length) }} · Long query
            {{ fmtNum(db.long_queries.length) }}</small
          >
        </div>
      </section>

      <!-- Locks และ Long Queries -->
      <section class="pv-mon-card">
        <div class="pv-mon-card-head">
          <h2>Locks และคำสั่งค้างนาน (สถานะสด)</h2>
          <span class="pv-mon-sub">ตรวจสอบ Deadlock หรือคำสั่งที่รันค้าง</span>
        </div>

        <div v-if="hasLockOrLong" class="pv-mon">
          <div v-for="lk in db.locks" :key="`lock-${lk.pid}`" class="pv-mon-banner bad">
            <strong>
              PID {{ lk.pid }} รอ Lock
              <template v-if="lk.wait_ms !== null">
                · {{ fmtNum(Math.round(lk.wait_ms)) }} ms</template
              >
              <template v-if="lk.blocked_by.length">
                · ถูกบล็อกโดย {{ lk.blocked_by.join(', ') }}</template
              >
            </strong>
            <span>{{ redactSensitiveText(lk.query) }}</span>
          </div>

          <div v-for="lq in db.long_queries" :key="`long-${lq.pid}`" class="pv-mon-banner warn">
            <strong>
              PID {{ lq.pid }} รันค้าง
              <template v-if="lq.wait_ms !== null">
                · {{ fmtDecimal(lq.wait_ms / 1000, 1) }} วินาที</template
              >
            </strong>
            <span>{{ redactSensitiveText(lq.query) }}</span>
          </div>
        </div>

        <p v-else class="pv-mon-sub">ไม่มี Lock ค้างหรือ Long Query ในขณะนี้</p>
      </section>

      <!-- Top Queries (Normalized fingerprint) -->
      <section class="pv-mon-card">
        <div class="pv-mon-card-head">
          <div>
            <h2>คำสั่ง SQL ที่ใช้เวลามากที่สุด ({{ fmtNum(sortedQueries.length) }} รูปแบบ)</h2>
            <span class="pv-mon-sub">
              ช่วง {{ windowLabelTh(range) }} · พารามิเตอร์ถูก normalize เป็น $n
              เพื่อไม่เผยค่าจริงใน SQL ดิบ
            </span>
          </div>
          <select
            v-model="sortKey"
            class="pv-mon-select"
            data-testid="db-query-sort"
            aria-label="เรียงคำสั่ง SQL"
          >
            <option value="total_ms">เรียงตามเวลารวมสูงสุด</option>
            <option value="mean_ms">เรียงตามเวลาเฉลี่ย</option>
            <option value="max_ms">เรียงตามเวลาสูงสุดต่อครั้ง</option>
            <option value="calls">เรียงตามจำนวนครั้ง</option>
            <option value="errors">เรียงตามข้อผิดพลาด</option>
          </select>
        </div>

        <div v-if="sortedQueries.length" class="pv-mon-scroll">
          <table class="pv-mon-table">
            <thead>
              <tr>
                <th>รูปแบบคำสั่ง (Query Hash)</th>
                <th>จำนวนครั้ง</th>
                <th>เวลารวม</th>
                <th>เฉลี่ย</th>
                <th>สูงสุด</th>
                <th>ผิดพลาด</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="q in sortedQueries" :key="q.query_hash">
                <tr>
                  <td>
                    <button
                      type="button"
                      class="pv-mon-link-btn"
                      :aria-expanded="expandedHash === q.query_hash"
                      @click="toggleQuery(q.query_hash)"
                    >
                      {{ q.query_hash }}
                    </button>
                  </td>
                  <td>{{ fmtNum(q.calls) }}</td>
                  <td>{{ fmtDecimal(q.total_ms, 1) }} ms</td>
                  <td>{{ fmtDecimal(q.mean_ms, 2) }} ms</td>
                  <td>{{ fmtDecimal(q.max_ms, 1) }} ms</td>
                  <td>
                    <span v-if="q.errors > 0" class="pv-mon-pill bad">{{ fmtNum(q.errors) }}</span>
                    <span v-else>0</span>
                  </td>
                </tr>
                <tr v-if="expandedHash === q.query_hash">
                  <td colspan="6">
                    <pre class="pv-mon-code-block">{{ redactSensitiveText(q.sample) }}</pre>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <p v-else class="pv-mon-sub">ยังไม่มีสถิติคำสั่ง SQL ในช่วง {{ windowLabelTh(range) }}</p>
      </section>

      <!-- Table Sizes & Index Scans -->
      <section class="pv-mon-card">
        <div class="pv-mon-card-head">
          <h2>ขนาดตารางและสถิติ Scan ({{ fmtNum(sortedTables.length) }} ตาราง)</h2>
          <span class="pv-mon-sub">
            ค่าขนาดและการเชื่อมต่อเป็นค่าสถานะปัจจุบัน (ต่างจาก Top Queries ที่กรองตามช่วง
            {{ windowLabelTh(range) }})
          </span>
        </div>

        <div v-if="sortedTables.length" class="pv-mon-scroll">
          <table class="pv-mon-table">
            <thead>
              <tr>
                <th>ตาราง</th>
                <th>ขนาดรวม</th>
                <th>แถวโดยประมาณ</th>
                <th>Seq scan</th>
                <th>Index scan</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in sortedTables" :key="t.name">
                <td>
                  {{ t.name }}
                  <span
                    v-if="needsIndexCheck(t.seq_scan, t.idx_scan, t.live_tup)"
                    class="pv-mon-pill warn"
                  >
                    ควรตรวจ index
                  </span>
                </td>
                <td>{{ fmtBytes(t.total_bytes) }}</td>
                <td>{{ fmtNum(t.live_tup) }}</td>
                <td>{{ fmtNum(t.seq_scan) }}</td>
                <td>{{ fmtNum(t.idx_scan) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="pv-mon-sub">ไม่มีข้อมูลตารางในฐานข้อมูล</p>
      </section>
    </template>
  </div>
</template>
