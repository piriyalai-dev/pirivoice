<script setup lang="ts">
import { computed, ref } from 'vue'
import SegmentedBar from './SegmentedBar.vue'
import ContainerTable from './ContainerTable.vue'
import ContainerCardList from './ContainerCardList.vue'
import { fmtBytes, fmtRelative } from '@/utils/monitorFormat'
import type { MonitorContainer, MonitorDf } from '@/types/monitor'

/**
 * 🐳 แท็บ Docker & Services — ทุก container บนเครื่อง (PIRIvoice prod/staging,
 * pixelstand/card-stunt, traefik, ระบบเทส, ตัวที่ exited) + docker system df
 */
const props = defineProps<{
  containers: MonitorContainer[]
  df: MonitorDf | null
  updatedAt: string | null
  stale: boolean
}>()

const emit = defineEmits<{
  select: [c: MonitorContainer]
  logs: [c: MonitorContainer]
}>()

const query = ref('')

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return props.containers
  return props.containers.filter((c) =>
    [c.name, c.image, c.stack, c.project, c.service]
      .filter((v): v is string => Boolean(v))
      .some((v) => v.toLowerCase().includes(q)),
  )
})

const counts = computed(() => {
  const running = props.containers.filter((c) => c.state === 'running').length
  const restarting = props.containers.filter((c) => c.state === 'restarting').length
  const exited = props.containers.filter((c) => c.state === 'exited').length
  return { running, restarting, exited, total: props.containers.length }
})

const storageSegments = computed(() => {
  const df = props.df
  if (!df) return []
  return [
    { label: 'Images', value: df.images.bytes ?? 0, className: 'bg-ink-1' },
    { label: 'Containers', value: df.containers.bytes ?? 0, className: 'bg-stone-400' },
    { label: 'Volumes', value: df.volumes.bytes ?? 0, className: 'bg-stone-300' },
    { label: 'Build cache', value: df.build_cache.bytes ?? 0, className: 'bg-stone-200' },
  ]
})

const reclaimable = computed(() => {
  const df = props.df
  if (!df) return null
  return (
    (df.images.reclaimable ?? 0) +
    (df.containers.reclaimable ?? 0) +
    (df.volumes.reclaimable ?? 0) +
    (df.build_cache.reclaimable ?? 0)
  )
})

const totalDf = computed(() => {
  const df = props.df
  if (!df) return 0
  return (
    (df.images.bytes ?? 0) +
    (df.containers.bytes ?? 0) +
    (df.volumes.bytes ?? 0) +
    (df.build_cache.bytes ?? 0)
  )
})
</script>

<template>
  <div class="space-y-4">
    <!-- แถบสรุป: สถานะ + docker system df -->
    <div class="grid gap-3 lg:grid-cols-2">
      <div class="rounded-2xl border border-line bg-surface p-4">
        <p class="mb-2 text-xs text-ink-3">สถานะ container ทั้งเครื่อง</p>
        <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span class="text-sm text-ink-1"><b class="tabular-nums">{{ counts.running }}</b> ทำงาน</span>
          <span class="text-sm" :class="counts.restarting > 0 ? 'text-warn' : 'text-ink-2'">
            <b class="tabular-nums">{{ counts.restarting }}</b> รีสตาร์ท
          </span>
          <span class="text-sm text-ink-2"><b class="tabular-nums">{{ counts.exited }}</b> หยุดแล้ว</span>
          <span class="text-xs text-ink-3">รวม {{ counts.total }} · {{ fmtRelative(updatedAt) }}</span>
        </div>
      </div>
      <div class="rounded-2xl border border-line bg-surface p-4">
        <div class="mb-2 flex items-baseline justify-between gap-2">
          <p class="text-xs text-ink-3">docker system df</p>
          <p class="text-[11px] text-ink-3 tabular-nums">
            รวม {{ fmtBytes(totalDf) }}
            <span v-if="reclaimable" class="text-warn">· คืนได้ ~{{ fmtBytes(reclaimable) }}</span>
          </p>
        </div>
        <SegmentedBar v-if="df" :segments="storageSegments" heightClass="h-2" />
        <div v-if="df" class="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-ink-3 tabular-nums sm:grid-cols-4">
          <span>Images {{ fmtBytes(df.images.bytes) }}</span>
          <span>Containers {{ fmtBytes(df.containers.bytes) }}</span>
          <span>Volumes {{ fmtBytes(df.volumes.bytes) }}</span>
          <span>Build cache {{ fmtBytes(df.build_cache.bytes) }}</span>
        </div>
        <p v-else class="text-[11px] text-ink-3">ยังไม่มีข้อมูล (collector อัปเดตทุก 15 นาที)</p>
      </div>
    </div>

    <!-- ค้นหา + ตาราง -->
    <div class="rounded-2xl border border-line bg-surface p-4">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-bold text-ink-1">Container ทั้งหมด</h2>
        <label class="flex h-9 items-center gap-2 rounded-full border border-line bg-canvas px-3">
          <i class="bi bi-search text-xs text-ink-3"></i>
          <input
            v-model="query"
            type="search"
            placeholder="ค้นหาชื่อ / image / stack"
            class="w-48 bg-transparent text-xs text-ink-1 outline-none placeholder:text-ink-3"
          />
        </label>
      </div>
      <ContainerTable
        class="hidden md:block"
        :containers="filtered"
        @select="emit('select', $event)"
        @logs="emit('logs', $event)"
      />
      <ContainerCardList class="md:hidden" :containers="filtered" @select="emit('select', $event)" />
      <p v-if="stale" class="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[11px] text-warn">
        ข้อมูลอาจไม่เป็นปัจจุบัน — เชื่อมต่อ collector ไม่ได้
      </p>
      <p class="mt-3 text-[11px] text-ink-3">
        ค่าพื้นที่จาก Docker API เป็นค่าประมาณ · แสดงทุก stack บนเครื่อง (ไม่จำกัดเฉพาะ PIRIvoice)
      </p>
    </div>
  </div>
</template>
