import type { UserRoleInfo } from '@/types/auth'
import { LEVEL_ORDER, userPyramidLevel, type Issue, type IssueImage } from '@/types/issue'
import { receiptLabel } from '@/utils/issueImages'

export interface IssueViewer {
  id: number
  isAdmin?: boolean
}

export interface QueueActorContext extends IssueViewer {
  roles: readonly Pick<UserRoleInfo, 'role' | 'room_id' | 'room_name' | 'level' | 'staff_level'>[]
  canReceiveIssues?: boolean
  isCouncilAuthority?: boolean
  receiveRoomIds?: readonly number[]
}

const CLOSED_STATUSES: readonly string[] = ['resolved', 'cancelled', 'rejected']

function deriveGradeFromRoomName(roomName: string | null | undefined): string | null {
  if (!roomName) return null
  const slash = roomName.indexOf('/')
  return slash > 0 ? roomName.slice(0, slash).trim() : null
}

function readSafeQueryValue(query: Record<string, unknown>, key: string): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(query, key)) return undefined
  const val = query[key]
  return typeof val === 'string' && val.length > 0 ? val : undefined
}

export function isIssueClosed(issue: Pick<Issue, 'status'>): boolean {
  return CLOSED_STATUSES.includes(issue.status)
}

export function isIssueReporter(
  issue: Pick<Issue, 'reporter_id'>,
  user: IssueViewer | null,
): boolean {
  return Boolean(user && issue.reporter_id === user.id)
}

/**
 * ตรวจว่าผู้ใช้สามารถกดรับเรื่องในคิวได้หรือไม่ (อ้างอิง `issue_service.accept_issue` + UX Contract §05):
 * - ห้ามรับเรื่องที่ตนเองเป็นผู้แจ้ง (`reporter_id === actor.id`) แม้จะมีบทบาทหัวหน้าห้อง/สภา/แอดมิน
 * - เรื่องต้องยังไม่จบ และยังไม่มีผู้รับ (`current_assignee_id === null`)
 * - ตรวจขอบเขตห้อง/ระดับชั้น/ครูทั่วไป/สภา/แอดมินตามพีระมิดจริง
 */
export function canAcceptIssue(issue: Issue, actor: QueueActorContext | null): boolean {
  if (!actor || issue.current_assignee_id !== null) return false
  if (issue.status !== 'pending' && issue.status !== 'escalated') return false
  if (isIssueReporter(issue, actor)) return false

  if (actor.isAdmin) return true

  // ครูทั่วไป (level-scoped teacher): รับเรื่องในระดับชั้น staff_level ของตน (หรือระดับ council)
  const teacherRole = actor.roles.find((r) => r.role === 'teacher')
  if (teacherRole) {
    const teacherGrade = teacherRole.staff_level || teacherRole.level
    if (!teacherGrade) return false
    if (issue.current_level === 'council') return true
    const issueGrade = deriveGradeFromRoomName(issue.room_name)
    return Boolean(issueGrade && issueGrade === teacherGrade)
  }

  if (actor.canReceiveIssues === false) return false

  const myLevel = userPyramidLevel([...actor.roles])
  if (!myLevel) return false

  const myRank = LEVEL_ORDER.indexOf(myLevel)
  const issueRank = LEVEL_ORDER.indexOf(issue.current_level)
  if (myRank < 0 || issueRank < 0 || myRank < issueRank) return false

  if (myLevel === 'room' && issue.current_level === 'room') {
    return actor.roles.some((r) =>
      issue.room_id !== null && r.room_id !== null
        ? r.room_id === issue.room_id
        : Boolean(issue.room_name) && r.room_name === issue.room_name,
    )
  }

  if (myLevel === 'level' && issue.current_level !== 'council') {
    const levelRole = actor.roles.find(
      (r) => r.role === 'level_president' || r.role === 'level_vice_president',
    )
    const myGrade = levelRole?.level || deriveGradeFromRoomName(levelRole?.room_name)
    const issueGrade = deriveGradeFromRoomName(issue.room_name)
    return Boolean(myGrade && issueGrade && myGrade === issueGrade)
  }

  return true
}

