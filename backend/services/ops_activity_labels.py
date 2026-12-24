"""คำแปลภาษาไทยของ route และ audit action สำหรับ live activity log"""
import re
from typing import Any

from core.activity import sanitize_activity

try:
    from core.categories import get_main_category_label, get_subcategory_label
except Exception:  # pragma: no cover - config อาจไม่มีในบางบริบท
    get_main_category_label = None  # type: ignore[assignment]
    get_subcategory_label = None  # type: ignore[assignment]


LOGIN = "POST /api/auth/login"
PAGES = {
    "landing": "หน้าแรกสาธารณะ", "home": "หน้าแรก", "dashboard": "แดชบอร์ด",
    "login": "หน้าเข้าสู่ระบบ", "more": "เมนูเพิ่มเติม", "profile": "โปรไฟล์",
    "profile-edit": "หน้าแก้ไขโปรไฟล์", "profile-password": "หน้าเปลี่ยนรหัสผ่าน",
    "my-activity": "กิจกรรมของฉัน", "settings": "หน้าตั้งค่า", "notifications": "การแจ้งเตือน",
    "my-issues": "เรื่องของฉัน", "received-issues": "เรื่องที่รับผิดชอบ",
    "new-issue": "หน้าส่งเรื่อง", "issue-detail": "รายละเอียดเรื่อง", "issue-edit": "หน้าแก้ไขเรื่อง",
    "board-detail": "รายละเอียดกระทู้", "public-board-detail": "กระทู้สาธารณะ",
    "boards": "กระดานสนทนา", "board-new": "หน้าสร้างกระทู้", "board-reports": "รายงานกระทู้",
    "announcements": "ประกาศ", "events": "กิจกรรม", "event-detail": "รายละเอียดกิจกรรม",
    "event-management": "หน้าจัดการกิจกรรม", "event-create": "หน้าสร้างกิจกรรม",
    "event-edit": "หน้าแก้ไขกิจกรรม", "event-check-in": "หน้าเช็กชื่อกิจกรรม",
    "event-registrations": "รายชื่อลงทะเบียน", "students": "รายชื่อนักเรียน", "users": "รายชื่อผู้ใช้",
    "import-students": "หน้านำเข้านักเรียน", "server-status": "สถานะเซิร์ฟเวอร์",
    "audit-logs": "ประวัติการใช้งาน", "sso-pixel": "Pixel Stand",
    "playbooks": "คู่มือ", "playbook-reader": "หน้าอ่านคู่มือ",
    "orphaned-assignments": "เรื่องที่ยังไม่มีผู้รับผิดชอบ", "promote-students": "หน้าเลื่อนชั้นนักเรียน",
    "student-moves": "ประวัติย้ายห้อง", "academic-terms": "หน้าภาคเรียน", "academic-years": "หน้าปีการศึกษา",
    "academic-year-new": "หน้าสร้างปีการศึกษา", "year-reconciliation": "หน้าตรวจข้อมูลปีการศึกษา",
    "academic-year-edit": "หน้าแก้ไขปีการศึกษา", "special-accounts": "หน้าบัญชีพิเศษ",
    "sso-logout": "หน้ายืนยันออกจากระบบ", "not-found": "หน้าที่ระบบหาไม่พบ",
}

