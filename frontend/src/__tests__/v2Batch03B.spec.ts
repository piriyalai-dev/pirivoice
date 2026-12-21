import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cancelIssue,
  createComment,
  createIssue,
  deleteComment,
  getIssue,
  getIssueImages,
  listIssues,
  updateComment,
  updateIssue,
  uploadIssueImages,
} from '@/services/issue'
import {
  createBookmark,
  deleteBookmark,
  getBookmarkStatus,
  listBookmarks,
} from '@/services/bookmark'
import { getMyActivity } from '@/services/me'
import { useAuthStore } from '@/stores/auth'
import {
  DEFAULT_ISSUE_IMAGE_LIMITS,
  type Issue,
  type IssueImage,
  type IssueStatus,
} from '@/types/issue'
import PvIssueDetailView from '@/v2/views/issues/PvIssueDetailView.vue'
import PvIssueNewView from '@/v2/views/issues/PvIssueNewView.vue'
import PvIssueEditView from '@/v2/views/issues/PvIssueEditView.vue'
import PvMyIssuesView from '@/v2/views/issues/PvMyIssuesView.vue'
import {
  canCancelIssue,
  canEditIssue,
  receiptText,
  shouldWarnRealName,
} from '@/v2/views/issues/issueAccess'
import { buildIssuePatch, type IssueEditValues } from '@/v2/views/issues/issueEditDraft'
import appRouter from '@/router'

vi.mock('@/services/issue', () => ({
  getIssue: vi.fn<typeof getIssue>(),
  createIssue: vi.fn<typeof createIssue>(),
  uploadIssueImages: vi.fn<typeof uploadIssueImages>(),
  getIssueImages: vi.fn<typeof getIssueImages>(),
  cancelIssue: vi.fn<typeof cancelIssue>(),
  createComment: vi.fn<typeof createComment>(),
  updateComment: vi.fn<typeof updateComment>(),
  deleteComment: vi.fn<typeof deleteComment>(),
  updateIssue: vi.fn<typeof updateIssue>(),
  listIssues: vi.fn<typeof listIssues>(),
}))
vi.mock('@/services/bookmark', () => ({
  getBookmarkStatus: vi.fn<typeof getBookmarkStatus>(),
  createBookmark: vi.fn<typeof createBookmark>(),
  deleteBookmark: vi.fn<typeof deleteBookmark>(),
  listBookmarks: vi.fn<typeof listBookmarks>(),
}))
vi.mock('@/services/me', () => ({ getMyActivity: vi.fn<typeof getMyActivity>() }))

const Stub = defineComponent({ render: () => h('div', { class: 'stub' }) })
const cleanups: Array<() => void> = []
const baseIssue: Issue = {
  id: 108,
  room_id: 41,
  room_name: 'ม.4/1',
  main_category: 'suggestion',
  category: 'reception',
  title: 'อยากให้เพิ่มจุดคัดแยกขยะหลังห้อง',
  description: 'ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
  image_url: null,
  reporter_id: 21,
  reporter_name: null,
  reporter_room: 'ม.4/1',
  current_level: 'room',
  current_assignee_id: null,
  current_assignee_role: null,
  current_assignee_name: null,
  status: 'pending',
  priority: 'normal',
  is_anonymous: true,
  requested_destination: 'normal',
  published_board_id: null,
  resolved_at: null,
  created_at: '2026-12-21T08:20:00+07:00',
  updated_at: '2026-12-21T08:20:00+07:00',
  steps: [],
  countdown: null,
  escalations: [],
  status_history: [
    {
      id: 1,
      status: 'pending',
      note: 'รับข้อมูลเข้าระบบ',
      created_at: '2026-12-21T08:20:00+07:00',
    },
  ],
  comments: [],
}