export function casePermissions(issue: Issue, actor: QueueActorContext | null) {
  const open = Boolean(actor) && !isIssueClosed(issue)
  const assignee = open && issue.current_assignee_id === actor?.id
  const grade = deriveGradeFromRoomName(issue.room_name)
  const teacher = grade && actor?.roles.some((r) => r.role === 'teacher' && r.staff_level === grade)
  const manage = open && Boolean(assignee || actor?.isAdmin || teacher)
  const council = actor?.isCouncilAuthority === true
  const roomReceiver =
    issue.current_level === 'room' &&
    issue.room_id !== null &&
    actor?.receiveRoomIds?.includes(issue.room_id)
  const unpublished = open && !issue.published_board_id
  return {
    accept: canAcceptIssue(issue, actor),
    countdown: manage && Boolean(issue.current_assignee_id && issue.countdown),
    step: manage,
    complete: manage,
    escalate: manage && issue.current_level !== 'council',
    resolve: manage,
    reject: manage && !isIssueReporter(issue, actor),
    destination: unpublished && Boolean(council || roomReceiver),
    approve:
      unpublished &&
      council &&
      (issue.requested_destination === 'talk' || issue.requested_destination === 'vote'),
    progress: assignee,
  }
}

export function canDeleteProgress(issue: Issue, image: IssueImage, actor: IssueViewer | null) {
  return (
    image.kind === 'progress' &&
    Boolean(
      actor &&
      (actor.isAdmin ||
        (!isIssueClosed(issue) &&
          image.uploaded_by === actor.id &&
          issue.current_assignee_id === actor.id)),
    )
  )
}

/** ผู้แจ้งหรือแอดมินแก้ไขได้ตราบใดที่เรื่องยังไม่ปิด — ตรงกับ issue_service.update_issue */
export function canEditIssue(issue: Issue, user: IssueViewer | null): boolean {
  if (!user || isIssueClosed(issue)) return false
  return isIssueReporter(issue, user) || user.isAdmin === true
}

/** เฉพาะผู้แจ้งยกเลิกเรื่องได้ และต้องเป็นเรื่องที่ยังเปิดอยู่ — คำสั่งผู้ดูแลอยู่ใน Phase 04-B */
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

export function isFromReceivedQueue(query: Record<string, unknown>): boolean {
  return readSafeQueryValue(query, 'from') === 'received'
}

export function selectQueueBackQuery(query: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  const status = readSafeQueryValue(query, 'status')
  if (status && /^[a-z_,]{1,48}$/.test(status)) out.status = status

  const metric = readSafeQueryValue(query, 'metric')
  if (metric === 'due') out.metric = metric

  const q = readSafeQueryValue(query, 'q')
  if (q && q.length <= 100) out.q = q

  const mainCat = readSafeQueryValue(query, 'main_category')
  if (mainCat && /^(suggestion|wellbeing|report)$/.test(mainCat)) out.main_category = mainCat

  const cat = readSafeQueryValue(query, 'category')
  if (cat && /^[a-z_,]{1,120}$/.test(cat)) out.category = cat

  const levels = readSafeQueryValue(query, 'levels')
  if (levels && /^(?:room|level|council)(?:,(?:room|level|council))*$/.test(levels)) {
    out.levels = levels
  }

  const duty = readSafeQueryValue(query, 'duty')
  if (duty === 'all') out.duty = 'all'

  const sort = readSafeQueryValue(query, 'sort')
  if (sort === 'asc' || sort === 'desc') out.sort = sort

  const page = readSafeQueryValue(query, 'page')
  if (page && /^[1-9]\d{0,3}$/.test(page)) out.page = page

  const ui = readSafeQueryValue(query, 'ui')
  if (ui === 'v2' || ui === 'legacy') out.ui = ui

  const fixture = readSafeQueryValue(query, 'fixture')
  if (fixture && /^[a-z0-9_-]{1,24}$/.test(fixture)) out.fixture = fixture

  return out
}

export function buildQueueDetailQuery(query: Record<string, unknown>): Record<string, string> {
  return {
    from: 'received',
    ...selectQueueBackQuery(query),
  }
}

export function selectBackQuery(query: Record<string, unknown>): Record<string, string> {
  if (isFromReceivedQueue(query)) {
    return buildQueueDetailQuery(query)
  }
  const status = readSafeQueryValue(query, 'status')
  return status && /^[a-z_]{1,20}$/.test(status) ? { status } : {}
}
