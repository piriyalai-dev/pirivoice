import type { DashboardSummary } from '@/types/dashboard'
import type { ReportItem } from '@/types/board'

const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const PRESIDENT_SUMMARY: DashboardSummary = {
  scope: 'all',
  scope_label: null,
  total_issues: 9,
  pending: 4,
  in_progress: 3,
  resolved: 1,
  escalated: 1,
  cancelled: 0,
  rejected: 0,
  overdue: 1,
  total_students: 1240,
  total_rooms: 36,
  by_status: [
    { status: 'pending', label: 'รอรับเรื่อง', count: 4 },
    { status: 'in_progress', label: 'กำลังดำเนินการ', count: 3 },
    { status: 'escalated', label: 'ส่งต่อ', count: 1 },
    { status: 'resolved', label: 'แก้ไขแล้ว', count: 1 },
  ],
  main_categories: [
    {
      code: 'suggestion',
      label: 'เสนอแนะและพัฒนา',
      description: '',
      total: 4,
      overdue: 0,
      by_status: [],
      subcategories: [
        { category: 'learning', label: 'การเรียนและห้องเรียน', description: '', count: 2, by_status: [] },
        { category: 'environment', label: 'สถานที่และสิ่งแวดล้อม', description: '', count: 2, by_status: [] },
      ],
      recent_issues: [],
    },
    {
      code: 'wellbeing',
      label: 'ร้องเรียนและสวัสดิการ',
      description: '',
      total: 3,
      overdue: 1,
      by_status: [],
      subcategories: [
        { category: 'safety', label: 'ความปลอดภัย', description: '', count: 2, by_status: [] },
        { category: 'facilities', label: 'สิ่งอำนวยความสะดวก', description: '', count: 1, by_status: [] },
      ],
      recent_issues: [],
    },
    {
      code: 'report',
      label: 'ขอความช่วยเหลือเร่งด่วน',
      description: '',
      total: 2,
      overdue: 0,
      by_status: [],
      subcategories: [],
      recent_issues: [],
    },
  ],
  trend: [],
  usage_count: 142,
  recent_logins: [],
}

const TEACHER_SUMMARY: DashboardSummary = {
  ...PRESIDENT_SUMMARY,
  scope: 'level',
  scope_label: 'ม.4',
  total_issues: 4,
  pending: 2,
  in_progress: 1,
  resolved: 1,
  escalated: 0,
  overdue: 0,
  by_status: [
    { status: 'pending', label: 'รอรับเรื่อง', count: 2 },
    { status: 'in_progress', label: 'กำลังดำเนินการ', count: 1 },
    { status: 'resolved', label: 'แก้ไขแล้ว', count: 1 },
  ],
  main_categories: [
    { ...PRESIDENT_SUMMARY.main_categories[0]!, total: 2 },
    { ...PRESIDENT_SUMMARY.main_categories[1]!, total: 1 },
    { ...PRESIDENT_SUMMARY.main_categories[2]!, total: 1 },
  ],
}

const FIXTURE_REPORTS: ReportItem[] = [
  {
    id: 21,
    board_id: 102,
    board_title: 'ควรเพิ่มปลั๊กไฟและพัดลมในห้องสมุดชั้น 2',
    comment_id: 501,
    comment_body: 'ความเห็นนี้ใช้ถ้อยคำไม่สุภาพและพาดพิงชื่อเพื่อนร่วมห้องโดยตรง',
    reporter_id: 12,
    reporter_name: 'นักเรียน ม.4/2',
    reason: 'profanity',
    detail: 'พาดพิงชื่อเพื่อนในคอมเมนต์',
    status: 'open',
    resolved_by: null,
    resolved_at: null,
    resolution_note: null,
    created_at: '2026-10-15T09:30:00+07:00',
  },
  {
    id: 22,
    board_id: 104,
    board_title: 'ข้อเสนอจัดมุมอ่านหนังสือเงียบช่วงพักกลางวัน',
    comment_id: 504,
    comment_body: 'ข้อความโฆษณาเว็บนอกและลิงก์สแปมซ้ำหลายครั้ง',
    reporter_id: 18,
    reporter_name: 'นักเรียน ม.5/1',
    reason: 'spam',
    detail: null,
    status: 'open',
    resolved_by: null,
    resolved_at: null,
    resolution_note: null,
    created_at: '2026-10-15T11:15:00+07:00',
  },
  {
    id: 19,
    board_id: 101,
    board_title: 'ตารางซ้อมกีฬาสีหลังเลิกเรียน',
    comment_id: 492,
    comment_body: 'ข้อความที่ตรวจสอบแล้วว่าไม่เข้าข่ายละเมิด',
    reporter_id: 9,
    reporter_name: 'นักเรียน ม.4/1',
    reason: 'other',
    detail: null,
    status: 'dismissed',
    resolved_by: 5,
    resolved_at: '2026-10-14T15:20:00+07:00',
    resolution_note: 'ตรวจสอบแล้วเป็นข้อเสนอทั่วไป',
    created_at: '2026-10-14T14:00:00+07:00',
  },
]

export function getFixtureDashboardSummary(variant: string | null): DashboardSummary | null {
  if (!isFixture) return null
  return variant === 'teacher' ? structuredClone(TEACHER_SUMMARY) : structuredClone(PRESIDENT_SUMMARY)
}

export function getFixtureReports(): ReportItem[] {
  if (!isFixture) return []
  return structuredClone(FIXTURE_REPORTS)
}