function image(overrides: Partial<IssueImage>): IssueImage {
  return {
    id: 'img-1',
    issue_id: 108,
    kind: 'report',
    url: '/api/images/one?sig=1',
    thumb_url: '/api/images/one/thumb?sig=1',
    width: 100,
    height: 75,
    bytes: 1200,
    uploaded_by: 21,
    created_at: '2026-12-21T08:25:00+07:00',
    receipt: null,
    ...overrides,
  }
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/app/issues/mine', name: 'my-issues', component: PvMyIssuesView },
      { path: '/app/me', name: 'my-activity', component: Stub },
      { path: '/app/issues/new', name: 'new-issue', component: PvIssueNewView },
      { path: '/app/issues/:id/edit', name: 'issue-edit', component: PvIssueEditView },
      { path: '/app/issues/:id', name: 'issue-detail', component: PvIssueDetailView },
      { path: '/app/profile', name: 'profile', component: Stub },
      { path: '/app/more', name: 'more', component: Stub },
      { path: '/app/boards/:id', name: 'board-detail', component: Stub },
    ],
  })
}

function login(router: ReturnType<typeof makeRouter>, pinia: ReturnType<typeof createPinia>) {
  const auth = useAuthStore(pinia)
  auth.setToken('issue-test-token')
  auth.setUser({
    id: 21,
    username: 'student',
    full_name: 'ต้นกล้า ทดสอบ',
    first_name: 'ต้นกล้า',
    is_admin: false,
    permissions: [],
    must_change_password: false,
    roles: [
      {
        role: 'student',
        room_id: 41,
        room_name: 'ม.4/1',
        student_no: 1,
        first_name: 'ต้นกล้า',
        level: 'ม.4',
        staff_level: null,
        is_admin: false,
        permissions: [],
        responsibilities: [],
      },
    ],
  })
  return { router, auth, pinia }
}

async function mountDetail(query = '', issue: Issue = baseIssue, images: IssueImage[] = []) {
  vi.mocked(getIssue).mockResolvedValue(issue)
  vi.mocked(getIssueImages).mockResolvedValue({
    items: images,
    limits: DEFAULT_ISSUE_IMAGE_LIMITS,
  })
  vi.mocked(getBookmarkStatus).mockResolvedValue({ bookmarked: false, bookmark_id: null })
  vi.mocked(cancelIssue).mockResolvedValue(undefined)
  vi.mocked(createComment).mockResolvedValue({ id: 1 } as never)
  const pinia = createPinia()
  const router = makeRouter()
  login(router, pinia)
  await router.push(`/app/issues/108${query}`)
  await router.isReady()
  const wrapper = mount(RouterView, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  cleanups.push(() => wrapper.unmount())
  await flushPromises()
  await nextTick()
  return { wrapper, router }
}

function click(selector: string) {
  const el = document.querySelector<HTMLElement>(selector)
  expect(el).toBeTruthy()
  el?.click()
}

function buttonByText(root: ParentNode, text: string) {
  return [...root.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.trim() === text,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  document.body.innerHTML = ''
})

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  document.body.innerHTML = ''
})

