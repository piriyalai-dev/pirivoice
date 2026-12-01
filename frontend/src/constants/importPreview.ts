// 🏷️ ป้าย/สีของ action ในหน้า Dry Run (Import Preview)
// - ใช้เฉพาะพาเลตต์ stone/brand/ok (ตาม lint:palette — ห้าม emerald/green/teal/lime)
// - action ที่เลือกนำเข้าได้ = create/update/move/reactivate · unchanged/error เลือกไม่ได้
import type { ImportPreviewAction } from '@/types/student'

export const PREVIEW_ACTION_LABELS: Record<ImportPreviewAction, string> = {
  create: 'เพิ่มใหม่',
  update: 'อัปเดตข้อมูล',
  move: 'ย้ายห้อง',
  reactivate: 'เปิดใช้งานกลับ',
  unchanged: 'ไม่เปลี่ยน',
  error: 'ผิดพลาด',
}

export const PREVIEW_ACTION_BADGE: Record<ImportPreviewAction, string> = {
  create: 'bg-ok-tint text-ok-strong',
  update: 'bg-brand-tint text-brand',
  move: 'bg-stone-100 text-stone-700',
  reactivate: 'bg-brand/10 text-brand',
  unchanged: 'bg-stone-100 text-stone-500',
  error: 'bg-brand/10 text-brand',
}

/** ลำดับการแสดง chip (action ที่นำเข้าได้ก่อน) */
export const PREVIEW_ACTION_ORDER: ImportPreviewAction[] = [
  'create',
  'update',
  'move',
  'reactivate',
  'unchanged',
  'error',
]

export const SELECTABLE_ACTIONS: ImportPreviewAction[] = [
  'create',
  'update',
  'move',
  'reactivate',
]

export function isSelectableAction(action: ImportPreviewAction): boolean {
  return action !== 'unchanged' && action !== 'error'
}
