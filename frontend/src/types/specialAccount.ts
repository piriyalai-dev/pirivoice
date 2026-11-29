// 👥 บัญชีพิเศษ (ครู/ผู้ดูแล/บุคลากร) — ข้อมูล + payload ของหน้า "บุคลากรและผู้ดูแล"

export type SpecialAccountStatus = 'active' | 'suspended'

export interface SpecialAccount {
  id: number
  username: string
  full_name: string | null
  title_position: string | null
  email: string | null
  phone_number: string | null
  special_role: string
  special_permissions: string[]
  special_status: SpecialAccountStatus
  staff_level: string | null
  must_change_password: boolean
  created_at: string | null
}

export interface SpecialAccountListResponse {
  items: SpecialAccount[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface SpecialAccountRole {
  role: string
  label: string
  is_admin: boolean
}

export interface SpecialAccountPermission {
  permission: string
  label: string
}

export interface SpecialAccountMeta {
  roles: SpecialAccountRole[]
  permissions: SpecialAccountPermission[]
}

export interface SpecialAccountCreatePayload {
  username: string
  full_name: string
  title_position?: string | null
  email?: string | null
  phone_number?: string | null
  special_role: string
  special_permissions?: string[]
  staff_level?: string | null
  /** ว่าง = ให้ backend สุ่มรหัสชั่วคราวคืนมา */
  password?: string | null
}

export interface SpecialAccountUpdatePayload {
  full_name?: string | null
  title_position?: string | null
  email?: string | null
  phone_number?: string | null
  special_role?: string
  special_permissions?: string[]
  special_status?: SpecialAccountStatus
  staff_level?: string | null
}

export interface TemporaryPassword {
  user_id: number
  temporary_password: string | null
}

/** ป้ายสถานะ — ใช้ทั้ง filter chip และ StatusBadge */
export const SPECIAL_STATUS_LABELS: Record<SpecialAccountStatus, string> = {
  active: 'ใช้งาน',
  suspended: 'ระงับ',
}
