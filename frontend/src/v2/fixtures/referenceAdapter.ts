import type { PvWorkAreaKey } from '@/v2/composables/useWorkMode'
import type { PvWorkAreaItem as NavWorkAreaItem } from '@/v2/composables/usePvNav'

/**
 * ชุดข้อมูลทดสอบ Deterministic Reference Adapter สำหรับตรวจเทียบพิกเซลกับ `PIRIvoice-Lite.html`
 * ทำงานเฉพาะเมื่อรันชุดทดสอบเทียบภาพ (`VITE_UI_FIXTURE=1`) เท่านั้น ห้ามใช้ใน production
 */
export const isFixtureMode = import.meta.env.VITE_UI_FIXTURE === '1'

export interface FixtureReplyPreview {
  avatarVariant: 0 | 1 | 2 | 3 | 4 | 9
  author: string
  body: string
  hasPhoto: boolean
}

export interface FixtureFeedPost {
  id: number
  avatarVariant: 0 | 1 | 2 | 3 | 4 | 9
  isOfficial: boolean
  name: string
  meta: string
  type: string
  title: string
  body: string
  likes: number
  pics: string[]
  closedComments: boolean
  commentCount: number
  firstReply: FixtureReplyPreview | null
  poll: {
    choices: string[]
    counts: number[]
    closingNote: string
    withArt: boolean
  } | null
}

export interface FixtureAnnouncement {
  id: number
  body: string
  prio: 0 | 1 | 2
  prioLabel: 'ปกติ' | 'สำคัญ' | 'ด่วนมาก'
  author: string
  hasEventLink: boolean
  link?: string | null
  imageUrl?: string
}

export interface FixtureScheduleSlot {
  id: number
  day: string
  monthLabel: string
  title: string
  time: string
  location: string
  artVariant: number
  registered: boolean
}

export interface FixtureIdentitySnapshot {
  roleLabel: string
  displayName: string
  scopeSubtitle: string
  avatarVariant: 0 | 1 | 2 | 3 | 4 | 9
  hasWorkAccess: boolean
  unreadCount: number
  queueUnassignedCount: number
  workAreas: NavWorkAreaItem[]
}

const GRAY_SVG_1080X810 =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDgwIiBoZWlnaHQ9IjgxMCI+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0iI2U0ZTdlYyIvPjwvc3ZnPg=='
const GRAY_SVG_1080X1723 =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDgwIiBoZWlnaHQ9IjE3MjMiPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9IiNlNGU3ZWMiLz48L3N2Zz4='
const GRAY_SVG_1080X720 =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDgwIiBoZWlnaHQ9IjcyMCI+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0iI2U0ZTdlYyIvPjwvc3ZnPg=='

export const FIXTURE_MEDIA_FILES = [
  GRAY_SVG_1080X810,
  GRAY_SVG_1080X1723,
  GRAY_SVG_1080X720,
] as const

const PRESIDENT_WORK_AREAS: NavWorkAreaItem[] = [
  { key: 'dash', label: 'ภาพรวม', icon: 'vote', to: '/app/dashboard' },
  { key: 'queue', label: 'เรื่องที่รับผิดชอบ', icon: 'job', to: '/app/issues/received' },
  { key: 'ann', label: 'ประกาศโรงเรียน', icon: 'meg', to: '/app/announcements' },
  { key: 'mod', label: 'รายงานเนื้อหา', icon: 'flag', to: '/app/boards/reports' },
  { key: 'event', label: 'จัดการกิจกรรม', icon: 'cal', to: '/app/events/manage' },
  { key: 'people', label: 'สมาชิกและสิทธิ์', icon: 'people', to: '/app/students' },
  { key: 'year', label: 'ปีการศึกษา', icon: 'school', to: '/app/settings/years' },
  { key: 'audit', label: 'บันทึกการทำงาน', icon: 'time', to: '/app/audit-logs' },
  { key: 'prefs', label: 'ตั้งค่าโรงเรียน', icon: 'tune', to: '/app/settings#quiet-hours' },
  { key: 'help', label: 'คู่มือการทำงาน', icon: 'book', to: '/app/playbooks' },
]

const ROOM_WORK_AREAS: NavWorkAreaItem[] = [
  { key: 'queue', label: 'เรื่องที่รับผิดชอบ', icon: 'job', to: '/app/issues/received' },
  { key: 'help', label: 'คู่มือการทำงาน', icon: 'book', to: '/app/playbooks' },
]

const GRADE_WORK_AREAS: NavWorkAreaItem[] = [
  {
    key: 'queue',
    label: 'เรื่องที่รับผิดชอบ',
    icon: 'job',
    to: '/app/issues/received?fixture=grade',
  },
  { key: 'dash', label: 'ภาพรวม', icon: 'vote', to: '/app/dashboard' },
  { key: 'help', label: 'คู่มือการทำงาน', icon: 'book', to: '/app/playbooks' },
]

