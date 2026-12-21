import type { Student } from '@/types/student'
import { STUDENT_ROLE_CODES } from '@/constants/roles'
export const peopleNote = 'แก้ข้อมูลรายชื่อจำลองได้ บัญชีในปุ่มสลับบทบาทเป็นชุดทดสอบแยกต่างหาก'
export function peopleReference(): Student[] {
  return ['ต้นกล้า', 'มิ้นท์', 'นนท์', 'พลอย', 'แพรว', 'ภูมิ'].map((first_name, i) => ({
    id: i + 11,
    first_name,
    student_id: String(i + 1000),
    room_id: 1,
    room_name: ['ม.4/1', 'ม.4/1', 'ม.4/1', 'ม.4/3', 'ม.5/2', 'ม.6/1'][i],
    class_role: STUDENT_ROLE_CODES[[0, 1, 5, 6, 8, 9][i]!]!,
    student_no: i + 1,
    staff_level: null,
    is_admin: false,
    permissions: [],
    responsibilities: [],
    status: 'active',
  }))
}
