import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { ReportListResponse } from '@/types/board'
import type { DashboardSummary, DashboardTraffic } from '@/types/dashboard'
import PvBoardReportsView from '@/v2/views/boards/PvBoardReportsView.vue'
import PvDashboardView from '@/v2/views/dashboard/PvDashboardView.vue'

const mockGetDashboardSummary = vi.fn<() => Promise<DashboardSummary>>()
const mockGetDashboardTraffic = vi.fn<() => Promise<DashboardTraffic>>()
const mockListReports = vi.fn<(params?: Record<string, unknown>) => Promise<ReportListResponse>>()
const mockResolveReport = vi.fn<
  (id: number, action: 'hide' | 'dismiss', note?: string) => Promise<{ report_id: number; status: string }>
>()
const mockReadNotifications = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)

vi.mock('@/services/dashboard', () => ({
  getDashboardSummary: () => mockGetDashboardSummary(),
  getDashboardTraffic: () => mockGetDashboardTraffic(),
}))

vi.mock('@/services/board', () => ({
  listReports: (params?: Record<string, unknown>) => mockListReports(params),
  resolveReport: (id: number, action: 'hide' | 'dismiss', note?: string) =>
    mockResolveReport(id, action, note),
}))

vi.mock('@/stores/notifications', () => ({
  useNotificationsStore: () => ({
    read: mockReadNotifications,
  }),
}))

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/app/dashboard', name: 'dashboard', component: PvDashboardView },
      { path: '/app/issues/received', name: 'received-issues', component: { template: '<div />' } },
      { path: '/app/boards/reports', name: 'board-reports', component: PvBoardReportsView },
      { path: '/app/boards/:id', name: 'board-detail', component: { template: '<div />' } },
      { path: '/app/announcements', name: 'announcements', component: { template: '<div />' } },
      { path: '/app/students', name: 'students', component: { template: '<div />' } },
    ],
  })
}

function makeRole(
  overrides: Partial<{
    role: string
    room_id: number | null
    room_name: string | null
    student_no: number | null
    first_name: string | null
    level: string | null
    staff_level: string | null
    is_admin: boolean
    permissions: string[]
    responsibilities: string[]
  }> = {},
) {
  return {
    role: 'student',
    room_id: 1,
    room_name: 'ม.4/1',
    student_no: 1,
    first_name: 'ทดสอบ',
    level: 'ม.4',
    staff_level: null,
    is_admin: false,
    permissions: [],
    responsibilities: [],
    ...overrides,
  }
}

function setTestUser(
  overrides: Partial<{
    id: number
    username: string
    full_name: string
    first_name: string | null
    is_admin: boolean
    permissions: string[]
    must_change_password: boolean
    roles: ReturnType<typeof makeRole>[]
  }> = {},
) {
  const auth = useAuthStore()
  auth.setToken('tok')
  auth.setUser({
    id: 1,
    username: 'test_user',
    full_name: 'ผู้ใช้ทดสอบ',
    first_name: 'ทดสอบ',
    is_admin: false,
    permissions: [],
    must_change_password: false,
    roles: [makeRole()],
    ...overrides,
  })
}

function makeSummary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    scope: 'all',
    scope_label: null,
    total_issues: 12,
    pending: 4,
    in_progress: 5,
    resolved: 2,
    escalated: 1,
    cancelled: 0,
    rejected: 0,
    overdue: 1,
    total_students: 900,
    total_rooms: 30,
    by_status: [],
    main_categories: [
      {
        code: 'suggestion',
        label: 'เสนอแนะและพัฒนา',
        description: '',
        total: 7,
        overdue: 0,
        by_status: [],
        subcategories: [
          { category: 'learning', label: 'การเรียนและห้องเรียน', description: '', count: 4, by_status: [] },
        ],
        recent_issues: [],
      },
      {
        code: 'wellbeing',
        label: 'ร้องเรียนและสวัสดิการ',
        description: '',
        total: 5,
        overdue: 1,
        by_status: [],
        subcategories: [],
        recent_issues: [],
      },
    ],
    trend: [{ date: '2026-10-14', count: 3 }],
    usage_count: 88,
    recent_logins: [],
    ...overrides,
  }
}

function makeTraffic(): DashboardTraffic {
  return {
    daily_logins: [{ date: '2026-10-14', count: 20 }],
    daily_actions: [{ date: '2026-10-14', count: 40 }],
    daily_active_users: [{ date: '2026-10-14', count: 15 }],
    action_breakdown: [{ action: 'login', label: 'เข้าสู่ระบบ', count: 20 }],
    total_logins: 120,
    unique_users: 45,
    failed_logins: 2,
  }
}

