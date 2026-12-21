import { STATUS_URL_ALL, statusShort } from '@/constants/status'
import type { UserRoleInfo } from '@/types/auth'
import {
  CATEGORY_OPTIONS,
  LEVEL_LABELS,
  LEVEL_ORDER,
  MAIN_CATEGORIES,
  userPyramidLevel,
  type Category,
  type Issue,
  type IssueLevel,
  type MainCategory,
} from '@/types/issue'
import type { IssueSort } from '@/services/issue'

export const NOT_RESOLVED_STATUSES = 'pending,in_progress,escalated'
export const WAITING_STATUSES = 'pending,escalated'
export const DOING_STATUSES = 'in_progress'
export const DONE_STATUSES = 'resolved,rejected,cancelled'

export type QueueMetricKey = 'all' | 'waiting' | 'doing' | 'due' | 'done' | 'custom'

export type ReceivedQueueScreenState =
  | 'error'
  | 'loading'
  | 'unsupported-due'
  | 'empty-filtered'
  | 'empty'
  | 'ready'

export interface QueueFilterState {
  /**
   * ค่าสถานะภายใน:
   * - `'not_resolved'` = ค่าเริ่มต้นของคิว (`pending,in_progress,escalated`)
   * - `''`             = ทุกสถานะ (`?status=all`)
   * - `'pending,escalated'` = รอรับ
   * - `'in_progress'`  = กำลังทำ
   * - `'resolved,rejected,cancelled'` = จบแล้ว
   * - หรือสถานะเดี่ยว `'pending' | 'escalated' | 'resolved' | 'rejected' | 'cancelled'`
   */
  statusFilter: string
  /** เลือกบัตร `ใกล้ครบ / เกิน` (`?metric=due`) */
  dueOnly: boolean
  q: string
  mainCategory: MainCategory | ''
  subcategory: Category | ''
  /** เปิดกรองตามหมวดหน้าที่ของผู้ใช้ (`responsibilities` / รอง 4 ฝ่าย) */
  respFilterOn: boolean
  levelSelections: IssueLevel[]
  sort: IssueSort
  page: number
}

const DEPUTY_ROLE_TO_CATEGORY: Readonly<Record<string, Category>> = {
  vice_academic: 'academic',
  vice_discipline: 'discipline',
  vice_activity: 'activity',
  vice_reception: 'reception',
}

const UNFILTERED_HIGHER_OR_EQUAL_ROLES = new Set([
  'class_president',
  'level_president',
  'council_president',
  'teacher_council',
  'teacher',
  'admin',
])

const VALID_MAIN_CATEGORIES = new Set<string>(Object.keys(MAIN_CATEGORIES))
const VALID_SUBCATEGORIES = new Set<string>(CATEGORY_OPTIONS.map((c) => c.value))
const VALID_STATUS_FILTERS = new Set<string>([
  'not_resolved',
  '',
  WAITING_STATUSES,
  DOING_STATUSES,
  DONE_STATUSES,
  'pending',
  'in_progress',
  'escalated',
  'resolved',
  'rejected',
  'cancelled',
])

const PROTOTYPE_QUEUE_STATUS_LABELS: Readonly<Record<string, string>> = {
  pending: 'รอรับเรื่อง',
  escalated: 'ส่งต่อแล้ว',
  in_progress: 'กำลังทำ',
  resolved: 'เสร็จแล้ว',
  cancelled: 'ยกเลิก',
  rejected: 'ปฏิเสธ',
}

const QUEUE_DESTINATION_SUFFIX: Readonly<Record<string, string>> = {
  talk: 'ขอเปิดพูดคุย',
  vote: 'ขอเปิดโหวต',
}

export function mainCategoryOfSubcategory(cat: string): MainCategory | '' {
  const found = CATEGORY_OPTIONS.find((item) => item.value === cat)
  return found ? found.main : ''
}

function readOwnQueryString(query: Record<string, unknown>, key: string): string {
  if (!Object.prototype.hasOwnProperty.call(query, key)) return ''
  const raw = query[key]
  return typeof raw === 'string' ? raw : ''
}

