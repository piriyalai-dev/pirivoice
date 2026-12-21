/**
 * 🧪 เมนูลัดของโรงเรียน (v2 `PvSchoolTools` + `PvPixelInfoSheet`)
 *
 * ⭐ **สิ่งที่เทสนี้ยึด (เรียงตามความสำคัญ):**
 *   1. **ลำดับ `ess` ต้องอยู่แรก** — เจ้าของระบบกำหนดว่าเด็กเข้า "ระบบดูแลช่วยเหลือ
 *      นักเรียน" เป็นอันดับ 1
 *   2. **URL ภายนอกต้องเป็น absolute + https + โดเมนที่ถูก** — ไม่ใช่ path ในแอปเรา
 *   3. **Pixel เป็นปลายทางภายใน** (`to: { name: 'sso-pixel' }`) ไม่ใช่ URL ภายนอก
 *   4. **ห้ามมี `target="_blank"`** — เจ้าของระบบสั่งว่าให้เปิดในแท็บเดิม
 *   5. **ข้อความ Pixel Stand ใช้ภาษาไทยเข้าใจง่าย ไม่มีศัพท์เทคนิค SSO** (7af6e13)
 */
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { EXTERNAL_NOTICE, SCHOOL_SYSTEMS } from '@/constants/schoolSystems'
import PvSchoolTools from '@/v2/shell/PvSchoolTools.vue'
import PvPixelInfoSheet from '@/v2/shell/PvPixelInfoSheet.vue'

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
      expect(s.icon).toMatch(/^bi-[a-z0-9-]+$/)
      expect(s.hint).toMatch(/^[฀-๿\s]+$/)
      expect(s.label.replace(/Pixel/g, '').trim()).toMatch(/^[฀-๿\s]+$/)
    }
  })
})

describe('PvSchoolTools (v2) — DOM ที่เรนเดอร์จริง', () => {
  const wrapper = mount(PvSchoolTools)
  const links = wrapper.findAll('a')
  const pixelBtn = wrapper.find('button')

  it('เรนเดอร์ครบ 3 ระบบ: ปุ่ม Pixel ภายใน 1 ปุ่ม + ลิงก์ภายนอก 2 ระบบ', () => {
    expect(pixelBtn.exists()).toBe(true)
    expect(pixelBtn.text()).toContain('Pixel')
    expect(links).toHaveLength(externalSystems.length)
  })

  it('ลิงก์ภายนอกมี href ตรงกับระบบโรงเรียนและกดปุ่ม Pixel emit openPixel', async () => {
    const hrefs = links.map((a) => a.attributes('href'))
    expect(hrefs).toEqual([
      'https://ess.sesa37.go.th/',
      'https://sites.google.com/piriyalai.ac.th/piriyalai/home',
    ])
    await pixelBtn.trigger('click')
    expect(wrapper.emitted('openPixel')).toHaveLength(1)
  })

  it('⭐ ทุกไทล์เปิดในแท็บเดิม — ต้องไม่มี target="_blank" เลย', () => {
    for (const a of links) {
      expect(a.attributes('target')).toBeUndefined()
      expect(a.attributes('title')).toBe(EXTERNAL_NOTICE)
    }
    expect(links.some((a) => a.attributes('target') === '_blank')).toBe(false)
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

describe('PvPixelInfoSheet — ข้อความภาษาไทยเข้าใจง่าย (7af6e13)', () => {
  it('แสดงข้อความเข้าสู่ระบบพิกเซลแบบไม่ใช้คำว่า SSO และ emit connect เมื่อกดปุ่ม', async () => {
    const wrapper = mount(PvPixelInfoSheet, {
      props: { modelValue: true },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.text()).toContain('Pixel Stand')
    expect(wrapper.text()).toContain('เข้าสู่ระบบพิกเซล')
    expect(wrapper.text()).toContain('เข้าใช้งานได้เลยด้วยบัญชีโรงเรียนของคุณ')
    expect(wrapper.text()).not.toContain('SSO')

    await wrapper.get('button.primary').trigger('click')
    expect(wrapper.emitted('connect')).toHaveLength(1)
  })
})
