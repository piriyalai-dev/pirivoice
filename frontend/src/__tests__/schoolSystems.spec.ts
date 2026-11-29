/**
 * 🧪 เมนูลัดของโรงเรียน (หน้าแรก)
 *
 * **ทำไมต้องมีเทสนี้:** การ์ดนี้เป็น **ทางออกจากแอป** ⇒ พังแล้วพังเงียบที่สุดในบรรดา
 * ฟีเจอร์ทั้งหมด — ไม่มี API ให้ 500 ไม่มี state ให้ undefined ไม่มี error ให้เห็น
 * มีแค่ *ลิงก์ที่กดแล้วไปผิดที่* หรือ *การ์ดที่ขึ้นแต่กดไม่ได้* ซึ่งเทสเดิมทั้งชุด
 * (ที่ทดสอบ service/constant อื่น) จับไม่ได้เลย
 *
 * ⭐ **สิ่งที่เทสนี้ยึด (เรียงตามความสำคัญ):**
 *   1. **ลำดับ `ess` ต้องอยู่แรก** — เจ้าของระบบกำหนดว่าเด็กเข้า "ระบบดูแลช่วยเหลือ
 *      นักเรียน" เป็นอันดับ 1 (ระบบอื่นของโรงเรียนอ้างอิงจากระบบนี้) ⇒ ห้ามมีใคร
 *      เรียงใหม่ตามตัวอักษรหรือตามความยาวชื่อ
 *   2. **URL ภายนอกต้องเป็น absolute + https + โดเมนที่ถูก** — ไม่ใช่ path ในแอปเรา
 *   3. **Pixel เป็นปลายทางภายใน** (`to: { name: 'sso-pixel' }`) ไม่ใช่ URL ภายนอก
 *   4. **ชื่อไอคอนต้องมีอยู่จริงใน bootstrap-icons**
 *   5. **ห้ามมี `target="_blank"`** — เจ้าของระบบสั่งว่าให้เปิดในแท็บเดิม
 *
 * ⚠️ เทสนี้อ่าน `bootstrap-icons.css` จาก `node_modules` จริง เพื่อไม่ให้รายชื่อไอคอน
 *    ที่เราจำได้กลายเป็นสมมติฐาน — เพิ่มไอคอนใหม่ที่ไม่มีในไลบรารีแล้วเทสจะฟ้องทันที
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { EXTERNAL_NOTICE, SCHOOL_SYSTEMS } from '@/constants/schoolSystems'
import SchoolSystemsCard from '@/components/SchoolSystemsCard.vue'

const ICON_CSS_ID = 'bootstrap-icons/font/bootstrap-icons.css'
function resolveIconCss(): string {
  for (const base of [process.cwd(), join(process.cwd(), 'frontend')]) {
    try {
      return createRequire(join(base, 'package.json')).resolve(ICON_CSS_ID)
    } catch {
      // ลองฐานถัดไป (เผื่อรัน vitest จาก root ของ monorepo แทนที่จะเป็น frontend/)
    }
  }
  throw new Error(`ไม่พบ ${ICON_CSS_ID} — เทสต์นี้ต้องรันหลัง \`npm install\` ใน frontend/`)
}

const ICON_CSS = readFileSync(resolveIconCss(), 'utf8')

// ปลายทางภายนอก (มี url) — แยกให้ TS narrow `url`
const externalSystems = SCHOOL_SYSTEMS.filter((s) => s.kind === 'external')
const ess = SCHOOL_SYSTEMS.find((s) => s.key === 'ess')!
const pixel = SCHOOL_SYSTEMS.find((s) => s.key === 'pixel')!
const schoolSite = SCHOOL_SYSTEMS.find((s) => s.key === 'school-site')!

describe('SCHOOL_SYSTEMS — ข้อมูลปลายทาง', () => {
  it('มี 3 ระบบตามที่เจ้าของระบบกำหนด (ไม่มาก ไม่น้อย)', () => {
    expect(SCHOOL_SYSTEMS).toHaveLength(3)
    expect(SCHOOL_SYSTEMS.map((s) => s.key)).toEqual(['ess', 'pixel', 'school-site'])
  })

  it('⭐ "ระบบดูแลช่วยเหลือนักเรียน" ต้องอยู่ลำดับแรกเสมอ', () => {
    const first = SCHOOL_SYSTEMS[0]!
    expect(first.key).toBe('ess')
    expect(first.label).toContain('ดูแลช่วยเหลือนักเรียน')
  })

  it('ปลายทางภายนอกเป็น absolute https — ไม่ใช่ path ในแอปเรา และไม่ใช่ http', () => {
    for (const s of externalSystems) {
      if (s.kind !== 'external') continue
      expect(s.url.startsWith('https://')).toBe(true)
      const u = new URL(s.url)
      expect(u.protocol).toBe('https:')
      expect(u.hostname).not.toMatch(/pirivoice|prsc-test/)
    }
  })

  it('⭐ Pixel เป็นปลายทางภายในแอป (RouterLink → sso-pixel) ไม่ใช่เว็บภายนอก', () => {
    expect(pixel.kind).toBe('internal')
    // narrow ด้วยตัวแปร ไม่ใช่ `if` ครอบ `expect` (oxlint: no-conditional-expect)
    const to = pixel.kind === 'internal' ? pixel.to : null
    expect(to).toEqual({ name: 'sso-pixel' })
  })

  it('โดเมน/พาธตรงกับระบบจริงที่ตรวจแล้วว่าตอบ 200', () => {
    if (ess.kind !== 'external') throw new Error('ess ต้องเป็น external')
    if (schoolSite.kind !== 'external') throw new Error('school-site ต้องเป็น external')
    expect(new URL(ess.url).hostname).toBe('ess.sesa37.go.th')
    expect(new URL(schoolSite.url).hostname).toBe('sites.google.com')
    expect(new URL(schoolSite.url).pathname).toBe('/piriyalai.ac.th/piriyalai/home')
  })

  it('ไม่มี URL ซ้ำ (ภายนอก) และ key ไม่ซ้ำ', () => {
    const urls = SCHOOL_SYSTEMS.flatMap((s) => (s.kind === 'external' ? [s.url] : []))
    const keys = SCHOOL_SYSTEMS.map((s) => s.key)
    expect(new Set(urls).size).toBe(urls.length)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('ทุกช่องที่ UI ต้องใช้ มีค่า และเป็นไทย (label/hint/icon)', () => {
    for (const s of SCHOOL_SYSTEMS) {
      expect(s.label.trim()).not.toBe('')
      expect(s.hint.trim()).not.toBe('')
      // hint เป็นไทยล้วน · label ยอมให้ "Pixel" เป็นชื่อเฉพาะ (แบรนด์) ปนได้
      expect(s.hint).toMatch(/^[฀-๿\s]+$/)
      expect(s.label.replace(/Pixel/g, '').trim()).toMatch(/^[฀-๿\s]+$/)
    }
  })

  it('⭐ ไอคอนทุกตัวมีอยู่จริงใน bootstrap-icons (คลาสที่พิมพ์ผิด = ไม่ขึ้นอะไรเลย)', () => {
    for (const s of SCHOOL_SYSTEMS) {
      expect(s.icon).toMatch(/^bi-[a-z0-9-]+$/)
      expect(ICON_CSS).toContain(`.${s.icon}::before`)
    }
  })
})

describe('SchoolSystemsCard — DOM ที่เรนเดอร์จริง', () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/app/sso/pixel', name: 'sso-pixel', component: { render: () => null } }],
  })
  const wrapper = mount(SchoolSystemsCard, { global: { plugins: [router] } })
  const links = wrapper.findAll('a')

  it('เรนเดอร์ลิงก์เท่ากับจำนวนระบบใน registry (ไม่มีอันเกิน/อันหาย)', () => {
    expect(links).toHaveLength(SCHOOL_SYSTEMS.length)
  })

  it('ไทล์ภายนอกมี href ครบ (กดแล้วไปปลายทางจริง) และ Pixel ชี้ route ภายใน', () => {
    // ภายนอก: href = url จริง · internal: href = path ของ sso-pixel
    const hrefs = links.map((a) => a.attributes('href'))
    expect(hrefs).toContain('https://ess.sesa37.go.th/')
    expect(hrefs).toContain('/app/sso/pixel')
    expect(hrefs).toContain('https://sites.google.com/piriyalai.ac.th/piriyalai/home')
  })

  it('⭐ ทุกไทล์เปิดในแท็บเดิม — ต้องไม่มี target="_blank" เลย', () => {
    for (const a of links) {
      expect(a.attributes('target')).toBeUndefined()
    }
    expect(links.some((a) => a.attributes('target') === '_blank')).toBe(false)
  })

  it('⭐ หัวข้อคือ "เมนูลัดของโรงเรียน" (ไม่ใช่คำอธิบายระบบแบบเดิม)', () => {
    expect(wrapper.text()).toContain('เมนูลัดของโรงเรียน')
  })

  it('⭐ "ระบบดูแล" เป็นการ์ดเด่นเต็มความกว้าง (col-span-2) ไม่ใช่ไทล์ครึ่งเดียว', () => {
    const first = links[0]!
    expect(first.classes()).toContain('col-span-2')
    // การ์ดรองสองใบ (Pixel + เว็บโรงเรียน) ไม่ได้ span เต็มแถว
    expect(links[1]!.classes()).not.toContain('col-span-2')
    expect(links[2]!.classes()).not.toContain('col-span-2')
  })

  it('การ์ดเด่นแสดงชื่อ+คำอธิบายเป็นข้อความที่มองเห็น (ไม่ใช่ sr-only)', () => {
    // เดิม `hint` ถูกซ่อนด้วย `sr-only` ⇒ ไทล์ดูโล่งและผู้ใช้เดาไม่ออกว่าพาไปไหน
    // ⇒ ตอนนี้ `hint` ต้องเป็นข้อความจริงในลิงก์ (screen reader อ่านได้เหมือนเดิม)
    const first = links[0]!
    expect(first.text()).toContain(ess.label)
    expect(first.text()).toContain(ess.hint)
    expect(first.find('.sr-only').exists()).toBe(false)
  })

  it('ผู้ใช้รู้ล่วงหน้าว่าจะออกไปเว็บภายนอก และรู้ว่าไทล์นั้นพาไปไหน', () => {
    const text = wrapper.text()
    expect(text).toContain(EXTERNAL_NOTICE)
    for (const s of SCHOOL_SYSTEMS) {
      expect(text).toContain(s.label)
      expect(text).toContain(s.hint)
    }
  })

  it('ข้อความบอกผู้ใช้ต้องไม่พูดว่า "แท็บใหม่" (จะกลายเป็นคำโกหกทันที)', () => {
    expect(EXTERNAL_NOTICE).not.toContain('แท็บใหม่')
    expect(wrapper.text()).not.toContain('แท็บใหม่')
  })

  it('ไม่ผูกกับ API — การ์ดนี้ต้องขึ้นได้แม้ระบบล่ม', () => {
    expect(wrapper.props()).toEqual({})
    expect(links.length).toBeGreaterThan(0)
  })
})
