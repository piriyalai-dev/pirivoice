<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import KpiCard from './KpiCard.vue'
import SegmentedBar from './SegmentedBar.vue'
import { getMonitorDb } from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import { fmtBytes, fmtNum, fmtPct } from '@/utils/monitorFormat'
import type { MonitorWindow } from '@/types/monitor'

/**
 * 🗄️ แท็บฐานข้อมูล (Phase 3) — connection pool, locks, slow queries, ตาราง/index
 * ⚠️ สถิติคิวรีมาจาก asyncpg query logger ของเราเอง (ไม่ต้องเปิด pg_stat_statements/รีสตาร์ท PG)
 */
const props = defineProps<{ window: MonitorWindow }>()

const poll = usePolling({ fetcher: () => getMonitorDb(props.window), intervalMs: 5000 })
onMounted(poll.start)
watch(
  () => props.window,
  () => {
    void poll.refresh()
  },
)

const db = poll.data
const conn = computed(() => db.value?.connections)
const expanded = ref<string | null>(null)

const connSegments = computed(() => {
  const c = conn.value
  if (!c) return []
  const free = Math.max(c.max_connections - c.total, 0)
  return [
    { label: 'active', value: c.active, className: 'bg-ink-1' },
    { label: 'idle in transaction', value: c.idle_in_transaction, className: 'bg-danger' },
    { label: 'idle', value: c.idle, className: 'bg-stone-300' },
    { label: 'ว่าง', value: free, className: 'bg-line' },
  ]
})

const cacheTone = computed(() =>
  db.value?.cache_hit_ratio !== null && db.value?.cache_hit_ratio !== undefined && db.value.cache_hit_ratio < 98
    ? 'warn'
    : 'neutral',
)

const hasLockIssue = computed(
  () => (db.value?.locks.length ?? 0) > 0 || (db.value?.long_queries.length ?? 0) > 0,
)

function indexHint(seq: number, idx: number, live: number): boolean {
  return live > 1000 && idx < seq
}

