<script setup lang="ts">
import { computed } from 'vue'
import { fmtBytes, fmtPct } from '@/utils/monitorFormat'
import type { MonitorDiskEntry } from '@/types/monitor'

const props = defineProps<{ disks: MonitorDiskEntry[] }>()

const rows = computed(() =>
  [...props.disks].sort((a, b) => (b.used_pct ?? 0) - (a.used_pct ?? 0)),
)
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full min-w-[520px] text-left text-xs">
      <thead>
        <tr class="border-b border-line text-ink-3">
          <th class="py-2 pr-3 font-medium">mount</th>
          <th class="py-2 pr-3 font-medium">ระบบไฟล์</th>
          <th class="py-2 pr-3 text-right font-medium">ทั้งหมด</th>
          <th class="py-2 pr-3 text-right font-medium">เหลือ</th>
          <th class="py-2 pr-3 text-right font-medium">ใช้งาน</th>
          <th class="py-2 text-right font-medium">inode</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="d in rows" :key="d.mount" class="border-b border-line/60 last:border-0">
          <td class="py-2 pr-3 font-mono text-ink-1">{{ d.mount }}</td>
          <td class="py-2 pr-3 text-ink-3">{{ d.fstype ?? '—' }}</td>
          <td class="py-2 pr-3 text-right text-ink-2 tabular-nums">{{ fmtBytes(d.total_bytes) }}</td>
          <td class="py-2 pr-3 text-right text-ink-2 tabular-nums">{{ fmtBytes(d.free_bytes) }}</td>
          <td class="py-2 pr-3 text-right tabular-nums">
            <span class="inline-flex w-full max-w-[140px] items-center justify-end gap-2">
              <span class="h-1.5 w-16 overflow-hidden rounded-full bg-line">
                <span
                  class="block h-full rounded-full"
                  :class="(d.used_pct ?? 0) >= 85 ? 'bg-danger' : (d.used_pct ?? 0) >= 70 ? 'bg-warn' : 'bg-ink-2'"
                  :style="{ width: `${Math.min(d.used_pct ?? 0, 100)}%` }"
                ></span>
              </span>
              <span class="w-12 text-right" :class="(d.used_pct ?? 0) >= 85 ? 'font-semibold text-danger' : 'text-ink-1'">
                {{ fmtPct(d.used_pct) }}
              </span>
            </span>
          </td>
          <td class="py-2 text-right text-ink-3 tabular-nums">{{ fmtPct(d.inode_pct) }}</td>
        </tr>
        <tr v-if="rows.length === 0">
          <td colspan="6" class="py-4 text-center text-ink-3">ยังไม่มีข้อมูล mount</td>
        </tr>
      </tbody>
    </table>
    <p class="mt-2 text-[11px] text-ink-3">เฉพาะระบบไฟล์จริง (ext4/xfs/btrfs ฯลฯ) — pseudo filesystem ไม่นับ</p>
  </div>
</template>
