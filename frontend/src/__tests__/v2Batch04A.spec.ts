import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cancelIssue,
  createComment,
  deleteComment,
  getIssue,
  getIssueImages,
  listIssues,
  updateComment,
} from '@/services/issue'
import { createBookmark, deleteBookmark, getBookmarkStatus } from '@/services/bookmark'
import { useAuthStore } from '@/stores/auth'
import type { AuthUser, UserRoleInfo } from '@/types/auth'
import { DEFAULT_ISSUE_IMAGE_LIMITS, type Issue, type IssueListResponse } from '@/types/issue'
import {
  applyDocumentUiMode,
  isRouteV2Ready,
  resolveEffectiveUi,
  syncInitialUiMode,
  UI_VERSION_STORAGE_KEY,
} from '@/v2/composables/useUiVersion'
import { usePvNav } from '@/v2/composables/usePvNav'
import { resolveWorkAreaForRoute, useWorkMode } from '@/v2/composables/useWorkMode'
import PvReceivedIssuesView from '@/v2/views/issues/PvReceivedIssuesView.vue'
import PvIssueDetailView from '@/v2/views/issues/PvIssueDetailView.vue'
import {
  buildQueueDetailQuery,
  canAcceptIssue,
  selectQueueBackQuery,
} from '@/v2/views/issues/issueAccess'
import {
  DOING_STATUSES,
  DONE_STATUSES,
  NOT_RESOLVED_STATUSES,
  WAITING_STATUSES,
  buildQueueUrlQuery,
  buildReceivedListParams,
  effectiveQueueResponsibilities,
  parseQueueUrlState,
  queueDueLabel,
  queueRowSubtitle,
  receivedQueueScreenState,
  resolveQueueScopeLabels,
  selectablePyramidLevels,
} from '@/v2/views/issues/receivedQueue'
import {
  FIXTURE_QUEUE_NOW_MS,
  resolveFixtureQueueSnapshot,
} from '@/v2/fixtures/receivedQueueReference'

vi.mock('@/services/issue', () => ({
  listIssues: vi.fn<typeof listIssues>(),
  getIssue: vi.fn<typeof getIssue>(),
  getIssueImages: vi.fn<typeof getIssueImages>(),
  cancelIssue: vi.fn<typeof cancelIssue>(),
  createComment: vi.fn<typeof createComment>(),
  updateComment: vi.fn<typeof updateComment>(),
  deleteComment: vi.fn<typeof deleteComment>(),
}))

vi.mock('@/services/bookmark', () => ({
  getBookmarkStatus: vi.fn<typeof getBookmarkStatus>(),
  createBookmark: vi.fn<typeof createBookmark>(),
  deleteBookmark: vi.fn<typeof deleteBookmark>(),
}))

const Stub = defineComponent({ render: () => h('div', { class: 'stub' }) })
const cleanups: Array<() => void> = []

function makeRole(overrides: Partial<UserRoleInfo>): UserRoleInfo {
  return {
    role: 'student',
    room_id: 41,
    room_name: 'ม.4/1',
    student_no: 1,
    first_name: 'ทดสอบ',
    level: 'ม.4',
    staff_level: null,
    is_admin: false,
    permissions: ['SUBMIT_ISSUE', 'VIEW_OWN_ISSUES'],
    responsibilities: [],
    ...overrides,
  }
}

function makeUser(overrides: Partial<AuthUser> & { roles: UserRoleInfo[] }): AuthUser {
  const perms = [...new Set(overrides.roles.flatMap((r) => r.permissions))]
  return {
    id: 11,
    username: 'staff11',
    full_name: 'มิ้นท์ หัวหน้าห้อง',
    first_name: 'มิ้นท์',
    is_admin: overrides.roles.some((r) => r.is_admin),
    permissions: perms,
    must_change_password: false,
    ...overrides,
  }
}

function makeIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    id: 109,
    room_id: 41,
    room_name: 'ม.4/1',
    main_category: 'report',
    category: 'complaint',
    title: 'พัดลมตัวที่ 3 หมุนช้า มีเสียงดัง',
    description: 'พัดลมเพดานมีเสียงดังมาก',
    image_url: null,
    reporter_id: 21,
    reporter_name: 'ต้นกล้า',
    reporter_room: 'ม.4/1',
    current_level: 'room',
    current_assignee_id: null,
    current_assignee_role: null,
    current_assignee_name: null,
    status: 'pending',
    priority: 'normal',
    is_anonymous: false,
    requested_destination: 'normal',
    published_board_id: null,
    resolved_at: null,
    created_at: '2026-12-21T08:40:00+07:00',
    updated_at: '2026-12-21T08:40:00+07:00',
    steps: [],
    countdown: null,
    escalations: [],
    status_history: [],
    comments: [],
    ...overrides,
  }
}

function makePage(
  items: Issue[],
  total = items.length,
  page = 1,
  pageSize = 20,
): IssueListResponse {
  return {
    items,
    total,
    page,
    page_size: pageSize,
    pages: total > 0 ? Math.ceil(total / pageSize) : 0,
  }
}

function makeQueueRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/issues/received', redirect: '/app/issues/received' },
      { path: '/app/home', name: 'home', component: Stub },
      { path: '/app/playbooks', name: 'playbooks', component: Stub },
      { path: '/app/issues/mine', name: 'my-issues', component: Stub },
      { path: '/app/issues/received', name: 'received-issues', component: PvReceivedIssuesView },
      { path: '/app/issues/:id', name: 'issue-detail', component: PvIssueDetailView },
      { path: '/app/issues/:id/edit', name: 'issue-edit', component: Stub },
      { path: '/app/boards/:id', name: 'board-detail', component: Stub },
    ],
  })
}

async function mountQueue(user: AuthUser, initialUrl = '/app/issues/received') {
  const pinia = createPinia()
  setActivePinia(pinia)
  const auth = useAuthStore(pinia)
  auth.setToken('tok-04a')
  auth.setUser(user)

  const router = makeQueueRouter()
  await router.push(initialUrl)
  await router.isReady()

  const wrapper = mount(RouterView, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  cleanups.push(() => wrapper.unmount())
  await flushPromises()
  await nextTick()
  return { wrapper, router, auth }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useRealTimers()
  localStorage.clear()
  sessionStorage.clear()
  document.body.innerHTML = ''
  const { resetWorkMode } = useWorkMode()
  resetWorkMode()
})

afterEach(() => {
  vi.useRealTimers()
  for (const fn of cleanups.splice(0)) fn()
  document.body.innerHTML = ''
  localStorage.clear()
  sessionStorage.clear()
})