export function getFixtureIdentity(
  workArea: PvWorkAreaKey | null,
  fixtureVariant?: string,
): FixtureIdentitySnapshot {
  if (workArea === 'queue' && fixtureVariant !== 'president') {
    if (fixtureVariant === 'deputy') {
      return {
        roleLabel: 'รองหัวหน้าห้อง',
        displayName: 'นนท์',
        scopeSubtitle: 'ม.4/1 · ฝ่ายปฏิคม',
        avatarVariant: 2,
        hasWorkAccess: true,
        unreadCount: 3,
        queueUnassignedCount: 1,
        workAreas: ROOM_WORK_AREAS,
      }
    }
    if (fixtureVariant === 'grade') {
      return {
        roleLabel: 'ประธานระดับ',
        displayName: 'พลอย',
        scopeSubtitle: 'ม.4 · เรื่องที่ส่งต่อมาจากห้อง',
        avatarVariant: 3,
        hasWorkAccess: true,
        unreadCount: 3,
        queueUnassignedCount: 1,
        workAreas: GRADE_WORK_AREAS,
      }
    }
    return {
      roleLabel: 'หัวหน้าห้อง',
      displayName: 'มิ้นท์',
      scopeSubtitle: 'ม.4/1 · เรื่องในห้อง',
      avatarVariant: 1,
      hasWorkAccess: true,
      unreadCount: 4,
      queueUnassignedCount: 2,
      workAreas: ROOM_WORK_AREAS,
    }
  }
  if (workArea === 'people' || workArea === 'year' || workArea === 'audit') {
    return {
      roleLabel: 'ผู้ดูแลระบบ',
      displayName: 'แอดมิน',
      scopeSubtitle: 'บัญชี สิทธิ์ ปีการศึกษา และบันทึก',
      avatarVariant: 2,
      hasWorkAccess: true,
      unreadCount: 4,
      queueUnassignedCount: 0,
      workAreas: ['people', 'year', 'audit', 'prefs', 'dash', 'help'].flatMap((key) =>
        PRESIDENT_WORK_AREAS.filter((item) => item.key === key),
      ),
    }
  }
  if (workArea !== null) {
    return {
      roleLabel: 'ประธานสภา',
      displayName: 'ภูมิ',
      scopeSubtitle: 'งานทุกฝ่ายและการจัดการโรงเรียน',
      avatarVariant: 0,
      hasWorkAccess: true,
      unreadCount: 4,
      queueUnassignedCount: 2,
      workAreas: PRESIDENT_WORK_AREAS,
    }
  }
  return {
    roleLabel: 'นักเรียน',
    displayName: 'ต้นกล้า',
    scopeSubtitle: 'ม.4/1 · นักเรียนทีมพิกเซล',
    avatarVariant: 0,
    hasWorkAccess: false,
    unreadCount: 5,
    queueUnassignedCount: 0,
    workAreas: [],
  }
}

export const FIXTURE_PIXEL_HERO = {
  dateLabel: 'จันทร์ 21 ธันวาคม 2569',
  title: 'วันนี้มีซ้อมแปรอักษร',
  subtitle: 'ทีมพิกเซล · โรงยิม 15.40 น.',
  ctaLabel: 'เปิด Pixel',
} as const

export const FIXTURE_ACTIVE_ANNOUNCEMENTS: readonly FixtureAnnouncement[] = [
  {
    id: 1,
    body: 'สัปดาห์สอบ เปิดห้องอ่านเพิ่มที่ห้องประชุมเล็ก อาคาร 3 ทุกวันเวลา 12.00–13.00 น.',
    prio: 1,
    prioLabel: 'สำคัญ',
    author: 'ฝ่ายกิจการนักเรียน',
    hasEventLink: false,
  },
  {
    id: 2,
    body: 'เปิดรับสมัครสตาฟพิริยาลัยเกมส์ถึงวันพุธนี้',
    prio: 0,
    prioLabel: 'ปกติ',
    author: 'สภานักเรียน',
    hasEventLink: true,
  },
]

export const FIXTURE_URGENT_ANNOUNCEMENT: FixtureAnnouncement = {
  id: 99,
  body: 'แจ้งด่วน: เลื่อนกิจกรรมกลางแจ้งวันนี้เข้าหอประชุมใหญ่เนื่องจากฝนตกหนัก',
  prio: 2,
  prioLabel: 'ด่วนมาก',
  author: 'ฝ่ายกิจการนักเรียน',
  hasEventLink: false,
}

export const FIXTURE_MY_PLANS: readonly FixtureScheduleSlot[] = [
  {
    id: 0,
    day: '21',
    monthLabel: 'ธ.ค.',
    title: 'นัดซ้อมพิกเซล',
    time: '15.40',
    location: 'โรงยิม',
    artVariant: -1,
    registered: true,
  },
  {
    id: 3,
    day: '28',
    monthLabel: 'ธ.ค.',
    title: 'เวิร์กช็อป AI & Coding',
    time: '13.00',
    location: 'ห้อง ICT',
    artVariant: 1,
    registered: true,
  },
]

