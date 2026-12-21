import type { AcademicTerm } from '@/types/academicTerm'
import type { AcademicYear } from '@/types/academicYear'
import type { Reconciliation } from '@/types/rollover'
import type { AuditLogItem, AuditLogOptions, AuditLogPage } from '@/types/audit'

const now = '2026-12-21T08:50:00+07:00'

export const academicYears: AcademicYear[] = [
  {
    id: 69,
    year_be: 2569,
    name: 'ปีการศึกษา 2569',
    start_date: '2026-05-16',
    end_date: '2027-03-31',
    is_current: true,
    member_count: 120,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  },
  {
    id: 70,
    year_be: 2570,
    name: 'ปีการศึกษา 2570',
    start_date: '2027-05-16',
    end_date: '2028-03-31',
    is_current: false,
    member_count: 0,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  },
]

export const academicTerms: AcademicTerm[] = [
  {
    id: 1,
    name: 'ภาคเรียนที่ 2/2569',
    start_date: '2026-10-16',
    end_date: '2027-03-31',
    is_current: true,
    academic_year_id: 69,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  },
]

export const reconciliation: Reconciliation = {
  from_year_id: 69,
  to_year_id: 70,
  missing_count: 3,
  added_count: 2,
  missing: [
    {
      user_id: 101,
      student_id: '64001',
      first_name: 'กานต์',
      last_name: 'ใจดี',
      class_role: 'student',
      room_code: 'ม.4/1',
    },
    {
      user_id: 102,
      student_id: '64002',
      first_name: 'เมย์',
      last_name: 'แสงทอง',
      class_role: 'student',
      room_code: 'ม.4/1',
    },
    {
      user_id: null,
      student_id: '64003',
      first_name: null,
      last_name: null,
      class_role: null,
      room_code: 'ม.4/2',
    },
  ],
  added: [
    {
      user_id: 201,
      student_id: '65001',
      first_name: 'พีท',
      last_name: 'ตั้งใจ',
      class_role: 'student',
      room_code: 'ม.1/1',
    },
    {
      user_id: 202,
      student_id: '65002',
      first_name: 'ฟ้า',
      last_name: 'สดใส',
      class_role: 'student',
      room_code: 'ม.1/1',
    },
  ],
}

const auditRows: AuditLogItem[] = [
  {
    id: 'audit-1',
    trace_id: 'trace-1',
    user_id: 1,
    room_id: -1,
    room_name: null,
    actor_identifier: 'president',
    actor_name: 'ประธานสภา',
    client_source: 'web',
    service_name: 'year',
    action: 'create_term',
    entity_type: 'academic_term',
    entity_id: '1',
    status: 'success',
    error_detail: null,
    old_values: {},
    new_values: { name: 'ภาคเรียนที่ 2/2569' },
    endpoint_or_command: 'POST /api/settings/terms',
    ip_address: null,
    user_agent: null,
    execution_time_ms: 42,
    created_at: now,
  },
  {
    id: 'audit-2',
    trace_id: 'trace-2',
    user_id: 2,
    room_id: -1,
    room_name: null,
    actor_identifier: 'council',
    actor_name: 'ประธานสภา',
    client_source: 'web',
    service_name: 'event',
    action: 'publish_event',
    entity_type: 'event',
    entity_id: '12',
    status: 'success',
    error_detail: null,
    old_values: { status: 'draft' },
    new_values: { status: 'published' },
    endpoint_or_command: 'POST /api/events/12/publish',
    ip_address: null,
    user_agent: null,
    execution_time_ms: 88,
    created_at: '2026-12-21T08:50:00+07:00',
  },
]

export const auditOptions: AuditLogOptions = {
  service_names: ['event', 'year'],
  actions: ['create_term', 'publish_event'],
  statuses: ['success'],
  entity_types: ['academic_term', 'event'],
}

export const auditPage: AuditLogPage = { items: auditRows, next_cursor: null, has_more: false }
