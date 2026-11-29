<!-- eslint-disable vue/multi-word-component-names -- 'SchoolSystemsCard' = ชื่อที่อ่านออกตรงตัว -->
<script setup lang="ts">
/**
 * 🏫 เมนูลัดของโรงเรียน (หน้าแรก)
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
 * 🌟 **เลย์เอาต์ "การ์ดเด่น + ไทล์คู่"** (เจ้าของระบบขอให้ออกแบบใหม่ 29 พ.ย. 2026
 *    หลังเห็นของเดิม 2×2 บน staging):
 *    - หัวข้อชิดซ้าย พร้อมไอคอนกริด 1 ตัว — เดิมจัดกึ่งกลางแล้วดูลอย ไม่เหมือนการ์ดอื่นในหน้าหนึ่ง
 *    - **ระบบดูแลช่วยเหลือนักเรียน** = การ์ดเด่นเต็มความกว้าง แนวนอน (ไอคอนซ้าย ·
 *      ชื่อ+คำอธิบายกลาง · ลูกศรท้าย) ⇒ สื่อว่าเป็นระบบที่เด็กเข้าเป็นอันดับแรกจริง
 *    - Pixel + เว็บโรงเรียน = ไทล์ครึ่งความกว้างสองใบ สูงเท่ากัน (grid stretch)
 *    - **คำอธิบายสั้น (`hint`) แสดงจริงใต้ชื่อ** ไม่ใช่ `sr-only` — ของเดิมเก็บซ่อน
 *      ทำให้ไทล์ดูโล่งและผู้ใช้ไม่รู้ว่าแต่ละอันพาไปไหน (บนการ์ดการ์ดเด่นมีที่พอ)
 *    - แถบท้ายการ์ดบอกว่าไอคอน ↗ = เปิดเว็บไซต์ภายนอก (คำเตือนยังอยู่ แต่ไม่กินพื้นที่หัวข้อ)
 *
 * ⚠️ **ห้ามใส่ `justify-center` ที่ตัวไทล์** — ไทล์มีจำนวนบรรทัดชื่อไม่เท่ากัน
 *    ⇒ ตัวเตี้ยกว่าจะถูกจัดกึ่งกลางแล้วไอคอนเยื้องกัน ซึ่งเห็นได้ชัด (บทเรียน `docs/skills.md`)
 */
import { RouterLink } from 'vue-router'
import AppCard from '@/components/ui/AppCard.vue'
import { EXTERNAL_NOTICE, SCHOOL_SYSTEMS } from '@/constants/schoolSystems'

/** ชั้นร่วมของทั้งการ์ดเด่นและไทล์รอง — hover/focus เหมือนกันเพื่อให้รู้ว่ากดได้ */
const LINK_BASE =
  'rounded-control border border-line bg-canvas transition-colors hover:border-brand/40 hover:bg-brand-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2'

/** การ์ดเด่น (ระบบดูแล) — เต็มความกว้าง แนวนอน */
const FEATURED_CLASS = `${LINK_BASE} col-span-2 flex items-center gap-3 p-3`

/** ไทล์รอง (Pixel / เว็บโรงเรียน) — ครึ่งความกว้าง · `relative` ให้ลูกศรมุมขวาบนวางได้ */
const TILE_CLASS = `${LINK_BASE} relative flex flex-col gap-2 p-3`

function tileClass(key: string): string {
  return key === 'ess' ? FEATURED_CLASS : TILE_CLASS
}
</script>