export const FIXTURE_FEATURED_EVENT: FixtureScheduleSlot = {
  id: 1,
  day: '23',
  monthLabel: 'ธ.ค.',
  title: 'ดนตรีพักเที่ยง',
  time: '12.10',
  location: 'ลานหน้าอาคาร 3',
  artVariant: 4,
  registered: false,
}

export const FIXTURE_COUNCIL_UPDATE = {
  postId: 3,
  title: 'ตู้กดน้ำอาคาร 2 ใช้ได้แล้ว',
  subtitle: 'แก้ไขแล้ว · 2 ชั่วโมง',
} as const

export const FIXTURE_FEED_POSTS: readonly FixtureFeedPost[] = [
  {
    id: 0,
    avatarVariant: 1,
    isOfficial: false,
    name: 'มิ้นท์',
    meta: 'ม.4 · 8 นาทีที่แล้ว',
    type: 'ชวนคุย',
    title: 'พักเที่ยงใครมาเล่นบาสกันบ้าง 🏀',
    body: 'ตอนนี้มีกัน 4 คน ขาดอีก 2 คนจะได้เล่น 3 ต่อ 3 เจอกันที่สนามข้างโรงยิมนะ มือใหม่มาได้เลย',
    likes: 12,
    pics: [GRAY_SVG_1080X810, GRAY_SVG_1080X1723],
    closedComments: false,
    commentCount: 3,
    firstReply: {
      avatarVariant: 2,
      author: 'นนท์',
      body: 'ไปด้วยคนครับ มีลูกบาสไปให้ด้วย',
      hasPhoto: true,
    },
    poll: null,
  },
  {
    id: 1,
    avatarVariant: 9,
    isOfficial: true,
    name: 'สภานักเรียน',
    meta: '35 นาทีที่แล้ว',
    type: 'โหวต',
    title: 'ปีใหม่นี้ อยากให้เวทีเป็นธีมไหน?',
    body: 'ทีมจัดงานจะใช้ผลโหวตเลือกธีมหลัก แล้วแจ้งผลวันพุธนี้',
    likes: 52,
    pics: [],
    closedComments: true,
    commentCount: 0,
    firstReply: null,
    poll: {
      choices: ['ย้อนยุค 90s', 'Neon Cyber Night', 'ล้านนาร่วมสมัย'],
      counts: [148, 186, 112],
      closingNote: '· ปิดวันนี้ 16.00 น.',
      withArt: true,
    },
  },
  {
    id: 2,
    avatarVariant: 2,
    isOfficial: false,
    name: 'นนท์',
    meta: 'ม.5 · 1 ชั่วโมงที่แล้ว',
    type: 'ไอเดีย',
    title: 'ลองแยกทางเข้าออกหน้าโรงอาหารกันไหม',
    body: 'ช่วงพักแถวร้านน้ำกับร้านก๋วยเตี๋ยวชนกันตลอด ถ้าติดลูกศรที่พื้นจะช่วยได้มั้ยครับ',
    likes: 34,
    pics: [],
    closedComments: false,
    commentCount: 1,
    firstReply: {
      avatarVariant: 9,
      author: 'สภานักเรียน',
      body: 'ศุกร์นี้จะลองตีเส้นชั่วคราว แล้วมาฟังผลกันครับ',
      hasPhoto: false,
    },
    poll: null,
  },
  {
    id: 3,
    avatarVariant: 9,
    isOfficial: true,
    name: 'สภานักเรียน',
    meta: '2 ชั่วโมงที่แล้ว',
    type: 'ความคืบหน้า',
    title: 'ตู้กดน้ำอาคาร 2 กลับมาใช้ได้แล้ว',
    body: 'ฝ่ายอาคารเปลี่ยนไส้กรองและตรวจเรียบร้อยแล้ว ขอบคุณทุกคนที่ช่วยแจ้งเข้ามานะครับ',
    likes: 43,
    pics: [],
    closedComments: false,
    commentCount: 1,
    firstReply: {
      avatarVariant: 3,
      author: 'ข้าวหอม',
      body: 'ขอบคุณค่ะ',
      hasPhoto: false,
    },
    poll: null,
  },
  {
    id: 4,
    avatarVariant: 3,
    isOfficial: false,
    name: 'ข้าวหอม',
    meta: 'ม.4 · เมื่อวาน',
    type: 'ถามเพื่อน',
    title: 'เจอกระเป๋าดินสอที่ห้องสมุด',
    body: 'ฝากไว้ที่เคาน์เตอร์ยืมหนังสือแล้วนะ บอกลายกระเป๋ากับครูได้เลยค่ะ',
    likes: 8,
    pics: [],
    closedComments: false,
    commentCount: 0,
    firstReply: null,
    poll: null,
  },
]
