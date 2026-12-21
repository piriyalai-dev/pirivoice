import {
  fmtDateShort,
  fmtDateTime,
  fmtTime,
  inputToDate,
  toLocalInput,
} from '@/datetime'
import {
  EVENT_CATEGORIES,
  isEventCategory,
  type Event,
  type EventCategory,
  type EventCreate,
  type EventListStatus,
  type EventScope,
  type EventUpdate,
} from '@/types/event'

export interface EventFormState {
  title: string
  category: EventCategory
  description: string
  location: string
  eventDate: string
  registrationDeadline: string
  capacity: string
}

export interface EventFormBaseline {
  title: string
  category: EventCategory
  description: string
  location: string
  eventDateIso: string
  registrationDeadlineIso: string | null
  capacity: number | null
}

const CATEGORY_ART_VARIANTS: Readonly<Record<EventCategory, number>> = {
  academic: 0,
  sports: 3,
  arts: 4,
  service: 2,
  club: 1,
  meeting: 0,
  other: 2,
}

export function categoryArtVariant(category: string): number {
  if (isEventCategory(category)) return CATEGORY_ART_VARIANTS[category]
  return 0
}

export function parseEventScope(raw: unknown): EventScope {
  if (raw === 'past' || raw === 'all' || raw === 'upcoming') return raw
  return 'upcoming'
}

export function parseEventCategoryParam(raw: unknown): EventCategory | undefined {
  if (typeof raw === 'string' && isEventCategory(raw)) return raw
  return undefined
}

export function parseEventAdminStatus(raw: unknown): EventListStatus {
  if (
    raw === 'live' ||
    raw === 'draft' ||
    raw === 'published' ||
    raw === 'cancelled' ||
    raw === 'deleted' ||
    raw === 'all'
  ) {
    return raw
  }
  return 'published'
}

export function formatEventDateParts(iso: string): { day: string; monthLabel: string; time: string } {
  const short = fmtDateShort(iso)
  const parts = short.split(/\s+/)
  const day = parts[0] || '—'
  const monthLabel = parts[1] || ''
  return {
    day,
    monthLabel,
    time: fmtTime(iso),
  }
}

export function formatEventDateTime(iso: string | null | undefined): string {
  return fmtDateTime(iso)
}

export function createEmptyEventForm(): EventFormState {
  return {
    title: '',
    category: 'academic',
    description: '',
    location: '',
    eventDate: '',
    registrationDeadline: '',
    capacity: '',
  }
}

export function eventToFormState(ev: Event): EventFormState {
  return {
    title: ev.title ?? '',
    category: isEventCategory(ev.category) ? ev.category : 'other',
    description: ev.description ?? '',
    location: ev.location ?? '',
    eventDate: toLocalInput(ev.event_date),
    registrationDeadline: toLocalInput(ev.registration_deadline),
    capacity: ev.capacity !== null && ev.capacity !== undefined ? String(ev.capacity) : '',
  }
}

export function eventToBaseline(ev: Event): EventFormBaseline {
  return {
    title: (ev.title ?? '').trim(),
    category: isEventCategory(ev.category) ? ev.category : 'other',
    description: (ev.description ?? '').trim(),
    location: (ev.location ?? '').trim(),
    eventDateIso: toIsoOrEmpty(toLocalInput(ev.event_date)),
    registrationDeadlineIso: ev.registration_deadline
      ? toIsoOrNull(toLocalInput(ev.registration_deadline))
      : null,
    capacity: ev.capacity ?? null,
  }
}

function toIsoOrEmpty(localInput: string): string {
  const d = inputToDate(localInput)
  return d ? d.toISOString() : ''
}

function toIsoOrNull(localInput: string): string | null {
  if (!localInput.trim()) return null
  const d = inputToDate(localInput)
  return d ? d.toISOString() : null
}

function parseCapacity(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isInteger(n) || n <= 0) return NaN
  return n
}

