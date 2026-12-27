import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, type Pinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { defineComponent, h, nextTick, reactive } from 'vue'
import * as boards from '@/services/board'
import * as bookmarks from '@/services/bookmark'
import { deleteMedia, uploadMedia } from '@/services/media'
import { useAuthStore } from '@/stores/auth'
import type { BoardComment, BoardDetail, BoardListResponse, BoardSummary } from '@/types/board'
import type { Bookmark } from '@/types/bookmark'
import PvGallery from '@/v2/primitives/PvGallery.vue'
import PvBoardsView from '@/v2/views/boards/PvBoardsView.vue'
import PvBoardDetailView from '@/v2/views/boards/PvBoardDetailView.vue'
import PvBoardNewView from '@/v2/views/boards/PvBoardNewView.vue'
import PvBoardPoll from '@/v2/views/boards/PvBoardPoll.vue'
import { backFromBoard, sharePost } from '@/v2/views/boards/boardPresentation'
import { useBoardBookmarks } from '@/v2/views/boards/useBoardBookmarks'
import router from '@/router'

vi.mock('@/services/board', async (original) => {
  const real = await original<typeof boards>()
  return {
    ...real,
    listBoards: vi.fn<typeof boards.listBoards>(),
    getBoard: vi.fn<typeof boards.getBoard>(),
    getPublicBoard: vi.fn<typeof boards.getPublicBoard>(),
    submitVote: vi.fn<typeof boards.submitVote>(),
    addComment: vi.fn<typeof boards.addComment>(),
    reportComment: vi.fn<typeof boards.reportComment>(),
    shareBoard: vi.fn<typeof boards.shareBoard>(),
    createSuggestion: vi.fn<typeof boards.createSuggestion>(),
  }
})
vi.mock('@/services/bookmark', () => ({
  listBookmarks: vi.fn<typeof bookmarks.listBookmarks>(),
  getBookmarkStatus: vi.fn<typeof bookmarks.getBookmarkStatus>(),
  createBookmark: vi.fn<typeof bookmarks.createBookmark>(),
  deleteBookmark: vi.fn<typeof bookmarks.deleteBookmark>(),
}))
vi.mock('@/services/media', () => ({
  uploadMedia: vi.fn<typeof uploadMedia>(),
  deleteMedia: vi.fn<typeof deleteMedia>(),
}))
vi.mock('@/utils/imageCompress', () => ({ compressImages: async (files: File[]) => files }))
vi.mock('@/stores/notifications', () => ({
  useNotificationsStore: () => ({ read: vi.fn<() => void>() }),
}))

const date = '2026-12-20T08:00:00Z'
const post: BoardSummary = {
  id: 73,
  board_type: 'talk',
  title: 'เรื่องจากบอร์ด',
  description: 'รายละเอียด',
  author_name: 'วรรณ',
  author_id: 5,
  is_anonymous: false,
  source_issue_id: null,
  cover_image_url: null,
  total_votes: 0,
  comment_count: 1,
  view_count: 1,
  tags: [],
  created_at: date,
  status: 'active',
}
const comment: BoardComment = {
  id: 201,
  parent_comment_id: null,
  user_id: 9,
  commenter_name: 'นิว',
  body: 'ความเห็นเดิม',
  is_edited: false,
  updated_at: null,
  created_at: date,
  replies: [],
}
const savedItem: Bookmark = {
  id: 983,
  entity_id: post.id,
  entity_type: 'board',
  title: post.title,
  excerpt: null,
  created_at: date,
  is_deleted_source: false,
}
function detail(fields: Partial<BoardDetail> = {}): BoardDetail {
  return {
    ...post,
    allow_comments: true,
    cover_editable: false,
    my_vote_choice_id: null,
    choices: [],
    comments: [comment],
    ...fields,
  }
}
function envelope(items: BoardSummary[] = [post], pages = 1): BoardListResponse {
  return { items, total: items.length * pages, page_size: 20, page: 1, pages }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}