/**
 * คำนวณหมวดหน้าที่เริ่มต้นของผู้ใช้จากบทบาทจริง:
 * - `council_member` / `level_vice_president` ใช้ `responsibilities` จาก `/api/auth/me`
 * - รองหัวหน้าห้อง 4 ฝ่าย (`vice_academic`, `vice_discipline`, `vice_activity`, `vice_reception`)
 *   จับคู่กับหมวดย่อยของฝ่ายนั้นโดยตรง (เพราะ Backend ไม่กรอง `category` ให้อัตโนมัติใน `received=true`)
 * - หากผู้ใช้ถือบทบาทหัวหน้าเต็มขอบเขตในระดับสูงสุดของตน (เช่น `class_president`, `level_president`,
 *   `council_president`, `teacher_council`, `teacher`, `admin`) จะไม่จำกัดหมวดเริ่มต้น
 */
export function effectiveQueueResponsibilities(
  roles: readonly Pick<UserRoleInfo, 'role' | 'responsibilities'>[],
  explicitResponsibilities: readonly string[] = [],
): Category[] {
  const seen = new Set<Category>()
  const addValid = (code: string) => {
    if (VALID_SUBCATEGORIES.has(code) && !seen.has(code as Category)) {
      seen.add(code as Category)
    }
  }

  for (const code of explicitResponsibilities) addValid(code)
  for (const r of roles) {
    for (const code of r.responsibilities ?? []) addValid(code)
  }
  if (seen.size > 0) {
    return [...seen]
  }

  const hasUnfilteredLeader = roles.some((r) =>
    Boolean(r.role && UNFILTERED_HIGHER_OR_EQUAL_ROLES.has(r.role)),
  )
  if (hasUnfilteredLeader) return []

  for (const r of roles) {
    const mapped = r.role ? DEPUTY_ROLE_TO_CATEGORY[r.role] : undefined
    if (mapped) addValid(mapped)
  }
  return [...seen]
}

export function selectablePyramidLevels(myLevel: IssueLevel | ''): IssueLevel[] {
  if (!myLevel) return []
  const idx = LEVEL_ORDER.indexOf(myLevel)
  return idx >= 0 ? LEVEL_ORDER.slice(0, idx + 1) : []
}

function deriveGradeFromRoom(roomName: string | null | undefined): string | null {
  if (!roomName) return null
  const slash = roomName.indexOf('/')
  return slash > 0 ? roomName.slice(0, slash).trim() : null
}

/**
 * สร้างข้อความป้ายขอบเขตงานตามบทบาท/ห้อง/ระดับจริงของผู้ใช้ (ไม่ใช้ role switcher จำลอง)
 */