ROUTES: dict[str, str] = {
    "DELETE /api/announcements/{announcement_id}": "ลบประกาศ #{announcement_id}",
    "DELETE /api/bookmarks/{bookmark_id}": "ลบบุ๊กมาร์ก #{bookmark_id}",
    "DELETE /api/events/{event_id}": "ลบกิจกรรม #{event_id}",
    "DELETE /api/events/{event_id}/register": "ยกเลิกการลงทะเบียนกิจกรรม #{event_id}",
    "DELETE /api/issues/{issue_id}/comments/{comment_id}": "ลบคอมเมนต์ในเรื่อง #{issue_id}",
    "DELETE /api/issues/{issue_id}/images/{image_id}": "ลบรูปออกจากเรื่อง #{issue_id}",
    "DELETE /api/media/{owner_type}/{owner_id}/{image_id}": "ลบไฟล์แนบ #{image_id}",
    "DELETE /api/settings/terms/{term_id}": "ลบภาคเรียน #{term_id}",
    "DELETE /api/settings/years/{year_id}": "ลบปีการศึกษา #{year_id}",
    "DELETE /api/special-accounts/{user_id}": "ลบบัญชีพิเศษ #{user_id}",
    "GET /api/announcements": "ดูรายการประกาศ",
    "GET /api/audit-logs": "ดูประวัติการใช้งาน",
    "GET /api/audit-logs/options": "ดูตัวเลือกตัวกรองประวัติการใช้งาน",
    "GET /api/auth/me": "ตรวจสอบเซสชัน",
    "GET /api/boards": "ดูรายการกระทู้",
    "GET /api/boards/reports": "ดูรายการรายงานกระทู้",
    "GET /api/boards/{board_id}": "เปิดดูกระทู้ #{board_id}",
    "GET /api/bookmarks": "ดูรายการบุ๊กมาร์ก",
    "GET /api/bookmarks/status": "ตรวจสถานะบุ๊กมาร์ก",
    "GET /api/dashboard/summary": "ดูสรุปแดชบอร์ด",
    "GET /api/dashboard/traffic": "ดูสถิติการใช้งานแดชบอร์ด",
    "GET /api/events": "ดูรายการกิจกรรม",
    "GET /api/events/public": "ดูกิจกรรมสาธารณะ",
    "GET /api/events/public/{event_id}": "ดูกิจกรรมสาธารณะ #{event_id}",
    "GET /api/events/{event_id}": "เปิดดูรายละเอียดกิจกรรม #{event_id}",
    "GET /api/events/{event_id}/my-registration": "ตรวจการลงทะเบียนกิจกรรม #{event_id} ของฉัน",
    "GET /api/events/{event_id}/registrations": "ดูรายชื่อผู้ลงทะเบียนกิจกรรม #{event_id}",
    "GET /api/home/summary": "ดูข้อมูลหน้าแรก",
    "GET /api/images/{image_id}": "เปิดดูรูปภาพ #{image_id}",
    "GET /api/import-jobs": "ดูประวัติงานนำเข้านักเรียน",
    "GET /api/import-jobs/{job_id}/preview": "ดูตัวอย่างงานนำเข้า #{job_id}",
    "GET /api/import-student-template": "ดาวน์โหลดไฟล์ตัวอย่างนำเข้านักเรียน",
    "GET /api/internal/roster/grade": "ดึงรายชื่อนักเรียนตามระดับชั้นให้ระบบเชื่อมต่อ",
    "GET /api/internal/roster/levels": "ดึงรายการระดับชั้นให้ระบบเชื่อมต่อ",
    "GET /api/internal/sso/users/search": "ค้นหาผู้ใช้ PIRIvoice ให้ระบบเชื่อมต่อ",
    "GET /api/internal/sso/users/{pirivoice_user_id}": "ดึงข้อมูลผู้ใช้ PIRIvoice #{pirivoice_user_id} ให้ระบบเชื่อมต่อ",
    "GET /api/issues": "ดูรายการเรื่องแจ้งปัญหา",
    "GET /api/issues/orphaned-assignments": "ดูเรื่องที่ยังไม่มีผู้รับผิดชอบ",
    "GET /api/issues/summary": "ดูสรุปเรื่องของฉัน",
    "GET /api/issues/{issue_id}": "เปิดดูรายละเอียดเรื่อง #{issue_id}",
    "GET /api/issues/{issue_id}/images": "ดูรูปภาพของเรื่อง #{issue_id}",
    "GET /api/me/activity": "ดูกิจกรรมของฉัน",
    "GET /api/me/stats": "ดูสถิติของฉัน",
    "GET /api/media/file/{image_id}": "เปิดดูไฟล์สื่อ #{image_id}",
    "GET /api/media/{owner_type}/{owner_id}": "ดูไฟล์แนบของ #{owner_type} #{owner_id}",
    "GET /api/monitor/apm": "ดูสถิติประสิทธิภาพ API",
    "GET /api/monitor/apm/slow": "ดูรายการคำขอช้า",
    "GET /api/monitor/backups": "ดูสถานะการสำรองข้อมูล",
    "GET /api/monitor/containers": "ดูรายการคอนเทนเนอร์",
    "GET /api/monitor/containers/{cid}/inspect": "ตรวจสอบรายละเอียดคอนเทนเนอร์ {cid}",
    "GET /api/monitor/containers/{cid}/logs": "ดูบันทึกคอนเทนเนอร์ {cid}",
    "GET /api/monitor/db": "ดูสถานะฐานข้อมูล",
    "GET /api/monitor/diagnostics": "ดูผลวินิจฉัยระบบ",
    "GET /api/monitor/docker/storage": "ดูพื้นที่จัดเก็บ Docker",
    "GET /api/monitor/events": "ดูเหตุการณ์ระบบ",
    "GET /api/monitor/health": "ตรวจสุขภาพระบบ",
    "GET /api/monitor/host/info": "ดูข้อมูลเครื่องเซิร์ฟเวอร์",
    "GET /api/monitor/host/series": "ดูกราฟทรัพยากรเครื่อง",
    "GET /api/monitor/probes": "ดูผลตรวจปลายทาง",
    "GET /api/monitor/snapshot": "ดูภาพรวมสถานะเซิร์ฟเวอร์",
    "GET /api/monitor/traffic": "ดูสถิติทราฟฟิก",
    "GET /api/notifications": "ดูการแจ้งเตือน",
    "GET /api/notifications/preferences": "ดูการตั้งค่าการแจ้งเตือน",
    "GET /api/notifications/push/status": "ตรวจสถานะการแจ้งเตือนบนอุปกรณ์",
    "GET /api/notifications/stream": "เชื่อมต่อสตรีมการแจ้งเตือน",
    "GET /api/notifications/unread-count": "ตรวจจำนวนการแจ้งเตือนที่ยังไม่อ่าน",
    "GET /api/rollover/reconciliation": "ดูผลตรวจสอบการเลื่อนชั้น",
    "GET /api/rollover/runs": "ดูประวัติการเลื่อนชั้น",
    "GET /api/rooms": "ดูรายการห้องเรียน",
    "GET /api/settings/quiet-hours": "ดูช่วงเวลาห้ามรบกวน",
    "GET /api/settings/terms": "ดูรายการภาคเรียน",
    "GET /api/settings/years": "ดูรายการปีการศึกษา",
    "GET /api/settings/years/{year_id}": "ดูรายละเอียดปีการศึกษา #{year_id}",
    "GET /api/special-accounts": "ดูรายการบัญชีพิเศษ",
    "GET /api/special-accounts/meta": "ดูตัวเลือกบัญชีพิเศษ",
    "GET /api/students": "ดูรายชื่อนักเรียน",
    "GET /api/students/me/profile": "ดูโปรไฟล์ของฉัน",
    "GET /api/students/{student_id}/history": "ดูประวัตินักเรียน #{student_id}",
    "GET /api/v1/public/announcements": "ดูประกาศสาธารณะ",
    "GET /api/v1/public/boards/{board_id}": "ดูกระทู้สาธารณะ #{board_id}",
    "GET /api/v1/public/boards/{board_id}/share": "ดูข้อมูลแชร์กระทู้สาธารณะ #{board_id}",
    "GET /api/v1/public/resolved-cases": "ดูเรื่องที่แก้ไขแล้ว",
    "GET /api/v1/public/stats": "ดูสถิติสาธารณะ",
    "GET /api/v1/public/stats/trend": "ดูแนวโน้มสถิติสาธารณะ",
    "GET /api/version": "ตรวจเวอร์ชันระบบ",
    "PATCH /api/announcements/{announcement_id}": "แก้ไขประกาศ #{announcement_id}",
    "PATCH /api/events/{event_id}": "แก้ไขกิจกรรม #{event_id}",
    "PATCH /api/issues/{issue_id}": "แก้ไขเรื่อง #{issue_id}",
    "PATCH /api/issues/{issue_id}/comments/{comment_id}": "แก้ไขคอมเมนต์ในเรื่อง #{issue_id}",
    "PATCH /api/issues/{issue_id}/countdown": "แก้เวลานับถอยหลังของเรื่อง #{issue_id}",
    "PATCH /api/issues/{issue_id}/destination": "เปลี่ยนปลายทางของเรื่อง #{issue_id}",
    "PATCH /api/issues/{issue_id}/steps/{step_id}/complete": "ทำขั้นตอน #{step_id} ของเรื่อง #{issue_id} สำเร็จ",
    "PATCH /api/settings/terms/{term_id}": "แก้ไขภาคเรียน #{term_id}",
    "PATCH /api/settings/years/{year_id}": "แก้ไขปีการศึกษา #{year_id}",
    "PATCH /api/special-accounts/{user_id}": "แก้ไขบัญชีพิเศษ #{user_id}",
    "PATCH /api/students/me/profile": "แก้ไขโปรไฟล์ของตัวเอง",
    "PATCH /api/students/{student_id}": "แก้ไขข้อมูลนักเรียน #{student_id}",
    "POST /api/announcements": "สร้างประกาศใหม่",
    "POST /api/announcements/{announcement_id}/restore": "กู้คืนประกาศ #{announcement_id}",
    "POST /api/announcements/{announcement_id}/retire": "เลิกใช้ประกาศ #{announcement_id}",
    "POST /api/announcements/{announcement_id}/unretire": "นำประกาศ #{announcement_id} กลับมาใช้",
    "POST /api/auth/change-password": "เปลี่ยนรหัสผ่าน",
    "POST /api/auth/login": "เข้าสู่ระบบ",
    "POST /api/boards/reports/{report_id}/resolve": "จัดการรายงานกระทู้ #{report_id}",
    "POST /api/boards/suggestions": "ส่งข้อเสนอแนะใหม่",
    "POST /api/boards/{board_id}/comments": "แสดงความคิดเห็นในกระทู้ #{board_id}",
    "POST /api/boards/{board_id}/comments/{comment_id}/hide": "ซ่อนคอมเมนต์ {comment_id} ในกระทู้ #{board_id}",
    "POST /api/boards/{board_id}/comments/{comment_id}/reaction": "ตอบสนองคอมเมนต์ {comment_id} ในกระทู้ #{board_id}",
    "POST /api/boards/{board_id}/comments/{comment_id}/report": "รายงานคอมเมนต์ {comment_id} ในกระทู้ #{board_id}",
    "POST /api/boards/{board_id}/comments/{comment_id}/unhide": "แสดงคอมเมนต์ {comment_id} ในกระทู้ #{board_id} อีกครั้ง",
    "POST /api/boards/{board_id}/hide": "ซ่อนกระทู้ #{board_id}",
    "POST /api/boards/{board_id}/reaction": "ตอบสนองกระทู้ #{board_id}",
    "POST /api/boards/{board_id}/share": "แชร์กระทู้ #{board_id}",
    "POST /api/boards/{board_id}/unhide": "แสดงกระทู้ #{board_id} อีกครั้ง",
    "POST /api/boards/{board_id}/vote": "โหวตกระทู้ #{board_id}",
    "POST /api/bookmarks": "เพิ่มบุ๊กมาร์ก",
    "POST /api/events": "สร้างกิจกรรมใหม่",
    "POST /api/events/{event_id}/cancel": "ยกเลิกกิจกรรม #{event_id}",
    "POST /api/events/{event_id}/check-in": "เช็กชื่อกิจกรรม #{event_id}",
    "POST /api/events/{event_id}/publish": "เผยแพร่กิจกรรม #{event_id}",
    "POST /api/events/{event_id}/register": "ลงทะเบียนกิจกรรม #{event_id}",
    "POST /api/events/{event_id}/restore": "กู้คืนกิจกรรม #{event_id}",
    "POST /api/internal/sso/exchange": "แลกเปลี่ยนข้อมูล SSO กับ Pixel Stand",
    "POST /api/issues": "ส่งเรื่องแจ้งปัญหาใหม่",
    "POST /api/issues/{issue_id}/accept": "รับเรื่อง #{issue_id} เข้าดูแล",
    "POST /api/issues/{issue_id}/approve-to-public": "อนุมัติเรื่อง #{issue_id} เผยแพร่สาธารณะ",
    "POST /api/issues/{issue_id}/cancel": "ยกเลิกเรื่อง #{issue_id}",
    "POST /api/issues/{issue_id}/comments": "แสดงความคิดเห็นในเรื่อง #{issue_id}",
    "POST /api/issues/{issue_id}/escalate": "ส่งต่อเรื่อง #{issue_id} ไประดับถัดไป",
    "POST /api/issues/{issue_id}/images": "แนบรูปกับเรื่อง #{issue_id}",
    "POST /api/issues/{issue_id}/reassign": "มอบหมายเรื่อง #{issue_id} ให้ผู้รับใหม่",
    "POST /api/issues/{issue_id}/resolve": "ปิดเรื่อง #{issue_id}",
    "POST /api/issues/{issue_id}/steps": "เพิ่มขั้นตอนในเรื่อง #{issue_id}",
    "POST /api/media/{owner_type}/{owner_id}": "อัปโหลดไฟล์แนบ #{owner_type} #{owner_id}",
    "POST /api/monitor/backup-report": "รายงานผลการสำรองข้อมูล",
    "POST /api/notifications/push/subscribe": "เปิดรับการแจ้งเตือนบนอุปกรณ์นี้",
    "POST /api/notifications/push/unsubscribe": "ปิดรับการแจ้งเตือนบนอุปกรณ์นี้",
    "POST /api/notifications/read": "อ่านการแจ้งเตือน",
    "POST /api/rollover/apply": "เริ่มเลื่อนชั้นนักเรียนทั้งโรงเรียน",
    "POST /api/rollover/preview": "ตรวจสอบการเลื่อนชั้นนักเรียน",
    "POST /api/settings/terms": "สร้างภาคเรียนใหม่",
    "POST /api/settings/terms/{term_id}/restore": "กู้คืนภาคเรียน #{term_id}",
    "POST /api/settings/terms/{term_id}/set-current": "ตั้งภาคเรียน #{term_id} เป็นภาคเรียนปัจจุบัน",
    "POST /api/settings/years": "สร้างปีการศึกษาใหม่",
    "POST /api/settings/years/{year_id}/restore": "กู้คืนปีการศึกษา #{year_id}",
    "POST /api/settings/years/{year_id}/set-current": "ตั้งปีการศึกษา #{year_id} เป็นปีปัจจุบัน",
    "POST /api/special-accounts": "สร้างบัญชีพิเศษใหม่",
    "POST /api/special-accounts/{user_id}/reset-password": "รีเซ็ตรหัสผ่านบัญชีพิเศษ #{user_id}",
    "POST /api/sso/ticket": "สร้างตั๋วเข้าสู่ Pixel Stand",
    "POST /api/start-import-job/{job_id}": "เริ่มงานนำเข้านักเรียน #{job_id}",
    "POST /api/students": "เพิ่มนักเรียนใหม่",
    "POST /api/students/bulk-move": "ย้ายนักเรียนหลายคนพร้อมกัน",
    "POST /api/students/unassign-room": "นำนักเรียนออกจากห้อง",
    "POST /api/students/{student_id}/reset-password": "รีเซ็ตรหัสผ่านนักเรียน #{student_id}",
    "POST /api/upload-student-excel": "อัปโหลดไฟล์ Excel นักเรียน",
    "PUT /api/notifications/preferences": "บันทึกการตั้งค่าการแจ้งเตือน",
    "PUT /api/settings/quiet-hours": "บันทึกช่วงเวลาห้ามรบกวน",
}

