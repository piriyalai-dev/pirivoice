import { describe, expect, it } from 'vitest'
import type { RouteRecordRaw } from 'vue-router'
import router from '@/router'
import { NAV_GROUPS, routeTitles } from '@/constants/nav'

/**
 * 🧪 ทางเข้า + ประตูสิทธิ์ของหน้า /app/system
 * - เมนู "ระบบ" อยู่หลัง "ทั่วไป" ก่อน "บัญชี" และ item เป็น admin-only
 * - route ต้อง gate ด้วย requiresAdmin (ตรงกับ backend `assert_admin`)
 */
describe('เมนู ระบบ / สถานะเซิร์ฟเวอร์', () => {
  it('กลุ่ม "ระบบ" อยู่ระหว่าง "ทั่วไป" กับ "บัญชี"', () => {
    const keys = NAV_GROUPS.map((g) => g.key)
    const idx = keys.indexOf('system')
    expect(idx).toBeGreaterThan(-1)
    expect(idx).toBe(keys.indexOf('general') + 1)
    expect(keys[idx + 1]).toBe('account')
  })

  it('item server-status เป็น adminOnly และชี้ route ที่มีจริง', () => {
    const group = NAV_GROUPS.find((g) => g.key === 'system')
    expect(group).toBeDefined()
    const item = group?.items.find((i) => i.key === 'server-status')
    expect(item).toBeDefined()
    expect(item?.adminOnly).toBe(true)
    expect(item && 'to' in item ? item.to : null).toEqual({ name: 'server-status' })
  })

  it('หัวแถบมีชื่อไทย', () => {
    expect(routeTitles['server-status']).toBe('สถานะเซิร์ฟเวอร์')
  })

  it('route /app/system ประกาศ requiresAuth + requiresAdmin + navTab', () => {
    const app = router.options.routes.find((r) => r.path === '/app')
    const child = (app?.children ?? []).find(
      (c: RouteRecordRaw) => c.name === 'server-status',
    )
    expect(child).toBeDefined()
    expect(child?.path).toBe('system')
    expect(child?.meta?.requiresAuth).toBe(true)
    expect(child?.meta?.requiresAdmin).toBe(true)
    expect(child?.meta?.navTab).toBe('more')
  })
})