describe('issue access and visibility helpers', () => {
  const viewer = { id: 99, isAdmin: false }
  const admin = { id: 1, isAdmin: true }
  const reporter = { id: 21, isAdmin: false }

  it('allows only reporter/admin to edit while the issue is open', () => {
    expect(canEditIssue(baseIssue, reporter)).toBe(true)
    expect(canEditIssue(baseIssue, admin)).toBe(true)
    expect(canEditIssue(baseIssue, viewer)).toBe(false)
    expect(canEditIssue({ ...baseIssue, status: 'cancelled' }, reporter)).toBe(false)
  })

  it('shows cancel only to the reporter on an open issue', () => {
    expect(canCancelIssue(baseIssue, reporter)).toBe(true)
    expect(canCancelIssue(baseIssue, viewer)).toBe(false)
    expect(canCancelIssue({ ...baseIssue, status: 'resolved' }, reporter)).toBe(false)
    expect(canCancelIssue({ ...baseIssue, status: 'cancelled' }, reporter)).toBe(false)
  })

  it('warns about real name only for an anonymous reporter who can still reply', () => {
    expect(shouldWarnRealName(baseIssue, reporter)).toBe(true)
    expect(shouldWarnRealName(baseIssue, viewer)).toBe(false)
    expect(shouldWarnRealName({ ...baseIssue, is_anonymous: false }, reporter)).toBe(false)
    expect(shouldWarnRealName({ ...baseIssue, status: 'resolved' }, reporter)).toBe(false)
  })

  it('shows receipt text only when the response carries a receipt', () => {
    const withReceipt = image({
      receipt: {
        current_assignee_viewed: false,
        current_assignee_viewed_at: null,
        other_viewer_count: 2,
        last_viewed_at: null,
      },
    })
    expect(receiptText(image({ receipt: null }), true)).toBeNull()
    expect(receiptText(withReceipt, false)).toBe('ยังไม่มีผู้รับเรื่อง')
    expect(receiptText(withReceipt, true)).toBe('มี 2 คนเปิดดูแล้ว · ผู้รับยังไม่เปิด')
  })

  it('builds a minimal patch and ignores whitespace-only differences', () => {
    const baseline: IssueEditValues = {
      main: 'suggestion',
      category: 'reception',
      title: 'หัวข้อเดิม',
      description: 'รายละเอียดเดิม',
      anonymous: true,
    }
    expect(buildIssuePatch(baseline, { ...baseline, title: '  หัวข้อเดิม  ' })).toEqual({})
    expect(buildIssuePatch(baseline, { ...baseline, title: 'หัวข้อใหม่' })).toEqual({
      title: 'หัวข้อใหม่',
    })
  })

  it('registers the issue routes as v2-ready', () => {
    for (const name of [
      'my-issues',
      'my-activity',
      'issue-detail',
      'issue-edit',
      'received-issues',
    ]) {
      const record = appRouter.getRoutes().find((r) => r.name === name)
      expect(record?.components?.default).toBeTruthy()
    }
    expect(appRouter.getRoutes().find((r) => r.name === 'orphaned-assignments')?.components?.default).toBeTruthy()
  })
})

describe('v2 issue detail', () => {
  it('hides edit/cancel for a viewer and shows them for the reporter', async () => {
    await mountDetail('', { ...baseIssue, reporter_id: 77 })
    expect(document.querySelector('[data-testid="issue-edit-button"]')).toBeNull()
    expect(document.querySelector('[data-testid="issue-cancel-button"]')).toBeNull()
    for (const cleanup of cleanups.splice(0)) cleanup()
    document.body.innerHTML = ''
    await mountDetail()
    expect(document.querySelector('[data-testid="issue-edit-button"]')).not.toBeNull()
    expect(document.querySelector('[data-testid="issue-cancel-button"]')).not.toBeNull()
  })

  it('confirms and calls cancel with an optional reason, then reloads', async () => {
    const { router } = await mountDetail()
    click('[data-testid="issue-cancel-button"]')
    await flushPromises()
    await nextTick()
    const textarea = document.querySelector<HTMLTextAreaElement>('dialog[open] textarea')
    expect(textarea).toBeTruthy()
    if (textarea) {
      textarea.value = 'ส่งผิดเรื่อง'
      textarea.dispatchEvent(new Event('input'))
    }
    await flushPromises()
    click('[data-testid="confirm-cancel"]')
    await flushPromises()
    expect(cancelIssue).toHaveBeenCalledWith(108, 'ส่งผิดเรื่อง')
    expect(getIssue).toHaveBeenCalledTimes(2)
    expect(router.currentRoute.value.name).toBe('issue-detail')
  })

  it('renders signed URL images and receipt only for images that carry one', async () => {
    await mountDetail('', { ...baseIssue, current_assignee_id: 55 }, [
      image({ id: 'a' }),
      image({
        id: 'b',
        receipt: {
          current_assignee_viewed: true,
          current_assignee_viewed_at: '2026-12-21T09:00:00+07:00',
          other_viewer_count: 1,
          last_viewed_at: null,
        },
      }),
    ])
    const img = document.querySelector<HTMLImageElement>('.pics img')
    expect(img?.getAttribute('src')).toMatch(/\/api\/images\/one\/thumb\?sig=1$/)
    const receipts = document.querySelectorAll('[data-testid="issue-image-receipt"]')
    expect(receipts).toHaveLength(1)
    expect(receipts[0]?.textContent).toContain('ผู้รับผิดชอบเปิดดูแล้ว')
  })

  it('warns an anonymous reporter before commenting and sends a text-only comment', async () => {
    await mountDetail()
    expect(document.querySelector('.note.private')?.textContent).toContain('ชื่อจริงของคุณจะแสดง')
    expect(document.querySelector('.replybox input[type="file"]')).toBeNull()
    const input = document.querySelector<HTMLInputElement>('.replybox input')
    expect(input).toBeTruthy()
    if (input) {
      input.value = 'รับทราบครับ'
      input.dispatchEvent(new Event('input'))
    }
    await flushPromises()
    click('[data-testid="comment-send"]')
    await flushPromises()
    expect(createComment).toHaveBeenCalledWith(108, 'รับทราบครับ')
  })

  it('returns to the list with the original status filter', async () => {
    const { router } = await mountDetail('?status=in_progress')
    const close = document.querySelector<HTMLButtonElement>('dialog[open] button[aria-label="ปิด"]')
    expect(close).toBeTruthy()
    close?.click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('my-issues')
    expect(router.currentRoute.value.query.status).toBe('in_progress')
  })

  it('shows closed status and hides edit/cancel/reply controls', async () => {
    await mountDetail('', { ...baseIssue, status: 'resolved' as IssueStatus })
    expect(document.querySelector('[data-testid="issue-edit-button"]')).toBeNull()
    expect(document.querySelector('[data-testid="issue-cancel-button"]')).toBeNull()
    expect(document.querySelector('.replybox')).toBeNull()
  })
})

