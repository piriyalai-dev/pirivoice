import { DESTINATION_LABELS, STATUS_LABELS, type Issue } from '@/types/issue'

const LEVEL_SHORT: Record<string, string> = {
  room: 'หัวหน้าห้องและรองฝ่าย',
  level: 'ประธานระดับ',
  council: 'สภานักเรียน',
}

export function issueLevelLabel(level: string): string {
  return LEVEL_SHORT[level] ?? level
}

export function issueDestinationLabel(destination: string | undefined): string {
  if (!destination) return DESTINATION_LABELS.normal
  if (destination === 'normal') return 'แจ้งตามสายงาน'
  return DESTINATION_LABELS[destination as keyof typeof DESTINATION_LABELS] ?? destination
}
import { fmtRelative } from '@/datetime'

const TAG_CLASS: Record<string, string> = {
  pending: 'yellow',
  escalated: 'purple',
  in_progress: 'blue',
  cancelled: 'grey',
  rejected: 'pink',
}

export function issueStatusTag(status: string): string {
  return TAG_CLASS[status] ?? ''
}

export function issueStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status
}

export function issueDueLabel(issue: Issue, nowMs = Date.now()): string {
  if (['resolved', 'cancelled', 'rejected'].includes(issue.status)) return 'สิ้นสุดแล้ว'
  if (!issue.current_assignee_id) return 'ยังไม่รับ'
  const countdown = issue.countdown
  if (countdown) {
    const days = Math.ceil((new Date(countdown.deadline).getTime() - nowMs) / 86_400_000)
    if (days <= 0) return 'เกินกำหนด'
    return `เหลือ ${days} วัน`
  }
  return 'กำลังดำเนินการ'
}

export function issueRowMeta(issue: Issue): string {
  return `#${issue.id} · ${issueLevelLabel(issue.current_level)} · ${issueDueLabel(issue)}`
}

export function issueCreatedLabel(issue: Issue): string {
  return fmtRelative(issue.created_at)
}

export function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}
