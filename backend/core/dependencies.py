import hmac

from fastapi import Request, Security, HTTPException, status, Header, Depends
from fastapi.security import APIKeyHeader, HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
import asyncpg
from typing import Optional

from core.config import settings

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)
bearer_auth = HTTPBearer(auto_error=False)

async def get_db_pool(request: Request) -> asyncpg.Pool:
    return request.app.state.db_pool


def require_internal_service_key(
    x_internal_service_key: str = Header(default="", alias="X-Internal-Service-Key"),
) -> None:
    """ด่าน internal service key สำหรับ endpoint ภายใน (SSO / roster ของ Pixel)

    - secret ไม่ได้ตั้ง → 404 (ปิดฟีเจอร์)
    - key ผิด → 403 (timing-safe ด้วย hmac.compare_digest)
    """
    if not settings.SSO_INTERNAL_SECRET:
        raise HTTPException(status_code=404, detail="SSO ไม่ได้เปิดใช้งาน")
    # ⚠️ encode เป็น bytes ก่อนเทียบ — compare_digest(str) โยน TypeError ถ้า header มี non-ASCII
    if not hmac.compare_digest(
        x_internal_service_key.encode("utf-8", "surrogatepass"),
        settings.SSO_INTERNAL_SECRET.encode("utf-8"),
    ):
        raise HTTPException(status_code=403, detail="Invalid internal service key")


def verify_api_key(api_key: str = Security(api_key_header)):
    if not api_key or api_key != settings.API_KEY:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API Key")
    return api_key

# 🚀 แปลงทุก Request ให้เป็น user_id ผ่าน JWT Bearer token
async def get_current_user(
    request: Request,
    x_api_key: Optional[str] = Security(api_key_header),
    auth: Optional[HTTPAuthorizationCredentials] = Security(bearer_auth)
) -> dict:
    """
    Return: {"user_id": int}
    เส้นทาง Web: JWT Bearer token → decode `user_id` claim.
    (PIRIvoice v1 ยังไม่มี Discord bot — จึงไม่มี Discord path)
    """
    # กรณี System RPC: ผ่าน X-API-Key (สำหรับ script/automation ที่ไม่ใช่ user จริง)
    if x_api_key:
        if x_api_key == settings.API_KEY:
            return {"user_id": None, "is_system": True}
        raise HTTPException(status_code=401, detail="Invalid API Key")

    # กรณี Web (SPA): JWT Bearer
    if auth:
        try:
            token = auth.credentials
            payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
            user_id = payload.get("user_id")
            if user_id is None:
                raise HTTPException(status_code=401, detail="Invalid token: Missing user_id")
            request.state.ops_actor_id = int(user_id)
            return {"user_id": int(user_id), "is_system": False}
        except JWTError:
            raise HTTPException(status_code=401, detail="Invalid or expired token")

    raise HTTPException(status_code=401, detail="Not authenticated: Bearer Token required")
