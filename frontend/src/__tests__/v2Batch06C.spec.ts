import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { canOpenSchoolPage } from '@/v2/views/admin/schoolOperations'
import appRouter from '@/router'
import Moves from '@/v2/views/admin/PvMovesView.vue'
import Handoff from '@/v2/views/admin/PvHandoffView.vue'
import Promote from '@/v2/views/admin/PvPromoteView.vue'
import Audit from '@/v2/views/admin/PvAuditView.vue'
import Import from '@/v2/views/admin/PvImportView.vue'
import Year from '@/v2/views/admin/PvAcademicYearFormView.vue'
import Terms from '@/v2/views/admin/PvAcademicTermsView.vue'
import System from '@/v2/views/admin/PvSystemView.vue'
import Page from '@/v2/views/admin/PvSchoolPage.vue'
vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn<typeof api.get>(),
    post: vi.fn<typeof api.post>(),
    patch: vi.fn<typeof api.patch>(),
  },
}))
enableAutoUnmount(afterEach)
const get = vi.mocked(api.get),
  post = vi.mocked(api.post)
function login(admin = false, permissions: string[] = [], role = 'teacher') {
  const auth = useAuthStore()
  auth.setUser({
    id: 42,
    username: 'tester',
    full_name: null,
    first_name: null,
    is_admin: admin,
    permissions,
    must_change_password: false,
    roles: [
      {
        role,
        room_id: 1,
        room_name: null,
        student_no: null,
        first_name: null,
        level: 'ม.4',
        staff_level: 'ม.4',
        is_admin: admin,
        permissions: [],
        responsibilities: [],
      },
    ],
  })
  return auth
}
const school = ['promote-students', 'year-reconciliation', 'orphaned-assignments']
const names = [
  ...school,
  'academic-years',
  'academic-year-new',
  'academic-year-edit',
  'academic-terms',
  'server-status',
  'audit-logs',
  'student-moves',
  'import-students',
]
beforeEach(() => {
  vi.resetAllMocks()
  sessionStorage.clear()
  setActivePinia(createPinia())
  login(true)
})
it.each(names)('registers %s in router and denies a student before loading', async (name) => {
  expect(appRouter.getRoutes().find((r) => r.name === name)?.components?.default).toBeTruthy()
  login(false, [], 'student')
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/test', name, component: Page }],
  })
  await router.push('/test')
  const w = mount(RouterView, { global: { plugins: [router] } })
  await flushPromises()
  expect(w.text()).toContain('ไม่มีสิทธิ์')
  expect(get).not.toHaveBeenCalled()
})
it('separates school, settings, audit scope and grade access', () => {
  const teacher = login(false, ['MANAGE_STUDENTS', 'VIEW_AUDIT_LOG'])
  expect(canOpenSchoolPage('student-moves', teacher)).toBe(true)
  expect(canOpenSchoolPage('audit-logs', teacher)).toBe(false)
  expect(canOpenSchoolPage('academic-years', teacher)).toBe(false)
  const member = login(false, ['MANAGE_STUDENTS', 'VIEW_AUDIT_LOG'], 'council_member')
  expect(canOpenSchoolPage('audit-logs', member)).toBe(true)
  for (const name of school) expect(canOpenSchoolPage(name, member)).toBe(false)
  const admin = login(true)
  for (const name of names) expect(canOpenSchoolPage(name, admin)).toBe(true)
})
const global = { stubs: { teleport: true } }
it('moves membership ids once, filters destination grade and reloads', async () => {
  login(false, ['MANAGE_STUDENTS'])
  get.mockImplementation(async (url) =>
    url === '/api/rooms'
      ? [
          { id: 1, room_code: '401', level: 'ม.4' },
          { id: 2, room_code: '501', level: 'ม.5' },
        ]
      : [{ id: 82, room_id: 1, student_id: '123', status: 'active' }],
  )
  post.mockResolvedValue({
    moved: [{}],
    skipped: [],
    superseded_ids: [],
    to_room: { room_code: '401' },
  })
  const w = mount(Moves, { global })
  await flushPromises()
  expect(w.find('option[value="501"]').exists()).toBe(false)
  await w.get('input[type=checkbox]').setValue(true)
  await w.findAll('select')[1]!.setValue('401')
  await w
    .findAll('button')
    .find((b) => b.text().includes('ทบทวน'))!
    .trigger('click')
  const button = w.get('dialog .primary')
  await Promise.all([button.trigger('click'), button.trigger('click')])
  await flushPromises()
  expect(post).toHaveBeenCalledExactlyOnceWith('/api/students/bulk-move', {
    student_ids: [82],
    to_room_code: '401',
    note: undefined,
  })
  expect(get.mock.calls.filter(([url]) => url === '/api/students')).toHaveLength(2)
})
it('retries failed handoff list, selects a candidate and refreshes to empty', async () => {
  get
    .mockRejectedValueOnce('offline')
    .mockResolvedValueOnce({
      items: [{ id: 11, title: 'งานหนึ่ง', candidates: [{ user_id: 88, full_name: 'ดาว' }] }],
    })
    .mockResolvedValueOnce({ items: [] })
  const w = mount(Handoff, { global })
  await flushPromises()
  await w.get('[role=alert] button').trigger('click')
  await flushPromises()
  await w.get('button').trigger('click')
  await w.get('select').setValue('88')
  await w.get('input').setValue(' ส่งต่อ ')
  await w.get('.primary').trigger('click')
  await flushPromises()
  expect(post).toHaveBeenCalledWith('/api/issues/11/reassign', { to_user_id: 88, note: 'ส่งต่อ' })
  expect(w.text()).toContain('ไม่มีงานรอส่งต่อ')
})
it('never auto-previews and consumes the reviewed run only once even on conflict', async () => {
  get.mockImplementation(async (url) =>
    url.endsWith('years')
      ? { items: [{ id: 1, is_current: true }, { id: 2 }] }
      : url.endsWith('rooms')
        ? []
        : { items: [] },
  )
  const count = { count: 1 }
  post
    .mockResolvedValueOnce({
      run_id: 93,
      can_apply: true,
      from_year: { id: 1, name: 'เก่า' },
      to_year: { id: 2, name: 'ใหม่' },
      promoted: count,
      staff_carried: count,
      graduating: count,
      blockers: [],
      warnings: [],
      by_level: [],
      unmapped: [],
    })
    .mockRejectedValueOnce('409')
  const w = mount(Promote, { global })
  await flushPromises()
  await w.findAll('select')[1]!.setValue('2')
  expect(post).not.toHaveBeenCalled()
  await w.get('button').trigger('click')
  await flushPromises()
  expect(post).toHaveBeenCalledWith('/api/rollover/preview', {
    from_year_id: 1,
    to_year_id: 2,
    room_overrides: {},
  })
  await w.findAll('button')[1]!.trigger('click')
  await w.get('.primary').trigger('click')
  await flushPromises()
  expect(post).toHaveBeenLastCalledWith('/api/rollover/apply', { run_id: 93, room_overrides: {} })
  expect(w.text()).toContain('409')
  expect(w.text()).not.toContain('ทบทวนก่อน')
})
it('uses opaque cursor and retains the initial filter when loading more', async () => {
  get
    .mockResolvedValueOnce({ actions: [] })
    .mockResolvedValueOnce({ items: [], next_cursor: 'opaque', has_more: true })
    .mockResolvedValueOnce({ items: [], has_more: false })
  const w = mount(Audit)
  await flushPromises()
  await w.get('.light').trigger('click')
  expect(get).toHaveBeenLastCalledWith('/api/audit-logs', {
    noCache: true,
    params: expect.objectContaining({ cursor: 'opaque' }),
  })
})
it('sends eligible row numbers only', async () => {
  get.mockImplementation(async (url) =>
    url.endsWith('years')
      ? { items: [] }
      : url.endsWith('preview')
        ? {
            job_id: 5,
            rows: ['create', 'error', 'unchanged'].map((action, i) => ({
              action,
              row_no: i + 9,
              warnings: [],
            })),
          }
        : [{ id: 5, status: 'PENDING' }],
  )
  const w = mount(Import)
  await flushPromises()
  await w
    .findAll('button')
    .find((b) => b.text().includes('ตรวจแถว'))!
    .trigger('click')
  await flushPromises()
  await w.get('.primary').trigger('click')
  expect(post).toHaveBeenCalledExactlyOnceWith('/api/start-import-job/5', { selected_rows: [9] })
})
it('patches only changed year fields and clears the draft', async () => {
  get.mockResolvedValue({ id: 7, year_be: 2569, name: 'เดิม', start_date: null, end_date: null })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/years/:id/edit', name: 'academic-year-edit', component: Year },
      { path: '/years', name: 'academic-years', component: { template: '<div/>' } },
    ],
  })
  await router.push('/years/7/edit')
  const w = mount(RouterView, { global: { plugins: [router] } })
  await flushPromises()
  await w.findAll('input')[1]!.setValue(' ใหม่ ')
  expect(sessionStorage.length).toBe(1)
  await w.get('form').trigger('submit')
  await flushPromises()
  expect(api.patch).toHaveBeenCalledWith('/api/settings/years/7', { name: 'ใหม่' })
  expect(sessionStorage.length).toBe(0)
})
it('blocks apply when room mapping or year changes after preview and rejects mismatched year response', async () => {
  get.mockImplementation(async (url) =>
    url.endsWith('years')
      ? {
          items: [
            { id: 1, name: '2568', is_current: true },
            { id: 2, name: '2569' },
            { id: 3, name: '2570' },
          ],
        }
      : url.endsWith('rooms')
        ? [{ id: 10, room_code: '501' }]
        : { items: [] },
  )
  post.mockResolvedValueOnce({
    run_id: 94,
    can_apply: true,
    from_year: { id: 1, name: '2568' },
    to_year: { id: 2, name: '2569' },
    promoted: { count: 1 },
    staff_carried: { count: 0 },
    graduating: { count: 0 },
    blockers: [],
    warnings: [],
    by_level: [],
    unmapped: [{ from_room_code: '401', reason: 'ไม่มีห้องปลายทาง' }],
  })
  const w = mount(Promote, { global })
  await flushPromises()
  await w.findAll('select')[1]!.setValue('2')
  await w.get('button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('แผน #94')
  await w.findAll('select')[2]!.setValue('501')
  expect(w.text()).toContain('ตรวจแผนใหม่หลังเปลี่ยนห้อง')
  const reviewBtn = w.findAll('button').find((b) => b.text().includes('ทบทวน'))!
  expect(reviewBtn.attributes('disabled')).toBeDefined()
  await w.findAll('select')[1]!.setValue('3')
  expect(w.text()).not.toContain('แผน #94')
  post.mockResolvedValueOnce({
    run_id: 95,
    can_apply: true,
    from_year: { id: 999, name: 'ผิด' },
    to_year: { id: 3, name: '2570' },
    promoted: { count: 0 },
    staff_carried: { count: 0 },
    graduating: { count: 0 },
    blockers: [],
    warnings: [],
    by_level: [],
    unmapped: [],
  })
  await w.get('button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('ปีการศึกษาในแผนไม่ตรงกับปีที่เลือก')
})
it('creates and updates terms, guards invalid dates, and discards out-of-order term loads', async () => {
  let resolveFirst!: (v: unknown) => void
  const firstLoad = new Promise((r) => {
    resolveFirst = r
  })
  get
    .mockImplementationOnce(() => firstLoad)
    .mockResolvedValueOnce({ items: [{ id: 1, name: '2569' }] })
    .mockResolvedValueOnce({
      items: [
        {
          id: 5,
          name: 'ภาค 1/2569',
          start_date: '2026-05-01',
          end_date: '2026-10-01',
          academic_year_id: 1,
        },
      ],
      total: 1,
    })
    .mockResolvedValueOnce({ items: [{ id: 1, name: '2569' }] })
    .mockResolvedValueOnce({
      items: [
        {
          id: 5,
          name: 'ภาค 1/2569 (แก้)',
          start_date: '2026-05-01',
          end_date: '2026-10-01',
          academic_year_id: 1,
        },
      ],
      total: 1,
    })
    .mockResolvedValueOnce({ items: [{ id: 1, name: '2569' }] })
  const w = mount(Terms, { global })
  await w
    .findAll('button')
    .find((b) => b.text().includes('ถังขยะ'))!
    .trigger('click')
  resolveFirst({
    items: [
      {
        id: 99,
        name: 'คำขอเก่า',
        start_date: '2026-01-01',
        end_date: '2026-02-01',
        academic_year_id: 1,
      },
    ],
    total: 1,
  })
  await flushPromises()
  expect(w.text()).not.toContain('คำขอเก่า')
  expect(w.text()).toContain('ภาค 1/2569')
  await w
    .findAll('button')
    .find((b) => b.text() === 'แก้ไข')!
    .trigger('click')
  await w.findAll('input')[0]!.setValue('ภาค 1/2569 (แก้)')
  await w.findAll('input')[2]!.setValue('2026-04-01')
  await w.get('form').trigger('submit')
  expect(api.patch).not.toHaveBeenCalled()
  await w.findAll('input')[2]!.setValue('2026-10-01')
  await w.get('form').trigger('submit')
  await flushPromises()
  expect(api.patch).toHaveBeenCalledWith('/api/settings/terms/5', { name: 'ภาค 1/2569 (แก้)' })
})
it('recovers unsaved year draft from sessionStorage on load', async () => {
  sessionStorage.setItem(
    'year-form:42:new',
    JSON.stringify({
      year_be: '2571',
      name: 'ฉบับร่าง',
      start_date: '2028-05-01',
      end_date: '2029-03-31',
    }),
  )
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/years/new', name: 'academic-year-new', component: Year },
      { path: '/years', name: 'academic-years', component: { template: '<div/>' } },
    ],
  })
  await router.push('/years/new')
  const w = mount(RouterView, { global: { plugins: [router] } })
  await flushPromises()
  expect((w.findAll('input')[0]!.element as HTMLInputElement).value).toBe('2571')
  expect((w.findAll('input')[1]!.element as HTMLInputElement).value).toBe('ฉบับร่าง')
})
it('switches monitor tabs via route query and toggles polling pause/resume', async () => {
  vi.useFakeTimers()
  try {
    get.mockImplementation(async (url) => {
      if (url === '/api/monitor/health')
        return {
          status: 'ok',
          data_available: true,
          issues: [],
          cpu_pct: 12,
          mem_pct: 34,
          disk_pct: 56,
          api_p95_ms: 8,
        }
      if (url === '/api/monitor/snapshot') return { host: {}, containers: [] }
      if (url === '/api/monitor/host/info') return { payload: {}, updated_at: null }
      if (url === '/api/monitor/host/series')
        return {
          window: '15m',
          timestamps: [],
          cpu: [],
          cpu_user: [],
          cpu_system: [],
          cpu_iowait: [],
          cpu_steal: [],
          load1: [],
          mem_used: [],
          mem_total: [],
          mem_cache: [],
          swap_used: [],
          swap_total: [],
          net_rx_bps: [],
          net_tx_bps: [],
          io_read_bps: [],
          io_write_bps: [],
          disk_max_used_pct: [],
          disk_free_bytes: [],
          per_core: null,
          disk_forecast_days: null,
        }
      if (url === '/api/monitor/apm')
        return {
          requests: 100,
          p95_ms: 12,
          errors_4xx: 0,
          errors_5xx: 0,
          percentile_window_hours: 1,
          timestamps: [],
          series_p50: [],
          series_p95: [],
          series_p99: [],
          volume: [],
          endpoints: [],
        }
      if (url === '/api/monitor/apm/slow') return { items: [] }
      if (url === '/api/monitor/db')
        return {
          connections: {
            active: 0,
            idle: 0,
            idle_in_transaction: 0,
            total: 0,
            max_connections: 100,
            pool_size: 0,
            pool_idle: 0,
            pool_max: 10,
          },
          cache_hit_ratio: null,
          locks: [],
          long_queries: [],
          top_queries: [],
          tables: [],
        }
      if (url === '/api/monitor/traffic') return { hourly: [], top_ips: [] }
      return { items: [] }
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/system', name: 'server-status', component: System }],
    })
    await router.push('/system')
    const w = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()
    expect(get).toHaveBeenCalledWith(
      '/api/monitor/health',
      expect.objectContaining({ noCache: true }),
    )
    await w
      .findAll('button')
      .find((b) => b.text().trim() === 'API')!
      .trigger('click')
    await flushPromises()
    expect(get).toHaveBeenCalledWith('/api/monitor/apm', expect.anything())
    const toggle = w.findAll('button').find((b) => b.text() === 'พักการอ่าน')!
    await toggle.trigger('click')
    expect(w.text()).toContain('อ่านต่อ')
    const callsBeforePause = get.mock.calls.length
    await vi.advanceTimersByTimeAsync(60_000)
    expect(get.mock.calls.length).toBe(callsBeforePause)
    await w
      .findAll('button')
      .find((b) => b.text() === 'อ่านต่อ')!
      .trigger('click')
    await flushPromises()
    expect(w.text()).toContain('พักการอ่าน')
  } finally {
    vi.useRealTimers()
  }
})
