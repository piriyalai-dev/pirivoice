"""Allowlisted events for the ops console. Raw audit rows never enter this contract."""
from datetime import datetime, timezone
from enum import Enum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Code(str, Enum):
    ISSUE_CREATED = "pirivoice.issue.created"
    VOTE_SAVED = "pirivoice.vote.saved"
    REGISTERED = "pirivoice.event.registered"
    CHECKED_IN = "pirivoice.event.attendance.saved"
    PAGE_RENDERED = "pirivoice.page.viewed"
    PUSH_ACCEPTED = "pirivoice.push.accepted"
    IMPORT_STARTED = "pirivoice.import.started"
    IMPORT_FINISHED = "pirivoice.import.finished"
    PIXEL_PREPARED = "pixel.card.prepared"
    PIXEL_RESERVE = "pixel.reserve.assigned"
    PIXEL_PDF_SAVED = "pixel.pdf.saved"
    PIXEL_PDF_RETRY = "pixel.pdf.retry"
    PIXEL_PDF_FAILED = "pixel.pdf.failed"
    BACKUP_OK = "platform.backup.succeeded"
    BACKUP_FAILED = "platform.backup.failed"
    DOCKER_OOM = "platform.docker.oom"

    PIXEL_SERVED = "pixel.card.served"
    PIXEL_RENDERED = "pixel.card.rendered"
    PIXEL_ATTENDANCE = "pixel.attendance.saved"
    PIRI_ACTIVITY_PAGE = "pirivoice.activity.page"
    PIRI_ACTIVITY_API = "pirivoice.activity.api"
    PIXEL_ACTIVITY_PAGE = "pixel.activity.page"
    PIXEL_ACTIVITY_API = "pixel.activity.api"


# Code determines the app, source and disclosure class.
CATALOG = {
    Code.ISSUE_CREATED: ("pirivoice", "audit", "activity", "รับเรื่องแจ้งปัญหาแล้ว"),
    Code.VOTE_SAVED: ("pirivoice", "audit", "activity", "บันทึกการโหวตแล้ว"),
    Code.REGISTERED: ("pirivoice", "audit", "activity", "บันทึกการลงทะเบียนกิจกรรมแล้ว"),
    Code.CHECKED_IN: ("pirivoice", "audit", "activity", "บันทึกการเช็กชื่อกิจกรรมแล้ว"),
    Code.PAGE_RENDERED: ("pirivoice", "frontend", "activity", "เบราว์เซอร์รายงานว่าแสดงหน้าประกาศแล้ว"),
    Code.PUSH_ACCEPTED: ("pirivoice", "push", "technical", "ผู้ให้บริการรับคำขอแจ้งเตือนแล้ว"),
    Code.IMPORT_STARTED: ("pirivoice", "worker", "technical", "เริ่มงานนำเข้านักเรียน"),
    Code.IMPORT_FINISHED: ("pirivoice", "worker", "technical", "งานนำเข้านักเรียนสิ้นสุด"),
    Code.PIXEL_PREPARED: ("pixel", "api", "activity", "ระบบเตรียมข้อมูลใบโค้ดแล้ว"),
    Code.PIXEL_RESERVE: ("pixel", "audit", "activity", "บันทึกการสลับตัวสำรองแล้ว"),
    Code.PIXEL_PDF_SAVED: ("pixel", "worker", "technical", "บันทึกไฟล์ PDF แล้ว"),
    Code.PIXEL_PDF_RETRY: ("pixel", "worker", "technical", "บันทึกคำขอให้ลองสร้าง PDF ใหม่แล้ว"),
    Code.PIXEL_PDF_FAILED: ("pixel", "worker", "technical", "งานสร้าง PDF ล้มเหลว"),
    Code.BACKUP_OK: ("platform", "backup", "technical", "ระบบสำรองข้อมูลรายงานว่าสำเร็จ"),
    Code.BACKUP_FAILED: ("platform", "backup", "technical", "ระบบสำรองข้อมูลรายงานปัญหา"),
    Code.DOCKER_OOM: ("platform", "docker", "technical", "ตรวจพบคอนเทนเนอร์หยุดเพราะหน่วยความจำ"),
    Code.PIXEL_SERVED: ("pixel", "api", "activity", "ระบบส่งใบโค้ดแล้ว"),
    Code.PIXEL_RENDERED: ("pixel", "frontend", "activity", "เบราว์เซอร์รายงานว่าแสดงใบโค้ดแล้ว"),
    Code.PIXEL_ATTENDANCE: ("pixel", "audit", "activity", "บันทึกการเข้าซ้อมแล้ว"),
    Code.PIRI_ACTIVITY_PAGE: ("pirivoice", "frontend", "activity", "เปิดหน้าเว็บ"),
    Code.PIRI_ACTIVITY_API: ("pirivoice", "api", "activity", "ใช้ฟังก์ชันของระบบ"),
    Code.PIXEL_ACTIVITY_PAGE: ("pixel", "frontend", "activity", "เปิดหน้าเว็บ"),
    Code.PIXEL_ACTIVITY_API: ("pixel", "api", "activity", "ใช้ฟังก์ชันของระบบ"),
}


NAMED_ACTIVITY = {
    Code.PIRI_ACTIVITY_PAGE, Code.PIRI_ACTIVITY_API, Code.PIXEL_ACTIVITY_PAGE, Code.PIXEL_ACTIVITY_API,
}


class LiveEvent(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    version: Literal[1] = 1
    event_id: UUID
    occurred_at: datetime
    ingested_at: datetime
    code: Code
    environment: Literal["production", "staging", "development"]
    instance: UUID | None = None
    level: Literal["info", "warn", "error"] = "info"
    outcome: Literal["success", "error", "partial", "reported", "started"] = "success"
    actor_role: Literal["staff", "student", "worker", "system"] | None = None
    request_id: UUID | None = None
    job_id: str | None = Field(default=None, pattern=r"^(import|push|export):[1-9][0-9]{0,18}$")
    activity_text: str | None = Field(default=None, min_length=1, max_length=512)
    duration_ms: int | None = Field(default=None, ge=0, le=3600000, strict=True)

    @field_validator("occurred_at", "ingested_at")
    @classmethod
    def utc(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("timezone is required")
        return value.astimezone(timezone.utc)

    @model_validator(mode="after")
    def check_event(self):
        if (self.activity_text is not None) != (self.code in NAMED_ACTIVITY):
            raise ValueError("activity text is restricted to activity projections")
        if self.activity_text and any(not char.isprintable() for char in self.activity_text):
            raise ValueError("activity must be on one line")
        app, source, kind, _ = CATALOG[self.code]
        prefix = {("pirivoice", "worker"): "import:", ("pirivoice", "push"): "push:",
                  ("pixel", "worker"): "export:"}.get((app, source))
        if self.job_id and (prefix is None or not self.job_id.startswith(prefix)):
            raise ValueError("job correlation is restricted to its source")
        if source == "frontend" and self.outcome != "reported":
            raise ValueError("render is a browser report")
        if self.outcome in ("partial", "error") and self.level == "info":
            raise ValueError("problem events require a problem level")
        return self

    def visible_to(self, app: str, environment: str, kinds: frozenset[str]) -> bool:
        event_app, _, kind, _ = CATALOG[self.code]
        return (event_app, self.environment) == (app, environment) and kind in kinds

    def public_data(self) -> dict:
        app, source, kind, message = CATALOG[self.code]
        return self.model_dump(mode="json", exclude={"activity_text"}) | {
            "app": app, "source": source, "kind": kind, "message": self.activity_text or message,
        }