export function resolveQueueScopeLabels(opts: {
  roles: readonly UserRoleInfo[]
  isAdmin: boolean
  effectiveResponsibilities?: readonly Category[]
  respFilterOn?: boolean
  levelSelections?: readonly IssueLevel[]
}): { navScopeSubtitle: string; queueBadgeLabel: string } {
  const { roles, isAdmin } = opts
  const duties = opts.effectiveResponsibilities ?? effectiveQueueResponsibilities(roles)
  const dutyLabels = duties
    .map((code) => CATEGORY_OPTIONS.find((c) => c.value === code)?.label ?? code)
    .join('และ')
  const filterByDuty = (opts.respFilterOn ?? duties.length > 0) && duties.length > 0

  const myLevel = userPyramidLevel([...roles])
  const selectedLevels =
    opts.levelSelections && opts.levelSelections.length > 0
      ? opts.levelSelections
      : myLevel
        ? [myLevel]
        : []

  // 1) ครูทั่วไป (level-scoped teacher: ไม่มีระดับใน ROLE_TO_LEVEL แต่จำกัดตาม staff_level)
  const teacherRole = roles.find((r) => r.role === 'teacher')
  if (teacherRole && !isAdmin && !myLevel) {
    const staffGrade = teacherRole.staff_level || teacherRole.level
    const label = staffGrade
      ? `${staffGrade} · ทุกขั้นในระดับชั้น`
      : 'ครู · ยังไม่ได้กำหนดระดับชั้น'
    return { navScopeSubtitle: label, queueBadgeLabel: label }
  }

  // 2) ผู้มีอำนาจระดับโรงเรียน / ประธานสภา / ครูสภา / แอดมิน
  const isSchoolAdmin =
    isAdmin ||
    roles.some((r) => ['admin', 'teacher_council', 'council_president'].includes(r.role || ''))
  if (isSchoolAdmin) {
    const navScopeSubtitle = 'งานทุกฝ่ายและการจัดการโรงเรียน'
    if (
      selectedLevels.length > 1 ||
      (selectedLevels.length === 1 && selectedLevels[0] !== 'council')
    ) {
      const levelNames = selectedLevels.map((lv) => LEVEL_LABELS[lv]).join(', ')
      return {
        navScopeSubtitle,
        queueBadgeLabel: `ทั้งโรงเรียน · ${levelNames}`,
      }
    }
    return {
      navScopeSubtitle,
      queueBadgeLabel: 'เฉพาะเรื่องที่ส่งถึงสภา',
    }
  }

  // 3) สมาชิกสภานักเรียน
  if (myLevel === 'council') {
    const navScopeSubtitle = dutyLabels ? `ฝ่าย${dutyLabels}` : 'สภานักเรียน · ทุกฝ่าย'
    if (
      selectedLevels.length > 1 ||
      (selectedLevels.length === 1 && selectedLevels[0] !== 'council')
    ) {
      const levelNames = selectedLevels.map((lv) => LEVEL_LABELS[lv]).join(', ')
      return {
        navScopeSubtitle,
        queueBadgeLabel: filterByDuty
          ? `ฝ่าย${dutyLabels} · ${levelNames}`
          : `ทั้งโรงเรียน · ${levelNames}`,
      }
    }
    return {
      navScopeSubtitle,
      queueBadgeLabel: filterByDuty ? `สภานักเรียน · ฝ่าย${dutyLabels}` : 'เฉพาะเรื่องที่ส่งถึงสภา',
    }
  }

  // 4) ประธานระดับ / ผู้ช่วยหัวหน้าระดับ
  if (myLevel === 'level') {
    const levelRole = roles.find(
      (r) => r.role === 'level_president' || r.role === 'level_vice_president',
    )
    const grade = levelRole?.level || deriveGradeFromRoom(levelRole?.room_name) || 'ระดับชั้นของฉัน'
    const baseNav = dutyLabels
      ? `${grade} · ฝ่าย${dutyLabels}`
      : `${grade} · เรื่องที่ส่งต่อมาจากห้อง`
    if (selectedLevels.includes('room') && selectedLevels.includes('level')) {
      return {
        navScopeSubtitle: baseNav,
        queueBadgeLabel: filterByDuty
          ? `${grade} · ฝ่าย${dutyLabels} (รวมในห้อง)`
          : `${grade} · ระดับชั้นและเรื่องในห้อง`,
      }
    }
    if (selectedLevels.length === 1 && selectedLevels[0] === 'room') {
      return {
        navScopeSubtitle: baseNav,
        queueBadgeLabel: `${grade} · เฉพาะเรื่องระดับห้อง`,
      }
    }
    return {
      navScopeSubtitle: baseNav,
      queueBadgeLabel: filterByDuty
        ? `${grade} · ฝ่าย${dutyLabels}`
        : `${grade} · เรื่องที่ส่งต่อมาจากห้อง`,
    }
  }

  // 5) หัวหน้าห้อง / รองหัวหน้าห้อง 4 ฝ่าย
  if (myLevel === 'room') {
    const roomRole = roles.find((r) => Boolean(r.room_name)) ?? roles[0]
    const room = roomRole?.room_name || 'ห้องของฉัน'
    const navScopeSubtitle = dutyLabels ? `${room} · ฝ่าย${dutyLabels}` : `${room} · เรื่องในห้อง`
    const queueBadgeLabel = filterByDuty ? `${room} · ฝ่าย${dutyLabels}` : `${room} · เรื่องในห้อง`
    return { navScopeSubtitle, queueBadgeLabel }
  }

  return {
    navScopeSubtitle: 'ไม่มีขอบเขตรับเรื่อง',
    queueBadgeLabel: 'ไม่มีขอบเขตรับเรื่อง',
  }
}

