import type { Issue, IssueImage } from '@/types/issue'
import { receiptLabel } from '@/utils/issueImages'

export interface IssueViewer {
  id: number
  isAdmin?: boolean
}

const CLOSED_STATUSES: readonly string[] = ['resolved', 'cancelled', 'rejected']

export function isIssueClosed(issue: Pick<Issue, 'status'>): boolean {
  return CLOSED_STATUSES.includes(issue.status)
}

export function isIssueReporter(issue: Pick<Issue, 'reporter_id'>, user: IssueViewer | null): boolean {
  return Boolean(user && issue.reporter_id === user.id)
}

/** ผู้แจ้งหรือแอดมินแก้ไขได้ตราบใดที่เรื่องยังไม่ปิด — ตรงกับ issue_service.update_issue */
export function canEditIssue(issue: Issue, user: IssueViewer | null): boolean {
  if (!user || isIssueClosed(issue)) return false
  return isIssueReporter(issue, user) || user.isAdmin === true
}

/** เฉพาะผู้แจ้งยกเลิกเรื่องได้ และต้องเป็นเรื่องที่ยังเปิดอยู่ — คำสั่งผู้ดูแลอยู่ใน Phase 04 */
export function canCancelIssue(issue: Issue, user: IssueViewer | null): boolean {
  return isIssueReporter(issue, user) && !isIssueClosed(issue)
}

export function canCommentIssue(issue: Pick<Issue, 'status'>): boolean {
  return !isIssueClosed(issue)
}

/** ต้องเตือนก่อนตอบเมื่อเรื่องซ่อนชื่อผู้แจ้ง เพราะคอมเมนต์แสดงชื่อจริงเสมอ */
export function shouldWarnRealName(issue: Issue, user: IssueViewer | null): boolean {
  return issue.is_anonymous && isIssueReporter(issue, user) && canCommentIssue(issue)
}

/** receipt เป็นของ response จริงเท่านั้น — backend คืน null ให้ผู้ที่ไม่ใช่ผู้แจ้ง/แอดมิน */
export function receiptText(image: IssueImage, hasAssignee: boolean): string | null {
  if (!image.receipt) return null
  return receiptLabel(image.receipt, hasAssignee)
}

export function selectBackQuery(query: Record<string, unknown>): { status?: string } {
  return typeof query.status === 'string' && /^[a-z_]{1,20}$/.test(query.status)
    ? { status: query.status }
    : {}
}
