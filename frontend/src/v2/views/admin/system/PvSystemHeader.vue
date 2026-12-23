<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { fmtRelative, fmtTimestampBkk, windowLabelTh } from '@/utils/monitorFormat'
import type { MonitorEnvironmentInfo, MonitorTabSpec, MonitorWindow } from '@/types/monitor'

const props = defineProps<{
  environment: MonitorEnvironmentInfo
  hostname: string
  tabs: MonitorTabSpec[]
  activeTab: string
  range: MonitorWindow
  ranges: readonly MonitorWindow[]
  updatedAt: string | null
  lastSuccessAt: Date | null
  isPaused: boolean
  isFetching: boolean
  isStale: boolean
  partialErrors: string[]
  showControls?: boolean
}>()

const emit = defineEmits<{
  'update:activeTab': [tab: string]
  'update:range': [window: MonitorWindow]
  togglePause: []
  refresh: []
}>()

const tabStrip = ref<HTMLElement | null>(null)
const tabRefs = ref<HTMLButtonElement[]>([])

function revealActiveTab() {
  const strip = tabStrip.value
  const active = tabRefs.value[props.tabs.findIndex((tab) => tab.key === props.activeTab)]
  if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return
  const viewport = strip.getBoundingClientRect()
  const bounds = active.getBoundingClientRect()
  if (bounds.left < viewport.left) strip.scrollLeft += bounds.left - viewport.left
  else if (bounds.right > viewport.right) strip.scrollLeft += bounds.right - viewport.right
}

onMounted(revealActiveTab)
watch(() => props.activeTab, revealActiveTab, { flush: 'post' })

function setTabRef(el: unknown, index: number) {
  if (el instanceof HTMLButtonElement) {
    tabRefs.value[index] = el
  }
}

function onTabKeyDown(e: KeyboardEvent, index: number) {
  const len = props.tabs.length
  if (!len) return
  let nextIndex: number | null = null
  if (e.key === 'ArrowRight') nextIndex = (index + 1) % len
  else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + len) % len
  else if (e.key === 'Home') nextIndex = 0
  else if (e.key === 'End') nextIndex = len - 1
  if (nextIndex === null) return
  e.preventDefault()
  const target = props.tabs[nextIndex]
  if (!target) return
  emit('update:activeTab', target.key)
  tabRefs.value[nextIndex]?.focus({ preventScroll: true })
}
</script>

<template>
  <header class="pv-mon-head">
    <div class="pv-mon-title-row">
      <h1>สถานะเซิร์ฟเวอร์</h1>
      <span
        class="pv-mon-pill"
        :class="
          environment.key === 'production' ? 'ok' : environment.key === 'staging' ? 'blue' : ''
        "
        data-testid="mon-env-badge"
      >
        {{ environment.label }}
      </span>
      <span v-if="hostname" class="pv-mon-pill">{{ hostname }}</span>

      <div class="pv-mon-meta">
        <span>
          อัปเดตข้อมูล
          <b data-testid="mon-updated-at">{{ fmtTimestampBkk(updatedAt, true) }}</b>
          <template v-if="updatedAt"> ({{ fmtRelative(updatedAt) }})</template>
        </span>
        <span v-if="lastSuccessAt" class="pv-mon-sub">
          · รับล่าสุดในหน้านี้ {{ fmtTimestampBkk(lastSuccessAt.toISOString(), true) }}
        </span>
      </div>
    </div>

    <nav ref="tabStrip" class="pv-mon-tabs" role="tablist" aria-label="หมวดข้อมูลสถานะเซิร์ฟเวอร์">
      <button
        v-for="(item, idx) in tabs"
        :key="item.key"
        :ref="(el) => setTabRef(el, idx)"
        type="button"
        role="tab"
        :aria-selected="activeTab === item.key"
        :tabindex="activeTab === item.key ? 0 : -1"
        :class="{ active: activeTab === item.key }"
        :data-tab="item.key"
        @click="emit('update:activeTab', item.key)"
        @keydown="onTabKeyDown($event, idx)"
      >
        <span :class="{ 'tab-label-full': Boolean(item.mobileLabel) }">{{ item.label }}</span>
        <span v-if="item.mobileLabel" class="tab-label-short">{{ item.mobileLabel }}</span>
        <span
          v-if="item.badgeCount && item.badgeCount > 0"
          class="pv-mon-pill"
          :class="item.badgeTone ?? 'warn'"
        >
          {{ item.badgeCount }}
        </span>
      </button>
    </nav>

    <div v-if="showControls !== false" class="pv-mon-controls">
      <label>
        ช่วงข้อมูล
        <select
          aria-label="ช่วงข้อมูล"
          data-testid="mon-window-select"
          :value="range"
          @change="
            emit('update:range', ($event.target as HTMLSelectElement).value as MonitorWindow)
          "
        >
          <option v-for="w in ranges" :key="w" :value="w">{{ windowLabelTh(w) }}</option>
        </select>
      </label>

      <button
        type="button"
        class="pv-mon-btn"
        :class="{ active: isPaused }"
        data-testid="mon-pause-btn"
        @click="emit('togglePause')"
      >
        {{ isPaused ? 'อ่านต่อ' : 'พักการอ่าน' }}
      </button>

      <button
        type="button"
        class="pv-mon-btn"
        :disabled="isFetching"
        data-testid="mon-refresh-btn"
        @click="emit('refresh')"
      >
        {{ isFetching ? 'กำลังอัปเดต…' : '↻ รีเฟรช' }}
      </button>

      <span v-if="isPaused" class="pv-mon-pill warn" role="status"> พักการอัปเดตอัตโนมัติ </span>
      <span v-else-if="isStale" class="pv-mon-pill bad" role="status">
        ข้อมูลเก่า · ติดต่อไม่ได้หลายรอบ
      </span>
    </div>

    <div
      v-if="partialErrors.length > 0"
      class="note private"
      role="status"
      data-testid="mon-partial-warning"
    >
      <b>ข้อมูลบางส่วนอัปเดตไม่สำเร็จ</b> · {{ partialErrors.join(' · ') }}
      <span class="pv-mon-sub"> (ยังคงแสดงข้อมูลชุดอื่นที่อ่านได้ตามจริง)</span>
    </div>
  </header>
</template>