AUDIT_ACTIONS: dict[str, str] = {
    "login": "เข้าสู่ระบบ",
    "CHANGE_PASSWORD": "เปลี่ยนรหัสผ่าน",
    "CREATE_USER": "สร้างผู้ใช้ {target}",
    "CREATE_ROOM": "สร้างห้องเรียน {target}",
    "CREATE_STUDENT": "เพิ่มนักเรียน {target}",
    "UPDATE_STUDENT": "แก้ไขข้อมูลนักเรียน {target}",
    "MOVE_STUDENTS": "ย้ายนักเรียน {count} คน",
    "UNASSIGN_STUDENTS": "นำนักเรียน {count} คนออกจากห้อง",
    "RESET_STUDENT_PASSWORD": "รีเซ็ตรหัสผ่านนักเรียน {target}",
    "UPDATE_PROFILE": "แก้ไขโปรไฟล์ของตัวเอง",
    "UPDATE_QUIET_HOURS": "บันทึกช่วงเวลาห้ามรบกวน",
    "CREATE_ISSUE": "ส่งเรื่อง {target}",
    "UPDATE_ISSUE": "แก้ไขเรื่อง {target}",
    "ACCEPT_ISSUE": "รับเรื่อง {target} เข้าดูแล",
    "ESCALATE_ISSUE": "ส่งต่อเรื่อง {target} ไประดับถัดไป",
    "RESOLVE_ISSUE": "ปิดเรื่อง {target}",
    "CANCEL_ISSUE": "ยกเลิกเรื่อง {target}",
    "REJECT_ISSUE": "ปัดตกเรื่อง {target}",
    "REASSIGN_ISSUE": "มอบหมายเรื่อง {target} ให้ผู้รับคนใหม่",
    "CHANGE_DESTINATION": "เปลี่ยนปลายทางเรื่อง {target}",
    "UPDATE_COUNTDOWN": "แก้เวลานับถอยหลังเรื่อง {target} เป็น {days} วัน",
    "CREATE_STEP": "เพิ่มขั้นตอน {step} ในเรื่อง {target}",
    "UPDATE_STEP": "แก้ไขขั้นตอนในเรื่อง {target}",
    "COMPLETE_STEP": "ทำขั้นตอน {step} ในเรื่อง {target} สำเร็จ",
    "ADD_COMMENT": "แสดงความคิดเห็นในเรื่อง {target}",
    "UPDATE_COMMENT": "แก้ไขคอมเมนต์ในเรื่อง {target}",
    "DELETE_COMMENT": "ลบคอมเมนต์ในเรื่อง {target}",
    "CREATE_ISSUE_IMAGE": "แนบรูปกับเรื่อง {target}",
    "DELETE_ISSUE_IMAGE": "ลบรูปออกจากเรื่อง {target}",
    "APPROVE_TO_PUBLIC": "อนุมัติเรื่อง {target} เผยแพร่สาธารณะ",
    "CREATE_SUGGESTION": "ส่งข้อเสนอแนะ {target}",
    "SUBMIT_VOTE": "โหวต {target}",
    "CREATE_COMMENT": "แสดงความคิดเห็นในกระทู้ {target}",
    "REPORT_COMMENT": "รายงานคอมเมนต์ในกระทู้ {target}",
    "REACT_BOARD": "ตอบสนองกระทู้ {target}",
    "UNREACT_BOARD": "ยกเลิกการตอบสนองกระทู้ {target}",
    "REACT_COMMENT": "ตอบสนองคอมเมนต์ในกระทู้ {target}",
    "UNREACT_COMMENT": "ยกเลิกการตอบสนองคอมเมนต์ในกระทู้ {target}",
    "HIDE_BOARD": "ซ่อนกระทู้ {target}",
    "UNHIDE_BOARD": "แสดงกระทู้ {target} อีกครั้ง",
    "HIDE_COMMENT": "ซ่อนคอมเมนต์ในกระทู้ {target}",
    "UNHIDE_COMMENT": "แสดงคอมเมนต์ในกระทู้ {target} อีกครั้ง",
    "RESOLVE_REPORT": "จัดการรายงานกระทู้ {target}",
    "CREATE_EVENT": "สร้างกิจกรรม {target}",
    "UPDATE_EVENT": "แก้ไขกิจกรรม {target}",
    "PUBLISH_EVENT": "เผยแพร่กิจกรรม {target}",
    "CANCEL_EVENT": "ยกเลิกกิจกรรม {target}",
    "DELETE_EVENT": "ลบกิจกรรม {target}",
    "RESTORE_EVENT": "กู้คืนกิจกรรม {target}",
    "REGISTER_EVENT": "ลงทะเบียนกิจกรรม {target}",
    "UNREGISTER_EVENT": "ยกเลิกการลงทะเบียนกิจกรรม {target}",
    "CHECK_IN_EVENT": "เช็กชื่อกิจกรรม {target}",
    "CREATE_ANNOUNCEMENT": "สร้างประกาศ {target}",
    "UPDATE_ANNOUNCEMENT": "แก้ไขประกาศ {target}",
    "DELETE_ANNOUNCEMENT": "ลบประกาศ {target}",
    "RETIRE_ANNOUNCEMENT": "เลิกใช้ประกาศ {target}",
    "UNRETIRE_ANNOUNCEMENT": "นำประกาศ {target} กลับมาใช้",
    "RESTORE_ANNOUNCEMENT": "กู้คืนประกาศ {target}",
    "CREATE_ACADEMIC_TERM": "สร้างภาคเรียน {target}",
    "UPDATE_ACADEMIC_TERM": "แก้ไขภาคเรียน {target}",
    "DELETE_ACADEMIC_TERM": "ลบภาคเรียน {target}",
    "RESTORE_ACADEMIC_TERM": "กู้คืนภาคเรียน {target}",
    "SET_CURRENT_TERM": "ตั้งภาคเรียน {target} เป็นภาคเรียนปัจจุบัน",
    "CREATE_ACADEMIC_YEAR": "สร้างปีการศึกษา {target}",
    "UPDATE_ACADEMIC_YEAR": "แก้ไขปีการศึกษา {target}",
    "DELETE_ACADEMIC_YEAR": "ลบปีการศึกษา {target}",
    "RESTORE_ACADEMIC_YEAR": "กู้คืนปีการศึกษา {target}",
    "SET_CURRENT_YEAR": "ตั้งปีการศึกษา {target} เป็นปีปัจจุบัน",
    "UPLOAD_IMPORT_EXCEL": "อัปโหลดไฟล์นำเข้านักเรียน",
    "START_IMPORT_JOB": "เริ่มงานนำเข้านักเรียน {target}",
    "PROCESS_IMPORT_JOB": "ประมวลผลงานนำเข้านักเรียน {target}",
    "COMPLETE_IMPORT_JOB": "งานนำเข้านักเรียน {target} เสร็จสิ้น",
    "RECOVER_IMPORT_JOB": "กู้คืนงานนำเข้านักเรียน {target}",
    "PREVIEW_ROLLOVER": "ตรวจสอบการเลื่อนชั้นนักเรียน",
    "APPLY_ROLLOVER": "เลื่อนชั้นนักเรียนทั้งโรงเรียน",
    "CREATE_MEDIA_IMAGE": "อัปโหลดรูปภาพ {target}",
    "DELETE_MEDIA_IMAGE": "ลบรูปภาพ {target}",
    "special_account.create": "สร้างบัญชีพิเศษ {target}",
    "special_account.update": "แก้ไขบัญชีพิเศษ {target}",
    "special_account.reset_password": "รีเซ็ตรหัสผ่านบัญชีพิเศษ {target}",
    "special_account.delete": "ลบบัญชีพิเศษ {target}",
}

