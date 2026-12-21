import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import type { Announcement } from '@/types/announcement'
import type { NotificationItem } from '@/types/notification'
import appRouter from '@/router'
import {
  buildAnnouncementUpdatePatch,
  normalizeAnnouncementLink,
} from '@/v2/views/announcements/announcementPresentation'
import PvAnnouncementsAdminView from '@/v2/views/announcements/PvAnnouncementsAdminView.vue'
import PvNotificationsView from '@/v2/views/notifications/PvNotificationsView.vue'
import PvSettingsView from '@/v2/views/settings/PvSettingsView.vue'

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn<typeof api.get>(),
    post: vi.fn<typeof api.post>(),
    patch: vi.fn<typeof api.patch>(),
    put: vi.fn<typeof api.put>(),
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
  vi.resetAllMocks()
})

function makeAnnouncement(overrides: Partial<Announcement> = {}): Announcement {
  return {
    id: 1,
    message: 'เปิดรับสมัครกิจกรรมกีฬาสี',
    priority: 'high',
    link: 'https://pirivoice.local/app/events/1',
    created_at: '2026-12-20T09:00:00+07:00',
    updated_at: null,
    deleted_at: null,
    retired_at: null,
    created_by: 1,
    updated_by: null,
    created_by_name: 'สภานักเรียน',
    updated_by_name: null,
    image: null,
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
      { name: 'home', path: '/app/home', component: { template: '<div />' } },
      { name: 'announcements', path: '/app/announcements', component: PvAnnouncementsAdminView },
      { name: 'notifications', path: '/app/notifications', component: PvNotificationsView },
      { name: 'settings', path: '/app/settings', component: PvSettingsView },
      { name: 'issue-detail', path: '/app/issues/:id', component: { template: '<div />' } },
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
    full_name: 'สภานักเรียนทดสอบ',
    first_name: 'สภา',
    is_admin: isAdmin,
    permissions,
    roles: [
      {
        role: isAdmin ? 'council_president' : 'student',
        room_id: 1,
        room_name: 'ม.4/1',
        student_no: 1,
        first_name: 'สภา',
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

describe('Batch 05-B: Announcements, Notifications, Push & Quiet Hours', () => {
  it('registers announcements, notifications, and settings routes directly in app router', () => {
    for (const name of ['announcements', 'notifications', 'settings']) {
      expect(appRouter.getRoutes().find((r) => r.name === name)?.components?.default).toBeTruthy()
    }
  })

  it('normalizes internal announcement links to absolute origin URLs and rejects unsafe schemes', () => {
    expect(normalizeAnnouncementLink('/app/events/1', 'https://piri.test')).toEqual({
      ok: true,
      value: 'https://piri.test/app/events/1',
    })
    expect(normalizeAnnouncementLink('https://example.com/news', 'https://piri.test')).toEqual({
      ok: true,
      value: 'https://example.com/news',
    })
    const bad = normalizeAnnouncementLink('javascript:alert(1)', 'https://piri.test')
    expect(bad.ok).toBe(false)

    const base = makeAnnouncement()
    expect(
      buildAnnouncementUpdatePatch(base, {
        message: base.message,
        priority: base.priority,
        link: base.link,
      }),
    ).toEqual({})
  })

  it('creates announcement with review step and normalized link, and retires with confirm', async () => {
    const ann = makeAnnouncement()
    vi.mocked(api.get).mockResolvedValue({
      items: [ann],
      total: 1,
      page: 1,
      page_size: 20,
      pages: 1,
    })
    vi.mocked(api.post).mockResolvedValue(ann)

    const { wrapper } = await mountWithAuth(
      PvAnnouncementsAdminView,
      '/app/announcements',
      ['MANAGE_ANNOUNCEMENTS'],
    )

    await wrapper.find('[data-testid="create-announcement-btn"]').trigger('click')
    await flushPromises()

    const msgEl = document.body.querySelector('#ann-msg') as HTMLTextAreaElement
    msgEl.value = 'แจ้งปิดปรับปรุงห้องสมุด'
    msgEl.dispatchEvent(new Event('input'))
    const linkEl = document.body.querySelector('#ann-link') as HTMLInputElement
    linkEl.value = '/app/events/2'
    linkEl.dispatchEvent(new Event('input'))
    await flushPromises()

    const reviewBtn = document.body.querySelector(
      '[data-testid="review-announcement-btn"]',
    ) as HTMLButtonElement
    reviewBtn.click()
    await flushPromises()

    const submitBtn = document.body.querySelector(
      '[data-testid="submit-announcement-btn"]',
    ) as HTMLButtonElement
    submitBtn.click()
    await flushPromises()

    expect(api.post).toHaveBeenCalledWith('/api/announcements', {
      message: 'แจ้งปิดปรับปรุงห้องสมุด',
      priority: 'normal',
      link: `${window.location.origin}/app/events/2`,
    })

    await wrapper.find('[data-testid="retire-ann-1"]').trigger('click')
    await flushPromises()
    const confirmBtn = document.body.querySelector(
      '[data-testid="confirm-ann-action"]',
    ) as HTMLButtonElement
    confirmBtn.click()
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/announcements/1/retire')
  })

  it('marks notifications read on click and handles missing deep link gracefully', async () => {
    const notif1: NotificationItem = {
      id: 10,
      type: 'issue_update',
      group_type: 'issue_mine',
      title: 'อัปเดตเรื่อง',
      body: 'เรื่อง #108 มีความคืบหน้า',
      entity_type: 'issue',
      entity_id: 108,
      board_id: null,
      actor_id: null,
      actor_name: null,
      read_at: null,
      created_at: '2026-12-21T08:00:00+07:00',
    }
    const notif2: NotificationItem = {
      id: 11,
      type: 'board_hidden',
      group_type: 'board',
      title: 'โพสต์ถูกซ่อน',
      body: 'โพสต์ที่ถูกลบไปแล้ว',
      entity_type: 'piri_board',
      entity_id: null,
      board_id: null,
      actor_id: null,
      actor_name: null,
      read_at: null,
      created_at: '2026-12-21T07:00:00+07:00',
    }

    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/api/notifications') return { items: [notif1, notif2], total: 2, page: 1, page_size: 50, pages: 1 }
      if (url === '/api/notifications/unread-count') {
        return { total: 1, counts: { issue_mine: 0, issue_received: 0, board: 0, report: 0, announcement: 1, event: 0 } }
      }
      throw new Error(`Unexpected GET ${url}`)
    })
    vi.mocked(api.post).mockResolvedValue({ updated: 1 })

    const { router } = await mountWithAuth(PvNotificationsView, '/app/notifications')

    const row2 = document.body.querySelector('[data-testid="notif-row-11"]') as HTMLElement
    row2.click()
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/notifications/read', { ids: [11] })
    expect(router.currentRoute.value.name).toBe('notifications')

    const row1 = document.body.querySelector('[data-testid="notif-row-10"]') as HTMLElement
    row1.click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/app/issues/108')
  })

  it('locks emergency announcement preference and never sends announcement in PUT', async () => {
    vi.mocked(api.get).mockImplementation(async (url) => {
      if (url === '/api/notifications/preferences') {
        return {
          preferences: [
            { group_type: 'issue_mine', enabled: true },
            { group_type: 'board', enabled: true },
            { group_type: 'event', enabled: true },
          ],
        }
      }
      if (url === '/api/settings/quiet-hours') {
        return { enabled: true, start: '22:00', end: '06:00', updated_at: null }
      }
      if (url === '/api/notifications/push/status') {
        return { subscribed: false, device_count: 0 }
      }
      throw new Error(`Unexpected GET ${url}`)
    })
    vi.mocked(api.put).mockResolvedValue({
      preferences: [{ group_type: 'board', enabled: false }],
    })

    await mountWithAuth(PvSettingsView, '/app/settings')

    const locked = document.body.querySelector(
      '[data-testid="pref-toggle-announcement-locked"] input',
    ) as HTMLInputElement
    expect(locked.disabled).toBe(true)
    expect(locked.checked).toBe(true)

    const boardToggle = document.body.querySelector(
      '[data-testid="pref-toggle-board"] input',
    ) as HTMLInputElement
    boardToggle.click()
    await flushPromises()

    expect(api.put).toHaveBeenCalledWith('/api/notifications/preferences', {
      preferences: [{ group_type: 'board', enabled: false }],
    })
  })

  it('validates quiet hours start !== end and saves via PUT when MANAGE_SETTINGS is present', async () => {
    vi.mocked(api.get).mockResolvedValue({
      enabled: true,
      start: '22:00',
      end: '06:00',
      updated_at: '2026-12-15T10:00:00+07:00',
    })
    vi.mocked(api.put).mockResolvedValue({
      enabled: true,
      start: '23:00',
      end: '05:00',
      updated_at: '2026-12-21T09:00:00+07:00',
    })

    const { wrapper } = await mountWithAuth(
      PvSettingsView,
      '/app/settings#quiet-hours',
      ['MANAGE_SETTINGS'],
    )

    await wrapper.find('#qFrom').setValue('22:00')
    await wrapper.find('#qTo').setValue('22:00')
    await wrapper.find('[data-testid="save-quiet-hours-btn"]').trigger('click')
    await flushPromises()
    expect(api.put).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('ต้องไม่ตรงกัน')

    await wrapper.find('#qFrom').setValue('23:00')
    await wrapper.find('#qTo').setValue('05:00')
    await wrapper.find('[data-testid="save-quiet-hours-btn"]').trigger('click')
    await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/api/settings/quiet-hours', {
      enabled: true,
      start: '23:00',
      end: '05:00',
    })

    // Without MANAGE_SETTINGS, save button is hidden
    const student = await mountWithAuth(PvSettingsView, '/app/settings#quiet-hours', [])
    expect(student.wrapper.find('[data-testid="save-quiet-hours-btn"]').exists()).toBe(false)
  })
})