<template>
  <AppCard :padded="false">
    <div class="px-4 py-4">
      <div class="flex items-center gap-2.5">
        <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-brand-tint text-brand">
          <i class="bi bi-grid-3x3-gap-fill text-sm" aria-hidden="true"></i>
        </span>
        <div class="min-w-0">
          <p class="text-sm font-bold leading-tight text-ink-1">เมนูลัดของโรงเรียน</p>
          <p class="mt-0.5 text-[11px] font-medium text-ink-3">ระบบที่นักเรียนใช้บ่อย</p>
        </div>
      </div>

      <!-- การ์ดเด่น (ess) เต็มความกว้าง · ไทล์รองเรียงสองครึ่งล่าง
           ⚠️ `max-w-sm` **จำเป็น ไม่ใช่ของประดับ** — คอลัมน์เนื้อหาจริงกว้างถึง
              `max-w-7xl` ลบ sidebar 264px = ~952px ⇒ ถ้าปล่อยให้กริดเต็มความกว้าง
              ไทล์จะแบนเกินไป · ที่ 360dp ค่านี้ไม่มีผล (พื้นที่จริงแคบกว่า max-w-sm)
           ⚠️ **ไม่ `mx-auto`** — หัวข้อชิดซ้าย ถ้ากรีดจัดกึ่งกลางบนเดสก์ท็อปจะเยื้องกัน
              จนเหมือนหลุดกริด (เห็นจริงบน staging 29 พ.ย. 2026) -->
      <div class="mt-3 grid max-w-sm grid-cols-2 gap-2.5">
        <template v-for="s in SCHOOL_SYSTEMS" :key="s.key">
          <RouterLink v-if="s.kind === 'internal'" :to="s.to" :class="tileClass(s.key)">
            <span
              class="flex shrink-0 items-center justify-center bg-surface text-brand"
              :class="s.key === 'ess' ? 'h-11 w-11 rounded-control' : 'h-9 w-9 rounded-full'"
            >
              <i
                class="bi"
                :class="[s.icon, s.key === 'ess' ? 'text-xl' : 'text-lg']"
                aria-hidden="true"
              ></i>
            </span>
            <span class="min-w-0 flex-1">
              <span
                class="block font-bold leading-snug text-ink-1"
                :class="s.key === 'ess' ? 'text-[13px]' : 'text-[12.5px]'"
                >{{ s.label }}</span
              >
              <span class="mt-0.5 block text-[11px] font-medium leading-snug text-ink-3">{{
                s.hint
              }}</span>
            </span>
            <i
              class="bi bi-chevron-right text-ink-3"
              :class="s.key === 'ess' ? 'text-sm' : 'absolute right-2.5 top-2.5 text-[11px]'"
              aria-hidden="true"
            ></i>
          </RouterLink>

          <a v-else :href="s.url" :class="tileClass(s.key)">
            <span
              class="flex shrink-0 items-center justify-center bg-surface text-brand"
              :class="s.key === 'ess' ? 'h-11 w-11 rounded-control' : 'h-9 w-9 rounded-full'"
            >
              <i
                class="bi"
                :class="[s.icon, s.key === 'ess' ? 'text-xl' : 'text-lg']"
                aria-hidden="true"
              ></i>
            </span>
            <span class="min-w-0 flex-1">
              <span
                class="block font-bold leading-snug text-ink-1"
                :class="s.key === 'ess' ? 'text-[13px]' : 'text-[12.5px]'"
                >{{ s.label }}</span
              >
              <!-- ความหมายของลิงก์ต้องครบโดยไม่พึ่งสี/ไอคอน: บอกด้วยข้อความจริง
                   (ทั้ง `hint` ที่อธิบายว่าไประบบไหน และแถบท้ายการ์ดที่บอกว่าออกนอกระบบ) -->
              <span class="mt-0.5 block text-[11px] font-medium leading-snug text-ink-3">{{
                s.hint
              }}</span>
            </span>
            <i
              class="bi bi-box-arrow-up-right text-ink-3"
              :class="s.key === 'ess' ? 'text-sm' : 'absolute right-2.5 top-2.5 text-[11px]'"
              aria-hidden="true"
            ></i>
          </a>
        </template>
      </div>

      <p class="mt-3 flex items-center justify-center gap-1 text-[11px] font-medium text-ink-3">
        <i class="bi bi-box-arrow-up-right text-[10px]" aria-hidden="true"></i>
        {{ EXTERNAL_NOTICE }}
      </p>
    </div>
  </AppCard>
</template>
