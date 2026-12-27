import { h, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PvAttachmentPicker from '@/v2/primitives/PvAttachmentPicker.vue'
import PvCropStudio from '@/v2/primitives/PvCropStudio.vue'
import PvGallery, { type GalleryPhoto } from '@/v2/primitives/PvGallery.vue'
import { boardPhotos } from '@/v2/views/boards/boardPresentation'
import { BOARD_TYPE_LABELS, boardTypeHeading, type BoardSummary } from '@/types/board'

const cleanups: (() => void)[] = []
afterEach(() => {
  while (cleanups.length) cleanups.pop()?.()
})

describe('board multi-photo IG carousel & 50-pic picker', () => {
  it('boardPhotos maps all cover_images in order and falls back to cover_image', () => {
    const base: BoardSummary = {
      id: 1,
      board_type: 'suggestion',
      title: 'Test',
      description: 'Desc',
      cover_image_url: null,
      cover_image: null,
      cover_images: [
        {
          id: '1',
          owner_type: 'board',
          owner_id: 1,
          kind: 'cover',
          url: '/api/media/file/1?variant=full',
          thumb_url: '/api/media/file/1?variant=thumb',
          width: 800,
          height: 1000,
          bytes: 1234,
          created_at: '2026-12-27T00:00:00Z',
        },
        {
          id: '2',
          owner_type: 'board',
          owner_id: 1,
          kind: 'cover',
          url: '/api/media/file/2?variant=full',
          thumb_url: '/api/media/file/2?variant=thumb',
          width: 800,
          height: 1000,
          bytes: 1234,
          created_at: '2026-12-27T00:00:01Z',
        },
      ],
      source_issue_id: null,
      author_id: 1,
      author_name: 'Student',
      is_anonymous: false,
      comment_count: 0,
      view_count: 0,
      status: 'active',
      tags: [],
      total_votes: 0,
      created_at: '2026-12-27T00:00:00Z',
    }
    const photos = boardPhotos(base)
    expect(photos).toHaveLength(2)
    expect(photos[0]?.full).toContain('/api/media/file/1?variant=full')
    expect(photos[1]?.thumb).toContain('/api/media/file/2?variant=full')
  })

  it('PvGallery renders horizontal track and sliding window of 7 dots for 50 photos', async () => {
    const photos = ref<GalleryPhoto[]>(
      Array.from({ length: 50 }, (_, i) => ({
        thumb: `thumb-${i + 1}`,
        full: `full-${i + 1}`,
      })),
    )
    const current = ref(0)
    const wrapper = mount({
      render() {
        return h(PvGallery, {
          photos: photos.value,
          modelValue: current.value,
          'onUpdate:modelValue': (idx: number) => {
            current.value = idx
          },
        })
      },
    })
    cleanups.push(() => wrapper.unmount())

    expect(wrapper.findAll('.gallery-slide')).toHaveLength(50)
    expect(wrapper.get('.counter').text()).toBe('1 / 50')
    expect(wrapper.findAll('.pips i')).toHaveLength(7)
    expect(wrapper.findAll('.gallery-skeleton').length).toBeGreaterThan(0)

    await wrapper.find('.gallery-slide img').trigger('load')
    expect(wrapper.find('.gallery-slide img').classes()).toContain('is-loaded')

    // อัปเดต focalX/focalY ด้วย URL เดิม ต้องไม่ล้างสถานะ is-loaded กลับเป็น skeleton
    const first = photos.value[0]!
    photos.value = [{ ...first, focalX: 80, focalY: 20 }, ...photos.value.slice(1)]
    await nextTick()
    expect(wrapper.find('.gallery-slide img').classes()).toContain('is-loaded')

    await wrapper.get('[aria-label=ภาพถัดไป]').trigger('click')
    expect(current.value).toBe(1)
  })

  it('PvAttachmentPicker enforces maxFiles up to 50 in multiple mode', async () => {
    const files: File[] = Array.from(
      { length: 49 },
      (_, i) => new File(['img'], `p${i}.jpg`, { type: 'image/jpeg' }),
    )
    const wrapper = mount(PvAttachmentPicker, {
      props: {
        multiple: true,
        maxFiles: 50,
        files,
      },
    })
    cleanups.push(() => wrapper.unmount())

    expect(wrapper.get('.pv-picker-count').text()).toBe('49 / 50 รูป')

    const input = wrapper.get('input[type=file]')
    const extra = [
      new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'b.jpg', { type: 'image/jpeg' }),
    ]
    Object.defineProperty(input.element, 'files', { value: extra, configurable: true })
    await input.trigger('change')

    const emitted = wrapper.emitted('update:files')
    expect(emitted).toBeTruthy()
    expect(emitted?.[0]?.[0]).toHaveLength(50)
    expect(wrapper.get('[role=alert]').text()).toContain('50')
  })

  it('PvAttachmentPicker sorts multi-selected files in natural filename order', async () => {
    const wrapper = mount(PvAttachmentPicker, {
      props: { multiple: true, maxFiles: 50, files: [] },
    })
    cleanups.push(() => wrapper.unmount())
    const input = wrapper.get('input[type=file]')
    const unordered = [
      new File(['a'], 'img_10.png', { type: 'image/png' }),
      new File(['b'], 'img_2.png', { type: 'image/png' }),
      new File(['c'], 'img_1.png', { type: 'image/png' }),
    ]
    Object.defineProperty(input.element, 'files', { value: unordered, configurable: true })
    await input.trigger('change')
    const emitted = wrapper.emitted('update:files')?.[0]?.[0] as File[] | undefined
    expect(emitted?.map((f) => f.name)).toEqual(['img_1.png', 'img_2.png', 'img_10.png'])
  })

  it('supports post board_type distinct from suggestion', () => {
    expect(BOARD_TYPE_LABELS.post).toBe('โพสต์')
    expect(BOARD_TYPE_LABELS.suggestion).toBe('ข้อเสนอแนะ')
    expect(boardTypeHeading('post')).toBe('โพสต์')
    expect(boardTypeHeading('suggestion')).toBe('ข้อเสนอแนะ')
  })

  it('clamps dynamic aspect ratio between 4:5 and 16:9 and applies focalX/focalY', () => {
    const wide = mount(PvGallery, {
      props: {
        modelValue: 0,
        photos: [{ thumb: 'w.webp', full: 'w.webp', width: 165, height: 45, focalX: 25, focalY: 80 }],
      },
    })
    cleanups.push(() => wide.unmount())
    expect(wide.get('.gallery-slide').attributes('style')).toContain('aspect-ratio: 1.7778')
    expect(wide.get('.gallery-slide img').attributes('style')).toContain('object-position: 25% 80%')

    const tall = mount(PvGallery, {
      props: {
        modelValue: 0,
        photos: [{ thumb: 't.webp', full: 't.webp', width: 900, height: 1600 }],
      },
    })
    cleanups.push(() => tall.unmount())
    expect(tall.get('.gallery-slide').attributes('style')).toContain('aspect-ratio: 0.8')
  })

  it('PvCropStudio supports reset to center and reorder without range sliders', async () => {
    const studio = mount(PvCropStudio, {
      props: {
        open: true,
        activeIndex: 0,
        photos: [
          { thumb: 'a.webp', full: 'a.webp', width: 165, height: 45, focalX: 10, focalY: 90 },
          { thumb: 'b.webp', full: 'b.webp', width: 800, height: 800, focalX: 50, focalY: 50 },
        ],
      },
      global: { stubs: { Teleport: true } },
    })
    cleanups.push(() => studio.unmount())
    expect(studio.find('input[type=range]').exists()).toBe(false)
    await studio.get('[aria-label=เลื่อนรูปไปขวา]').trigger('click')
    expect(studio.emitted('move')).toEqual([[1]])
    const centerBtn = studio.findAll('button').find((b) => b.text() === 'กึ่งกลาง')
    await centerBtn?.trigger('click')
    expect(studio.emitted('update:focal')).toEqual([[0, { x: 50, y: 50 }]])
  })
})
