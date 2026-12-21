import type {
  Announcement,
  AnnouncementCreate,
  AnnouncementPriority,
  AnnouncementStatus,
  AnnouncementUpdate,
} from '@/types/announcement'

export const ANNOUNCEMENT_PRIORITY_LABELS: Readonly<Record<AnnouncementPriority, string>> = {
  normal: 'ทั่วไป',
  high: 'สำคัญ',
  urgent: 'ด่วนมาก',
}

export const ANNOUNCEMENT_PRIORITY_TAG_COLOR: Readonly<
  Record<AnnouncementPriority, 'grey' | 'yellow' | 'pink'>
> = {
  normal: 'grey',
  high: 'yellow',
  urgent: 'pink',
}

export function parseAnnouncementStatus(raw: unknown): AnnouncementStatus {
  if (raw === 'active' || raw === 'retired' || raw === 'deleted' || raw === 'all') {
    return raw
  }
  return 'active'
}

/**
 * แปลงลิงก์ภายในแอป (`/app/...`) ให้เป็น URL เต็ม (`https://.../app/...`)
 * ตามที่ `AnnouncementCreateRequest._validate_link` ของ backend บังคับ
 */
export function normalizeAnnouncementLink(
  raw: string,
  origin: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: true, value: null }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const cleanOrigin = origin.replace(/\/+$/, '')
    return { ok: true, value: `${cleanOrigin}${trimmed}` }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return { ok: true, value: trimmed }
  }

  return {
    ok: false,
    error: 'ลิงก์ต้องขึ้นต้นด้วย http://, https:// หรือเป็นพาธในแอป เช่น /app/events/1',
  }
}

export function validateAnnouncementMessage(message: string): string | null {
  const trimmed = message.trim()
  if (!trimmed) return 'กรุณากรอกข้อความประกาศ'
  if (trimmed.length > 1000) return 'ข้อความประกาศต้องไม่เกิน 1,000 ตัวอักษร'
  return null
}

export function buildAnnouncementCreatePayload(
  message: string,
  priority: AnnouncementPriority,
  link: string | null,
): AnnouncementCreate {
  return {
    message: message.trim(),
    priority,
    link,
  }
}

export function buildAnnouncementUpdatePatch(
  baseline: Pick<Announcement, 'message' | 'priority' | 'link'>,
  next: { message: string; priority: AnnouncementPriority; link: string | null },
): AnnouncementUpdate {
  const patch: AnnouncementUpdate = {}
  const msg = next.message.trim()
  if (msg !== baseline.message.trim()) patch.message = msg
  if (next.priority !== baseline.priority) patch.priority = next.priority
  if ((next.link ?? null) !== (baseline.link ?? null)) patch.link = next.link
  return patch
}