FAMILIES = {
    "auth": "บัญชีและเซสชัน", "home": "หน้าแรก", "issues": "เรื่องแจ้งปัญหา",
    "announcements": "ประกาศ", "events": "กิจกรรม", "boards": "กระทู้",
    "students": "นักเรียน", "notifications": "การแจ้งเตือน", "dashboard": "แดชบอร์ด",
    "settings": "การตั้งค่า", "monitor": "สถานะระบบ", "users": "ผู้ใช้",
    "audit": "ประวัติการใช้งาน", "internal": "งานเชื่อมระบบ", "sso": "การเชื่อมบัญชี",
    "media": "ไฟล์แนบ", "bookmarks": "บุ๊กมาร์ก", "import": "งานนำเข้า",
    "me": "โปรไฟล์", "rollover": "ปีการศึกษา", "special-accounts": "บัญชีพิเศษ",
    "public": "ข้อมูลสาธารณะ",
}

_PLACEHOLDER = re.compile(r"\{(\w+)\}")
STATUS_LABELS = {
    "pending": "รอดำเนินการ", "in_progress": "กำลังดำเนินการ", "escalated": "ส่งต่อแล้ว",
    "resolved": "แก้ไขแล้ว", "cancelled": "ยกเลิกแล้ว", "rejected": "ถูกปัดตก",
    "active": "ใช้งาน", "hidden": "ถูกซ่อน", "draft": "ฉบับร่าง", "published": "เผยแพร่แล้ว",
    "retired": "เลิกใช้", "closed": "ปิดแล้ว", "open": "เปิดอยู่",
}


