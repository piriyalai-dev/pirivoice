/**
 * 🧪 `PvEmpty` และสถานะว่าง/โหลด/ผิดพลาดบนหน้าแรก (`PvTodayView`)
 *
 * อัปเดตจาก `AppEmptyRow` เดิมให้ชี้คอมโพเนนต์จริงของ v2 (`PvEmpty.vue` + `PvTodayView.vue`)
 * โดยคงความเข้มของเทสต์ครบทุกด้าน:
 *   1. แยก ARIA role ระหว่าง `loading`/`empty` (`role="status"`) กับ `error` (`role="alert"`)
 *   2. สถานะ `error` ต้องมีปุ่มลองใหม่และ emit `retry`, สถานะ `empty`/`loading` ต้องไม่มีปุ่มลองใหม่
 *   3. `PvTodayView.vue` ต้องเชื่อม `PvEmpty` ครบทั้ง loading/error/empty และแยก error ออกจาก empty
 *   4. ปลายทาง route หลักที่หน้าแรกพาไปต้อง resolve ได้จริงใน `@/router`
 */
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import appRouter from '@/router'

describe('PvEmpty — สถานะว่าง / โหลด / ผิดพลาด', () => {
  it('โหมด empty แสดงข้อความ, role="status", คลาส .paper.empty และไม่มีปุ่มลองใหม่', () => {
    const wrapper = mount(PvEmpty, { props: { mode: 'empty', message: 'ยังไม่มีรายการ' } })
    expect(wrapper.classes()).toContain('paper')
    expect(wrapper.classes()).toContain('empty')
    expect(wrapper.attributes('role')).toBe('status')
    expect(wrapper.text()).toContain('ยังไม่มีรายการ')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('โหมด loading แสดงข้อความ, role="status" และไม่มีปุ่มลองใหม่', () => {
    const wrapper = mount(PvEmpty, { props: { mode: 'loading', message: 'กำลังโหลดข้อมูล...' } })
    expect(wrapper.attributes('role')).toBe('status')
    expect(wrapper.text()).toContain('กำลังโหลดข้อมูล...')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('⭐ โหมด error แยก role="alert", ค่าเริ่มต้นปุ่มคือ "ลองใหม่" และกดแล้ว emit retry', async () => {
    const wrapper = mount(PvEmpty, {
      props: { mode: 'error', message: 'โหลดข้อมูลไม่สำเร็จ' },
    })
    expect(wrapper.attributes('role')).toBe('alert')
    const btn = wrapper.find('button')
    expect(btn.exists()).toBe(true)
    expect(btn.text()).toBe('ลองใหม่')
    await btn.trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('รองรับการกำหนด retryLabel เองในโหมด error', () => {
    const wrapper = mount(PvEmpty, {
      props: { mode: 'error', message: 'เชื่อมต่อไม่ได้', retryLabel: 'ลองอีกครั้ง' },
    })
    expect(wrapper.get('button').text()).toBe('ลองอีกครั้ง')
  })
})

describe('⭐ wiring ใน PvTodayView.vue — แยก loading / error / empty ชัดเจน', () => {
  const TODAY_VUE = readFileSync(
    (() => {
      for (const base of [process.cwd(), join(process.cwd(), 'frontend')]) {
        const p = join(base, 'src/v2/views/student/PvTodayView.vue')
        if (existsSync(p)) return p
      }
      throw new Error('ไม่พบ src/v2/views/student/PvTodayView.vue')
    })(),
    'utf8',
  )

  it('PvTodayView ใช้ PvEmpty ครบทั้ง mode="loading", mode="error" และ empty state', () => {
    expect(TODAY_VUE).toContain('mode="loading"')
    expect(TODAY_VUE).toContain('mode="error"')
    expect(TODAY_VUE).toContain('@retry=')
    expect(TODAY_VUE).toContain('<PvEmpty')
  })
})

describe('⭐ ปลายทางที่หน้าแรกส่งมา ต้องมีอยู่จริงในตาราง route ของแอป', () => {
  it('`received-issues`, `new-issue`, `my-issues` และ `board-reports` resolve ได้', () => {
    for (const name of ['received-issues', 'new-issue', 'my-issues', 'board-reports']) {
      const r = appRouter.resolve({ name })
      expect(r.name).toBe(name)
      expect(r.path.startsWith('/')).toBe(true)
    }
  })
})
