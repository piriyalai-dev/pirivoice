"""สัญญา internal roster สำหรับ Pixel (list ระดับชั้น/ห้อง/นักเรียน)

⚠️ endpoint ใต้ /api/internal/* ใช้ shared-secret gate (X-Internal-Service-Key)
   ไม่ใช่ JWT — เรียกได้เฉพาะ backend ของ Pixel เท่านั้น
"""
from typing import List, Optional

from pydantic import BaseModel


class InternalRosterStudent(BaseModel):
    """นักเรียนหนึ่งคนในห้อง (ปีปัจจุบัน, status active)

    - pirivoice_user_id = students.user_id (อาจมีแม้ user ถูก soft-delete)
    - has_account = user ยัง active อยู่หรือไม่ (False = แสดง read-only ฝั่ง Pixel)
    """
    pirivoice_user_id: Optional[int] = None
    has_account: bool = False
    student_id: Optional[str] = None
    student_no: Optional[int] = None
    prefix: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    full_name: Optional[str] = None
    nickname: Optional[str] = None
    room_code: Optional[str] = None
    level: Optional[str] = None
    class_role: Optional[str] = None


class InternalRosterRoom(BaseModel):
    room_code: str
    room_name: Optional[str] = None
    level: Optional[str] = None
    room_number: Optional[int] = None
    students: List[InternalRosterStudent]


class InternalLevelsOut(BaseModel):
    levels: List[str]


class InternalGradeOut(BaseModel):
    level: str
    rooms: List[InternalRosterRoom]