def render_template(template: str, context: dict[str, Any]) -> str:
    def replace(match: re.Match) -> str:
        value = context.get(match.group(1))
        return sanitize_activity(value, 120) if value not in (None, "") else ""

    text = _PLACEHOLDER.sub(replace, template)
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"\s*·\s*(?=·|$)", "", text)
    text = re.sub(r"#{1,}\s*$", "", text).strip()
    text = re.sub(r"\s+#(?=\s|$)", "", text).strip()
    return text.strip(" ·,-")[:320]


def route_label(key: str, path_params: dict[str, Any] | None = None) -> str | None:
    template = ROUTES.get(key)
    if template is None:
        return None
    context = {name: (path_params or {}).get(name) for name in _PLACEHOLDER.findall(template)}
    label = render_template(template, context)
    return label or None


def _first(values: dict[str, Any], keys: tuple[str, ...]) -> Any:
    for key in keys:
        value = values.get(key)
        if value not in (None, ""):
            return value
    return None


def _category_text(values: dict[str, Any]) -> str:
    main = values.get("main_category")
    sub = values.get("category")
    if main and sub and get_subcategory_label is not None:
        try:
            return get_subcategory_label(str(main), str(sub))
        except Exception:
            pass
    if main and get_main_category_label is not None:
        try:
            return get_main_category_label(str(main))
        except Exception:
            pass
    return str(sub or main or "")