function toggle(hash: string): void {
  expanded.value = expanded.value === hash ? null : hash
}
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
      <KpiCard
        label="Connections"
        :value="conn ? `${conn.total}/${conn.max_connections}` : '—'"
        :sub="conn ? `active ${conn.active} · idle ${conn.idle} · idle-in-tx ${conn.idle_in_transaction}` : ''"
      >
        <template #footer>
          <div class="mt-2"><SegmentedBar :segments="connSegments" heightClass="h-1.5" /></div>
        </template>
      </KpiCard>
      <KpiCard
        label="App connection pool"
        :value="conn ? `${conn.pool_size}/${conn.pool_max}` : '—'"
        :sub="conn ? `ว่างใน pool ${conn.pool_idle} · backend 3 replica รวมสูงสุด ${conn.pool_max * 3}` : ''"
      />
      <KpiCard
        label="Buffer cache hit"
        :value="fmtPct(db?.cache_hit_ratio, 2)"
        :badge="cacheTone === 'warn' ? 'ต่ำกว่า 98%' : ''"
        :badge-tone="cacheTone"
        sub="เป้าหมาย > 99% — ต่ำกว่านี้แปลว่า RAM สำหรับ DB ไม่พอ"
      />
    </div>

    <section class="rounded-2xl border border-line bg-surface p-4">
      <h2 class="mb-2 text-sm font-bold text-ink-1">Lock / Query ค้าง</h2>
      <div v-if="hasLockIssue" class="space-y-2">
        <div v-for="q in db?.locks ?? []" :key="`lock-${q.pid}`" class="rounded-xl border border-danger/30 bg-danger-soft/50 p-2.5">
          <p class="text-xs font-semibold text-danger">
            PID {{ q.pid }} รอ Lock{{ q.wait_ms ? ` · ${Math.round(q.wait_ms)} ms` : '' }}
            <span v-if="q.blocked_by.length">· blocked by {{ q.blocked_by.join(', ') }}</span>
          </p>
          <p class="mt-1 truncate font-mono text-[11px] text-ink-2">{{ q.query }}</p>
        </div>
        <div v-for="q in db?.long_queries ?? []" :key="`long-${q.pid}`" class="rounded-xl border border-warn/30 bg-warn-soft/50 p-2.5">
          <p class="text-xs font-semibold text-warn">
            PID {{ q.pid }} รันค้าง{{ q.wait_ms ? ` ${(q.wait_ms / 1000).toFixed(1)} วิ` : '' }}
          </p>
          <p class="mt-1 truncate font-mono text-[11px] text-ink-2">{{ q.query }}</p>
        </div>
      </div>
      <p v-else class="text-xs text-ink-3">ไม่มี Query ค้างหรือ Deadlock</p>
    </section>

    <section class="rounded-2xl border border-line bg-surface p-4">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-sm font-bold text-ink-1">Query ที่หนักที่สุด</h2>
        <p class="text-[11px] text-ink-3">รวมตามรูปคิวรี (parameter ถูก normalize) ในช่วงที่เลือก</p>
      </div>
      <div v-if="(db?.top_queries.length ?? 0) > 0" class="divide-y divide-line/70">
        <div v-for="q in db?.top_queries ?? []" :key="q.query_hash">
          <button type="button" class="flex w-full items-baseline gap-3 py-2 text-left" @click="toggle(q.query_hash)">
            <span class="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-1">{{ q.sample }}</span>
            <span class="shrink-0 text-[11px] text-ink-3 tabular-nums">
              {{ fmtNum(q.calls) }} ครั้ง · เฉลี่ย {{ q.mean_ms }} ms · รวม {{ (q.total_ms / 1000).toFixed(1) }} s
            </span>
          </button>
          <p v-if="expanded === q.query_hash" class="mb-2 whitespace-pre-wrap break-words rounded-lg bg-canvas p-2 font-mono text-[11px] text-ink-2">
            {{ q.sample }}
          </p>
        </div>
      </div>
      <p v-else class="text-xs text-ink-3">ยังไม่มีสถิติคิวรี — ระบบจะเริ่มเก็บหลังมี traffic</p>
    </section>

    <section class="rounded-2xl border border-line bg-surface p-4">
      <h2 class="mb-2 text-sm font-bold text-ink-1">ตารางใหญ่ที่สุด &amp; สุขภาพ index</h2>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[560px] text-left text-xs">
          <thead>
            <tr class="border-b border-line text-ink-3">
              <th class="py-2 pr-3 font-medium">ตาราง</th>
              <th class="py-2 pr-3 text-right font-medium">ขนาด</th>
              <th class="py-2 pr-3 text-right font-medium">Seq scan</th>
              <th class="py-2 pr-3 text-right font-medium">Index scan</th>
              <th class="py-2 text-right font-medium">แถว</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in db?.tables ?? []" :key="t.name" class="border-b border-line/60 last:border-0">
              <td class="py-2 pr-3 font-mono text-[11px] text-ink-1">
                {{ t.name }}
                <span
                  v-if="indexHint(t.seq_scan, t.idx_scan, t.live_tup)"
                  class="ml-1 rounded bg-warn-soft px-1.5 py-0.5 text-[10px] font-semibold text-warn"
                >ควรเช็ก index</span>
              </td>
              <td class="py-2 pr-3 text-right text-ink-2 tabular-nums">{{ fmtBytes(t.total_bytes) }}</td>
              <td class="py-2 pr-3 text-right text-ink-2 tabular-nums">{{ fmtNum(t.seq_scan) }}</td>
              <td class="py-2 pr-3 text-right text-ink-2 tabular-nums">{{ fmtNum(t.idx_scan) }}</td>
              <td class="py-2 text-right text-ink-2 tabular-nums">{{ fmtNum(t.live_tup) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
