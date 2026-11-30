<script setup lang="ts">
import { computed } from 'vue'

/**
 * เครดิตท้ายหน้าแบบมินิมอล — ใช้ร่วมกันระหว่างหน้า Login และ "เพิ่มเติม"
 *
 * - เป็นเนื้อหาอย่างเดียว ไม่มี `<footer>` เอง — แต่ละหน้าใส่ shell ของตัวเอง
 * - พื้นโปร่งใสเสมอ (`bg-transparent`) — ห้ามโลโก้ / wordmark / การ์ดขาว / กรอบ pill
 * - สีใช้ design token เท่านั้น (`ink-3` ฐาน · `ink-2` ชื่อ · `line` ตัวคั่น)
 *   ⇒ ผ่าน WCAG AA และตรง docs/rules/frontend.md §6
 * - ใช้ `flex-wrap` (ไม่ใช่ flex-col) เพื่อให้อยู่บรรทัดเดียวที่ 360px
 *   ⇒ ความสูงรวม ~71px (ไม่เกิน 72px) ทั้งมือถือและเดสก์ท็อป
 */
defineProps<{
  /** แสดงลิงก์ "รายงานสถิติ" — เปิดเฉพาะบัญชีที่มีสิทธิ์ VIEW_DASHBOARD */
  showStats?: boolean
}>()

const year = computed(() => new Date().getFullYear())
</script>

<template>
  <div class="w-full select-none bg-transparent px-4 py-4 text-center">
    <!-- ลิงก์เสริม — Login ไม่ส่ง `showStats` จึงเหลือเฉพาะ "ติดต่อผู้ดูแลระบบ" -->
    <div
      class="mb-1.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-ink-3"
    >
      <RouterLink
        v-if="showStats"
        :to="{ name: 'dashboard' }"
        class="rounded transition-colors hover:text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        รายงานสถิติ
      </RouterLink>
      <span v-if="showStats" class="text-line" aria-hidden="true">·</span>
      <a
        href="mailto:singto1597@gmail.com"
        class="rounded transition-colors hover:text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        ติดต่อผู้ดูแลระบบ
      </a>
    </div>

    <!-- ลิขสิทธิ์ + ผู้พัฒนา — ไม่มีลิงก์ภายนอก/ไอคอน -->
    <div
      class="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-[11px] leading-normal text-ink-3"
    >
      <span>© {{ year }} PIRIvoice</span>
      <span class="text-line" aria-hidden="true">·</span>
      <span>พัฒนาโดย <a href="https://www.singto1597.xyz/" target="_blank" rel="noopener noreferrer" class="rounded font-medium text-ink-2 transition-colors hover:text-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">นายพัฒนพล สุธรรม</a></span>
    </div>
  </div>
</template>
