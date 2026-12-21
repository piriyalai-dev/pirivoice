import type { Issue } from '@/types/issue'
import {
  DOING_STATUSES,
  DONE_STATUSES,
  isQueueDueUrgent,
  WAITING_STATUSES,
  type QueueFilterState,
} from '@/v2/views/issues/receivedQueue'

/**
 * ข้อมูลจำลอง deterministic สำหรับ `VITE_UI_FIXTURE=1` เท่านั้น (อ้างอิง PIRIvoice-Lite.html targets 27, 28, 29)
 * ห้าม import แบบ static เข้า production bundle
 */
export const FIXTURE_QUEUE_NOW_MS = Date.parse('2026-12-21T09:00:00+07:00')

export type FixtureQueueRoleVariant = 'room' | 'deputy' | 'grade' | 'president'

export interface FixtureQueueSnapshot {
  variant: FixtureQueueRoleVariant
  roleLabel: string
  scopeBadgeLabel: string
  counts: {
    all: number
    waiting: number
    doing: number
    due: number
    done: number
  }
  items: Issue[]
  total: number
}

const BASE_QUEUE_ISSUE = {
  room_id: 41,
  room_name: 'ม.4/1',
  image_url: null,
  reporter_room: 'ม.4/1',
  priority: 'normal',
  is_anonymous: false,
  requested_destination: 'normal' as const,
  published_board_id: null,
  resolved_at: null,
  updated_at: '2026-12-21T08:45:00+07:00',
  steps: [],
  escalations: [],
  status_history: [],
  comments: [],
}

