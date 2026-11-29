from typing import Optional, List
from pydantic import BaseModel, Field


class SsoTicketResponse(BaseModel):
    """ผลลัพธ์ของ POST /api/sso/ticket — client เอา ticket ไปส่งต่อที่ Pixel"""
    ticket: str
    redirect_origin: str


class SsoExchangeRequest(BaseModel):
    """Body ของ POST /api/internal/sso/exchange — backend Pixel ส่ง ticket กลับมาแลก"""
    ticket: str = Field(..., min_length=1, description="SSO ticket แบบใช้ครั้งเดียว")


class SsoIdentity(BaseModel):
    """identity ที่คืนให้ Pixel ใช้ upsert ผู้ใช้ (สัญญาระหว่างสองระบบ — แก้ต้องแก้คู่กัน)"""
    pirivoice_user_id: int
    username: str
    student_id: Optional[str] = None
    full_name: Optional[str] = None
    nickname: Optional[str] = None
    classroom: Optional[str] = None
    account_type: str = "student"          # 'student' | 'special'
    class_role: str = "student"
    title_position: Optional[str] = None
    is_admin: bool = False
    is_super_admin: bool = False


class InternalUserSearchItem(BaseModel):
    """ผลการค้นผู้ใช้ขั้นต่ำ (Anti-Dump — ไม่คืน password_hash/email/phone/permissions)"""
    pirivoice_user_id: int
    username: str
    student_id: Optional[str] = None
    full_name: Optional[str] = None
    nickname: Optional[str] = None
    classroom: Optional[str] = None
    account_type: str = "student"
    class_role: Optional[str] = None
    title_position: Optional[str] = None


class InternalUserSearchOut(BaseModel):
    items: List[InternalUserSearchItem]