/**
 * แปลง query บน URL → `QueueFilterState` อย่างปลอดภัย (allowlist + fail-closed สำหรับ `levels`)
 */
export function parseQueueUrlState(
  query: Record<string, unknown>,
  ctx: {
    myLevel: IssueLevel | ''
    selectableLevels: readonly IssueLevel[]
    hasResponsibilities: boolean
  },
): QueueFilterState {
  const rawMetric = readOwnQueryString(query, 'metric')
  const dueOnly = rawMetric === 'due'

  const rawStatus = readOwnQueryString(query, 'status')
  let statusFilter = 'not_resolved'
  if (rawStatus) {
    const normalized = rawStatus === STATUS_URL_ALL ? '' : rawStatus
    if (VALID_STATUS_FILTERS.has(normalized)) {
      statusFilter = normalized
    }
  }

  const rawMain = readOwnQueryString(query, 'main_category')
  const rawCat = readOwnQueryString(query, 'category')
  const validCat: Category | '' = VALID_SUBCATEGORIES.has(rawCat) ? (rawCat as Category) : ''
  const inferredMain = validCat ? mainCategoryOfSubcategory(validCat) : ''
  const validMain: MainCategory | '' = VALID_MAIN_CATEGORIES.has(rawMain)
    ? (rawMain as MainCategory)
    : inferredMain

  // หมวดย่อยต้องอยู่ใต้หมวดหลักที่เลือก — ถ้าไม่ตรงให้ตัดทิ้งเหมือน legacy ReceivedIssues.vue
  const subcategory: Category | '' =
    validCat && (!validMain || mainCategoryOfSubcategory(validCat) === validMain) ? validCat : ''

  const rawLevels = readOwnQueryString(query, 'levels')
  let levelSelections: IssueLevel[] = ctx.myLevel ? [ctx.myLevel] : []
  let hasExplicitLevels = false
  if (rawLevels && ctx.selectableLevels.length > 0) {
    const filtered = rawLevels
      .split(',')
      .map((s) => s.trim())
      .filter((lv): lv is IssueLevel => ctx.selectableLevels.includes(lv as IssueLevel))
    const deduped = [...new Set(filtered)]
    if (deduped.length > 0) {
      levelSelections = deduped
      hasExplicitLevels = true
    }
  }

  const rawDuty = readOwnQueryString(query, 'duty')
  const cameFromExternalLink = Boolean(rawStatus) || hasExplicitLevels
  const hasExplicitCategory = Boolean(validMain) || Boolean(subcategory)
  const respFilterOn =
    ctx.hasResponsibilities && rawDuty !== 'all' && !hasExplicitCategory && !cameFromExternalLink

  const q = readOwnQueryString(query, 'q').slice(0, 100)
  const rawSort = readOwnQueryString(query, 'sort')
  const sort: IssueSort = rawSort === 'asc' ? 'asc' : 'desc'

  const rawPage = Number(readOwnQueryString(query, 'page'))
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1

  return {
    statusFilter,
    dueOnly,
    q,
    mainCategory: respFilterOn ? '' : validMain,
    subcategory: respFilterOn ? '' : subcategory,
    respFilterOn,
    levelSelections,
    sort,
    page,
  }
}

/**
 * สร้าง query object สะอาดสำหรับเขียนลง URL (ตัดค่าเริ่มต้นออก ไม่แตะคีย์พิเศษเช่น `ui` หรือ `fixture`)
 */
