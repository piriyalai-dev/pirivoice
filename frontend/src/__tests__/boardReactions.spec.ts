import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { REACTION_DISPLAY, REACTION_ORDER, topReactionTypes } from '@/constants/reactions'
import ReactionPickerButton from '@/components/boards/ReactionPickerButton.vue'
import * as boardService from '@/services/board'

vi.mock('sweetalert2', () => ({
  default: {
    fire: vi.fn<() => Promise<{ isConfirmed: boolean }>>().mockResolvedValue({ isConfirmed: true }),
  },
}))

const mockPush = vi.fn<(loc: unknown) => Promise<void>>().mockResolvedValue(undefined)
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
}))

describe('constants/reactions (Presentation Registry)', () => {
  it('มีนิยามการแสดงผลครบทุก semantic key', () => {
    for (const key of REACTION_ORDER) {
      expect(REACTION_DISPLAY[key]).toBeDefined()
      expect(REACTION_DISPLAY[key].label.length).toBeGreaterThan(0)
    }
  })

  it('topReactionTypes เรียงจากมากไปน้อยและตัดตัวที่เป็น 0 ออก', () => {
    const top = topReactionTypes({ like: 2, love: 5, haha: 0, wow: 3, sad: 1 }, 3)
    expect(top).toEqual(['love', 'wow', 'like'])
  })
})

describe('ReactionPickerButton', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('กดปุ่มหลักครั้งแรกส่ง semantic key "like" แบบ optimistic แล้วซิงค์ผลจาก API', async () => {
    const spy = vi.spyOn(boardService, 'toggleBoardReaction').mockResolvedValue({
      target_type: 'board',
      target_id: 10,
      my_reaction: 'like',
      reaction_count: 1,
      reaction_counts: { like: 1 },
    })

    const wrapper = mount(ReactionPickerButton, {
      props: {
        targetType: 'board',
        boardId: 10,
        myReaction: null,
        reactionCount: 0,
        reactionCounts: {},
      },
    })

    await wrapper.get('[data-testid="board-react-btn"]').trigger('click')
    await flushPromises()

    expect(spy).toHaveBeenCalledWith(10, 'like')
    const emitted = wrapper.emitted('updated') ?? []
    // รอบแรก optimistic, รอบสองซิงค์ผลจาก API
    expect(emitted).toHaveLength(2)
    expect(emitted[0]?.[0]).toMatchObject({ my_reaction: 'like', reaction_count: 1 })
    expect(emitted[1]?.[0]).toMatchObject({ my_reaction: 'like', reaction_count: 1 })
  })

  it('เมื่อ API ล้มเหลว ต้อง rollback กลับเป็นค่าเดิม', async () => {
    vi.spyOn(boardService, 'toggleBoardReaction').mockRejectedValue(new Error('network down'))

    const wrapper = mount(ReactionPickerButton, {
      props: {
        targetType: 'board',
        boardId: 10,
        myReaction: null,
        reactionCount: 3,
        reactionCounts: { love: 3 },
      },
    })

    await wrapper.get('[data-testid="board-react-btn"]').trigger('click')
    await flushPromises()

    const emitted = wrapper.emitted('updated') ?? []
    // รอบแรก optimistic (+1), รอบสอง rollback (3)
    expect(emitted[0]?.[0]).toMatchObject({ my_reaction: 'like', reaction_count: 4 })
    expect(emitted[1]?.[0]).toMatchObject({ my_reaction: null, reaction_count: 3 })
  })

  it('โหมด Guest (guestRedirect) กดถูกใจแล้วพาไปหน้า login พร้อม redirect', async () => {
    mockPush.mockClear()
    const spy = vi.spyOn(boardService, 'toggleBoardReaction')

    const wrapper = mount(ReactionPickerButton, {
      props: {
        targetType: 'board',
        boardId: 42,
        myReaction: null,
        reactionCount: 5,
        reactionCounts: { like: 5 },
        guestRedirect: '/app/boards/42',
      },
    })

    await wrapper.get('[data-testid="board-react-btn"]').trigger('click')
    await flushPromises()

    expect(spy).not.toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith({
      name: 'login',
      query: { redirect: '/app/boards/42' },
    })
  })
})

describe('getBoardShareUrl', () => {
  it('สร้างลิงก์แชร์ชี้ไปที่ public Open Graph endpoint ของบอร์ด', () => {
    const url = boardService.getBoardShareUrl(99)
    expect(url).toMatch(/\/api\/v1\/public\/boards\/99\/share$/)
  })
})
