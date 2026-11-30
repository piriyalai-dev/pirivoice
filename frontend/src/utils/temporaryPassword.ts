import Swal from 'sweetalert2'
import { BRAND } from '@/constants/brand'

/**
 * 🔑 แสดงรหัสผ่านชั่วคราวครั้งเดียว + ปุ่มคัดลอก
 *
 * ใช้ร่วมกันระหว่าง:
 * - หน้ากู้คืนบุคลากร (`SpecialAccounts.vue` — สร้าง/รีเซ็ตบัญชีพิเศษ)
 * - หน้าสมาชิก (`StudentList.vue` — แอดมินรีเซ็ตรหัสให้นักเรียน)
 *
 * ⚠️ รหัสผ่านไม่ถูกเก็บฝั่ง client/DB แบบ plain — ถ้าผู้ใช้ปิดกล่องนี้ไปแล้ว
 *    ต้องทำรายการรีเซ็ตใหม่เท่านั้น
 */
export async function showTemporaryPassword(
  pwd: string | null,
  title = 'รีเซ็ตรหัสผ่านแล้ว',
): Promise<void> {
  if (!pwd) {
    await Swal.fire({
      icon: 'success',
      title,
      text: 'ระบุรหัสผ่านเองแล้ว',
      timer: 1500,
      showConfirmButton: false,
    })
    return
  }
  await Swal.fire({
    icon: 'success',
    title,
    html:
      '<p class="mb-2 text-ink-2">รหัสผ่านชั่วคราว (แสดงครั้งเดียว)</p>' +
      `<code style="font-size:1.25rem;letter-spacing:.05em;background:#F7F7F8;padding:.25rem .75rem;border-radius:.5rem">${pwd}</code>` +
      '<p class="mt-3 text-xs text-ink-3">ผู้ใช้ต้องตั้งรหัสผ่านของตัวเองเมื่อเข้าสู่ระบบครั้งถัดไป</p>',
    confirmButtonText: 'คัดลอก',
    confirmButtonColor: BRAND,
    showCancelButton: true,
    cancelButtonText: 'ปิด',
    preConfirm: async () => {
      try {
        await navigator.clipboard.writeText(pwd)
      } catch {
        /* บางบริบทไม่มี clipboard API — ผู้ใช้คัดลอกเองได้ */
      }
    },
  })
}