describe('Batch 04-A · สิทธิ์และขอบเขตคิวของผู้ใช้แต่ละบทบาทตาม Permission Matrix', () => {
  const RECEIVE_PERMS = [
    'SUBMIT_ISSUE',
    'VIEW_OWN_ISSUES',
    'RECEIVE_ISSUES',
    'MANAGE_ISSUE_STEPS',
    'SET_COUNTDOWN',
    'ESCALATE_ISSUE',
    'VIEW_LEVEL_PYRAMID',
  ]

  it.each([
    {
      name: 'หัวหน้าห้อง (class_president)',
      role: makeRole({ role: 'class_president', room_name: 'ม.4/1', permissions: RECEIVE_PERMS }),
      expectedDuties: [],
      expectedBadge: 'ม.4/1 · เรื่องในห้อง',
      expectedWorkAreas: ['queue', 'help'],
    },
    {
      name: 'รองวิชาการ (vice_academic)',
      role: makeRole({ role: 'vice_academic', room_name: 'ม.4/1', permissions: RECEIVE_PERMS }),
      expectedDuties: ['academic'],
      expectedBadge: 'ม.4/1 · ฝ่ายวิชาการ',
      expectedWorkAreas: ['queue', 'help'],
    },
    {
      name: 'รองวินัย (vice_discipline)',
      role: makeRole({ role: 'vice_discipline', room_name: 'ม.4/1', permissions: RECEIVE_PERMS }),
      expectedDuties: ['discipline'],
      expectedBadge: 'ม.4/1 · ฝ่ายวินัย',
      expectedWorkAreas: ['queue', 'help'],
    },
    {
      name: 'รองกิจกรรม (vice_activity)',
      role: makeRole({ role: 'vice_activity', room_name: 'ม.4/1', permissions: RECEIVE_PERMS }),
      expectedDuties: ['activity'],
      expectedBadge: 'ม.4/1 · ฝ่ายกิจกรรม',
      expectedWorkAreas: ['queue', 'help'],
    },
    {
      name: 'รองปฏิคม (vice_reception)',
      role: makeRole({ role: 'vice_reception', room_name: 'ม.4/1', permissions: RECEIVE_PERMS }),
      expectedDuties: ['reception'],
      expectedBadge: 'ม.4/1 · ฝ่ายปฏิคม',
      expectedWorkAreas: ['queue', 'help'],
    },
    {
      name: 'ประธานระดับ (level_president)',
      role: makeRole({
        role: 'level_president',
        room_name: 'ม.4/3',
        level: 'ม.4',
        permissions: [...RECEIVE_PERMS, 'MANAGE_STUDENTS'],
      }),
      expectedDuties: [],
      expectedBadge: 'ม.4 · เรื่องที่ส่งต่อมาจากห้อง',
      expectedWorkAreas: ['queue', 'people', 'help'],
    },
    {
      name: 'ผู้ช่วยหัวหน้าระดับ (level_vice_president)',
      role: makeRole({
        role: 'level_vice_president',
        room_name: 'ม.4/2',
        level: 'ม.4',
        permissions: [...RECEIVE_PERMS, 'MANAGE_STUDENTS'],
        responsibilities: ['academic', 'reception'],
      }),
      expectedDuties: ['academic', 'reception'],
      expectedBadge: 'ม.4 · ฝ่ายวิชาการและปฏิคม',
      expectedWorkAreas: ['queue', 'people', 'help'],
    },
    {
      name: 'สภานักเรียน (council_member)',
      role: makeRole({
        role: 'council_member',
        room_name: 'ม.5/2',
        level: 'ม.5',
        permissions: [...RECEIVE_PERMS, 'VIEW_DASHBOARD', 'MANAGE_ANNOUNCEMENTS'],
        responsibilities: ['academic', 'activity'],
      }),
      expectedDuties: ['academic', 'activity'],
      expectedBadge: 'สภานักเรียน · ฝ่ายวิชาการและกิจกรรม',
      expectedWorkAreas: ['dash', 'queue', 'ann', 'mod', 'help'],
    },
    {
      name: 'ครูทั่วไปจำกัดระดับชั้น (teacher)',
      role: makeRole({
        role: 'teacher',
        room_id: null,
        room_name: null,
        level: null,
        staff_level: 'ม.4',
        permissions: [...RECEIVE_PERMS, 'MANAGE_STUDENTS', 'VIEW_DASHBOARD'],
      }),
      expectedDuties: [],
      expectedBadge: 'ม.4 · ทุกขั้นในระดับชั้น',
      expectedWorkAreas: ['dash', 'queue', 'people', 'help'],
    },
    {
      name: 'ประธานสภา / แอดมิน (council_president)',
      role: makeRole({
        role: 'council_president',
        room_name: 'ม.6/1',
        level: 'ม.6',
        is_admin: true,
        permissions: [
          ...RECEIVE_PERMS,
          'MANAGE_STUDENTS',
          'VIEW_DASHBOARD',
          'MANAGE_SETTINGS',
          'VIEW_AUDIT_LOG',
          'MANAGE_ANNOUNCEMENTS',
          'MANAGE_EVENTS',
        ],
      }),
      expectedDuties: [],
      expectedBadge: 'เฉพาะเรื่องที่ส่งถึงสภา',
      expectedWorkAreas: [
        'dash',
        'queue',
        'ann',
        'mod',
        'event',
        'people',
        'year',
        'audit',
        'prefs',
        'help',
      ],
    },
  ])(
    '$name เห็นขอบเขตคิว หมวดหน้าที่ และเมนูพื้นที่ทำงานตรงตาม matrix',
    async ({ role, expectedDuties, expectedBadge, expectedWorkAreas }) => {
      const duties = effectiveQueueResponsibilities([role], role.responsibilities)
      expect(duties).toEqual(expectedDuties)

      const scope = resolveQueueScopeLabels({
        roles: [role],
        isAdmin: role.is_admin,
        effectiveResponsibilities: duties,
      })
      expect(scope.queueBadgeLabel).toBe(expectedBadge)

      const pinia = createPinia()
      setActivePinia(pinia)
      const auth = useAuthStore(pinia)
      auth.setToken('tok-role')
      auth.setUser(makeUser({ roles: [role] }))

      const router = makeQueueRouter()
      await router.push('/app/issues/received')
      await router.isReady()

      let nav!: ReturnType<typeof usePvNav>
      const Probe = defineComponent({
        setup() {
          nav = usePvNav()
          return () => h('div')
        },
      })
      const probeWrapper = mount(Probe, { global: { plugins: [pinia, router] } })
      cleanups.push(() => probeWrapper.unmount())

      expect(nav.hasWorkAccess.value).toBe(true)
      expect(nav.permittedWorkAreas.value.map((a) => a.key)).toEqual(expectedWorkAreas)
      expect(nav.activeWorkArea.value).toBe('queue')
    },
  )

  it('นักเรียนทั่วไปไม่มีสิทธิ์เข้าพื้นที่ทำงาน และเลือกดูระดับพีระมิดไม่ได้', () => {
    const studentRole = makeRole({
      role: 'student',
      permissions: ['SUBMIT_ISSUE', 'VIEW_OWN_ISSUES'],
    })
    expect(effectiveQueueResponsibilities([studentRole])).toEqual([])
    expect(selectablePyramidLevels('')).toEqual([])
    expect(resolveQueueScopeLabels({ roles: [studentRole], isAdmin: false }).queueBadgeLabel).toBe(
      'ไม่มีขอบเขตรับเรื่อง',
    )
  })
})

