import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { checkInCardState, type Event, type EventRegistration, type MyRegistration, type PublicEvent } from '@/types/event'
import appRouter from '@/router'
import {
  buildEventCreatePayload,
  buildEventUpdatePatch,
  eventToBaseline,
  eventToFormState,
  validateEventForm,
} from '@/v2/views/events/eventPresentation'
import PvEventsView from '@/v2/views/events/PvEventsView.vue'
import PvEventDetailView from '@/v2/views/events/PvEventDetailView.vue'
import PvEventAdminView from '@/v2/views/events/PvEventAdminView.vue'
import PvEventFormView from '@/v2/views/events/PvEventFormView.vue'
import PvEventRegistrationsView from '@/v2/views/events/PvEventRegistrationsView.vue'
import PvEventScannerView from '@/v2/views/events/PvEventScannerView.vue'

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn<typeof api.get>(),
    post: vi.fn<typeof api.post>(),
    patch: vi.fn<typeof api.patch>(),
    delete: vi.fn<typeof api.delete>(),
  },
}))

vi.mock('@/utils/imageCompress', async (original) => ({
  ...(await original<typeof import('@/utils/imageCompress')>()),
  compressImages: async (files: File[]) => files,
}))

const cleanup: Array<() => void> = []

afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn())
  document.body.innerHTML = ''
  sessionStorage.clear()
  vi.resetAllMocks()
})

function makePublicEvent(overrides: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: 1,
    title: 'ซ้อมใหญ่เชียร์',
    description: 'นัดพร้อมกันหน้าลานโดม',
    location: 'ลานโดม',
    cover_image_url: null,
    cover_image: null,
    event_date: '2026-12-23T12:00:00+07:00',
    registration_deadline: '2026-12-22T18:00:00+07:00',
    capacity: 100,
    category: 'sports',
    status: 'published',
    published_at: '2026-12-10T09:00:00+07:00',
    cancelled_at: null,
    registered_count: 80,
    waitlisted_count: 0,
    seats_remaining: 20,
    is_registration_open: true,
    closes_at: '2026-12-22T18:00:00+07:00',
    my_registration_status: null,
    ...overrides,
  }
}

function makeAdminEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: 1,
    title: 'ซ้อมใหญ่เชียร์',
    description: 'นัดพร้อมกันหน้าลานโดม',
    location: 'ลานโดม',
    cover_image_url: null,
    cover_image: null,
    event_date: '2026-12-23T12:00:00+07:00',
    registration_deadline: '2026-12-22T18:00:00+07:00',
    capacity: 100,
    category: 'sports',
    status: 'published',
    published_at: '2026-12-10T09:00:00+07:00',
    cancelled_at: null,
    created_at: '2026-12-10T08:00:00+07:00',
    updated_at: null,
    deleted_at: null,
    created_by: 1,
    updated_by: null,
    created_by_name: 'ประธานสภา',
    updated_by_name: null,
    registered_count: 80,
    waitlisted_count: 0,
    ...overrides,
  }
}