export function buildQueueUrlQuery(
  state: QueueFilterState,
  currentQuery: Record<string, unknown>,
  ctx: {
    myLevel: IssueLevel | ''
    hasResponsibilities: boolean
  },
): Record<string, string> {
  const out: Record<string, string> = {}

  // คงเฉพาะคีย์ระบบที่ได้รับอนุญาต (`ui`, `fixture`)
  const ui = readOwnQueryString(currentQuery, 'ui')
  if (ui === 'v2' || ui === 'legacy') out.ui = ui
  const fixture = readOwnQueryString(currentQuery, 'fixture')
  if (/^[a-z0-9_-]{1,24}$/.test(fixture)) out.fixture = fixture

  if (state.dueOnly) {
    out.metric = 'due'
  } else if (state.statusFilter !== 'not_resolved') {
    out.status = state.statusFilter === '' ? STATUS_URL_ALL : state.statusFilter
  }

  const trimmedQ = state.q.trim()
  if (trimmedQ) out.q = trimmedQ

  if (ctx.hasResponsibilities && !state.respFilterOn && !state.mainCategory && !state.subcategory) {
    out.duty = 'all'
  }

  if (!state.respFilterOn) {
    if (state.mainCategory) out.main_category = state.mainCategory
    if (state.subcategory) out.category = state.subcategory
  }

  if (ctx.myLevel && state.levelSelections.length > 0) {
    const isDefaultLevel =
      state.levelSelections.length === 1 && state.levelSelections[0] === ctx.myLevel
    if (!isDefaultLevel) {
      out.levels = state.levelSelections.join(',')
    }
  }

  if (state.sort === 'asc') out.sort = 'asc'
  if (state.page > 1) out.page = String(state.page)

  return out
}

/**
 * สร้างพารามิเตอร์สำหรับ `GET /api/issues?received=true` ตรงตามสัญญา API ของ Backend 100%
 */
export function buildReceivedListParams(
  state: QueueFilterState,
  ctx: {
    hasLevelChoice: boolean
    effectiveResponsibilities: readonly Category[]
    pageSize: number
    statusOverride?: string
    limitOverride?: number
    offsetOverride?: number
  },
): {
  received: true
  status?: string
  main_category?: string
  category?: string
  levels?: string
  q?: string
  sort: IssueSort
  limit: number
  offset: number
} {
  const effectiveStatusKey = ctx.statusOverride ?? state.statusFilter
  const statusParam =
    effectiveStatusKey === 'not_resolved' ? NOT_RESOLVED_STATUSES : effectiveStatusKey || undefined

  const useDuties = state.respFilterOn && ctx.effectiveResponsibilities.length > 0
  const mainCat = useDuties ? undefined : state.mainCategory || undefined
  const cat = useDuties ? ctx.effectiveResponsibilities.join(',') : state.subcategory || undefined

  const levelsParam = ctx.hasLevelChoice ? state.levelSelections.join(',') : undefined

  return {
    received: true,
    status: statusParam,
    main_category: mainCat,
    category: cat,
    levels: levelsParam,
    q: state.q.trim() || undefined,
    sort: state.sort,
    limit: ctx.limitOverride ?? ctx.pageSize,
    offset: ctx.offsetOverride ?? (state.page - 1) * ctx.pageSize,
  }
}

export function activeMetricForState(
  state: Pick<QueueFilterState, 'statusFilter' | 'dueOnly'>,
): QueueMetricKey {
  if (state.dueOnly) return 'due'
  if (state.statusFilter === 'not_resolved') return 'all'
  if (state.statusFilter === WAITING_STATUSES) return 'waiting'
  if (state.statusFilter === DOING_STATUSES) return 'doing'
  if (state.statusFilter === DONE_STATUSES) return 'done'
  return 'custom'
}