describe('v2 issue edit', () => {
  const draft: IssueEditValues = {
    main: 'suggestion',
    category: 'reception',
    title: 'หัวข้อที่แก้ค้างไว้',
    description: 'รายละเอียดที่แก้ค้างไว้',
    anonymous: false,
  }

  async function mountEdit(issue: Issue = baseIssue) {
    vi.mocked(getIssue).mockResolvedValue(issue)
    vi.mocked(updateIssue).mockResolvedValue(issue)
    const pinia = createPinia()
    const router = makeRouter()
    login(router, pinia)
    await router.push('/app/issues/108/edit')
    await router.isReady()
    const wrapper = mount(RouterView, {
      attachTo: document.body,
      global: { plugins: [pinia, router] },
    })
    cleanups.push(() => wrapper.unmount())
    await flushPromises()
    await nextTick()
    return { wrapper, router }
  }

  it('restores a scoped draft and lets the user keep editing after leaving guard', async () => {
    sessionStorage.setItem(
      'piri_v2_issue_edit_108_21',
      JSON.stringify({ v: 1, issueId: 108, ...draft }),
    )
    const { router } = await mountEdit()
    expect(document.querySelector<HTMLInputElement>('#edit-title')?.value).toBe(draft.title)
    expect(document.body.textContent).toContain('กู้ร่าง')

    const title = document.querySelector<HTMLInputElement>('#edit-title')
    if (title) {
      title.value = 'แก้เพิ่มอีก'
      title.dispatchEvent(new Event('input'))
    }
    const beforeUnload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(beforeUnload)
    expect(beforeUnload.defaultPrevented).toBe(true)

    buttonByText(document.body, 'ยกเลิก')?.click()
    await flushPromises()
    expect(document.body.textContent).toContain('ยังไม่ได้บันทึก')
    buttonByText(document.body, 'อยู่ต่อ')?.click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('issue-edit')

    buttonByText(document.body, 'ยกเลิก')?.click()
    await flushPromises()
    buttonByText(document.body, 'ออกจากหน้านี้')?.click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('issue-detail')
    expect(sessionStorage.getItem('piri_v2_issue_edit_108_21')).toBeNull()
  })

  it('sends only changed fields and navigates to the issue after saving', async () => {
    const { router } = await mountEdit()
    const title = document.querySelector<HTMLInputElement>('#edit-title')
    expect(title).toBeTruthy()
    if (title) {
      title.value = 'หัวข้อใหม่'
      title.dispatchEvent(new Event('input'))
    }
    await nextTick()
    const form = document.querySelector<HTMLFormElement>('.edit-form')
    form?.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(updateIssue).toHaveBeenCalledWith(108, { title: 'หัวข้อใหม่' })
    expect(router.currentRoute.value.name).toBe('issue-detail')
  })

  it('does not show the form to a viewer or on a closed issue', async () => {
    await mountEdit({ ...baseIssue, reporter_id: 99 })
    expect(document.querySelector('.edit-form')).toBeNull()
    expect(document.body.textContent).toContain('เฉพาะผู้แจ้งเรื่อง')
    for (const cleanup of cleanups.splice(0)) cleanup()
    document.body.innerHTML = ''
    await mountEdit({ ...baseIssue, status: 'rejected' })
    expect(document.querySelector('.edit-form')).toBeNull()
    expect(document.body.textContent).toContain('เรื่องนี้ปิดแล้ว')
  })
})

