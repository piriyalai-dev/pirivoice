import { flushPromises, mount, enableAutoUnmount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import People from '@/v2/views/admin/PvPeopleView.vue'
import { manageScope, formFor, studentPatch } from '@/v2/views/admin/people'
import appRouter from '@/router'
import api from '@/services/api'

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn<typeof api.get>(),
    post: vi.fn<typeof api.post>(),
    patch: vi.fn<typeof api.patch>(),
    delete: vi.fn<typeof api.delete>(),
  },
}))
const student = {
  id: 82,
  student_id: '500',
  first_name: 'ดาว',
  last_name: 'ทดสอบ',
  room_code: '401',
  class_role: 'student',
  status: 'active',
  responsibilities: [],
}
const staff = {
  id: 44,
  username: 'demo',
  full_name: 'ครูทดสอบ',
  special_role: 'teacher',
  special_permissions: [],
  special_status: 'active',
}
const leader = { role: 'level_president', level: 'ม.4', staff_level: null }
enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.resetAllMocks()
  sessionStorage.clear()
  setActivePinia(createPinia())
  vi.mocked(api.get).mockImplementation(async (url) => {
    switch (url) {
      case '/api/students':
        return [student, { ...student, id: 83, first_name: 'เดือน', class_role: 'class_president' }]
      case '/api/rooms':
        return [
          { id: 1, room_code: '401', room_name: 'ม.4/1', level: 'ม.4' },
          { id: 2, room_code: '501', room_name: 'ม.5/1', level: 'ม.5' },
        ]
      case '/api/settings/years':
        return { items: [{ id: 7, year_be: 2568 }] }
      case '/api/students/82/history':
        return {
          user_id: 999,
          years: [{ student_row_id: 82, year_be: 2567, class_role: 'student' }],
          moves: [],
        }
      case '/api/special-accounts':
        return { items: [staff, { ...staff, id: 1 }], pages: 1 }
      case '/api/special-accounts/meta':
        return {
          roles: [{ role: 'teacher', label: 'ครู' }],
          permissions: [{ permission: 'VIEW_DASHBOARD', label: 'ภาพรวม' }],
        }
      default:
        throw Error(url)
    }
  })
})
async function render(name = 'students', admin = false) {
  const auth = useAuthStore()
  auth.setUser({
    id: 1,
    username: 'tester',
    first_name: null,
    full_name: null,
    is_admin: admin,
    permissions: ['MANAGE_STUDENTS'],
    must_change_password: false,
    roles: [
      {
        ...leader,
        room_id: 1,
        room_name: null,
        student_no: null,
        first_name: null,
        is_admin: false,
        permissions: [],
        responsibilities: [],
      },
    ],
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['students', 'users', 'special-accounts'].map((n) => ({
      name: n,
      path: '/' + n,
      component: People,
    })),
  })
  await router.push({ name })
  const w = mount(RouterView, { global: { plugins: [router] } })
  await flushPromises()
  return w
}
it('maps all three routes and fails closed without scope or permission', () => {
  for (const n of ['students', 'users', 'special-accounts']) {
    expect(appRouter.getRoutes().find((r) => r.name === n)?.components?.default).toBeTruthy()
  }
  expect(manageScope(false, true, []).mode).toBe('none')
  expect(manageScope(false, false, [leader]).codes).toEqual([])
  expect(manageScope(false, true, [leader]).codes).not.toContain('council_member')
  expect(
    manageScope(false, true, [{ ...leader, role: 'teacher', staff_level: 'ม.3' }]),
  ).toMatchObject({
    mode: 'teacher',
    grade: 'ม.3',
    codes: expect.arrayContaining(['council_member']),
  })
  expect(manageScope(true, false, []).mode).toBe('school')
})
it('clears duties on demotion and sends only changed fields', () => {
  const original = { ...formFor(), class_role: 'council_member', responsibilities: ['one'] }
  expect(studentPatch(original, { ...original, class_role: 'student' })).toEqual({
    class_role: 'student',
    responsibilities: [],
  })
})
it('limits officer tab, hides special accounts and filters room options', async () => {
  const w = await render('users')
  expect(w.text()).not.toContain('บัญชีพิเศษ')
  expect(w.text()).not.toContain('ดาว')
  expect(w.text()).toContain('เดือน')
  await w.get('.note button').trigger('click')
  expect(w.text()).not.toContain('ม.5/1')
  expect(w.text()).not.toContain('ประธานสภา')
})
it('denies direct special account navigation before fetching', async () => {
  const w = await render('special-accounts')
  expect(w.text()).toContain('ไม่มีสิทธิ์')
  expect(api.get).not.toHaveBeenCalled()
})
it('blocks an empty cross-year query and uses trimmed search without year_id', async () => {
  const w = await render()
  await w.get('.note button').trigger('click')
  await w.findAll('select')[1]!.setValue('all')
  await w.get('input').trigger('keydown.enter')
  expect(api.get).toHaveBeenCalledTimes(2)
  await w.get('input').setValue(' ดาว ')
  await w.get('input').trigger('keydown.enter')
  expect(api.get).toHaveBeenCalledWith('/api/students', {
    params: { search: 'ดาว', all_years: true },
    noCache: true,
  })
})
it('reviews a role patch, ignores repeat confirm, and reloads the server list', async () => {
  const w = await render()
  await w.get('.linkrow').trigger('click')
  await w.get('select').setValue('class_president')
  await w.get('form').trigger('submit')
  expect(w.text()).toContain('หัวหน้าห้อง')
  expect(api.patch).not.toHaveBeenCalled()
  const confirm = w.get('.primary')
  await Promise.all([confirm.trigger('click'), confirm.trigger('click')])
  await flushPromises()
  expect(api.patch).toHaveBeenCalledExactlyOnceWith('/api/students/82', {
    class_role: 'class_president',
  })
  expect(w.text()).toContain('บันทึกแล้ว')
  expect(w.get('.linkrow').text()).toContain('นักเรียน')
})
it('uses membership id for history and reset, reveals password once', async () => {
  vi.mocked(api.post).mockResolvedValue({ temporary_password: 'once-only' })
  const w = await render()
  await w.get('.linkrow').trigger('click')
  await w
    .findAll('button')
    .find((b) => b.text() === 'ดูประวัติ')!
    .trigger('click')
  await flushPromises()
  expect(w.text()).toContain('2567')
  await w
    .findAll('button')
    .find((b) => b.text() === 'รีเซ็ตรหัสผ่าน')!
    .trigger('click')
  await w.get('.primary').trigger('click')
  await flushPromises()
  expect(api.post).toHaveBeenCalledWith('/api/students/82/reset-password')
  expect(w.text()).toContain('once-only')
  await w.get('button').trigger('click')
  expect(w.text()).not.toContain('once-only')
})
it('protects self and handles server rejection for protected users', async () => {
  const w = await render('special-accounts', true)
  await w.findAll('.linkrow')[1]!.trigger('click')
  expect(w.text()).not.toContain('ลบบัญชี')
  expect(w.text()).not.toContain('ระงับบัญชี')
  await w.get('.light').trigger('click')
  await w.get('.linkrow').trigger('click')
  vi.mocked(api.patch).mockRejectedValueOnce('SUPER_ADMIN')
  await w
    .findAll('button')
    .find((b) => b.text() === 'ระงับบัญชี')!
    .trigger('click')
  await w.get('.primary').trigger('click')
  await flushPromises()
  expect(api.patch).toHaveBeenCalledWith('/api/special-accounts/44', {
    special_status: 'suspended',
  })
  expect(w.get('[role=alert]').text()).toContain('SUPER_ADMIN')
  expect(api.delete).not.toHaveBeenCalled()
})
it('retries a failed list', async () => {
  vi.mocked(api.get).mockRejectedValueOnce('offline')
  const w = await render()
  await w.get('[role=alert] button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('ดาว')
})
it('creates in the assigned room without persisting or reviewing a password', async () => {
  const w = await render()
  await w.get('.primary').trigger('click')
  const inputs = w.findAll('input')
  await inputs[0]!.setValue(' 111 ')
  await inputs[2]!.setValue(' ดาว ')
  await inputs[3]!.setValue(' ใหม่ ')
  await w.get('select').setValue('401')
  await w.get('[type=password]').setValue('temporary-test')
  await w.get('form').trigger('submit')
  expect(JSON.stringify(sessionStorage)).not.toContain('temporary-test')
  expect(w.text()).not.toContain('temporary-test')
  await w.get('.primary').trigger('click')
  expect(api.post).toHaveBeenCalledWith('/api/students', {
    username: '111',
    first_name: 'ดาว',
    last_name: 'ใหม่',
    room_code: '401',
    class_role: 'student',
    password: 'temporary-test',
    nickname: '',
    prefix: '',
    responsibilities: [],
  })
})
it('patches only the selected special permission using users.id', async () => {
  const w = await render('special-accounts', true)
  await w.get('.linkrow').trigger('click')
  await w.get('[type=checkbox]').setValue(true)
  await w.get('form').trigger('submit')
  expect(w.text()).toContain('ภาพรวม')
  await w.get('.primary').trigger('click')
  expect(api.patch).toHaveBeenCalledWith('/api/special-accounts/44', {
    special_permissions: ['VIEW_DASHBOARD'],
  })
})
it('ignores older replies after a new search', async () => {
  const w = await render()
  let finish!: () => void
  vi.mocked(api.get).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve([{ ...student, first_name: 'เก่า' }])
      }),
  )
  await w.get('input').trigger('keydown.enter')
  await w.get('input').setValue('ดาว')
  await w.get('input').trigger('keydown.enter')
  await flushPromises()
  finish()
  await flushPromises()
  expect(w.text()).not.toContain('เก่า')
  expect(w.text()).toContain('ดาว')
})
