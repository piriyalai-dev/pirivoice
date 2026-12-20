import type { ReactionType } from '@/types/board'

/**
 * 🎨 Presentation Registry สำหรับระบบความรู้สึก (Reaction)
 *
 * ⚠️ แยกชั้นการแสดงผลออกจากข้อมูล (Data vs Presentation):
 *    - ฝั่ง Backend/DB เก็บเฉพาะ semantic key (`like` | `love` | `haha` | `wow` | `sad`)
 *    - ถ้าในอนาคตต้องการเปลี่ยนจาก Emoji เป็น Bootstrap Icon, SVG หรือรูปภาพ custom
 *      ให้แก้เฉพาะ mapping ในไฟล์นี้และ `<ReactionIcon />` โดยไม่ต้องแตะ DB หรือ API
 */
export type ReactionVisual =
  | { kind: 'emoji'; value: string }
  | { kind: 'icon'; iconClass: string }
  | { kind: 'image'; src: string }

export interface ReactionDisplayMeta {
  type: ReactionType
  label: string
  /** สีตัวอักษรเมื่อผู้ใช้กดเลือก reaction นี้แล้ว */
  activeColorClass: string
  visual: ReactionVisual
}

export const REACTION_ORDER: readonly ReactionType[] = ['like', 'love', 'haha', 'wow', 'sad']

export const REACTION_DISPLAY: Record<ReactionType, ReactionDisplayMeta> = {
  like: {
    type: 'like',
    label: 'ถูกใจ',
    activeColorClass: 'text-brand',
    visual: { kind: 'emoji', value: '👍' },
  },
  love: {
    type: 'love',
    label: 'รักเลย',
    activeColorClass: 'text-rose-600',
    visual: { kind: 'emoji', value: '❤️' },
  },
  haha: {
    type: 'haha',
    label: 'ฮ่าๆ',
    activeColorClass: 'text-amber-600',
    visual: { kind: 'emoji', value: '😆' },
  },
  wow: {
    type: 'wow',
    label: 'ว้าว',
    activeColorClass: 'text-amber-600',
    visual: { kind: 'emoji', value: '😮' },
  },
  sad: {
    type: 'sad',
    label: 'เศร้า',
    activeColorClass: 'text-sky-600',
    visual: { kind: 'emoji', value: '😢' },
  },
}

/**
 * เรียงชนิด reaction ที่มีผู้กดจริงจากมากไปน้อย (ใช้แสดง badge สรุปแบบ Facebook)
 */
export function topReactionTypes(
  counts: Partial<Record<ReactionType, number>> | undefined,
  limit = 3,
): ReactionType[] {
  if (!counts) return []
  return REACTION_ORDER.filter((t) => (counts[t] ?? 0) > 0)
    .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))
    .slice(0, limit)
}