describe('Batch 04-A · การซ่อนปุ่มรับเรื่องเมื่อเป็นเรื่องของตัวเองและขอบเขตผู้รับ', () => {
  const RECEIVE_PERMS = ['RECEIVE_ISSUES']

  it('ซ่อนสิทธิ์รับเรื่องเสมอเมื่อ reporter_id ตรงกับผู้ใช้ปัจจุบัน แม้เป็นหัวหน้าห้อง ประธานระดับ หรือแอดมิน', () => {
    const ownRoomIssue = makeIssue({
      id: 201,
      reporter_id: 11,
      room_id: 41,
      room_name: 'ม.4/1',
      current_level: 'room',
    })
    const peerRoomIssue = makeIssue({
      id: 202,
      reporter_id: 99,
      room_id: 41,
      room_name: 'ม.4/1',
      current_level: 'room',
    })
    const otherRoomIssue = makeIssue({
      id: 203,
      reporter_id: 99,
      room_id: 42,
      room_name: 'ม.4/2',
      current_level: 'room',
    })
    const otherGradeIssue = makeIssue({
      id: 204,
      reporter_id: 99,
      room_id: 51,
      room_name: 'ม.5/1',
      current_level: 'level',
    })
    const assignedIssue = makeIssue({
      id: 205,
      reporter_id: 99,
      current_assignee_id: 88,
      status: 'in_progress',
    })

    const classPres = {
      id: 11,
      isAdmin: false,
      roles: [
        makeRole({
          role: 'class_president',
          room_id: 41,
          room_name: 'ม.4/1',
          permissions: RECEIVE_PERMS,
        }),
      ],
    }
    expect(canAcceptIssue(ownRoomIssue, classPres)).toBe(false)
    expect(canAcceptIssue(peerRoomIssue, classPres)).toBe(true)
    expect(canAcceptIssue(otherRoomIssue, classPres)).toBe(false)
    expect(canAcceptIssue(otherGradeIssue, classPres)).toBe(false)
    expect(canAcceptIssue(assignedIssue, classPres)).toBe(false)

    const gradePres = {
      id: 11,
      isAdmin: false,
      roles: [
        makeRole({
          role: 'level_president',
          room_id: 43,
          room_name: 'ม.4/3',
          level: 'ม.4',
          permissions: RECEIVE_PERMS,
        }),
      ],
    }
    expect(canAcceptIssue(ownRoomIssue, gradePres)).toBe(false)
    expect(canAcceptIssue(otherRoomIssue, gradePres)).toBe(true)
    expect(canAcceptIssue(otherGradeIssue, gradePres)).toBe(false)

    const teacherM4 = {
      id: 11,
      isAdmin: false,
      roles: [
        makeRole({
          role: 'teacher',
          room_id: null,
          room_name: null,
          level: null,
          staff_level: 'ม.4',
          permissions: RECEIVE_PERMS,
        }),
      ],
    }
    expect(canAcceptIssue(ownRoomIssue, teacherM4)).toBe(false)
    expect(canAcceptIssue(otherRoomIssue, teacherM4)).toBe(true)
    expect(canAcceptIssue(otherGradeIssue, teacherM4)).toBe(false)

    const adminActor = {
      id: 11,
      isAdmin: true,
      roles: [makeRole({ role: 'council_president', is_admin: true, permissions: RECEIVE_PERMS })],
    }
    expect(canAcceptIssue(ownRoomIssue, adminActor)).toBe(false)
    expect(canAcceptIssue(otherGradeIssue, adminActor)).toBe(true)
  })

  it('แสดงป้าย "เรื่องที่คุณแจ้งเอง" ในแถวคิวเมื่อเป็นเรื่องของตัวเอง และไม่มีปุ่มรับเรื่องใน DOM', async () => {
    const ownIssue = makeIssue({ id: 301, reporter_id: 11, title: 'เรื่องที่หัวหน้าห้องแจ้งเอง' })
    const peerIssue = makeIssue({ id: 302, reporter_id: 25, title: 'เรื่องของเพื่อนในห้อง' })

    vi.mocked(listIssues).mockResolvedValue(makePage([ownIssue, peerIssue], 2))

    const user = makeUser({
      id: 11,
      roles: [
        makeRole({
          role: 'class_president',
          room_id: 41,
          room_name: 'ม.4/1',
          permissions: ['RECEIVE_ISSUES'],
        }),
      ],
    })
    await mountQueue(user)

    expect(queueRowSubtitle(ownIssue, 11)).toContain('เรื่องที่คุณแจ้งเอง')
    expect(queueRowSubtitle(peerIssue, 11)).not.toContain('เรื่องที่คุณแจ้งเอง')

    const ownRow = document.querySelector('[data-testid="queue-row-301"]')
    const peerRow = document.querySelector('[data-testid="queue-row-302"]')
    expect(ownRow?.getAttribute('data-own-issue')).toBe('true')
    expect(ownRow?.textContent).toContain('เรื่องที่คุณแจ้งเอง')
    expect(peerRow?.getAttribute('data-own-issue')).toBeNull()

    expect(document.querySelector('[data-testid="issue-accept-button"]')).toBeNull()
    const acceptBtns = [...document.querySelectorAll('button')].filter((b) =>
      b.textContent?.includes('รับเรื่อง'),
    )
    expect(acceptBtns).toHaveLength(0)
  })
})

