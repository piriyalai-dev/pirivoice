<script setup lang="ts">
import { computed } from 'vue'
import PvIcon, { type PvStrokeIconName } from '@/v2/icons/PvIcon.vue'
import PvSchoolTools from '@/v2/shell/PvSchoolTools.vue'
import { usePvBreakpoints } from '@/v2/composables/usePvBreakpoints'
import type { PvStudentNavItem } from '@/v2/composables/usePvNav'

const props = defineProps<{
  items: readonly PvStudentNavItem[]
  activeKey: PvStudentNavItem['key']
  hasWorkAccess: boolean
}>()

const emit = defineEmits<{
  navigate: [to: string]
  openCreate: []
  enterWork: []
  openPixel: []
  newIssue: []
  openSettings: []
}>()

const { isMobile760 } = usePvBreakpoints()

interface NavRenderEntry {
  id: string
  label: string
  icon: PvStrokeIconName
  isCreate: boolean
  isActive: boolean
  to?: string
}

const orderedEntries = computed<NavRenderEntry[]>(() => {
  const list: NavRenderEntry[] = props.items.map((item) => ({
    id: item.key,
    label: item.label,
    icon: item.icon,
    isCreate: false,
    isActive: props.activeKey === item.key,
    to: item.to,
  }))
  const createEntry: NavRenderEntry = {
    id: 'create',
    label: 'สร้าง',
    icon: 'plus',
    isCreate: true,
    isActive: false,
  }
  list.splice(isMobile760.value ? 2 : 4, 0, createEntry)
  return list
})

function onEntryClick(entry: NavRenderEntry) {
  if (entry.isCreate) {
    emit('openCreate')
  } else if (entry.to) {
    emit('navigate', entry.to)
  }
}
</script>

<template>
  <nav class="nav">
    <button
      v-for="entry in orderedEntries"
      :key="entry.id"
      type="button"
      :class="{
        create: entry.isCreate,
        on: !entry.isCreate && entry.isActive,
      }"
      @click="onEntryClick(entry)"
    >
      <PvIcon :name="entry.icon" />{{ entry.label }}
    </button>
  </nav>

  <div class="desk">
    <div v-if="hasWorkAccess" class="tools">
      <button type="button" class="row workBtn red" @click="emit('enterWork')">
        <PvIcon name="job" />พื้นที่ทำงาน
      </button>
    </div>

    <PvSchoolTools @open-pixel="emit('openPixel')" />

    <div class="tools">
      <button type="button" class="row" @click="emit('newIssue')">
        <PvIcon name="lock" />แจ้งเรื่อง
      </button>
      <button type="button" class="row" @click="emit('openSettings')">
        <PvIcon name="tune" />ตั้งค่าการแจ้งเตือน
      </button>
    </div>
  </div>
</template>
