import type { ActivityResponse } from '@/types/me'
import type { BookmarkListResponse } from '@/types/bookmark'
import type { Issue, IssueImagesResponse, IssueListResponse } from '@/types/issue'
import type { QueueActorContext } from '@/v2/views/issues/issueAccess'
export { FIXTURE_QUEUE_NOW_MS } from './receivedQueueReference'
import { FIXTURE_QUEUE_ISSUES } from './receivedQueueReference'

/** ข้อมูลจำลอง deterministic สำหรับ VITE_UI_FIXTURE=1 เท่านั้น — ห้ามใช้ใน production */

const base = {
  room_id: 41,
  room_name: 'ม.4/1',
  image_url: null,
  reporter_id: 21,
  reporter_name: 'ต้นกล้า',
  reporter_room: 'ม.4/1',
  current_assignee_id: null,
  current_assignee_role: null,
  current_assignee_name: null,
  priority: 'normal',
  is_anonymous: false,
  requested_destination: 'normal' as const,
  published_board_id: null,
  resolved_at: null,
  updated_at: '2026-12-21T09:00:00+07:00',
  steps: [],
  countdown: null,
  escalations: [],
  status_history: [],
  comments: [],
}

export const FIXTURE_MY_ISSUES: Issue[] = [
  {
    ...base,
    id: 109,
    main_category: 'suggestion',
    category: 'reception',
    title: 'พัดลมตัวที่ 3 หมุนช้า มีเสียงดัง',
    description: 'อยากให้ตรวจพัดลมตัวที่ 3 ในห้องเรียน เพราะหมุนช้าและมีเสียงดังตอนเปิดใช้งาน',
    current_level: 'room',
    status: 'pending',
    is_anonymous: true,
    created_at: '2026-12-21T08:40:00+07:00',
  },
  {
    ...base,
    id: 108,
    main_category: 'suggestion',
    category: 'reception',
    title: 'อยากให้เพิ่มจุดคัดแยกขยะหลังห้อง',
    description: 'อยากให้เพิ่มจุดคัดแยกขยะหลังห้อง ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    current_level: 'room',
    status: 'pending',
    is_anonymous: true,
    created_at: '2026-12-21T08:20:00+07:00',
    status_history: [
      {
        id: 901,
        status: 'pending',
        note: 'รับข้อมูลเข้าระบบ',
        created_at: '2026-12-21T08:20:00+07:00',
      },
    ],
  },
  {
    ...base,
    id: 105,
    main_category: 'suggestion',
    category: 'academic',
    title: 'เพิ่มเวลายืมหนังสือช่วงสอบ',
    description: 'ช่วงสอบอยากยืมหนังสือได้นานขึ้นและจองผ่านระบบได้',
    current_level: 'level',
    status: 'in_progress',
    created_at: '2026-12-20T10:00:00+07:00',
  },
  {
    ...base,
    id: 101,
    main_category: 'report',
    category: 'complaint',
    title: 'ตู้กดน้ำข้างอาคาร 2 มีปัญหา',
    description: 'ตู้กดน้ำข้างอาคาร 2 จ่ายน้ำไม่ไหลและมีน้ำรั่ว',
    current_level: 'council',
    status: 'resolved',
    resolved_at: '2026-12-19T12:00:00+07:00',
    created_at: '2026-12-18T09:00:00+07:00',
  },
]

export function fixtureIssueList(filter: {
  status?: string
  q?: string
  limit?: number
  offset?: number
}): IssueListResponse {
  const items = FIXTURE_MY_ISSUES.filter(
    (item) =>
      (!filter.status || item.status === filter.status) &&
      (!filter.q || `${item.title} ${item.description}`.includes(filter.q)),
  )
  const size = filter.limit ?? 20
  const offset = filter.offset ?? 0
  return {
    items: items.slice(offset, offset + size),
    total: items.length,
    page: Math.floor(offset / size) + 1,
    page_size: size,
    pages: Math.ceil(items.length / size),
  }
}

export function fixtureActor(received: boolean, variant: unknown): QueueActorContext {
  if (!received) return { id: 21, roles: [] }
  const council = variant === 'president'
  const grade = variant === 'grade'
  const deputy = variant === 'deputy'
  return {
    id: council ? 51 : grade ? 31 : deputy ? 22 : 11,
    roles: [
      {
        role: council
          ? 'council_president'
          : grade
            ? 'level_president'
            : deputy
              ? 'vice_reception'
              : 'class_president',
        room_id: 41,
        room_name: 'ม.4/1',
        level: 'ม.4',
        staff_level: null,
      },
    ],
    receiveRoomIds: [41],
    isAdmin: council,
    isCouncilAuthority: council,
    canReceiveIssues: true,
  }
}

export function fixtureIssue(id: number, received = false): Issue | undefined {
  if (received) return FIXTURE_QUEUE_ISSUES.find((item) => item.id === id)
  return (
    FIXTURE_MY_ISSUES.find((item) => item.id === id) ??
    FIXTURE_QUEUE_ISSUES.find((item) => item.id === id)
  )
}

export const FIXTURE_ISSUE_IMAGES: IssueImagesResponse = {
  items: [],
  limits: { max_report: 3, max_progress: 3, max_per_request: 3, size_limit_mb: 10 },
}

export const FIXTURE_BOOKMARKS_EMPTY: BookmarkListResponse = {
  items: [],
  total: 0,
  page: 1,
  page_size: 20,
  pages: 0,
}

export const FIXTURE_ACTIVITY_EMPTY: ActivityResponse = {
  items: [],
  total: 0,
  page: 1,
  page_size: 20,
  pages: 0,
  counts: {
    issue_created: 0,
    vote_cast: 0,
    board_comment_posted: 0,
    issue_comment_posted: 0,
  },
}

export function fixtureName(id: number) {
  return (
    new Map([
      [21, 'ต้นกล้า'],
      [11, 'มิ้นท์'],
      [22, 'นนท์'],
      [31, 'พลอย'],
      [51, 'ภูมิ'],
    ]).get(id) ?? ''
  )
}