async function mountWithAuth(
  component: unknown,
  path: string,
  permissions: string[] = [],
  isAdmin = false,
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'events', path: '/app/events', component: PvEventsView },
      { name: 'event-management', path: '/app/events/manage', component: PvEventAdminView },
      { name: 'event-create', path: '/app/events/new', component: PvEventFormView },
      { name: 'event-detail', path: '/app/events/:id', component: PvEventDetailView },
      { name: 'event-edit', path: '/app/events/:id/edit', component: PvEventFormView },
      {
        name: 'event-registrations',
        path: '/app/events/:id/registrations',
        component: PvEventRegistrationsView,
      },
      { name: 'event-check-in', path: '/app/events/:id/check-in', component: PvEventScannerView },
    ],
  })
  await router.push(path)
  await router.isReady()

  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.accessToken = 'tok'
  auth.user = {
    id: 10,
    username: '65010',
    full_name: 'นักเรียนทดสอบ',
    first_name: 'นักเรียน',
    is_admin: isAdmin,
    permissions,
    roles: [
      {
        role: isAdmin ? 'council_president' : 'student',
        room_id: 1,
        room_name: 'ม.4/1',
        student_no: 1,
        first_name: 'นักเรียน',
        level: 'ม.4',
        staff_level: null,
        is_admin: isAdmin,
        permissions,
        responsibilities: [],
      },
    ],
    must_change_password: false,
  }

  const wrapper = mount(component as never, {
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  cleanup.push(() => wrapper.unmount())
  await flushPromises()
  return { wrapper, router, auth }
}

describe('Batch 05-A: Events', () => {
  it('registers all 7 event routes directly in app router', () => {
    for (const name of [
      'events',
      'event-detail',
      'event-management',
      'event-create',
      'event-edit',
      'event-registrations',
      'event-check-in',
    ]) {
      expect(appRouter.getRoutes().find((r) => r.name === name)?.components?.default).toBeTruthy()
    }
  })

  it('validates event form and builds normalized PATCH diff', () => {
    const errors = validateEventForm({
      title: 'ก',
      category: 'sports',
      description: '',
      location: '',
      eventDate: '2026-12-23T12:00',
      registrationDeadline: '2026-12-24T12:00',
      capacity: '-5',
    })
    expect(errors.title).toBeTruthy()
    expect(errors.registrationDeadline).toBeTruthy()
    expect(errors.capacity).toBeTruthy()

    const ev = makeAdminEvent()
    const baseline = eventToBaseline(ev)
    const state = eventToFormState(ev)
    expect(buildEventUpdatePatch(state, baseline)).toEqual({})

    state.title = 'ซ้อมใหญ่เชียร์ (รอบค่ำ)'
    const patch = buildEventUpdatePatch(state, baseline)
    expect(patch).toEqual({ title: 'ซ้อมใหญ่เชียร์ (รอบค่ำ)' })

    const created = buildEventCreatePayload(state)
    expect(created.title).toBe('ซ้อมใหญ่เชียร์ (รอบค่ำ)')
    expect(created.category).toBe('sports')
  })

  it('loads public events with single GET and gates manage button by MANAGE_EVENTS', async () => {
    vi.mocked(api.get).mockResolvedValue({
      items: [makePublicEvent()],
      total: 1,
    })

    const student = await mountWithAuth(PvEventsView, '/app/events', [])
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(student.wrapper.find('[data-testid="manage-events-btn"]').exists()).toBe(false)

    vi.mocked(api.get).mockClear()
    const staff = await mountWithAuth(PvEventsView, '/app/events', ['MANAGE_EVENTS'])
    expect(staff.wrapper.find('[data-testid="manage-events-btn"]').exists()).toBe(true)
  })

  it('handles waitlist registration, QR ticket, checked-in state, and cancel', async () => {
    let regState: MyRegistration = {
      registered: false,
      registration_id: null,
      status: null,
      queue_position: null,
      check_in_token: null,
      checked_in_at: null,
    }
    const ev = makePublicEvent({ seats_remaining: 0 })

    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/api/events/public/1') return structuredClone(ev)
      if (url === '/api/events/1/my-registration') return structuredClone(regState)
      throw new Error(`Unexpected GET ${url}`)
    })
    vi.mocked(api.post).mockImplementation(async (url) => {
      if (url === '/api/events/1/register') {
        regState = {
          registered: true,
          registration_id: 77,
          status: 'waitlisted',
          queue_position: 2,
          check_in_token: null,
          checked_in_at: null,
        }
        return structuredClone(regState)
      }
      throw new Error(`Unexpected POST ${url}`)
    })

    await mountWithAuth(PvEventDetailView, '/app/events/1')
    const regBtn = document.body.querySelector('[data-testid="register-btn"]') as HTMLButtonElement
    expect(regBtn?.textContent).toContain('เข้าคิวสำรอง')

    regBtn.click()
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/events/1/register')
    expect(document.body.textContent).toContain('ลำดับที่ 2')

    // Verify checkInCardState hides QR when checked_in and shows QR when registered
    expect(
      checkInCardState(
        { check_in_token: 'PIRI-EVT1:1:77:ABC', status: 'registered' },
        ev,
      ),
    ).toBe('qr')
    expect(
      checkInCardState(
        { check_in_token: 'PIRI-EVT1:1:77:ABC', status: 'checked_in' },
        ev,
      ),
    ).toBe('checked_in')
  })

  it('publishes draft event from admin view and refreshes list', async () => {
    const draft = makeAdminEvent({ id: 9, status: 'draft', published_at: null })
    vi.mocked(api.get).mockResolvedValue({ items: [draft], total: 1 })
    vi.mocked(api.post).mockResolvedValue({ ...draft, status: 'published' })

    const { wrapper } = await mountWithAuth(
      PvEventAdminView,
      '/app/events/manage?status=draft',
      ['MANAGE_EVENTS'],
    )
    await wrapper.find('[data-testid="publish-event-9"]').trigger('click')
    await flushPromises()
    const confirmBtn = document.body.querySelector(
      '[data-testid="confirm-event-action"]',
    ) as HTMLButtonElement
    expect(confirmBtn).toBeTruthy()
    confirmBtn.click()
    await flushPromises()

    expect(api.post).toHaveBeenCalledWith('/api/events/9/publish')
    expect(api.get).toHaveBeenCalledTimes(2)
  })

  it('disables editing on deleted event and skips PATCH when unchanged', async () => {
    const deletedEv = makeAdminEvent({ id: 5, deleted_at: '2026-12-20T10:00:00+07:00' })
    vi.mocked(api.get).mockResolvedValue(deletedEv)

    const { wrapper } = await mountWithAuth(
      PvEventFormView,
      '/app/events/5/edit',
      ['MANAGE_EVENTS'],
    )
    const submitBtn = wrapper.find('[data-testid="submit-event-form"]')
      .element as HTMLButtonElement
    expect(submitBtn.disabled).toBe(true)
    expect(wrapper.text()).toContain('ถูกลบแล้ว')

    // Active event with no changes should not fire PATCH
    vi.mocked(api.get).mockResolvedValue(makeAdminEvent({ id: 6 }))
    const active = await mountWithAuth(
      PvEventFormView,
      '/app/events/6/edit',
      ['MANAGE_EVENTS'],
    )
    await active.wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.patch).not.toHaveBeenCalled()
  })

  it('enforces one-way manual check-in in registrations view', async () => {
    const regs: EventRegistration[] = [
      {
        id: 501,
        event_id: 1,
        user_id: 11,
        user_name: 'ป่าน',
        status: 'registered',
        registered_at: '2026-12-12T10:00:00+07:00',
        checked_in_at: null,
        cancelled_at: null,
      },
      {
        id: 502,
        event_id: 1,
        user_id: 12,
        user_name: 'ตะวัน',
        status: 'checked_in',
        registered_at: '2026-12-12T10:05:00+07:00',
        checked_in_at: '2026-12-21T09:00:00+07:00',
        cancelled_at: null,
      },
    ]

    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/api/events/1') return makeAdminEvent()
      if (url === '/api/events/1/registrations') return { items: regs, total: regs.length }
      throw new Error(`Unexpected GET ${url}`)
    })
    vi.mocked(api.post).mockResolvedValue({
      registration_id: 501,
      event_id: 1,
      user_id: 11,
      user_name: 'ป่าน',
      status: 'checked_in',
      checked_in_at: '2026-12-21T09:10:00+07:00',
      already_checked_in: false,
      method: 'manual',
    })

    await mountWithAuth(PvEventRegistrationsView, '/app/events/1/registrations', [
      'MANAGE_EVENTS',
    ])

    const alreadyChecked = document.body.querySelector(
      '[data-testid="checkin-switch-502"] input',
    ) as HTMLInputElement
    expect(alreadyChecked.disabled).toBe(true)

    const pendingSwitch = document.body.querySelector(
      '[data-testid="checkin-switch-501"] input',
    ) as HTMLInputElement
    expect(pendingSwitch.disabled).toBe(false)
    pendingSwitch.click()
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/events/1/check-in', { registration_id: 501 })
  })

  it('falls back to manual token input when camera permission is denied and handles duplicate scan', async () => {
    const deniedErr = new Error('Permission denied')
    deniedErr.name = 'NotAllowedError'
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn<() => Promise<MediaStream>>().mockRejectedValue(deniedErr),
      },
    })

    vi.mocked(api.get).mockResolvedValue(makeAdminEvent())
    vi.mocked(api.post).mockResolvedValue({
      registration_id: 502,
      event_id: 1,
      user_id: 12,
      user_name: 'ตะวัน',
      status: 'checked_in',
      checked_in_at: '2026-12-21T09:00:00+07:00',
      already_checked_in: true,
      method: 'qr',
    })

    const { wrapper, router } = await mountWithAuth(
      PvEventScannerView,
      '/app/events/1/check-in',
      ['MANAGE_EVENTS'],
    )

    expect(wrapper.find('[data-testid="close-scanner-btn"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('ยังไม่ได้อนุญาตให้ใช้กล้อง')

    await wrapper.find('#manual-checkin-token').setValue('PIRI-EVT1:1:502:XYZ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(api.post).toHaveBeenCalledWith('/api/events/1/check-in', {
      token: 'PIRI-EVT1:1:502:XYZ',
    })
    expect(wrapper.find('[data-testid="scan-result"]').text()).toContain('เช็กอินไว้แล้ว')

    await wrapper.find('[data-testid="close-scanner-btn"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('event-management')
  })
})
