"""Trusted Thai labels for browser routes and completed API requests."""

LOGIN = "POST /api/auth/login"
PAGES = {
    "landing": "หน้าแรกสาธารณะ", "home": "หน้าแรก", "dashboard": "แดชบอร์ด",
    "login": "เข้าสู่ระบบ", "more": "เมนูเพิ่มเติม", "profile": "โปรไฟล์",
    "profile-edit": "แก้ไขโปรไฟล์", "profile-password": "เปลี่ยนรหัสผ่าน",
    "my-activity": "กิจกรรมของฉัน", "settings": "ตั้งค่า", "notifications": "การแจ้งเตือน",
    "my-issues": "เรื่องของฉัน", "received-issues": "เรื่องที่รับผิดชอบ",
    "new-issue": "ส่งเรื่อง", "issue-detail": "รายละเอียดเรื่อง", "issue-edit": "แก้ไขเรื่อง",
    "board-detail": "รายละเอียดกระทู้", "public-board-detail": "กระทู้สาธารณะ",
    "boards": "กระดานสนทนา", "board-new": "สร้างกระทู้", "board-reports": "รายงานกระทู้",
    "announcements": "ประกาศ", "events": "กิจกรรม", "event-detail": "รายละเอียดกิจกรรม",
    "event-management": "จัดการกิจกรรม", "event-create": "สร้างกิจกรรม",
    "event-edit": "แก้ไขกิจกรรม", "event-check-in": "เช็กชื่อกิจกรรม",
    "event-registrations": "รายชื่อลงทะเบียน", "students": "นักเรียน", "users": "ผู้ใช้",
    "import-students": "นำเข้านักเรียน", "server-status": "สถานะเซิร์ฟเวอร์",
    "audit-logs": "ประวัติการใช้งาน", "sso-pixel": "Pixel Stand",
    "playbooks": "คู่มือ", "playbook-reader": "อ่านคู่มือ",
    "orphaned-assignments": "เรื่องที่ยังไม่มีผู้รับผิดชอบ", "promote-students": "เลื่อนชั้นนักเรียน",
    "student-moves": "ประวัติย้ายห้อง", "academic-terms": "ภาคเรียน", "academic-years": "ปีการศึกษา",
    "academic-year-new": "สร้างปีการศึกษา", "year-reconciliation": "ตรวจข้อมูลปีการศึกษา",
    "academic-year-edit": "แก้ไขปีการศึกษา", "special-accounts": "บัญชีพิเศษ",
    "sso-logout": "ยืนยันออกจากระบบ", "not-found": "หน้าที่ระบบหาไม่พบ",
}
ROUTES = {
    "GET /api/home/summary": "ขอข้อมูลหน้าแรก",
    "GET /api/auth/me": "ตรวจสอบเซสชัน",
    "POST /api/auth/change-password": "ขอเปลี่ยนรหัสผ่าน",
    "GET /api/issues": "ขอรายการเรื่อง",
    "POST /api/issues": "ส่งเรื่อง",
    "GET /api/issues/{issue_id}": "ขอรายละเอียดเรื่อง",
    "PATCH /api/issues/{issue_id}": "แก้ไขเรื่อง",
    "GET /api/boards": "ขอรายการกระทู้",
    "GET /api/announcements": "ขอรายการประกาศ",
    "GET /api/notifications/unread-count": "ตรวจจำนวนการแจ้งเตือน",
    "GET /api/monitor/health": "ตรวจสถานะเซิร์ฟเวอร์",
}
FAMILIES = {
    "auth": "บัญชีและเซสชัน", "home": "หน้าแรก", "issues": "เรื่องแจ้งปัญหา",
    "announcements": "ประกาศ", "events": "กิจกรรม", "boards": "กระทู้",
    "students": "นักเรียน", "notifications": "การแจ้งเตือน", "dashboard": "แดชบอร์ด",
    "settings": "การตั้งค่า", "monitor": "สถานะระบบ", "users": "ผู้ใช้",
    "audit": "ประวัติการใช้งาน", "internal": "งานเชื่อมระบบ", "sso": "การเชื่อมบัญชี",
    "media": "ไฟล์แนบ", "bookmarks": "บุ๊กมาร์ก", "import": "งานนำเข้า",
}
