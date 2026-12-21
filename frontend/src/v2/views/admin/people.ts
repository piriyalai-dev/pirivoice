import { STUDENT_ROLE_CODES } from '@/constants/roles'
import type { UserRoleInfo } from '@/types/auth'
import type { Student } from '@/types/student'
import type { SpecialAccount } from '@/types/specialAccount'
import { RESPONSIBLE_ROLES } from '@/types/issue'

export function manageScope(
  admin: boolean,
  allowed: boolean,
  roles: Pick<UserRoleInfo, 'role' | 'level' | 'staff_level'>[],
) {
  const teacher = roles.find((r) => r.role === 'teacher' && r.staff_level)
  const level = roles.find(
    (r) => ['level_president', 'level_vice_president'].includes(r.role || '') && r.level,
  )
  const mode = admin ? 'school' : !allowed ? 'none' : teacher ? 'teacher' : level ? 'level' : 'none'
  const grade = mode === 'teacher' ? teacher?.staff_level : mode === 'level' ? level?.level : null
  return {
    mode,
    grade,
    codes: STUDENT_ROLE_CODES.filter(
      (code) => mode !== 'none' && (mode !== 'level' || !code.startsWith('council_')),
    ),
  }
}
export type Member = Student | SpecialAccount
export function formFor(row?: Member) {
  const s = row && 'student_id' in row ? row : null
  const a = row && 'username' in row ? row : null
  return {
    username: a?.username ?? s?.student_id ?? '',
    password: '',
    first_name: s?.first_name ?? '',
    last_name: s?.last_name ?? '',
    nickname: s?.nickname ?? '',
    prefix: s?.prefix ?? '',
    student_no: s?.student_no ?? '',
    room_code: s?.room_code ?? '',
    class_role: s?.class_role ?? 'student',
    responsibilities: [...(s?.responsibilities ?? [])],
    full_name: a?.full_name ?? '',
    title_position: a?.title_position ?? '',
    email: a?.email ?? '',
    phone_number: a?.phone_number ?? '',
    staff_level: a?.staff_level ?? '',
    special_role: a?.special_role ?? '',
    special_permissions: [...(a?.special_permissions ?? [])],
  }
}
export type Form = ReturnType<typeof formFor>
export function studentFields(f: Form) {
  return {
    first_name: f.first_name.trim(),
    last_name: f.last_name.trim(),
    nickname: f.nickname.trim(),
    prefix: f.prefix.trim(),
    class_role: f.class_role,
    responsibilities: RESPONSIBLE_ROLES.includes(f.class_role) ? f.responsibilities : [],
  }
}
export function staffFields(f: Form) {
  return {
    full_name: f.full_name.trim(),
    title_position: f.title_position.trim() || null,
    email: f.email.trim() || null,
    phone_number: f.phone_number.trim() || null,
    staff_level: f.staff_level.trim() || null,
    special_role: f.special_role,
    special_permissions: f.special_permissions,
  }
}
export function changes<T extends object>(before: T, after: T): Partial<T> {
  const result: Partial<T> = {}
  for (const k in after)
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) result[k] = after[k]
  return result
}
export function studentPatch(before: Form, f: Form) {
  const fields = (v: Form) => ({
    ...studentFields(v),
    student_id: v.username.trim(),
    student_no: Number(v.student_no) || undefined,
  })
  return changes(fields(before), fields(f))
}
export function message(e: unknown) {
  return typeof e === 'string'
    ? e
    : e instanceof Error
      ? e.message
      : 'ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง'
}
