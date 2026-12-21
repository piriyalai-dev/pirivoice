/**
 * 🧪 ทางเข้า "คู่มือการใช้งาน" (`/docs/`) จากในแอป (v2 `PvLinkRow` + `PvMoreView`)
 *
 * ⭐ สิ่งที่ยึด:
 *   1. ปลายทางเป็น path สัมพัทธ์ `/docs/` (ไม่ใช่ absolute URL) ⇒ เปิดต่อจากโดเมนที่ผู้ใช้อยู่
 *   2. เรนเดอร์เป็น `<a href="/docs/">` จริง ไม่ใช่ `RouterLink`
 *   3. **ไม่มี `target="_blank"`** — เจ้าของระบบสั่งให้เปิดแท็บเดิม (บน PWA รู้สึกเหมือนถูกเตะออก)
 *   4. **ไม่มีการกรองสิทธิ์** — คู่มือเปิดให้ทุกบทบาทอ่าน
 *   5. แถวปุ่มทั่วไปใน `PvLinkRow` ยังเรนเดอร์เป็น `<button>` และลิงก์ภายนอก (`external: true`) ใส่ `rel="noopener noreferrer"`
 */
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvMoreView from '@/v2/views/profile/PvMoreView.vue'
import { NAV_GROUPS } from '@/constants/nav'

const general = NAV_GROUPS.find((g) => g.key === 'general')
const guide = general?.items.find((i) => i.key === 'user-guide')

function stubRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/app/more', name: 'more', component: { template: '<div />' } },
      { path: '/app/profile', name: 'profile', component: { template: '<div />' } },
      { path: '/app/me', name: 'my-activity', component: { template: '<div />' } },
      { path: '/app/playbooks', name: 'playbooks', component: { template: '<div />' } },
      { path: '/app/settings', name: 'settings', component: { template: '<div />' } },
      { path: '/app/sso/pixel', name: 'sso-pixel', component: { template: '<div />' } },
      { path: '/login', name: 'login', component: { template: '<div />' } },
    ],
  })
}

describe('ทางเข้า "คู่มือการใช้งาน" — ข้อมูลใน NAV_GROUPS', () => {
  it('อยู่ในกลุ่ม "ทั่วไป" และเป็นแถวที่กดได้', () => {
    expect(general).toBeDefined()
    expect(guide).toBeDefined()
    expect(guide?.label).toBe('คู่มือการใช้งาน')
    expect((guide as { href?: string } | undefined)?.href).toBe('/docs/')
  })

  it('⭐ ใช้ path สัมพัทธ์ `/docs/` ไม่ใช่ absolute URL (ต้องเปิดต่อจากโดเมนที่ผู้ใช้อยู่)', () => {
    const href = (guide as { href?: string }).href ?? ''
    expect(href.startsWith('/')).toBe(true)
    expect(href).not.toMatch(/^https?:/)
  })

  it('⭐ ไม่มีการกรองสิทธิ์ — ทุกบทบาทต้องเห็น (นักเรียนคือคนที่ต้องการคู่มือที่สุด)', () => {
    expect(guide?.permission).toBeUndefined()
    expect(guide?.anyPermission).toBeUndefined()
    expect(guide?.councilOnly).toBeUndefined()
    expect(guide?.hiddenFromMenu).toBeUndefined()
  })

  it('ลำดับในกลุ่มทั่วไป: แปรอักษร · กิจกรรมของฉัน · คู่มือการทำงาน · คู่มือการใช้งาน', () => {
    const visible = (general?.items ?? []).filter((i) => !i.hiddenFromMenu).map((i) => i.key)
    expect(visible).toEqual(['sso-pixel', 'my-activity', 'playbooks-all', 'user-guide'])
  })

  it('key ไม่ซ้ำกับทั้ง registry', () => {
    const allKeys = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.key))
    expect(allKeys.filter((k) => k === 'user-guide')).toHaveLength(1)
  })
})

describe('ทางเข้า "คู่มือการใช้งาน" — สิ่งที่เรนเดอร์จริงใน v2 (PvLinkRow & PvMoreView)', () => {
  it('⭐ PvLinkRow กับ href="/docs/" เป็น `<a href="/docs/">` ธรรมดา ไม่ใช่ RouterLink และไม่มี target="_blank"', () => {
    const router = stubRouter()
    const w = mount(PvLinkRow, {
      props: { icon: 'book', title: 'คู่มือการใช้งานระบบ', href: '/docs/' },
      global: { plugins: [router] },
    })
    const a = w.find('a')
    expect(a.exists()).toBe(true)
    expect(a.attributes('href')).toBe('/docs/')
    expect(a.attributes('target')).toBeUndefined()
    expect(a.attributes('rel')).toBeUndefined()
    expect(w.findComponent({ name: 'RouterLink' }).exists()).toBe(false)
    expect(w.find('button').exists()).toBe(false)
  })

  it('⭐ PvMoreView เรนเดอร์ทางเข้า `/docs/` เป็นลิงก์เปิดแท็บเดิม (ไม่มี target="_blank")', async () => {
    setActivePinia(createPinia())
    const router = stubRouter()
    await router.push('/app/more')
    await router.isReady()

    const w = mount(PvMoreView, {
      global: { plugins: [router] },
    })
    const docsLink = w.find('a[href="/docs/"]')
    expect(docsLink.exists()).toBe(true)
    expect(docsLink.text()).toContain('คู่มือการใช้งานระบบ')
    expect(docsLink.attributes('target')).toBeUndefined()
    expect(docsLink.attributes('rel')).toBeUndefined()
  })

  it('PvLinkRow โหมด external ใส่ target="_blank" และ rel="noopener noreferrer" ครบ', () => {
    const w = mount(PvLinkRow, {
      props: { icon: 'out', title: 'เว็บภายนอก', href: 'https://example.org', external: true },
    })
    const a = w.get('a')
    expect(a.attributes('target')).toBe('_blank')
    expect(a.attributes('rel')).toBe('noopener noreferrer')
  })

  it('PvLinkRow ไม่มี href เรนเดอร์เป็น `<button type="button">` และกดได้ปกติ', async () => {
    const w = mount(PvLinkRow, {
      props: { icon: 'me', title: 'โปรไฟล์และบัญชี' },
    })
    const btn = w.find('button')
    expect(btn.exists()).toBe(true)
    expect(btn.attributes('type')).toBe('button')
    expect(w.find('a').exists()).toBe(false)
  })
})