describe('v2 my issues and activity hub', () => {
  it('keeps ?status= through the filter and into the detail link', async () => {
    vi.mocked(listIssues).mockResolvedValue({
      items: [baseIssue],
      total: 1,
      page: 1,
      page_size: 20,
      pages: 1,
    })
    const pinia = createPinia()
    const router = makeRouter()
    login(router, pinia)
    await router.push('/app/issues/mine?status=pending')
    await router.isReady()
    const wrapper = mount(RouterView, {
      attachTo: document.body,
      global: { plugins: [pinia, router] },
    })
    cleanups.push(() => wrapper.unmount())
    await flushPromises()
    expect(listIssues).toHaveBeenCalledWith(
      expect.objectContaining({ mine: true, status: 'pending' }),
    )
    const link = document.querySelector<HTMLAnchorElement>('a.ticketLine')
    expect(link?.getAttribute('href')).toContain('status=pending')
    link?.click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('issue-detail')
    expect(router.currentRoute.value.query.status).toBe('pending')
  })
})

describe('wizard exits into v2 destinations', () => {
  async function finishWizard() {
    vi.mocked(createIssue).mockResolvedValue({ ...baseIssue, id: 33, title: 'พัดลมชำรุด' })
    vi.mocked(uploadIssueImages).mockResolvedValue({
      items: [],
      limits: DEFAULT_ISSUE_IMAGE_LIMITS,
    })
    const pinia = createPinia()
    const router = makeRouter()
    login(router, pinia)
    await router.push('/app/issues/new?dest=normal')
    await router.isReady()
    const wrapper = mount(RouterView, {
      attachTo: document.body,
      global: { plugins: [pinia, router] },
    })
    cleanups.push(() => wrapper.unmount())
    await flushPromises()
    await wrapper.get('.choice:nth-of-type(3)').trigger('click')
    await wrapper.get('.subpick:first-child').trigger('click')
    await wrapper.get('#it').setValue('พัดลมชำรุด')
    await wrapper.get('#ib').setValue('ขอให้ช่วยตรวจพัดลม')
    await wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(document.body.textContent).toContain('#33')
    return { wrapper, router }
  }

  it('opens the created issue from ดูเรื่องนี้', async () => {
    const { router } = await finishWizard()
    click('[data-testid="goto-created-issue"]')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('issue-detail')
    expect(router.currentRoute.value.params.id).toBe('33')
  })

  it('opens my issues from ติดตามในเรื่องของฉัน', async () => {
    const { router } = await finishWizard()
    const track = buttonByText(document.body, 'ติดตามในเรื่องของฉัน')
    expect(track).toBeTruthy()
    track?.click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('my-issues')
  })
})
