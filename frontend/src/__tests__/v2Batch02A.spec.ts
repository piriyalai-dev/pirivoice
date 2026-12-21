import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { getHomeSummary } from '@/services/home'
import { listBoards } from '@/services/board'
import { listPublicEvents } from '@/services/event'
import { requestPixelTicket } from '@/services/sso'
import type { HomeSummary } from '@/types/home'
import type { BoardSummary } from '@/types/board'
import PvTodayView from '@/v2/views/student/PvTodayView.vue'
import PvSearchSheet from '@/v2/shell/PvSearchSheet.vue'
import PvPixelEmbedView from '@/v2/views/sso/PvPixelEmbedView.vue'
import { announcementLink, buildTodayFeed } from '@/v2/views/student/todayFeed'
import router from '@/router'

vi.mock('@/services/home', () => ({ getHomeSummary: vi.fn<typeof getHomeSummary>() }))
vi.mock('@/services/board', () => ({ listBoards: vi.fn<typeof listBoards>() }))
vi.mock('@/services/event', () => ({ listPublicEvents: vi.fn<typeof listPublicEvents>() }))
vi.mock('@/services/sso', () => ({ requestPixelTicket: vi.fn<typeof requestPixelTicket>() }))

const now = '2026-12-21T09:00:00+07:00'
const normal = { id: 10, message: 'เปิดห้องอ่าน', priority: 'normal' as const }
const urgent = { id: 11, message: 'ย้ายกิจกรรม', priority: 'urgent' as const }
const event = {
  id: 15,
  title: 'ดนตรี',
  location: 'หอประชุม',
  event_date: now,
  closes_at: now,
  seats_remaining: null,
  my_registration_status: null,
}
const poll = { id: 20, title: 'เลือกวัน', vote_count: 7, created_at: now }
const board: BoardSummary = {
  id: poll.id,
  board_type: 'vote',
  title: poll.title,
  description: '',
  cover_image_url: null,
  source_issue_id: null,
  author_id: null,
  author_name: null,
  is_anonymous: true,
  comment_count: 0,
  view_count: 0,
  status: 'active',
  tags: [],
  total_votes: 7,
  created_at: now,
}
function home(fields: Partial<HomeSummary> = {}): HomeSummary {
  return {
    announcements: [],
    closing_soon_events: [],
    unvoted_boards: [],
    pending_on_me: [],
    ...fields,
  } as HomeSummary
}
function boards(items: BoardSummary[] = []) {
  return { items, total: items.length, page: 1, page_size: 20, pages: 1 }
}
function events(items: Awaited<ReturnType<typeof listPublicEvents>>['items'] = []) {
  return { items, total: items.length, page: 1, page_size: 20, pages: 1 }
}

async function testRouter(path = '/app/home') {
  const stub = { template: '<div />' }
  const local = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'home', path: '/app/home', component: stub },
      { name: 'login', path: '/login', component: stub },
      { name: 'event-detail', path: '/app/events/:id', component: stub },
      { name: 'board-detail', path: '/app/boards/:id', component: stub },
    ],
  })
  await local.push(path)
  return local
}