export const FIXTURE_QUEUE_ISSUES: readonly Issue[] = [
  {
    ...BASE_QUEUE_ISSUE,
    id: 109,
    status_history: [
      {
        id: 1,
        status: 'pending',
        note: 'รับข้อมูลเข้าระบบ',
        created_at: BASE_QUEUE_ISSUE.updated_at,
      },
    ],
    main_category: 'report',
    category: 'complaint',
    title: 'พัดลมตัวที่ 3 หมุนช้า มีเสียงดัง',
    description: 'พัดลมตัวที่ 3 หมุนช้า มีเสียงดัง ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    reporter_id: 21,
    reporter_name: 'ต้นกล้า',
    current_level: 'room',
    current_assignee_id: null,
    current_assignee_role: null,
    current_assignee_name: null,
    status: 'pending',
    countdown: null,
    created_at: '2026-12-21T08:40:00+07:00',
  },
  {
    ...BASE_QUEUE_ISSUE,
    id: 108,
    main_category: 'suggestion',
    category: 'reception',
    title: 'อยากให้เพิ่มจุดคัดแยกขยะหลังห้อง',
    description: 'อยากให้เพิ่มจุดคัดแยกขยะหลังห้อง ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    reporter_id: 21,
    reporter_name: null,
    is_anonymous: true,
    current_level: 'room',
    current_assignee_id: null,
    current_assignee_role: null,
    current_assignee_name: null,
    status: 'pending',
    countdown: null,
    created_at: '2026-12-21T08:20:00+07:00',
  },
  {
    ...BASE_QUEUE_ISSUE,
    id: 106,
    title: 'ขอโหวตวันจัดตลาดนัดชมรม',
    description: 'ขอโหวตวันจัดตลาดนัดชมรม ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    main_category: 'suggestion',
    category: 'activity',
    current_level: 'council',
    requested_destination: 'vote',
    status: 'pending',
    reporter_id: 11,
    reporter_name: 'มิ้นท์',
    current_assignee_id: null,
    current_assignee_name: null,
    current_assignee_role: null,
    created_at: BASE_QUEUE_ISSUE.updated_at,
  },
  {
    ...BASE_QUEUE_ISSUE,
    id: 105,
    title: 'เพิ่มเวลายืมหนังสือช่วงสอบ',
    description: 'เพิ่มเวลายืมหนังสือช่วงสอบ ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    main_category: 'suggestion',
    category: 'academic',
    current_level: 'council',
    status: 'in_progress',
    reporter_id: 21,
    reporter_name: 'ต้นกล้า',
    current_assignee_id: 42,
    current_assignee_name: 'แพรว',
    current_assignee_role: 'council_member',
    created_at: BASE_QUEUE_ISSUE.updated_at,
    countdown: {
      id: 303,
      estimated_days: 2,
      started_at: BASE_QUEUE_ISSUE.updated_at,
      deadline: '2026-12-23T09:00:00+07:00',
      is_overdue: false,
    },
  },
  {
    ...BASE_QUEUE_ISSUE,
    id: 104,
    title: 'เพิ่มที่จอดจักรยานแบบมีหลังคา',
    description: 'เพิ่มที่จอดจักรยานแบบมีหลังคา ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    room_id: 43,
    room_name: 'ม.4/3',
    main_category: 'suggestion',
    category: 'reception',
    current_level: 'council',
    requested_destination: 'talk',
    status: 'pending',
    reporter_id: 31,
    reporter_name: 'พลอย',
    current_assignee_id: null,
    current_assignee_name: null,
    current_assignee_role: null,
    created_at: BASE_QUEUE_ISSUE.updated_at,
  },
  {
    ...BASE_QUEUE_ISSUE,
    id: 101,
    title: 'ตู้กดน้ำข้างอาคาร 2 มีปัญหา',
    description: 'ตู้กดน้ำข้างอาคาร 2 มีปัญหา ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    main_category: 'report',
    category: 'complaint',
    current_level: 'council',
    status: 'resolved',
    reporter_id: 21,
    reporter_name: 'ต้นกล้า',
    current_assignee_id: 51,
    current_assignee_name: 'ภูมิ',
    current_assignee_role: 'council_president',
    created_at: BASE_QUEUE_ISSUE.updated_at,
    resolved_at: BASE_QUEUE_ISSUE.updated_at,
  },
  {
    ...BASE_QUEUE_ISSUE,
    id: 103,
    status_history: [
      {
        id: 1,
        status: 'pending',
        note: 'รับข้อมูลเข้าระบบ',
        created_at: '2026-12-19T08:30:00+07:00',
      },
      {
        id: 2,
        status: 'in_progress',
        note: 'มิ้นท์ รับเรื่องแล้ว',
        created_at: '2026-12-19T09:00:00+07:00',
      },
    ],
    steps: [
      {
        id: 1,
        step_title: 'ตรวจสอบข้อมูล',
        step_order: 1,
        step_detail: null,
        is_completed: true,
        completed_at: BASE_QUEUE_ISSUE.updated_at,
      },
      {
        id: 2,
        step_title: 'ประสานฝ่ายที่เกี่ยวข้อง',
        step_order: 2,
        step_detail: null,
        is_completed: false,
        completed_at: null,
      },
    ],
    main_category: 'suggestion',
    category: 'reception',
    title: 'ชั้นวางของหน้าห้องชำรุด',
    description: 'ชั้นวางของหน้าห้องชำรุด ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    reporter_id: 22,
    reporter_name: 'นนท์',
    current_level: 'room',
    current_assignee_id: 11,
    current_assignee_role: 'class_president',
    current_assignee_name: 'มิ้นท์',
    status: 'in_progress',
    countdown: {
      id: 301,
      estimated_days: 3,
      started_at: '2026-12-19T09:00:00+07:00',
      deadline: '2026-12-22T09:00:00+07:00',
      is_overdue: false,
    },
    created_at: '2026-12-19T08:30:00+07:00',
  },
  {
    ...BASE_QUEUE_ISSUE,
    id: 107,
    main_category: 'suggestion',
    category: 'academic',
    title: 'เสนอจัดติวคณิตก่อนสอบกลางภาค',
    description: 'เสนอจัดติวคณิตก่อนสอบกลางภาค ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    reporter_id: 22,
    reporter_name: 'นนท์',
    current_level: 'level',
    current_assignee_id: null,
    current_assignee_role: null,
    current_assignee_name: null,
    status: 'escalated',
    countdown: null,
    created_at: '2026-12-20T14:00:00+07:00',
  },
  {
    ...BASE_QUEUE_ISSUE,
    id: 102,
    main_category: 'suggestion',
    category: 'activity',
    title: 'ปรับพื้นที่ซ้อมเชียร์ให้มีร่มเงา',
    description: 'ปรับพื้นที่ซ้อมเชียร์ให้มีร่มเงา ขอให้ช่วยตรวจสอบและแจ้งผลด้วยครับ',
    reporter_id: 11,
    reporter_name: 'มิ้นท์',
    current_level: 'level',
    current_assignee_id: 31,
    current_assignee_role: 'level_president',
    current_assignee_name: 'พลอย',
    status: 'in_progress',
    countdown: {
      id: 302,
      estimated_days: 2,
      started_at: '2026-12-18T09:00:00+07:00',
      deadline: '2026-12-20T09:00:00+07:00',
      is_overdue: true,
    },
    created_at: '2026-12-18T08:30:00+07:00',
  },
]