def audit_context(audit: dict[str, Any]) -> dict[str, Any]:
    values: dict[str, Any] = {}
    values.update(audit.get("old") or {})
    values.update(audit.get("new") or {})
    entity_id = audit.get("entity_id")
    target_raw = _first(values, (
        "title", "name", "full_name", "display_name", "step_title", "choice_text",
        "event_name", "room_name", "board_title", "slug",
    ))
    if target_raw in (None, ""):
        target_raw = entity_id
    target_text = sanitize_activity(target_raw, 80)
    numeric = target_text.isdigit()
    if target_text and not numeric:
        target = f'"{target_text}"'
    elif target_text:
        target = f"#{target_text}"
    else:
        target = ""
    category = _category_text(values)
    status = STATUS_LABELS.get(str(values.get("status") or ""), str(values.get("status") or ""))
    return {
        "target": target,
        "title": sanitize_activity(values.get("title"), 80),
        "name": sanitize_activity(_first(values, ("full_name", "display_name", "name")) or "", 80),
        "step": sanitize_activity(_first(values, ("step_title", "title")) or "", 80),
        "room": sanitize_activity(values.get("room_name") or "", 60),
        "category": sanitize_activity(category, 60),
        "status": sanitize_activity(status, 40),
        "days": sanitize_activity(values.get("estimated_days") or "", 10),
        "count": sanitize_activity(_first(values, ("count", "moved", "created", "closed")) or "", 10),
        "format": sanitize_activity(values.get("format") or "", 20),
        "date": sanitize_activity(values.get("event_date") or "", 30),
        "slug": sanitize_activity(values.get("slug") or "", 60),
        "id": sanitize_activity(entity_id or "", 40),
    }


def audit_label(audit: dict[str, Any]) -> str | None:
    action = str(audit.get("action") or "")
    template = AUDIT_ACTIONS.get(action)
    if template is None:
        return None
    label = render_template(template, audit_context(audit))
    return label or None
