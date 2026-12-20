import { LEVEL_LABELS, STATUS_LABELS, type Issue } from '@/types/issue'

export interface TimelineEntry {
  key: string
  kind: 'status' | 'escalation'
  label: string
  note: string | null
  at: string
}

export function buildIssueTimeline(issue: Issue): TimelineEntry[] {
  const statuses: TimelineEntry[] = (issue.status_history ?? []).map((entry) => ({
    key: `status-${entry.id}`,
    kind: 'status',
    label: STATUS_LABELS[entry.status] ?? entry.status,
    note: entry.note || null,
    at: entry.created_at,
  }))
  const escalations: TimelineEntry[] = (issue.escalations ?? []).map((entry) => ({
    key: `escalation-${entry.id}`,
    kind: 'escalation',
    label: `ส่งต่อจาก ${LEVEL_LABELS[entry.from_level as keyof typeof LEVEL_LABELS] ?? entry.from_level} ไป ${LEVEL_LABELS[entry.to_level as keyof typeof LEVEL_LABELS] ?? entry.to_level}`,
    note: entry.reason || null,
    at: entry.created_at,
  }))
  return [...statuses, ...escalations].sort((a, b) => a.at.localeCompare(b.at))
}