describe('Batch 04-A · ตัวกรอง Metric, Status, Responsibilities, Pyramid Levels, Search & Deep Link', () => {
  it('ตัดระดับใน URL ที่สูงกว่าสิทธิ์ทิ้งแบบ fail-closed และแปลงพารามิเตอร์ GET /api/issues?received=true ตรงสัญญา', () => {
    // ประธานระดับ ม.4 พยายามแก้ URL เป็น ?levels=room,council → ต้องตัด council ออก เหลือเฉพาะ room
    const parsed = parseQueueUrlState(
      { levels: 'room,council', status: 'all', q: '  พัดลม  ', sort: 'asc', page: '2' },
      { myLevel: 'level', selectableLevels: ['room', 'level'], hasResponsibilities: false },
    )
    expect(parsed.levelSelections).toEqual(['room'])
    expect(parsed.statusFilter).toBe('')
    expect(parsed.sort).toBe('asc')
    expect(parsed.page).toBe(2)

    const apiParams = buildReceivedListParams(parsed, {
      hasLevelChoice: true,
      effectiveResponsibilities: [],
      pageSize: 20,
    })
    expect(apiParams).toEqual({
      received: true,
      status: undefined,
      main_category: undefined,
      category: undefined,
      levels: 'room',
      q: 'พัดลม',
      sort: 'asc',
      limit: 20,
      offset: 20,
    })

    const cleanUrl = buildQueueUrlQuery(
      parsed,
      {},
      { myLevel: 'level', hasResponsibilities: false },
    )
    expect(cleanUrl).toEqual({
      status: 'all',
      q: 'พัดลม',
      levels: 'room',
      sort: 'asc',
      page: '2',
    })
  })

  it('ใช้ตัวเลขยอดรวมจาก res.total ของ API เท่านั้น (ไม่คำนวณจากจำนวนแถวในหน้าปัจจุบัน) และไม่มี request ต่อการ์ด', async () => {
    const page1Items = [
      makeIssue({ id: 401, status: 'pending' }),
      makeIssue({
        id: 402,
        status: 'in_progress',
        current_assignee_id: 11,
        current_assignee_name: 'มิ้นท์',
      }),
    ]

    vi.mocked(listIssues).mockImplementation(async (params) => {
      if (params.status === NOT_RESOLVED_STATUSES) return makePage(page1Items, 47, 1, 20)
      if (params.status === WAITING_STATUSES) return makePage([page1Items[0]!], 30, 1, 1)
      if (params.status === DOING_STATUSES) return makePage([page1Items[1]!], 17, 1, 1)
      if (params.status === DONE_STATUSES) return makePage([], 12, 1, 1)
      return makePage([], 0)
    })

    const user = makeUser({
      roles: [
        makeRole({ role: 'class_president', room_name: 'ม.4/1', permissions: ['RECEIVE_ISSUES'] }),
      ],
    })
    const { router } = await mountQueue(user)

    // ยอดต้องเป็น 47 / 30 / 17 / — / จบแล้ว (12) จาก API total ไม่ใช่ 2 / 1 / 1 / 0 จาก page1Items!
    expect(document.querySelector('[data-testid="metric-all"] strong')?.textContent).toBe('47')
    expect(document.querySelector('[data-testid="metric-waiting"] strong')?.textContent).toBe('30')
    expect(document.querySelector('[data-testid="metric-doing"] strong')?.textContent).toBe('17')
    expect(document.querySelector('[data-testid="metric-due"] strong')?.textContent).toBe('—')
    expect(document.querySelector('[data-testid="toggle-done"]')?.textContent?.trim()).toBe(
      'จบแล้ว (12)',
    )
    expect(getIssue).not.toHaveBeenCalled()

    // กดบัตร "รอรับ" → เปลี่ยน URL ?status=pending,escalated และโหลดรายการรอรับ
    document.querySelector<HTMLButtonElement>('[data-testid="metric-waiting"]')?.click()
    await flushPromises()
    expect(router.currentRoute.value.query.status).toBe(WAITING_STATUSES)

    // กดบัตร "ใกล้ครบ / เกิน" → แสดงสถานะ unsupported อย่างซื่อสัตย์แทนการโกหกผู้ใช้ว่าเป็น 0
    document.querySelector<HTMLButtonElement>('[data-testid="metric-due"]')?.click()
    await flushPromises()
    expect(router.currentRoute.value.query.metric).toBe('due')
    expect(document.querySelector('[data-testid="queue-due-unsupported"]')).not.toBeNull()

    // กดปุ่ม "ดูเรื่องที่กำลังทำ" จากหน้า unsupported → สลับเข้า status=in_progress ทันที
    document.querySelector<HTMLButtonElement>('[data-testid="queue-switch-doing"]')?.click()
    await flushPromises()
    expect(router.currentRoute.value.query.status).toBe(DOING_STATUSES)
    expect(router.currentRoute.value.query.metric).toBeUndefined()

    // กดปุ่ม "จบแล้ว (12)" → สลับดู resolved,rejected,cancelled
    document.querySelector<HTMLButtonElement>('[data-testid="toggle-done"]')?.click()
    await flushPromises()
    expect(router.currentRoute.value.query.status).toBe(DONE_STATUSES)
  })

  it('กรองตามหน้าที่เริ่มต้นสำหรับรอง 4 ฝ่าย และสลับดูทุกหมวดในห้องได้พร้อมจำใน URL (?duty=all)', async () => {
    vi.mocked(listIssues).mockResolvedValue(
      makePage([makeIssue({ category: 'reception', main_category: 'suggestion' })], 1),
    )

    const deputyUser = makeUser({
      id: 22,
      roles: [
        makeRole({ role: 'vice_reception', room_name: 'ม.4/1', permissions: ['RECEIVE_ISSUES'] }),
      ],
    })
    const { router } = await mountQueue(deputyUser)

    expect(listIssues).toHaveBeenCalledWith(
      expect.objectContaining({
        received: true,
        status: NOT_RESOLVED_STATUSES,
        category: 'reception',
      }),
    )
    expect(document.querySelector('[data-testid="queue-scope-badge"]')?.textContent).toContain(
      'ม.4/1 · ฝ่ายปฏิคม',
    )

    // สลับ dropdown หมวดเป็น "ทุกหมวด" → ส่ง category: undefined และติด ?duty=all บน URL เพื่อคงค่าหลัง refresh
    const select = document.querySelector<HTMLSelectElement>(
      '[data-testid="queue-category-select"]',
    )
    expect(select?.value).toBe('__duty__')
    if (select) {
      select.value = ''
      select.dispatchEvent(new Event('change'))
    }
    await flushPromises()

    expect(router.currentRoute.value.query.duty).toBe('all')
    expect(listIssues).toHaveBeenLastCalledWith(
      expect.objectContaining({
        received: true,
        category: undefined,
        main_category: undefined,
      }),
    )
  })

  it('ค้นหา q แบบ debounce 300ms, กรองระดับพีระมิด levels และป้องกันผลลัพธ์เก่าทับผลใหม่ (race safety)', async () => {
    vi.useFakeTimers()

    const pendingSlow: { resolve: ((res: IssueListResponse) => void) | null } = { resolve: null }
    vi.mocked(listIssues).mockImplementation((params) => {
      if (params.q === 'เก่า' && params.limit === 20) {
        return new Promise<IssueListResponse>((resolve) => {
          pendingSlow.resolve = resolve
        })
      }
      if (params.q === 'ใหม่' && params.limit === 20) {
        return Promise.resolve(makePage([makeIssue({ id: 502, title: 'ผลลัพธ์คำค้นใหม่' })], 1))
      }
      return Promise.resolve(makePage([makeIssue({ id: 501, title: 'รายการเริ่มต้น' })], 1))
    })

    const gradeUser = makeUser({
      id: 31,
      roles: [
        makeRole({
          role: 'level_president',
          room_name: 'ม.4/3',
          level: 'ม.4',
          permissions: ['RECEIVE_ISSUES'],
        }),
      ],
    })
    const { router } = await mountQueue(gradeUser)

    const input = document.querySelector<HTMLInputElement>('[data-testid="queue-search"]')
    expect(input).toBeTruthy()

    // พิมพ์คำค้นแรก "เก่า" แล้วรอครบ 300ms (คำขอแรกค้างอยู่)
    if (input) {
      input.value = 'เก่า'
      input.dispatchEvent(new Event('input'))
    }
    vi.advanceTimersByTime(300)
    await flushPromises()

    // พิมพ์คำค้นใหม่ "ใหม่" ทันทีแล้วรอครบ 300ms (คำขอใหม่ตอบกลับก่อน)
    if (input) {
      input.value = 'ใหม่'
      input.dispatchEvent(new Event('input'))
    }
    vi.advanceTimersByTime(300)
    await flushPromises()
    expect(router.currentRoute.value.query.q).toBe('ใหม่')
    expect(document.body.textContent).toContain('ผลลัพธ์คำค้นใหม่')

    // คำขอเก่าเพิ่งตอบกลับทีหลัง → ต้องไม่ทับผลลัพธ์คำค้นใหม่
    pendingSlow.resolve?.(makePage([makeIssue({ id: 999, title: 'ผลลัพธ์เก่าที่ตอบช้า' })], 1))
    await flushPromises()
    expect(document.body.textContent).toContain('ผลลัพธ์คำค้นใหม่')
    expect(document.body.textContent).not.toContain('ผลลัพธ์เก่าที่ตอบช้า')

    // เปิดแผ่นตัวกรองแล้วติ๊กดูระดับห้องเพิ่ม (levels=level,room)
    document.querySelector<HTMLButtonElement>('[data-testid="queue-filter-open"]')?.click()
    await flushPromises()
    await nextTick()
    const roomCheckbox = document.querySelector<HTMLInputElement>(
      '[data-testid="level-checkbox-room"]',
    )
    expect(roomCheckbox).not.toBeNull()
    expect(document.querySelector('[data-testid="level-checkbox-council"]')).toBeNull()
    roomCheckbox?.click()
    await flushPromises()
    expect(router.currentRoute.value.query.levels).toBe('level,room')
  })

  it('เปิดหน้ารายละเอียด /app/issues/:id จากคิว คงโหมดพื้นที่ทำงาน ไม่ปนสิทธิ์ผู้แจ้ง และกดปิดกลับมาคิวพร้อม query เดิม', async () => {
    const item = makeIssue({
      id: 601,
      reporter_id: 77,
      is_anonymous: true,
      status: 'in_progress',
      current_assignee_id: 11,
      current_assignee_name: 'มิ้นท์',
    })
    vi.mocked(listIssues).mockResolvedValue(makePage([item], 1))
    vi.mocked(getIssue).mockResolvedValue(item)
    vi.mocked(getIssueImages).mockResolvedValue({ items: [], limits: DEFAULT_ISSUE_IMAGE_LIMITS })
    vi.mocked(getBookmarkStatus).mockResolvedValue({ bookmarked: false, bookmark_id: null })

    const user = makeUser({
      id: 11,
      roles: [
        makeRole({ role: 'class_president', room_name: 'ม.4/1', permissions: ['RECEIVE_ISSUES'] }),
      ],
    })
    const { router } = await mountQueue(user, '/app/issues/received?status=in_progress&q=พัดลม')

    const rowLink = document.querySelector<HTMLAnchorElement>('[data-testid="queue-row-601"]')
    expect(rowLink?.getAttribute('href')).toContain('from=received')
    expect(rowLink?.getAttribute('href')).toContain('status=in_progress')
    rowLink?.click()
    await flushPromises()
    await nextTick()

    expect(router.currentRoute.value.name).toBe('issue-detail')
    expect(resolveWorkAreaForRoute('issue-detail', '', router.currentRoute.value.query)).toBe(
      'queue',
    )

    // ผู้รับงานไม่ใช่ผู้แจ้ง (reporter_id=77 vs user.id=11) → ต้องไม่เห็นปุ่มแก้ไข/ยกเลิกของผู้แจ้ง และไม่แสดงคำเตือนชื่อจริงของผู้แจ้งซ่อนชื่อ
    expect(document.querySelector('[data-testid="issue-edit-button"]')).toBeNull()
    expect(document.querySelector('[data-testid="issue-cancel-button"]')).toBeNull()
    expect(document.querySelector('.note.private')).toBeNull()

    // กดปิดแผ่นรายละเอียด → กลับมาที่ received-issues พร้อมตัวกรองเดิมครบถ้วน
    document.querySelector<HTMLButtonElement>('dialog[open] button[aria-label="ปิด"]')?.click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('received-issues')
    expect(router.currentRoute.value.query).toEqual({
      status: 'in_progress',
      q: 'พัดลม',
    })
  })
})

