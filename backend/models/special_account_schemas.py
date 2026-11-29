from typing import Optional, List
from pydantic import BaseModel, Field


# ===================== Request =====================
class SpecialAccountCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=100, description="ชื่อผู้ใช้")
    full_name: str = Field(..., min_length=1, description="ชื่อ-นามสกุล")
    title_position: Optional[str] = Field(None, description="ตำแหน่ง เช่น 'ครูที่ปรึกษาสภา'")
    email: Optional[str] = None
    phone_number: Optional[str] = None
    special_role: str = Field(..., description="บทบาท (ต้องมีใน roles.json และไม่ใช่ 'student')")
    special_permissions: List[str] = Field(default_factory=list, description="สิทธิ์เสริมรายบุคคล")
    staff_level: Optional[str] = Field(None, description="ระดับชั้นที่รับผิดชอบ (ครูทั่วไป)")
    password: Optional[str] = Field(None, description="รหัสผ่าน (ว่าง = สุ่มชั่วคราว)")


class SpecialAccountUpdate(BaseModel):
    full_name: Optional[str] = None
    title_position: Optional[str] = None
    email: Optional[str] = None
    phone_number: Optional[str] = None
    special_role: Optional[str] = None
    special_permissions: Optional[List[str]] = None
    special_status: Optional[str] = Field(None, description="'active' | 'suspended'")
    staff_level: Optional[str] = None


# ===================== Response =====================
class SpecialAccountOut(BaseModel):
    id: int
    username: str
    full_name: Optional[str] = None
    title_position: Optional[str] = None
    email: Optional[str] = None
    phone_number: Optional[str] = None
    special_role: str
    special_permissions: List[str] = []
    special_status: str = "active"
    staff_level: Optional[str] = None
    must_change_password: bool = False
    created_at: Optional[str] = None


class SpecialAccountListOut(BaseModel):
    items: List[SpecialAccountOut]
    total: int
    page: int
    page_size: int
    pages: int


class TemporaryPasswordOut(BaseModel):
    """รหัสผ่านชั่วคราว — คืนครั้งเดียวตอนสร้าง/reset เท่านั้น"""
    user_id: int
    temporary_password: Optional[str] = None


class SpecialAccountRoleInfo(BaseModel):
    role: str
    label: str
    is_admin: bool


class SpecialAccountPermissionInfo(BaseModel):
    permission: str
    label: str


class SpecialAccountMeta(BaseModel):
    roles: List[SpecialAccountRoleInfo]
    permissions: List[SpecialAccountPermissionInfo]