function makeReportsResponse(status: 'open' | 'resolved' | 'dismissed' = 'open'): ReportListResponse {
  return {
    items: [
      {
        id: 71,
        board_id: 102,
        board_title: 'ปรับปรุงห้องสมุด',
        comment_id: 301,
        comment_body: 'ข้อความไม่เหมาะสมตัวอย่าง',
        reporter_id: 5,
        reporter_name: 'นักเรียนทดสอบ',
        reason: 'profanity',
        detail: 'ใช้คำหยาบ',
        status,
        resolved_by: null,
        resolved_at: null,
        resolution_note: null,
        created_at: '2026-10-15T09:00:00+07:00',
      },
    ],
    total: 1,
    page: 1,
    page_size: 15,
    pages: 1,
  }
}

describe('Phase 06-A: PvDashboardView & PvBoardReportsView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('denies dashboard when user lacks VIEW_DASHBOARD and skips API calls', async () => {
    setTestUser({
      id: 1,
      username: 'stu',
      full_name: 'นักเรียน',
      roles: [makeRole({ role: 'student' })],
    })

    const router = createTestRouter()
    await router.push('/app/dashboard')
    const wrapper = mount(PvDashboardView, { global: { plugins: [router] } })
    await flushPromises()

    expect(mockGetDashboardSummary).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('ไม่มีสิทธิ์เข้าถึงหน้าภาพรวม')
  })

  it('loads summary, traffic, and open report count for school-wide scope and passes levels on queue click', async () => {
    setTestUser({
      id: 2,
      username: 'pres',
      full_name: 'ประธานสภา',
      is_admin: true,
      permissions: ['VIEW_DASHBOARD', 'RECEIVE_ISSUES', 'MANAGE_ANNOUNCEMENTS'],
      roles: [makeRole({ role: 'council_president', room_id: 1, room_name: 'ม.6/1', level: 'ม.6', is_admin: true })],
    })

    mockGetDashboardSummary.mockResolvedValue(makeSummary({ scope: 'all' }))
    mockGetDashboardTraffic.mockResolvedValue(makeTraffic())
    mockListReports.mockResolvedValue(makeReportsResponse('open'))

    const router = createTestRouter()
    await router.push('/app/dashboard')
    const wrapper = mount(PvDashboardView, { global: { plugins: [router] } })
    await flushPromises()

    expect(mockGetDashboardSummary).toHaveBeenCalledTimes(1)
    expect(mockGetDashboardTraffic).toHaveBeenCalledTimes(1)
    expect(mockListReports).toHaveBeenCalledWith({ status: 'open', limit: 1 })
    expect(wrapper.find('[data-testid="dashboard-metrics"]').text()).toContain('12')
    expect(wrapper.find('[data-testid="dashboard-traffic-card"]').text()).toContain('120')
    expect(wrapper.find('[data-testid="next-link-moderation"]').text()).toContain('1 รายงานรอตรวจ')

    const pushSpy = vi.spyOn(router, 'push')
    await wrapper.find('[data-testid="metric-pending"]').trigger('click')
    expect(pushSpy).toHaveBeenCalledWith({
      name: 'received-issues',
      query: { status: 'pending', levels: 'room,level,council' },
    })
  })

  it('skips /traffic and omits levels query param for level-scoped teacher dashboard', async () => {
    setTestUser({
      id: 3,
      username: 'teacher4',
      full_name: 'ครูประจำชั้น ม.4',
      permissions: ['VIEW_DASHBOARD', 'RECEIVE_ISSUES'],
      roles: [makeRole({ role: 'teacher', room_id: null, room_name: null, student_no: null, level: null, staff_level: 'ม.4', permissions: ['VIEW_DASHBOARD'] })],
    })

    mockGetDashboardSummary.mockResolvedValue(makeSummary({ scope: 'level', scope_label: 'ม.4', total_issues: 5, pending: 2 }))

    const router = createTestRouter()
    await router.push('/app/dashboard')
    const wrapper = mount(PvDashboardView, { global: { plugins: [router] } })
    await flushPromises()

    expect(mockGetDashboardSummary).toHaveBeenCalledTimes(1)
    expect(mockGetDashboardTraffic).not.toHaveBeenCalled()
    expect(mockListReports).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="dashboard-scope-text"]').text()).toContain('ชั้น ม.4')
    expect(wrapper.find('[data-testid="dashboard-traffic-card"]').exists()).toBe(false)

    const pushSpy = vi.spyOn(router, 'push')
    await wrapper.find('[data-testid="metric-total"]').trigger('click')
    expect(pushSpy).toHaveBeenCalledWith({
      name: 'received-issues',
      query: { status: 'all' },
    })
  })

  it('shows retry empty state on dashboard error and recovers on retry', async () => {
    setTestUser({
      id: 4,
      username: 'admin',
      full_name: 'แอดมิน',
      is_admin: true,
      permissions: ['VIEW_DASHBOARD'],
      roles: [makeRole({ role: 'admin', room_id: null, room_name: null, student_no: null, level: null, is_admin: true })],
    })

    mockGetDashboardSummary.mockRejectedValueOnce(new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'))
    mockGetDashboardSummary.mockResolvedValueOnce(makeSummary({ scope: 'none' }))

    const router = createTestRouter()
    await router.push('/app/dashboard')
    const wrapper = mount(PvDashboardView, { global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.text()).toContain('โหลดภาพรวมไม่สำเร็จ')
    await wrapper.find('.empty button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('ยังไม่ได้กำหนดระดับชั้นที่ดูแล')
  })

  it('blocks board-reports when user lacks council authority', async () => {
    setTestUser({
      id: 5,
      username: 'stu2',
      full_name: 'นักเรียน',
      roles: [makeRole({ role: 'student' })],
    })

    const router = createTestRouter()
    await router.push('/app/boards/reports')
    const wrapper = mount(PvBoardReportsView, { global: { plugins: [router] } })
    await flushPromises()

    expect(mockListReports).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('เฉพาะสภานักเรียนและผู้ดูแลระบบ')
  })

  it('loads open reports, marks report notification group read, filters by reason, and hides content with note', async () => {
    setTestUser({
      id: 6,
      username: 'council',
      full_name: 'สภานักเรียน',
      permissions: ['VIEW_DASHBOARD'],
      roles: [makeRole({ role: 'council_member', room_id: null, room_name: null, student_no: null, level: null })],
    })

    mockListReports.mockResolvedValue(makeReportsResponse('open'))
    let resolvePending!: (val: { report_id: number; status: string }) => void
    mockResolveReport.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve
        }),
    )

    const router = createTestRouter()
    await router.push('/app/boards/reports')
    const wrapper = mount(PvBoardReportsView, {
      global: { plugins: [router], stubs: { Teleport: { template: '<div><slot /></div>' } } },
    })
    await flushPromises()

    expect(mockListReports).toHaveBeenCalledWith({
      status: 'open',
      reason: undefined,
      q: undefined,
      limit: 15,
      offset: 0,
    })
    expect(mockReadNotifications).toHaveBeenCalledWith({ group_type: 'report' })
    expect(wrapper.find('[data-testid="report-card-71"]').text()).toContain('ปรับปรุงห้องสมุด')

    await wrapper.find('[data-testid="moderation-reason-select"]').setValue('profanity')
    await flushPromises()
    expect(mockListReports).toHaveBeenLastCalledWith({
      status: 'open',
      reason: 'profanity',
      q: undefined,
      limit: 15,
      offset: 0,
    })

    await wrapper.find('[data-testid="hide-report-71"]').trigger('click')
    await wrapper.find('#moderation-note-input').setValue('ซ่อนตามกฎบอร์ด')

    const confirmBtn = wrapper.find('[data-testid="moderation-confirm-submit"]')
    await confirmBtn.trigger('click')
    await confirmBtn.trigger('click')

    expect(mockResolveReport).toHaveBeenCalledTimes(1)
    expect(mockResolveReport).toHaveBeenCalledWith(71, 'hide', 'ซ่อนตามกฎบอร์ด')

    resolvePending({ report_id: 71, status: 'resolved' })
    await flushPromises()
  })

  it('dismisses report when confirm action is dismiss', async () => {
    setTestUser({
      id: 7,
      username: 'council2',
      full_name: 'สภานักเรียน 2',
      roles: [makeRole({ role: 'council_president', room_id: null, room_name: null, student_no: null, level: null })],
    })

    mockListReports.mockResolvedValue(makeReportsResponse('open'))
    mockResolveReport.mockResolvedValue({ report_id: 71, status: 'dismissed' })

    const router = createTestRouter()
    await router.push('/app/boards/reports')
    const wrapper = mount(PvBoardReportsView, {
      global: { plugins: [router], stubs: { Teleport: { template: '<div><slot /></div>' } } },
    })
    await flushPromises()

    await wrapper.find('[data-testid="dismiss-report-71"]').trigger('click')
    await wrapper.find('[data-testid="moderation-confirm-submit"]').trigger('click')
    await flushPromises()

    expect(mockResolveReport).toHaveBeenCalledWith(71, 'dismiss', undefined)
  })
})