describe('Batch 04-A · สถานะหน้าจอ (Loading / Error / Empty / Empty-After-Filter), ตาราง vs การ์ด, Fixture & Route Switch', () => {
  it('แยกสถานะ loading, error, empty, empty-filtered และ unsupported-due อย่างซื่อสัตย์ พร้อมปุ่มล้างตัวกรอง', async () => {
    // 1. ตรวจตารางความจริงของฟังก์ชันบริสุทธิ์ (error ชนะ loading เสมอ)
    expect(
      receivedQueueScreenState({
        isLoading: true,
        hasError: true,
        count: 0,
        hasAnyFilter: false,
        isUnsupportedDue: false,
      }),
    ).toBe('error')
    expect(
      receivedQueueScreenState({
        isLoading: true,
        hasError: false,
        count: 0,
        hasAnyFilter: false,
        isUnsupportedDue: false,
      }),
    ).toBe('loading')
    expect(
      receivedQueueScreenState({
        isLoading: false,
        hasError: false,
        count: 0,
        hasAnyFilter: false,
        isUnsupportedDue: false,
      }),
    ).toBe('empty')
    expect(
      receivedQueueScreenState({
        isLoading: false,
        hasError: false,
        count: 0,
        hasAnyFilter: true,
        isUnsupportedDue: false,
      }),
    ).toBe('empty-filtered')

    // 2. ตรวจใน Component จริง: เริ่มจาก error → กดลองอีกครั้ง → empty-filtered → กดล้างตัวกรอง → empty
    let attempt = 0
    vi.mocked(listIssues).mockImplementation(async (params) => {
      attempt += 1
      if (attempt === 1) throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')
      if (params.q) return makePage([], 0)
      return makePage([], 0)
    })

    const user = makeUser({
      roles: [
        makeRole({ role: 'class_president', room_name: 'ม.4/1', permissions: ['RECEIVE_ISSUES'] }),
      ],
    })
    const { router } = await mountQueue(user, '/app/issues/received?q=ไม่เจอแน่นอน')

    expect(document.querySelector('[data-testid="queue-error"]')?.textContent).toContain(
      'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้',
    )

    // กดปุ่มลองอีกครั้งใน PvEmpty error
    document.querySelector<HTMLButtonElement>('[data-testid="queue-error"] button')?.click()
    await flushPromises()

    expect(document.querySelector('[data-testid="queue-empty-filtered"]')).not.toBeNull()
    const clearBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="queue-clear-filters"]',
    )
    expect(clearBtn).not.toBeNull()

    // กดล้างตัวกรอง → ล้าง ?q= ออกจาก URL และเข้าสถานะ empty ปกติ
    clearBtn?.click()
    await flushPromises()
    expect(router.currentRoute.value.query.q).toBeUndefined()
    expect(document.querySelector('[data-testid="queue-empty"]')?.textContent).toContain(
      'ไม่มีเรื่องค้างอยู่ที่ระดับนี้',
    )
  })

  it('แสดงโครงสร้างตาราง (.tr.hd + .tr 5 ช่องสำหรับเดสก์ท็อป และ grid area .owner/.status/.due สำหรับการ์ด 2 บรรทัดมือถือ)', async () => {
    const issue = makeIssue({
      id: 103,
      title: 'ชั้นวางของหน้าห้องชำรุด',
      main_category: 'suggestion',
      category: 'reception',
      status: 'in_progress',
      current_assignee_id: 11,
      current_assignee_name: 'มิ้นท์',
      countdown: {
        id: 1,
        estimated_days: 3,
        started_at: '2026-12-19T09:00:00+07:00',
        deadline: '2026-12-22T09:00:00+07:00',
        is_overdue: false,
      },
    })
    expect(queueDueLabel(issue, FIXTURE_QUEUE_NOW_MS)).toBe('เหลือ 1 วัน')

    vi.mocked(listIssues).mockResolvedValue(makePage([issue], 1))
    const user = makeUser({
      roles: [
        makeRole({ role: 'class_president', room_name: 'ม.4/1', permissions: ['RECEIVE_ISSUES'] }),
      ],
    })
    await mountQueue(user)

    const headerCols = [
      ...document.querySelectorAll('[data-testid="queue-table-header"] span'),
    ].map((el) => el.textContent?.trim())
    expect(headerCols).toEqual(['เรื่อง / ห้อง', 'ผู้รับผิดชอบ', 'สถานะ', 'เวลา', ''])

    const row = document.querySelector('[data-testid="queue-row-103"]')
    expect(row?.querySelector('b')?.textContent).toBe('ชั้นวางของหน้าห้องชำรุด')
    expect(row?.querySelector('.owner')?.textContent).toBe('มิ้นท์')
    expect(row?.querySelector('.status .tag')?.textContent?.trim()).toBe('กำลังทำ')
    expect(row?.querySelector('.due')).not.toBeNull()
  })

  it('ข้อมูล fixture มีความ deterministic ทั้ง room, deputy และ grade โดยไม่แปรผันตามเวลาเครื่อง', () => {
    const defaultState = parseQueueUrlState(
      {},
      { myLevel: 'room', selectableLevels: ['room'], hasResponsibilities: false },
    )
    const roomA = resolveFixtureQueueSnapshot('room', defaultState)
    const roomB = resolveFixtureQueueSnapshot(undefined, defaultState)
    expect(roomA).toEqual(roomB)
    expect(roomA.counts).toEqual({ all: 3, waiting: 2, doing: 1, due: 1, done: 0 })
    expect(roomA.items.map((i) => i.id)).toEqual([109, 108, 103])

    const deputy = resolveFixtureQueueSnapshot('deputy', defaultState)
    expect(deputy.counts).toEqual({ all: 1, waiting: 1, doing: 0, due: 0, done: 0 })
    expect(deputy.items.map((i) => i.id)).toEqual([108])

    const grade = resolveFixtureQueueSnapshot('grade', defaultState)
    expect(grade.counts).toEqual({ all: 2, waiting: 1, doing: 1, due: 1, done: 0 })
    expect(grade.items.map((i) => i.id)).toEqual([107, 102])
    expect(queueDueLabel(grade.items[1]!, FIXTURE_QUEUE_NOW_MS)).toBe('เกิน 1 วัน')
  })

  it('สลับโหมด v2 / legacy บน received-issues ได้ครบ คง legacy redirect /issues/received และคัดกรอง backQuery อย่างปลอดภัย', async () => {
    expect(isRouteV2Ready('received-issues')).toBe(true)
    expect(resolveEffectiveUi('received-issues', undefined)).toBe('v2')
    expect(resolveEffectiveUi('received-issues', 'legacy')).toBe('legacy')
    expect(localStorage.getItem(UI_VERSION_STORAGE_KEY)).toBe('legacy')
    expect(resolveEffectiveUi('received-issues', 'v2')).toBe('v2')

    const origPath = window.location.pathname
    window.history.replaceState({}, '', '/app/issues/received')
    expect(syncInitialUiMode()).toBe('v2')
    applyDocumentUiMode('v2')
    expect(document.documentElement.dataset.ui).toBe('v2')
    window.history.replaceState({}, '', origPath)

    // คัดกรอง query สำหรับลิงก์ไปกลับรายละเอียด (ปฏิเสธคีย์อันตรายและค่าผิดรูปแบบ)
    const detailQ = buildQueueDetailQuery({
      status: 'pending,escalated',
      levels: 'room,level',
      q: 'พัดลม',
      evil: '<script>',
      levels_bad: 'superadmin',
    })
    expect(detailQ).toEqual({
      from: 'received',
      status: 'pending,escalated',
      levels: 'room,level',
      q: 'พัดลม',
    })
    expect(selectQueueBackQuery({ ...detailQ, status: 'DROP TABLE' })).toEqual({
      levels: 'room,level',
      q: 'พัดลม',
    })

    // ทดสอบ redirect /issues/received → /app/issues/received พร้อมคง query
    vi.mocked(listIssues).mockResolvedValue(makePage([], 0))
    const user = makeUser({
      roles: [
        makeRole({ role: 'class_president', room_name: 'ม.4/1', permissions: ['RECEIVE_ISSUES'] }),
      ],
    })
    const { router } = await mountQueue(user, '/issues/received?status=pending&q=ขยะ')
    expect(router.currentRoute.value.name).toBe('received-issues')
    expect(router.currentRoute.value.path).toBe('/app/issues/received')
    expect(router.currentRoute.value.query).toEqual({ status: 'pending', q: 'ขยะ' })
  })
})
