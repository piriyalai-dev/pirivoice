<script setup lang="ts">
import { computed } from 'vue'

/**
 * ▬ แถบสัดส่วนแบบ linear segmented (สไตล์เดียวกับ `StatusStackedBar`)
 *
 * 🔴 ห้ามใช้ radial gauge/เข็มไมล์ — อ่านสัดส่วนสั้นกว่าและเรียงเทียบกันได้
 * ใช้ `flexGrow` แทน % ที่ปัดเศษ ⇒ ช่องว่างรวมเป็น 100% พอดี ไม่มีรอยต่อ
 */
const props = withDefaults(
  defineProps<{
    segments: Array<{ label: string; value: number; className: string }>
    total?: number
    heightClass?: string
  }>(),
  { heightClass: 'h-2' },
)

const sum = computed(() =>
  props.total !== undefined ? props.total : props.segments.reduce((acc, s) => acc + Math.max(s.value, 0), 0),
)

const visible = computed(() => props.segments.filter((s) => s.value > 0 && sum.value > 0))
</script>

<template>
  <div
    class="flex w-full overflow-hidden rounded-full bg-line"
    :class="props.heightClass"
    role="img"
    :aria-label="visible.map((s) => `${s.label} ${Math.round((s.value / sum) * 100)}%`).join(' · ')"
  >
    <span
      v-for="s in visible"
      :key="s.label"
      class="block h-full first:rounded-l-full last:rounded-r-full"
      :class="s.className"
      :style="{ flexGrow: s.value }"
      :title="`${s.label}: ${Math.round((s.value / sum) * 100)}%`"
    />
  </div>
</template>