export function validateEventForm(state: EventFormState): Record<string, string> {
  const errors: Record<string, string> = {}
  const title = state.title.trim()
  if (title.length < 2) {
    errors.title = 'กรุณากรอกชื่อกิจกรรมอย่างน้อย 2 ตัวอักษร'
  } else if (title.length > 200) {
    errors.title = 'ชื่อกิจกรรมต้องไม่เกิน 200 ตัวอักษร'
  }

  if (!EVENT_CATEGORIES.includes(state.category)) {
    errors.category = 'กรุณาเลือกหมวดกิจกรรม'
  }

  const eventDate = inputToDate(state.eventDate)
  if (!eventDate) {
    errors.eventDate = 'กรุณาระบุวันและเวลาจัดกิจกรรม'
  }

  if (state.registrationDeadline.trim()) {
    const deadline = inputToDate(state.registrationDeadline)
    if (!deadline) {
      errors.registrationDeadline = 'รูปแบบวันปิดรับสมัครไม่ถูกต้อง'
    } else if (eventDate && deadline.getTime() > eventDate.getTime()) {
      errors.registrationDeadline = 'วันปิดรับสมัครต้องไม่เกินวันจัดกิจกรรม'
    }
  }

  if (state.capacity.trim()) {
    const cap = parseCapacity(state.capacity)
    if (Number.isNaN(cap)) {
      errors.capacity = 'จำนวนที่รับต้องเป็นจำนวนเต็มมากกว่า 0'
    }
  }

  return errors
}

export function buildEventCreatePayload(state: EventFormState): EventCreate {
  const eventDate = inputToDate(state.eventDate)
  const deadline = state.registrationDeadline.trim()
    ? inputToDate(state.registrationDeadline)
    : null
  const cap = parseCapacity(state.capacity)
  return {
    title: state.title.trim(),
    category: state.category,
    description: state.description.trim() || null,
    location: state.location.trim() || null,
    event_date: eventDate ? eventDate.toISOString() : '',
    registration_deadline: deadline ? deadline.toISOString() : null,
    capacity: cap !== null && !Number.isNaN(cap) ? cap : null,
  }
}

export function buildEventUpdatePatch(
  state: EventFormState,
  baseline: EventFormBaseline,
): EventUpdate {
  const patch: EventUpdate = {}
  const title = state.title.trim()
  if (title !== baseline.title) patch.title = title

  if (state.category !== baseline.category) patch.category = state.category

  const description = state.description.trim()
  if (description !== baseline.description) {
    patch.description = description || null
  }

  const location = state.location.trim()
  if (location !== baseline.location) {
    patch.location = location || null
  }

  const eventDateIso = toIsoOrEmpty(state.eventDate)
  if (eventDateIso && eventDateIso !== baseline.eventDateIso) {
    patch.event_date = eventDateIso
  }

  const deadlineIso = toIsoOrNull(state.registrationDeadline)
  if (deadlineIso !== baseline.registrationDeadlineIso) {
    patch.registration_deadline = deadlineIso
  }

  const cap = parseCapacity(state.capacity)
  const normalizedCap = cap !== null && !Number.isNaN(cap) ? cap : null
  if (normalizedCap !== baseline.capacity) {
    patch.capacity = normalizedCap
  }

  return patch
}

export function isEventFormDirty(
  state: EventFormState,
  baseline: EventFormBaseline | null,
  hasCoverChanges = false,
): boolean {
  if (hasCoverChanges) return true
  if (!baseline) {
    return Boolean(
      state.title.trim() ||
        state.description.trim() ||
        state.location.trim() ||
        state.eventDate.trim() ||
        state.registrationDeadline.trim() ||
        state.capacity.trim() ||
        state.category !== 'academic',
    )
  }
  return Object.keys(buildEventUpdatePatch(state, baseline)).length > 0
}

export function eventDraftStorageKey(userId: number | string | undefined, eventId?: number): string {
  const uid = userId ?? 'anon'
  return eventId !== undefined
    ? `piri_v2_event_edit_draft_${uid}_${eventId}`
    : `piri_v2_event_new_draft_${uid}`
}

export function extractEventError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const record = err as { response?: { data?: { detail?: unknown } }; message?: unknown }
    const detail = record.response?.data?.detail
    if (typeof detail === 'string' && detail.trim()) return detail
    if (typeof record.message === 'string' && record.message.trim()) return record.message
  }
  return fallback
}
