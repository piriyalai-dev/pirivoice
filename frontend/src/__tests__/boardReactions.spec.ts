import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { REACTION_DISPLAY, REACTION_ORDER, topReactionTypes } from '@/constants/reactions'
import PvBoardCard from '@/v2/views/boards/PvBoardCard.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import * as boardService from '@/services/board'
import type { BoardSummary } from '@/types/board'

function makeBoard(overrides: Partial<BoardSummary> = {}): BoardSummary {
  return {
    id: 10,
    board_type: 'talk',
    title: 'ทดสอบรีแอ็กชันบอร์ด',
    description: 'รายละเอียดโพสต์สำหรับทดสอบรีแอ็กชัน',
    cover_image_url: null,
    cover_image: null,
    source_issue_id: null,
    author_id: 101,
    author_name: 'นักเรียนทดสอบ',
    is_anonymous: false,
    comment_count: 2,
    view_count: 12,
    share_count: 1,
    reaction_count: 0,
    reaction_counts: {},
    my_reaction: null,
    status: 'active',
    tags: [],
    total_votes: 0,
    created_at: '2026-12-21T08:00:00+07:00',
    ...overrides,
  }
}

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

describe('PvBoardCard + PvBoardActions (v2 Reactions)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('กดปุ่มถูกใจส่ง semantic key ผ่าน toggleBoardReaction และซิงค์ผลจาก API', async () => {
    const spy = vi.spyOn(boardService, 'toggleBoardReaction').mockResolvedValue({
      target_type: 'board',
      target_id: 10,
      my_reaction: 'love',
      reaction_count: 1,
      reaction_counts: { love: 1 },
    })

    const board = makeBoard()
    const wrapper = mount(PvBoardCard, {
      props: {
        board,
        authenticated: true,
      },
      global: {
        stubs: { Teleport: true },
      },
    })

    await wrapper.get('button[aria-label="ถูกใจโพสต์"]').trigger('click')
    await flushPromises()

    expect(spy).toHaveBeenCalledWith(10, 'love')
    expect(board.my_reaction).toBe('love')
    expect(board.reaction_count).toBe(1)
    expect(wrapper.get('button[aria-label="ถูกใจโพสต์"]').attributes('aria-pressed')).toBe('true')
  })

  it('เมื่อ API ล้มเหลว คงค่าเดิมไม่เพี้ยนและแสดง toast แจ้งข้อผิดพลาด', async () => {
    vi.spyOn(boardService, 'toggleBoardReaction').mockRejectedValue(new Error('network down'))

    const board = makeBoard({ reaction_count: 3, reaction_counts: { love: 3 }, my_reaction: null })
    const wrapper = mount(PvBoardCard, {
      props: {
        board,
        authenticated: true,
      },
      global: {
        stubs: { Teleport: true },
      },
    })

    await wrapper.get('button[aria-label="ถูกใจโพสต์"]').trigger('click')
    await flushPromises()

    expect(board.my_reaction).toBeNull()
    expect(board.reaction_count).toBe(3)
    expect(usePvToast().toastMessage.value).toContain('network down')
  })

  it('โหมด Guest กดถูกใจไม่ยิง API และ emit login เพื่อพาไปเข้าสู่ระบบ', async () => {
    const spy = vi.spyOn(boardService, 'toggleBoardReaction')

    const wrapper = mount(PvBoardCard, {
      props: {
        board: makeBoard({ id: 42, reaction_count: 5, reaction_counts: { like: 5 } }),
        authenticated: false,
      },
      global: {
        stubs: { Teleport: true },
      },
    })

    await wrapper.get('button[aria-label="ถูกใจโพสต์"]').trigger('click')
    await flushPromises()

    expect(spy).not.toHaveBeenCalled()
    expect(wrapper.emitted('login')).toHaveLength(1)
  })
})

describe('getBoardShareUrl', () => {
  it('สร้างลิงก์แชร์ชี้ไปที่ public Open Graph endpoint ของบอร์ด', () => {
    const url = boardService.getBoardShareUrl(99)
    expect(url).toMatch(/\/api\/v1\/public\/boards\/99\/share$/)
  })
})