export function queueSectionHeading(
  state: Pick<QueueFilterState, 'statusFilter' | 'dueOnly'>,
): string {
  const metric = activeMetricForState(state)
  if (metric === 'all') return 'รายการทั้งหมด'
  if (metric === 'waiting') return 'ยังไม่มีผู้รับ'
  if (metric === 'doing') return 'กำลังดำเนินงาน'
  if (metric === 'due') return 'ครบกำหนดภายในหนึ่งวันหรือเกินกำหนด'
  if (metric === 'done') return 'เรื่องที่จบแล้ว'
  if (state.statusFilter === '') return 'รายการทุกสถานะ'
  return `รายการสถานะ · ${statusShort(state.statusFilter)}`
}

export function hasActiveQueueFilters(
  state: QueueFilterState,
  ctx: { myLevel: IssueLevel | ''; hasLevelChoice: boolean; hasResponsibilities: boolean },
): boolean {
  const levelsChanged =
    ctx.hasLevelChoice &&
    Boolean(ctx.myLevel) &&
    (state.levelSelections.length !== 1 || state.levelSelections[0] !== ctx.myLevel)
  const dutyOverridden = ctx.hasResponsibilities && !state.respFilterOn
  return (
    state.dueOnly ||
    state.statusFilter !== 'not_resolved' ||
    Boolean(state.q.trim()) ||
    Boolean(state.mainCategory) ||
    Boolean(state.subcategory) ||
    levelsChanged ||
    dutyOverridden
  )
}

export function receivedQueueScreenState(opts: {
  isLoading: boolean
  hasError: boolean
  count: number
  hasAnyFilter: boolean
  isUnsupportedDue: boolean
}): ReceivedQueueScreenState {
  if (opts.isUnsupportedDue) return 'unsupported-due'
  if (opts.hasError) return 'error'
  if (opts.isLoading) return 'loading'
  if (opts.count === 0) {
    return opts.hasAnyFilter ? 'empty-filtered' : 'empty'
  }
  return 'ready'
}

export function queueStatusLabel(status: string): string {
  return PROTOTYPE_QUEUE_STATUS_LABELS[status] ?? statusShort(status)
}

const DAY_MS = 86_400_000

export function queueRemainingDays(issue: Issue, nowMs = Date.now()): number | null {
  if (['resolved', 'cancelled', 'rejected'].includes(issue.status)) return null
  if (!issue.current_assignee_id || !issue.countdown) return null
  const deadlineMs = new Date(issue.countdown.deadline).getTime()
  if (!Number.isFinite(deadlineMs)) return null
  const diff = deadlineMs - nowMs
  if (diff < 0 || issue.countdown.is_overdue) {
    return -Math.max(1, Math.ceil(Math.abs(diff) / DAY_MS))
  }
  return Math.ceil(diff / DAY_MS)
}

export function queueDueLabel(issue: Issue, nowMs = Date.now()): string {
  if (['resolved', 'cancelled', 'rejected'].includes(issue.status)) return 'สิ้นสุดแล้ว'
  if (!issue.current_assignee_id) return 'ยังไม่รับ'
  const days = queueRemainingDays(issue, nowMs)
  if (days !== null) {
    if (days < 0) return `เกิน ${Math.abs(days)} วัน`
    return `เหลือ ${days} วัน`
  }
  return 'รับเรื่องแล้ว'
}

export function isQueueDueUrgent(issue: Issue, nowMs = Date.now()): boolean {
  const days = queueRemainingDays(issue, nowMs)
  return days !== null && days <= 1
}

export function queueRowSubtitle(issue: Issue, currentUserId: number | null): string {
  const sub = MAIN_CATEGORIES[issue.main_category]?.subcategories[issue.category] ?? issue.category
  const parts = [`#${issue.id}`, issue.room_name || LEVEL_LABELS[issue.current_level], sub]
  const destLabel = issue.requested_destination
    ? QUEUE_DESTINATION_SUFFIX[issue.requested_destination]
    : undefined
  if (destLabel) parts.push(destLabel)
  if (currentUserId !== null && issue.reporter_id === currentUserId) {
    parts.push('เรื่องที่คุณแจ้งเอง')
  }
  return parts.join(' · ')
}
