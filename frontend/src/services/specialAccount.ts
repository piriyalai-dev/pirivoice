import api from './api'
import type {
  SpecialAccountListResponse,
  SpecialAccountMeta,
  SpecialAccountCreatePayload,
  SpecialAccountUpdatePayload,
  TemporaryPassword,
} from '@/types/specialAccount'

// 👥 บัญชีพิเศษ API — api interceptor unwrap response.data แล้ว (ดู services/api.ts)
// ⚠️ ทุก endpoint ต้องเป็น admin (is_admin) — backend gate ที่ /api/special-accounts/*

export async function listSpecialAccounts(params: {
  q?: string
  role?: string
  status?: string
  page?: number
  page_size?: number
} = {}): Promise<SpecialAccountListResponse> {
  return (await api.get('/api/special-accounts', {
    noCache: true,
    params: {
      q: params.q || undefined,
      role: params.role || undefined,
      status: params.status || undefined,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  })) as SpecialAccountListResponse
}

// บทบาทที่ใช้เป็นบัญชีพิเศษได้ + สิทธิ์ทั้งหมดพร้อมคำอธิบายไทย (render checkbox ตรงกับ backend)
export async function getSpecialAccountMeta(): Promise<SpecialAccountMeta> {
  return (await api.get('/api/special-accounts/meta', { noCache: true })) as SpecialAccountMeta
}

// สร้าง — ตอบ `temporary_password` ครั้งเดียว (ว่าง = สุ่มรหัสชั่วคราว 12 ตัว)
export async function createSpecialAccount(
  payload: SpecialAccountCreatePayload,
): Promise<TemporaryPassword> {
  return (await api.post('/api/special-accounts', payload)) as TemporaryPassword
}

export async function updateSpecialAccount(
  id: number,
  payload: SpecialAccountUpdatePayload,
): Promise<void> {
  await api.patch(`/api/special-accounts/${id}`, payload)
}

export async function resetSpecialAccountPassword(id: number): Promise<TemporaryPassword> {
  return (await api.post(`/api/special-accounts/${id}/reset-password`)) as TemporaryPassword
}

export async function deleteSpecialAccount(id: number): Promise<void> {
  await api.delete(`/api/special-accounts/${id}`)
}
