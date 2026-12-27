import type { Router } from 'vue-router'
import type { BoardSummary, ReactionResult, ReactionType } from '@/types/board'
import type { MediaImage } from '@/types/media'
import { absoluteMediaUrl } from '@/utils/media'
import { getBoardShareUrl, shareBoard } from '@/services/board'

export interface BoardPhoto {
  thumb: string
  full: string
  width?: number
  height?: number
  focalX?: number
  focalY?: number
}

export const boardReactions = [
  { type: 'like', glyph: '👍', label: 'ถูกใจ' },
  { type: 'love', glyph: '❤️', label: 'รักเลย' },
  { type: 'haha', glyph: '😂', label: 'ฮ่า ๆ' },
  { type: 'wow', glyph: '😮', label: 'ว้าว' },
  { type: 'sad', glyph: '😢', label: 'เศร้า' },
] as const

export interface ReactionTarget {
  my_reaction?: ReactionType | null
  reaction_count?: number
  reaction_counts?: Partial<Record<ReactionType, number>>
}

export function applyReaction(target: ReactionTarget, result: ReactionResult) {
  target.my_reaction = result.my_reaction
  target.reaction_count = result.reaction_count
  target.reaction_counts = result.reaction_counts
}

export function safePhotoUrl(url: string): string | null {
  if (!url || /[\\\s]/.test(url) || url.startsWith('//')) return null
  if (/^https?:\/\//i.test(url)) return url
  return url.startsWith('/') ? absoluteMediaUrl(url) : null
}

export function mediaPhoto(image?: MediaImage | null): BoardPhoto | null {
  if (!image) return null
  const full = safePhotoUrl(image.url)
  if (!full) return null
  return {
    full,
    thumb: safePhotoUrl(image.thumb_url) ?? full,
    width: image.width,
    height: image.height,
    focalX: image.focal_x ?? 50,
    focalY: image.focal_y ?? 50,
  }
}

export function boardPhotos(board: BoardSummary): BoardPhoto[] {
  if (board.cover_images?.length) {
    const mapped = board.cover_images
      .map((image) => mediaPhoto(image))
      .filter((photo): photo is BoardPhoto => photo !== null)
      .map((photo) => ({ ...photo, thumb: photo.full }))
    if (mapped.length) return mapped
  }
  const cover = mediaPhoto(board.cover_image)
  if (cover) return [{ ...cover, thumb: cover.full }]
  const legacy = board.cover_image_url && safePhotoUrl(board.cover_image_url)
  return legacy ? [{ thumb: legacy, full: legacy }] : []
}

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

export function httpStatus(error: unknown) {
  if (typeof error === 'object' && error !== null && 'status' in error) return error.status
}

export async function sharePost(board: BoardSummary, authenticated: boolean, onCopy: () => void) {
  const url = getBoardShareUrl(board.id)
  try {
    if (typeof navigator.share === 'function') await navigator.share({ title: board.title, url })
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url)
      onCopy()
    } else {
      return url
    }
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      error.name === 'AbortError'
    )
      return
    throw error
  }
  if (authenticated) board.share_count = (await shareBoard(board.id)).share_count
}

export function backFromBoard(router: Router, fallback: 'boards' | 'landing' = 'boards') {
  const back = typeof window !== 'undefined' ? window.history.state?.back : null
  if (typeof back === 'string' && back.startsWith('/') && !back.startsWith('//')) {
    const previous = router.resolve(back)
    if (previous.name === 'boards' || previous.name === 'home' || previous.name === 'my-activity') {
      router.back()
      return
    }
  }
  void router.replace({ name: fallback })
}
