<script setup lang="ts">
import AppChip from '@/components/ui/AppChip.vue'
import type { MonitorTabKey } from '@/types/monitor'

/**
 * 🗂️ แถบแท็บ 5 ตัวของหน้า /app/system
 * ⚠️ ใช้ `AppChip` row (เลื่อนแนวนอนได้) **ไม่ใช้ `AppTabs`** — AppTabs จำกัด 4 ตัว
 *    เพราะ 5–6 ตัวบนจอ 360dp จะตกบรรทัด (ดูคอมเมนต์ใน AppTabs.vue)
 */
defineProps<{
  tabs: Array<{ key: MonitorTabKey; label: string; count?: number }>
  modelValue: MonitorTabKey
}>()

const emit = defineEmits<{ 'update:modelValue': [value: MonitorTabKey] }>()
</script>

<template>
  <div class="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="หมวดของสถานะเซิร์ฟเวอร์">
    <AppChip
      v-for="t in tabs"
      :key="t.key"
      :label="t.label"
      :count="t.count"
      :active="t.key === modelValue"
      role="tab"
      :aria-selected="t.key === modelValue"
      @click="emit('update:modelValue', t.key)"
    />
  </div>
</template>