async function routerAt(path: string): Promise<Router> {
  const stub = { template: '<div />' }
  const local = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'landing', component: stub },
      { path: '/app/home', name: 'home', component: stub },
      { path: '/login', name: 'login', component: stub },
      { path: '/app/boards', name: 'boards', component: stub },
      { path: '/app/boards/new', name: 'board-new', component: stub },
      { path: '/app/boards/:id', name: 'board-detail', component: stub },
      { path: '/boards/:id', name: 'public-board-detail', component: stub },
    ],
  })
  await local.push(path)
  return local
}
function pinia(auth = true): Pinia {
  const plugin = createPinia()
  if (auth) useAuthStore(plugin).setToken('test-board-session')
  return plugin
}
const cleanups: (() => void)[] = []

describe('Phase 02-B Boards', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    window.history.replaceState({ position: 3 }, '', '/')
    vi.mocked(bookmarks.listBookmarks).mockResolvedValue({ ...envelope([]), items: [] })
    vi.mocked(bookmarks.getBookmarkStatus).mockResolvedValue({
      bookmarked: false,
      bookmark_id: null,
    })
  })
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('paginates and filters via the list endpoint with one bulk bookmark read and no card lookups', async () => {
    const local = await routerAt('/app/boards')
    vi.mocked(boards.listBoards).mockResolvedValue(envelope([post], 3))
    const view = mount(PvBoardsView, { global: { plugins: [local, pinia()] } })
    cleanups.push(() => view.unmount())
    await flushPromises()
    expect(boards.listBoards).toHaveBeenCalledExactlyOnceWith({
      board_type: undefined,
      q: undefined,
      limit: 20,
      offset: 0,
    })
    expect(bookmarks.listBookmarks).toHaveBeenCalledExactlyOnceWith({
      entity_type: 'board',
      limit: 100,
    })
    expect(boards.getBoard).not.toHaveBeenCalled()
    expect(bookmarks.getBookmarkStatus).not.toHaveBeenCalled()
    await view.findAll('.pv-board-pagination button')[1]!.trigger('click')
    await flushPromises()
    expect(boards.listBoards).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 20 }))
    await view.findAll('.tabs button').find((tab) => tab.text() === 'โหวต')!.trigger('click')
    await flushPromises()
    expect(boards.listBoards).toHaveBeenLastCalledWith(
      expect.objectContaining({ board_type: 'vote', offset: 0 }),
    )
    expect(local.currentRoute.value.query).toEqual({ board_type: 'vote' })
  })

  it('debounces q at 300 ms and discards errors from earlier requests', async () => {
    vi.useFakeTimers()
    const local = await routerAt('/app/boards')
    const earlier = deferred<BoardListResponse>()
    vi.mocked(boards.listBoards)
      .mockReturnValueOnce(earlier.promise)
      .mockResolvedValueOnce(envelope())
    const view = mount(PvBoardsView, { global: { plugins: [local, pinia()] } })
    cleanups.push(() => view.unmount())
    await view.get('button[aria-label=ค้นหาในบอร์ด]').trigger('click')
    const search = view.get('input[type=search]')
    await search.setValue('ผิด')
    await vi.advanceTimersByTimeAsync(170)
    await search.setValue('  บาส  ')
    await vi.advanceTimersByTimeAsync(299)
    expect(boards.listBoards).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await vi.waitFor(() => expect(boards.listBoards).toHaveBeenCalledTimes(2))
    expect(boards.listBoards).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'บาส', offset: 0 }),
    )
    earlier.reject(new Error('older error'))
    await vi.waitFor(() => expect(view.text()).toContain(post.title))
    expect(view.find('[role=alert]').exists()).toBe(false)
  })

  it('distinguishes loading, malformed response, request failure and an empty success', async () => {
    const local = await routerAt('/app/boards')
    vi.mocked(boards.listBoards)
      .mockRejectedValueOnce(new Error('เครือข่ายขัดข้อง'))
      .mockResolvedValueOnce({ ...envelope([]), pages: NaN })
      .mockResolvedValueOnce(envelope([]))
    const view = mount(PvBoardsView, { global: { plugins: [local, pinia()] } })
    cleanups.push(() => view.unmount())
    expect(view.text()).toContain('กำลังโหลดบอร์ด')
    await flushPromises()
    expect(view.get('[role=alert]').text()).toContain('เครือข่ายขัดข้อง')
    expect(view.text()).not.toContain('ยังไม่มีรายการในหมวดนี้')
    await view.get('[role=alert] button').trigger('click')
    await flushPromises()
    expect(view.get('[role=alert]').text()).toContain('ข้อมูลบอร์ดไม่ถูกต้อง')
    await view.get('[role=alert] button').trigger('click')
    await flushPromises()
    expect(view.get('[role=status]').text()).toContain('ยังไม่มีรายการในหมวดนี้')
  })

  it('starts the vote only on confirmation and prevents duplicates before and after the response', async () => {
    const vote = deferred<Awaited<ReturnType<typeof boards.submitVote>>>()
    vi.mocked(boards.submitVote).mockReturnValue(vote.promise)
    const board = reactive(
      detail({
        board_type: 'vote',
        comments: [],
        total_votes: 7,
        choices: [
          {
            id: 77,
            choice_text: 'ตัวเลือก A',
            description: null,
            image_url: null,
            sort_order: 0,
            vote_count: 7,
          },
        ],
      }),
    )
    const view = mount(PvBoardPoll, { props: { board, authenticated: true } })
    cleanups.push(() => view.unmount())
    expect(view.get('button.primary').attributes('disabled')).toBeDefined()
    await view.get('button.opt').trigger('click')
    expect(boards.submitVote).not.toHaveBeenCalled()
    await view.get('button.primary').trigger('click')
    await view.get('button.primary').trigger('click')
    expect(boards.submitVote).toHaveBeenCalledExactlyOnceWith(post.id, 77)
    vote.resolve({
      status: 'ok',
      board_id: post.id,
      vote_id: 8,
      choice_id: 77,
      choice_text: 'ตัวเลือก A',
    })
    await flushPromises()
    expect(view.text()).toContain('โหวตแล้ว')
    expect(view.text()).toContain('8 เสียง')
    expect(view.find('button.primary').exists()).toBe(false)
    board.my_vote_choice_id = null
    board.status = 'closed'
    await nextTick()
    expect(view.text()).toContain('ปิดโหวตแล้ว')
    expect(view.find('button.opt').exists()).toBe(false)
  })

  it('shows existing discussion when commenting is closed and uses the public endpoint for visitors', async () => {
    const local = await routerAt('/boards/73?source=share#comments')
    vi.mocked(boards.getPublicBoard).mockResolvedValue(detail({ allow_comments: false }))
    const view = mount(PvBoardDetailView, { global: { plugins: [local, pinia(false)] } })
    cleanups.push(() => view.unmount())
    await flushPromises()
    expect(view.text()).toContain('โพสต์นี้ปิดรับความคิดเห็น')
    expect(view.text()).toContain(comment.body)
    expect(view.find('.replybox').exists()).toBe(false)
    expect(view.find('button[aria-label=บันทึก]').exists()).toBe(false)
    expect(boards.getPublicBoard).toHaveBeenCalledExactlyOnceWith(post.id, true)
    expect(boards.getBoard).not.toHaveBeenCalled()
    expect(bookmarks.getBookmarkStatus).not.toHaveBeenCalled()
    expect(view.get('a.primary').attributes('href')).toContain('redirect=')
    expect(local.resolve(view.get('a.primary').attributes('href') ?? '').query.redirect).toBe(
      '/app/boards/73?source=share#comments',
    )
  })

  it('replies through parent_id and uploads one image using the returned comment ID', async () => {
    const local = await routerAt('/app/boards/73')
    vi.mocked(boards.getBoard).mockResolvedValue(detail())
    vi.mocked(boards.addComment).mockResolvedValue({
      ...comment,
      id: 202,
      parent_comment_id: comment.id,
    })
    const view = mount(PvBoardDetailView, {
      attachTo: document.body,
      global: { plugins: [local, pinia()] },
    })
    cleanups.push(() => view.unmount())
    await flushPromises()
    const dialog = document.querySelector('dialog')!
    Array.from(dialog.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('ตอบกลับ'))
      ?.click()
    await nextTick()
    const input = dialog.querySelector<HTMLInputElement>('[aria-label=เขียนความคิดเห็น]')!
    const fileField = dialog.querySelector<HTMLInputElement>('input[type=file]')!
    const photo = new File(['picture'], 'cover.png', { type: 'image/png' })
    Object.defineProperty(fileField, 'files', { value: [photo] })
    fileField.dispatchEvent(new Event('change', { bubbles: true }))
    input.value = ' ตอบกลับนิว '
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    dialog
      .querySelector('form.replybox')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()
    expect(boards.addComment).toHaveBeenCalledExactlyOnceWith(post.id, 'ตอบกลับนิว', comment.id)
    expect(uploadMedia).toHaveBeenCalledExactlyOnceWith('board_comment', 202, [photo])
  })

  it('shares an OG URL, counts only successful authenticated shares, and handles cancellation', async () => {
    const nativeShare = vi.fn<typeof navigator.share>()
    const copied = vi.fn<() => void>()
    const writeText = vi.fn<typeof navigator.clipboard.writeText>().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    vi.mocked(boards.shareBoard).mockResolvedValue({ board_id: post.id, share_count: 3 })
    const board: BoardSummary = { ...post }
    await sharePost(board, true, copied)
    expect(writeText).toHaveBeenCalledExactlyOnceWith(boards.getBoardShareUrl(post.id))
    expect(writeText.mock.calls[0]?.[0]).toMatch(/\/api\/v1\/public\/boards\/73\/share$/)
    expect(copied).toHaveBeenCalledOnce()
    expect(boards.shareBoard).toHaveBeenCalledExactlyOnceWith(post.id)
    expect(board.share_count).toBe(3)
    await sharePost(board, false, copied)
    nativeShare.mockRejectedValue(new DOMException('Cancelled', 'AbortError'))
    vi.stubGlobal('navigator', { share: nativeShare })
    await sharePost(board, true, copied)
    expect(boards.shareBoard).toHaveBeenCalledTimes(1)
  })

  it('uses bookmark IDs for deletion and requests an overflow status only when a user clicks', async () => {
    vi.mocked(bookmarks.listBookmarks).mockResolvedValueOnce({
      items: [savedItem],
      total: 101,
      page: 1,
      pages: 2,
      page_size: 100,
    })
    const state = useBoardBookmarks()
    await state.load()
    expect(bookmarks.getBookmarkStatus).not.toHaveBeenCalled()
    expect(await state.toggle(post.id)).toBe(false)
    expect(bookmarks.deleteBookmark).toHaveBeenCalledExactlyOnceWith(983)
    vi.mocked(bookmarks.createBookmark).mockResolvedValueOnce({ ...savedItem, id: 984 })
    expect(await state.toggle(post.id)).toBe(true)
    expect(bookmarks.createBookmark).toHaveBeenCalledExactlyOnceWith('board', post.id)
    expect(bookmarks.getBookmarkStatus).not.toHaveBeenCalled()
    vi.mocked(bookmarks.getBookmarkStatus).mockResolvedValueOnce({
      bookmarked: true,
      bookmark_id: 992,
    })
    expect(await state.toggle(91)).toBe(false)
    expect(bookmarks.getBookmarkStatus).toHaveBeenCalledExactlyOnceWith('board', 91)
    expect(bookmarks.deleteBookmark).toHaveBeenLastCalledWith(992)
  })

  it('retries a failed cover upload without creating another suggestion', async () => {
    const local = await routerAt('/app/boards/new')
    vi.mocked(boards.createSuggestion).mockResolvedValue({
      id: 92,
      board_type: 'suggestion',
      title: 'ขอที่นั่ง',
      created_at: date,
    })
    vi.mocked(uploadMedia)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        items: [],
        limits: { max_per_owner: 1, max_per_request: 3, size_limit_mb: 10 },
      })
    const view = mount(PvBoardNewView, { global: { plugins: [local, pinia()] } })
    cleanups.push(() => view.unmount())
    await view.get('#pt').setValue(' ขอที่นั่ง ')
    await view.get('#pb').setValue(' เพิ่มม้านั่ง ')
    const photo = new File(['picture'], 'cover.png', { type: 'image/png' })
    Object.defineProperty(view.get('input[type=file]').element, 'files', { value: [photo] })
    await view.get('input[type=file]').trigger('change')
    await view.get('form').trigger('submit')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.text()).toContain('เผยแพร่โพสต์แล้ว แต่แนบรูปไม่สำเร็จ')
    expect(boards.createSuggestion).toHaveBeenCalledExactlyOnceWith({
      title: 'ขอที่นั่ง',
      description: 'เพิ่มม้านั่ง',
      is_anonymous: false,
      is_suggestion: false,
    })
    await view.get('.foot .primary').trigger('click')
    await flushPromises()
    expect(boards.createSuggestion).toHaveBeenCalledTimes(1)
    expect(uploadMedia).toHaveBeenCalledTimes(2)
    expect(uploadMedia).toHaveBeenLastCalledWith('board', 92, [photo], undefined, [{ x: 50, y: 50 }])
    expect(local.currentRoute.value.fullPath).toBe('/app/boards/92')
  })

  it('uses the prior filtered entry when going back and falls back to the list for a direct detail link', async () => {
    const local = await routerAt('/app/boards?board_type=talk&q=basket&page=2')
    const original = local.currentRoute.value.fullPath
    await local.push('/app/boards/73')
    window.history.replaceState({ back: original }, '')
    backFromBoard(local)
    await flushPromises()
    expect(local.currentRoute.value.fullPath).toBe(original)
    await local.push('/app/boards/73')
    window.history.replaceState({ back: '/app/notifications' }, '')
    backFromBoard(local)
    await flushPromises()
    expect(local.currentRoute.value.fullPath).toBe('/app/boards')
  })

  it('keeps the current image index and only offers navigation when another image exists', async () => {
    const Gallery = defineComponent({
      setup() {
        const props = reactive({
          modelValue: 1,
          photos: [
            { thumb: 't1', full: 'f1' },
            { thumb: 't2', full: 'f2' },
          ],
        })
        return () =>
          h(PvGallery, {
            ...props,
            'onUpdate:modelValue': (index) => {
              props.modelValue = index
            },
          })
      },
    })
    const view = mount(Gallery)
    cleanups.push(() => view.unmount())
    expect(view.get('.counter').text()).toBe('2 / 2')
    expect(view.find('[aria-label=ภาพถัดไป]').exists()).toBe(false)
    await view.get('[aria-label=ภาพก่อนหน้า]').trigger('click')
    expect(view.get('.counter').text()).toBe('1 / 2')
    expect(view.get('img').attributes('src')).toBe('t1')
    const single = mount(PvGallery, {
      props: { modelValue: 1, photos: [{ thumb: 't1', full: 'f1' }] },
    })
    cleanups.push(() => single.unmount())
    expect(single.find('.counter').exists()).toBe(false)
    await single.get('.big').trigger('click')
    expect(single.emitted('zoom')).toEqual([['f1']])
  })

  it('keeps canonical route names, params, and query in the existing UI switch', () => {
    for (const [path, name] of [
      ['/app/boards', 'boards'],
      ['/app/boards/new', 'board-new'],
      ['/app/boards/73', 'board-detail'],
      ['/boards/73', 'public-board-detail'],
    ]) {
      const resolved = router.resolve(path + '?source=search#comments')
      expect(resolved.name).toBe(name)
      expect(resolved.query.source).toBe('search')
      expect(resolved.hash).toBe('#comments')
      expect(resolved.matched.some((r) => r.name === name)).toBe(true)
    }
    expect(router.resolve('/boards/73').params.id).toBe('73')
    expect(router.resolve({ name: 'board-reports' }).name).toBe('board-reports')
  })
})