describe('Phase 02-A', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('uses urgent, closing soon, open unvoted poll, then normal announcements', () => {
    const data = home({
      announcements: [normal, urgent],
      closing_soon_events: [event],
      unvoted_boards: [poll],
    })
    expect(buildTodayFeed(data, []).highlight?.item).toEqual(urgent)
    data.announcements.pop()
    expect(buildTodayFeed(data, []).highlight?.item).toEqual(event)
    data.closing_soon_events[0] = { ...event, my_registration_status: 'registered' }
    expect(buildTodayFeed(data, []).highlight?.item).toEqual(poll)
    data.unvoted_boards.pop()
    expect(buildTodayFeed(data, []).highlight?.item).toEqual(normal)
  })

  it('renders a linked event only through the urgent card and merges votes by board ID', () => {
    const linked = { ...urgent, link: `${window.location.origin}/app/events/${event.id}?from=home` }
    const data = home({
      announcements: [linked],
      closing_soon_events: [event, event],
      unvoted_boards: [poll, poll],
    })
    const urgentFeed = buildTodayFeed(data, [board, board])
    expect(urgentFeed.events).toEqual([])
    expect(urgentFeed.extraPolls).toEqual([])
    expect(urgentFeed.visibleBoards).toEqual([board])
    expect(announcementLink(linked.link)?.href).toBe('/app/events/15?from=home')
    expect(announcementLink('javascript:alert(1)')).toBeNull()
    data.announcements = []
    data.closing_soon_events = []
    const pollFeed = buildTodayFeed(data, [board, board])
    expect(pollFeed.highlight?.item).toEqual(poll)
    expect(pollFeed.visibleBoards).toEqual([])
  })

  it('keeps loading, failed requests and successful empty feeds distinct', async () => {
    const route = await testRouter()
    vi.mocked(getHomeSummary)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(home())
    vi.mocked(listBoards).mockResolvedValue(boards())
    const view = mount(PvTodayView, { global: { plugins: [route] } })
    expect(view.text()).toContain('กำลังโหลดข้อมูลวันนี้')
    await flushPromises()
    expect(view.get('[role="alert"]').text()).toContain('โหลดข้อมูลหน้าวันนี้ไม่สำเร็จ')
    expect(view.text()).not.toContain('ยังไม่มีรายการในหมวดนี้')
    await view.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(view.text()).toContain('ยังไม่มีรายการในหมวดนี้')
    expect(view.find('[role="alert"]').exists()).toBe(false)
    expect(listBoards).toHaveBeenNthCalledWith(1, { limit: 20 })
    expect(listBoards).toHaveBeenCalledTimes(2)
    view.unmount()
  })

  it('pins Pixel Stand card at the top for everyone, keeps one list call, and navigates to poll detail', async () => {
    const route = await testRouter()
    vi.mocked(getHomeSummary).mockResolvedValue(home({ unvoted_boards: [poll] }))
    vi.mocked(listBoards).mockResolvedValue(boards([board]))
    const view = mount(PvTodayView, { global: { plugins: [route] } })
    await flushPromises()
    const rows = view.findAll('.linkrow')
    expect(rows.map((row) => row.get('b').text())).toEqual([
      'ระบบแปรอักษร (Pixel Stand)',
      poll.title,
    ])
    expect(view.find('.post').exists()).toBe(false)
    await rows[1]!.trigger('click')
    await flushPromises()
    expect(route.currentRoute.value.name).toBe('board-detail')
    expect(route.currentRoute.value.params.id).toBe(String(board.id))
    expect(getHomeSummary).toHaveBeenCalledTimes(1)
    expect(listBoards).toHaveBeenCalledExactlyOnceWith({ limit: 20 })
    view.unmount()

    // แม้มีประกาศด่วนและกิจกรรมใกล้ปิด การ์ด Pixel Stand ยังคงอยู่ด้านบนสุดเสมอ
    vi.mocked(getHomeSummary).mockResolvedValue(
      home({ announcements: [urgent], closing_soon_events: [event], unvoted_boards: [poll] }),
    )
    vi.mocked(listBoards).mockResolvedValue(boards([board]))
    const viewWithUrgent = mount(PvTodayView, { global: { plugins: [route] } })
    await flushPromises()
    const topCard = viewWithUrgent.get('[data-testid="today-pixel-card"]')
    expect(topCard.text()).toContain('ระบบแปรอักษร (Pixel Stand)')
    await topCard.trigger('click')
    expect(viewWithUrgent.emitted('openPixel')).toHaveLength(1)
    viewWithUrgent.unmount()
  })

  it('searches each source, selects an announcement, and distinguishes errors from no matches', async () => {
    const route = await testRouter()
    vi.useFakeTimers()
    vi.mocked(getHomeSummary).mockResolvedValue(home({ announcements: [normal] }))
    const publicEvent = { ...event, location: 'ห้องประชุม' } as Awaited<
      ReturnType<typeof listPublicEvents>
    >['items'][number]
    vi.mocked(listPublicEvents).mockResolvedValue(events([publicEvent]))
    vi.mocked(listBoards)
      .mockResolvedValueOnce(boards([board]))
      .mockResolvedValueOnce(boards([board]))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(boards())
    const view = mount(PvSearchSheet, {
      attachTo: document.body,
      props: {
        modelValue: true,
        'onUpdate:modelValue': (value) => view.setProps({ modelValue: value }),
      },
      global: { plugins: [route] },
    })
    await vi.advanceTimersByTimeAsync(0)
    const input = document.querySelector<HTMLInputElement>('#query')!
    function search(query: string) {
      input.value = query
      input.dispatchEvent(new Event('input'))
    }
    search('ห้อง')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(listBoards).toHaveBeenLastCalledWith({ q: 'ห้อง', limit: 20 })
    expect(
      [...document.querySelectorAll('#results .linkrow b')].map((el) => el.textContent),
    ).toEqual([normal.message, publicEvent.title, board.title])
    search('ไม่มีข้อมูล')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(document.querySelector('#results [role="alert"]')?.textContent).toContain(
      'ค้นหาไม่สำเร็จ',
    )
    expect(document.querySelector('#results')?.textContent).not.toContain('ไม่พบข้อมูล')
    document.querySelector<HTMLButtonElement>('#results [role="alert"] button')?.click()
    await flushPromises()
    await vi.advanceTimersByTimeAsync(300)
    expect(document.querySelector('#results')?.textContent).toContain('ไม่พบข้อมูล')
    view.unmount()

    vi.mocked(listBoards).mockResolvedValue(boards())
    const next = mount(PvSearchSheet, { props: { modelValue: true }, global: { plugins: [route] } })
    await vi.advanceTimersByTimeAsync(0)
    document.querySelector<HTMLButtonElement>('#results .linkrow')?.click()
    await flushPromises()
    expect(route.currentRoute.value.query.announcement).toBe(String(normal.id))
    expect(next.emitted('update:modelValue')).toEqual([[false]])
    next.unmount()
  })

  it('loads the v2 Pixel route component directly from router', async () => {
    const record = router.getRoutes().find(({ name }) => name === 'sso-pixel')!
    const component = record.components!.default!
    const local = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/app/sso/pixel', component }],
    })
    vi.mocked(requestPixelTicket).mockResolvedValue({
      ticket: 'test',
      redirect_origin: 'https://pixel.example',
    })
    await local.push('/app/sso/pixel')
    const view = mount(RouterView, { global: { plugins: [local, createPinia()] } })
    await vi.waitFor(() => expect(view.findComponent(PvPixelEmbedView).exists()).toBe(true))
    view.unmount()
  })

  it('uses the original callback and capabilities and accepts READY only from its own iframe', async () => {
    const route = await testRouter('/app/home?next=%2F%2Funtrusted.example')
    const origin = 'https://pixel.example'
    vi.mocked(requestPixelTicket)
      .mockResolvedValueOnce({ ticket: 'one use', redirect_origin: origin })
      .mockResolvedValueOnce({ ticket: 'second', redirect_origin: origin })
    const view = mount(PvPixelEmbedView, {
      attachTo: document.body,
      global: { plugins: [route, createPinia()] },
    })
    await flushPromises()
    const iframe = view.get('iframe')
    expect(iframe.attributes('src')).toBe(`${origin}/auth/sso-callback?ticket=one%20use&next=%2F`)
    expect(iframe.attributes('allow')).toBe('screen-wake-lock; fullscreen; clipboard-write')
    expect(iframe.attributes('referrerpolicy')).toBe('no-referrer')
    function message(type: string, from: string, source: Window | null, next?: string) {
      window.dispatchEvent(
        new MessageEvent('message', { origin: from, source, data: { type, next } }),
      )
    }
    message('PIXEL_READY', origin, window)
    message('PIXEL_READY', 'https://other.example', iframe.element.contentWindow)
    await flushPromises()
    expect(view.find('[role="status"]').exists()).toBe(true)
    message('PIXEL_READY', origin, iframe.element.contentWindow)
    await flushPromises()
    expect(view.find('[role="status"]').exists()).toBe(false)
    message('PIXEL_REAUTH', origin, iframe.element.contentWindow, '/e/student')
    await flushPromises()
    expect(iframe.attributes('src')).toBe(
      `${origin}/auth/sso-callback?ticket=second&next=%2Fe%2Fstudent`,
    )
    message('PIXEL_LOGOUT', origin, iframe.element.contentWindow)
    await flushPromises()
    expect(route.currentRoute.value.name).toBe('login')
    view.unmount()
  })
})