export function normalizeFixtureQueueVariant(raw: string | undefined): FixtureQueueRoleVariant {
  if (raw === 'president' || raw === 'deputy' || raw === 'grade') return raw
  return 'room'
}

function scopedFixturePool(variant: FixtureQueueRoleVariant): Issue[] {
  if (variant === 'president')
    return FIXTURE_QUEUE_ISSUES.filter((item) => item.current_level === 'council')
  if (variant === 'deputy') {
    return FIXTURE_QUEUE_ISSUES.filter((item) => item.id === 108)
  }
  if (variant === 'grade') {
    return FIXTURE_QUEUE_ISSUES.filter((item) => item.current_level === 'level')
  }
  return FIXTURE_QUEUE_ISSUES.filter((item) => item.current_level === 'room')
}

export function resolveFixtureQueueSnapshot(
  rawVariant: string | undefined,
  state: QueueFilterState,
): FixtureQueueSnapshot {
  const variant = normalizeFixtureQueueVariant(rawVariant)
  const pool = scopedFixturePool(variant)

  const roleMeta: Record<FixtureQueueRoleVariant, { roleLabel: string; scopeBadgeLabel: string }> =
    {
      president: { roleLabel: 'ประธานสภา', scopeBadgeLabel: 'เฉพาะเรื่องที่ส่งถึงสภา' },
      room: { roleLabel: 'หัวหน้าห้อง', scopeBadgeLabel: 'ม.4/1 · เรื่องในห้อง' },
      deputy: { roleLabel: 'รองหัวหน้าห้อง', scopeBadgeLabel: 'ม.4/1 · ฝ่ายปฏิคม' },
      grade: { roleLabel: 'ประธานระดับ', scopeBadgeLabel: 'ม.4 · เรื่องที่ส่งต่อมาจากห้อง' },
    }

  const isClosed = (item: Issue) => ['resolved', 'rejected', 'cancelled'].includes(item.status)
  const openItems = pool.filter((item) => !isClosed(item))
  const waitingItems = pool.filter((item) => WAITING_STATUSES.split(',').includes(item.status))
  const doingItems = pool.filter((item) => item.status === DOING_STATUSES)
  const dueItems = pool.filter(
    (item) =>
      !isClosed(item) &&
      Boolean(item.current_assignee_id) &&
      isQueueDueUrgent(item, FIXTURE_QUEUE_NOW_MS),
  )
  const doneItems = pool.filter((item) => DONE_STATUSES.split(',').includes(item.status))

  let subset = openItems
  if (state.dueOnly) {
    subset = dueItems
  } else if (state.statusFilter === '') {
    subset = pool
  } else if (state.statusFilter !== 'not_resolved') {
    const allowed = state.statusFilter.split(',')
    subset = pool.filter((item) => allowed.includes(item.status))
  }

  const qLower = state.q.trim().toLowerCase()
  const filtered = subset.filter((item) => {
    if (state.mainCategory && item.main_category !== state.mainCategory) return false
    if (state.subcategory && item.category !== state.subcategory) return false
    if (qLower) {
      const hay = `${item.title} ${item.id} ${item.room_name ?? ''}`.toLowerCase()
      if (!hay.includes(qLower)) return false
    }
    return true
  })

  return {
    variant,
    roleLabel: roleMeta[variant].roleLabel,
    scopeBadgeLabel: roleMeta[variant].scopeBadgeLabel,
    counts: {
      all: openItems.length,
      waiting: waitingItems.length,
      doing: doingItems.length,
      due: dueItems.length,
      done: doneItems.length,
    },
    items: filtered,
    total: filtered.length,
  }
}
