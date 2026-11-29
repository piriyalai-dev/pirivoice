<!-- eslint-disable vue/multi-word-component-names -- 'SchoolSystemsCard' = ชื่อที่อ่านออกตรงตัว -->
<script setup lang="ts">
/**
 * 🏫 เมนูลัดไประบบอื่นของโรงเรียน (หน้าแรก)
 *
 * **ทำไมต้องมี:** โรงเรียนมีระบบอื่นที่นักเรียนต้องใช้ทุกวันอยู่หลายตัว แต่เดิมไม่มี
 * ทางไปจากในแอปเลย ⇒ ต้องจำ URL เอง หรือไปหาจากเว็บโรงเรียน
 *
 * **ทำไมเป็น "การ์ดนิ่ง" ไม่ยิง API:** ปลายทางเหล่านี้เป็นข้อมูลคงที่ (ดู
 * `constants/schoolSystems.ts`) ⇒ ไม่มี state ไม่มี loading ไม่มี error ให้จัดการ
 * และที่สำคัญคือ **การ์ดนี้ยังขึ้นแม้ API ของ PIRIvoice ล่ม** ซึ่งเป็นสิ่งที่ต้องการ —
 * ปัญหาของระบบเราไม่ควรตัดทางออกไปหาระบบอื่นของโรงเรียน
 *
 * **ตำแหน่ง:** อยู่ *ใต้* ประกาศโรงเรียน ใน `Home.vue` — เจ้าของระบบกำหนดว่า
 * "กดง่าย ไม่อยู่ลึก แต่ไม่อยู่บนเกินจนบังสิ่งสำคัญ" ⇒ จึงไม่แย่งที่กับบล็อกที่ต้อง
 * ลงมือทำ (รอฉันตอบ / โหวต / กิจกรรมใกล้ปิดรับ) ที่ต้องอยู่บนสุดของหน้า
 *
 * ⚠️ **เปิดในแท็บเดิม ไม่มี `target="_blank"`** — เจ้าของระบบสั่งไว้ ("ตอนเปิดบนแอพ
 *    จะได้เนียนไปกับระบบเรา") ⇒ ห้ามเติม `target="_blank"` / `rel="noopener"` กลับ
 *    ด้วยความเคยชิน เพราะการติดตั้งเป็น PWA จะเปิดเป็นหน้าต่างใหม่ที่หลุดจากแอป
 *    ⇒ มือถือจะรู้สึกเหมือนถูกเตะออก และผู้ใช้กดย้อนกลับไม่ได้ตามที่คาด
 *    (มีเทสต์ล็อกไว้ว่าต้องไม่มี `target` — `__tests__/schoolSystems.spec.ts`)
 *
 * 🌟 **เลย์เอาต์ 2×2 (Grid):** "ระบบดูแล" กินเต็ม 2 แถวฝั่งซ้าย (`row-span-2`) ·
 *    "Pixel แปรอักษร" (ปลายทางในแอป = RouterLink) ฝั่งขวาบน · "เว็บโรงเรียน" ฝั่งขวาล่าง
 *    ⇒ สองการ์ดขวาแบ่งความสูงครึ่งหนึ่งอย่างสมมาตร (grid `grid-rows-2` + stretch)
 *
 * ⚠️ **ห้ามใส่ `justify-center` ที่ตัวไทล์** — ไทล์มีจำนวนบรรทัดชื่อไม่เท่ากัน
 *    ⇒ ตัวเตี้ยกว่าจะถูกจัดกึ่งกลางแล้วไอคอนเยื้องกัน ซึ่งเห็นได้ชัด (บทเรียน `docs/skills.md`)
 */
import { RouterLink } from 'vue-router'
import AppCard from '@/components/ui/AppCard.vue'
import { EXTERNAL_NOTICE, SCHOOL_SYSTEMS } from '@/constants/schoolSystems'

const TILE_CLASS =
  'flex min-h-[104px] flex-col items-center justify-start gap-2 rounded-control border border-line bg-canvas px-2.5 py-3 text-center transition-colors hover:border-brand/40 hover:bg-brand-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2'
</script>

<template>
  <AppCard :padded="false">
    <div class="px-4 py-4">
      <p class="text-center text-xs font-bold text-ink-2">ระบบอื่นของโรงเรียน</p>
      <p class="mt-0.5 text-center text-[12px] font-medium text-ink-3">{{ EXTERNAL_NOTICE }}</p>

      <!-- ไทล์ 2×2 — "ระบบดูแล" row-span-2 ฝั่งซ้าย · Pixel + เว็บโรงเรียน เรียงฝั่งขวา
           ความสูงของสองแถวถูก grid แบ่งเท่า ๆ กัน ⇒ สองการ์ดขวาสมมาตรกันอัตโนมัติ

           ⚠️ `max-w-sm mx-auto` **จำเป็น ไม่ใช่ของประดับ** — คอลัมน์เนื้อหาจริงกว้างถึง
              `max-w-7xl` ลบ sidebar 264px = ~952px ⇒ ถ้าปล่อยให้กริดเต็มความกว้าง
              ไทล์จะแบนเกินไป · ที่ 360dp ค่านี้ไม่มีผล (พื้นที่จริงแคบกว่า max-w-sm) -->
      <div class="mx-auto mt-3 grid max-w-sm grid-cols-2 grid-rows-2 gap-3">
        <template v-for="s in SCHOOL_SYSTEMS" :key="s.key">
          <RouterLink
            v-if="s.kind === 'internal'"
            :to="s.to"
            :class="[TILE_CLASS, { 'row-span-2': s.key === 'ess' }]"
          >
            <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-surface text-brand">
              <i class="bi text-xl" :class="s.icon" aria-hidden="true"></i>
            </span>
            <span class="text-[13px] font-bold leading-snug text-ink-1">{{ s.label }}</span>
            <span class="sr-only"> — {{ s.hint }}</span>
          </RouterLink>

          <a
            v-else
            :href="s.url"
            :class="[TILE_CLASS, { 'row-span-2': s.key === 'ess' }]"
          >
            <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-surface text-brand">
              <i class="bi text-xl" :class="s.icon" aria-hidden="true"></i>
            </span>
            <span class="text-[13px] font-bold leading-snug text-ink-1">{{ s.label }}</span>
            <!-- ความหมายของลิงก์ต้องครบโดยไม่พึ่งสี/ไอคอน: บอกด้วยข้อความจริง
                 (ทั้ง `hint` ที่อธิบายว่าไประบบไหน และการออกไปเว็บภายนอก) -->
            <span class="sr-only"> — {{ s.hint }} ({{ EXTERNAL_NOTICE }})</span>
          </a>
        </template>
      </div>
    </div>
  </AppCard>
</template>
