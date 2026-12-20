# 01 · แผนการดำเนินงานฉบับสมบูรณ์ (Implementation Roadmap: Phases 00–08)

แผนงานนี้ออกแบบตามกรอบใน `~/reports/PIRIvoice-Rewrite-Kit/START-HERE.md` และ `PIRIvoice-UX-Contract.md` โดยแบ่งการทำงานเป็น **9 เฟส (1 เซสชันต่อเฟส หรือแบ่งตาม Batch ย่อยสำหรับเฟสใหญ่)** เพื่อให้แต่ละรอบตรวจสอบภาพ ความถูกต้องของ API และการทดสอบได้ครบถ้วนก่อนขยับไปขั้นถัดไป

---

## 1. สถาปัตยกรรมการแยกชั้นแสดงผลใหม่ (`frontend/src/v2/`)

```text
frontend/src/
  v2/
    styles/
      tokens.css          # CSS variables ตรงตามต้นแบบ (:root --pv-red: #bc1e37, --pv-bg: #f5f6f9 ฯลฯ)
      base.css            # Scoped reset, typography (15px/1.55 Noto Sans Thai), focus ring (#5989da)
    icons/
      PvIcon.vue          # 23 SVG stroke icons + official blue check + speech-bubble brand mark
      PvAvatar.vue        # รูปโปรไฟล์จริง (signed media URL) + fallback SVG/ตัวอักษรไทย (avatarCharOf)
      PvPixelScene.vue    # Deterministic canvas อาคารพิกเซล (สำหรับหน้า/การ์ด Pixel SSO)
      PvPollArt.vue       # ภาพประกอบตัวเลือกโหวต / หมวดกิจกรรมตามต้นแบบ
    primitives/           # สร้างครั้งเดียวใน Phase 01 แล้วใช้ซ้ำทุกหน้า
      PvButton.vue        # .primary, .light, .textbtn, .ic (min-height 44px, radius 13px)
      PvPaper.vue         # .paper (radius 19px desktop / 16px mobile, border 1px #e3e6ed)
      PvTabs.vue          # .tabs (min-height 48px/46px, active 3px red underline, aria-pressed)
      PvSheet.vue         # Native <dialog> + .sheet + sticky .sheethead + sticky .foot (desktop modal / mobile bottom sheet)
      PvTag.vue           # .tag (default mint, grey, blue, yellow, pink, purple — มีข้อความกำกับทุกสี)
      PvField.vue         # .label + input/textarea/select (16px font ป้องกัน iOS zoom, radius 12px)
      PvSwitchLine.vue    # .switchline (40×24 pill switch, accent #bc1e37)
      PvNote.vue          # .note & .note.private / .note.mint
      PvEmpty.vue         # .paper.empty แยกชัดเจนจากสถานะ loading และ error!
      PvToast.vue         # .toast (fixed bottom 84px, aria-live="polite") สำหรับสถานะเบา ๆ ควบคู่ dialog ยืนยัน
      PvLightbox.vue      # Fullscreen <dialog> .overlay ดูภาพเต็มไม่ครอป + Escape คืน focus
    shell/
      PvAppShell.vue      # โครง 3 คอลัมน์นักเรียน (210 / <=630 / 286) และ 2 คอลัมน์พื้นที่ทำงาน (224 / 1fr)
      PvTopBar.vue        # Sticky header (68px desktop / 57px mobile), brand, finder, mode toggle, bell, account pill
      PvStudentNav.vue    # Left rail (>=761px, ปุ่มสร้างอยู่ท้าย) / Fixed bottom bar (<=760px, ปุ่มสร้างอยู่กลาง)
      PvWorkNav.vue       # เมนูพื้นที่ทำงานด้านซ้าย (>=946px) + ปุ่ม "เมนูงาน" เปิด PvSheet (<=945px)
      PvRightRail.vue     # คอลัมน์ขวา (>=946px): นัดของฉัน, ประกาศโรงเรียน, อัปเดตล่าสุด
      PvCreateSheet.vue   # แผ่น "สร้าง": เขียนโพสต์(เสนอไอเดีย) / แจ้งเรื่อง / ขอเปิดพูดคุย / ขอเปิดโหวต / ประกาศ(ตามสิทธิ์)
      PvSearchSheet.vue   # แผ่น "ค้นหาในโรงเรียน": ค้นหาประกาศ กิจกรรม และบอร์ดที่เปิดอยู่
    composables/
      useUiVersion.ts     # สวิตช์เปรียบเทียบ v2 vs legacy เฉพาะ dev/test (?ui=legacy หรือ localStorage)
      useWorkMode.ts      # สถานะโหมด "นักเรียน ↔ พื้นที่ทำงาน" (ล้างอัตโนมัติเมื่อ logout/หมดสิทธิ์)
      useFeedReturn.ts    # จำแท็บ, scroll position, slide รูป และคำค้นเมื่อเปิดรายละเอียดแล้วกดย้อนกลับ
    fixtures/             # เฉพาะโหมดทดสอบ (import เฉพาะเมื่อ VITE_UI_FIXTURE === '1' ใน test harness)
      referenceAdapter.ts # ชุดข้อมูล deterministic ตรงกับ PIRIvoice-Lite.html สำหรับตรวจเทียบพิกเซล
    components/           # คอมโพเนนต์ตามโดเมน (feed/, boards/, issues/, work/, events/, admin/)
    views/                # Route views ใหม่ทั้งหมด 1:1 กับ router contracts เดิม
```

### กลไกเก็บหน้าเดิมไว้เปรียบเทียบ (Local Comparison Switch)
- สร้าง git branch แยกสำหรับการพัฒนา (`feat/ui-rewrite-v2`) โดยไม่แตะต้อง `main`
- ใน `src/router/index.ts` (เริ่มที่ Phase 01) คง URL, `name`, `params`, `query` และ `beforeEach` guards เดิมทั้งหมดไว้ 100% แต่เลือกโหลด Layout/View ผ่าน helper `resolveUiComponent(v2Loader, legacyLoader)` ซึ่งอ่านสวิตช์ `localStorage.getItem('piri_ui_version')` / `?ui=legacy` (เปิดใช้เฉพาะ `import.meta.env.DEV || import.meta.env.MODE === 'test'`)
- เมื่ออยู่ในโหมด `v2` จะติด `document.documentElement.dataset.ui = 'v2'` เพื่อปิดผลของกฎ global เดิมใน `src/assets/main.css` (`h1..h5` Anuphan และ `input:focus` สีแดงเดิม) และเมื่อสลับ `?ui=legacy` หน้าเดิมยังทำงานเหมือนเดิมทุกประการเพื่อใช้เทียบ API baseline และพฤติกรรมจริง จนกว่าจะถอดโค้ดชุดเก่าใน Phase 08

---

## 2. แผนงานรายเฟสและเกณฑ์ผ่าน (Phase & Batch Breakdown)

### Phase 00 — Repository Audit, Prototype Visual Analysis & Comparison Harness ✅ *(เสร็จสมบูรณ์ในเซสชันนี้)*
- **ขอบเขต:** สำรวจทุก Route, Component, Service, Store, Endpoint และ RBAC จริง; วิเคราะห์ DOM/CSS ของ `PIRIvoice-Lite.html` ด้วย Playwright; จับภาพ Immutable Reference 141 ภาพ ครอบคลุม 46 สถานะ × 5 ขนาดจอ + 6 คู่ Breakpoints; สร้างสคริปต์เปรียบเทียบภาพอัตโนมัติและเอกสารชุดนี้โดยไม่แก้ซอร์สโค้ดแอป
- **ผลส่งมอบ:** `UI-REWRITE-STATE.md`, `docs/4-developer-playbook/ui-rewrite/*.md`, `reports/ui_rewrite_visual/{targets.json,capture-reference.mjs,compare-visual.mjs,reference-metrics.json}`, ภาพต้นแบบ 141 ภาพ

---

### Phase 01 — Design Tokens, Core Primitives, Responsive Shell & Deterministic Student Home
- **ระดับโมเดล:** Strong with vision / high
- **ขอบเขต:**
  1. สร้าง branch `feat/ui-rewrite-v2` และแยก CSS scope ของ legacy vs `v2` (`tokens.css`, `base.css`)
  2. สร้างไอคอน (`PvIcon`, `PvAvatar`, `PvPixelScene`, `PvPollArt`) และ UI Primitives หลัก (`PvButton`, `PvPaper`, `PvTabs`, `PvSheet`, `PvTag`, `PvField`, `PvSwitchLine`, `PvNote`, `PvEmpty`, `PvToast`, `PvLightbox`)
  3. สร้าง Responsive Shell (`PvAppShell`, `PvTopBar`, `PvStudentNav`, `PvWorkNav`, `PvRightRail`, `PvCreateSheet`) ตรงตามทุก Breakpoint (`1100`, `1080`, `945`, `760`, `480`, `390`, `365`)
  4. สร้างหน้า **Student Home (`วันนี้`)** แบบครบแนวตั้ง (Vertical Slice) พร้อม test-only deterministic fixture adapter (`01-student-home-for-me`)
- **เกณฑ์ผ่าน (Exit Gate):**
  - เทียบภาพ `01-student-home-for-me` และ `12-sheet-create-menu` และ `46-work-mobile-staff-menu` ที่ `390×844`, `1366×768`, `320×740`, `768×1024`, `1366×650` และสองฝั่งของทุก Breakpoint จนคลาดเคลื่อนเรขาคณิต `<= 2 CSS px` และไม่มี legacy visual import ใน DOM
  - **ห้ามขยาย Primitives ไปหน้าอื่นจนกว่า Student Home จะเทียบภาพผ่าน**

---

### Phase 02 — Real Today Feed, School Shortcuts/Pixel SSO & PIRI Boards
- **ระดับโมเดล:** Strong with vision / high
- **แบ่งเป็น 2 Batches:**
  - **Batch 02-A (Real Home & Pixel SSO):**
    - เชื่อมหน้า `วันนี้` (`/app/home`) กับข้อมูลจริงจาก `GET /api/home/summary` + `GET /api/boards?limit=20` โดย deduplicate รายการโหวตซ้ำ และแยกสถานะ Loading / Error / Empty อย่างซื่อสัตย์ (ห้ามใช้ `?? []` กลืน Error)
    - จัดลำดับความสำคัญบนสุดตามสัญญา UX: ประกาศ `urgent` → กิจกรรมใกล้ปิด/โหวตที่ยังไม่ลงคะแนน → ประกาศปกติ (ไม่สร้างแบนเนอร์นัดซ้อม Pixel ปลอมเพราะ `PIXEL-02` เป็น Class C)
    - เชื่อมทางลัดโรงเรียน (`Pixel Stand` → แผ่นแนะนำ/เข้า `/app/sso/pixel` ที่คงสัญญา `iframe` + `postMessage` ครบ, `ระบบ ESS`, `เว็บโรงเรียน`) และแผ่นค้นหา (`PvSearchSheet`)
  - **Batch 02-B (PIRI Boards, Media, Reactions, Comments, Poll & Create):**
    - สร้างหน้า `พูดคุย` (`/app/boards`), รายละเอียดโพสต์ (`/app/boards/:id` และ `/boards/:id` สาธารณะ), และหน้าสร้างข้อเสนอแนะ (`/app/boards/new` → `POST /api/boards/suggestions` + อัปโหลดรูปปกสูงสุด 1 รูปผ่าน `POST /api/media/board/{id}`)
    - รองรับโพสต์มีรูปและข้อความล้วน, Lightbox, ปฏิกิริยา 5 แบบ (`like`, `love`, `haha`, `wow`, `sad`), แชร์ (`/api/v1/public/boards/{id}/share`), บุ๊กมาร์ก (`ของฉัน → บันทึกไว้`), ความเห็นซ้อน (`parent_id`) พร้อมแนบรูปความเห็นสูงสุด 1 รูป (`POST /api/media/board_comment/{cid}`), รายงานความเห็น (`bullying|profanity|spam|privacy|other`), และการโหวตแบบเลือกก่อนกดยืนยัน
    - คงแท็บ ตำแหน่งเลื่อน และคำค้นเมื่อกดย้อนกลับจากโพสต์
- **เกณฑ์ผ่าน:** ไม่มี N+1 `GET /api/boards/{id}` รายการ์ด; ทดสอบโพสต์ข้อความล้วน/มีรูป/อัปโหลดล้มเหลว/โหวตครั้งเดียว/ปิดคอมเมนต์; ผ่าน 4 ด่าน + เทียบภาพ `02`–`07`, `11`, `13`–`16`, `22`, `23`

---

### Phase 03 — 3-Step Issue Wizard, Private Attachments & My Issues Lifecycle
- **ระดับโมเดล:** Strong / very high
- **แบ่งเป็น 2 Batches:**
  - **Batch 03-A (3-Step Issue Wizard):**
    - สร้าง `/app/issues/new` (รองรับการเปิดทั้งแบบหน้าเต็มจาก URL ตรง และจากแผ่น `สร้าง → แจ้งเรื่อง / ขอเปิดพูดคุย / ขอเปิดโหวต` โดยจำ `requested_destination` เริ่มต้นไว้)
    - ครบ 3 ขั้น: (1) เลือก 3 หมวดหลัก → 9 หมวดย่อย (2) กรอกหัวข้อ รายละเอียด เลือกรูปหลักฐานสูงสุด 3 รูป (`report`) สวิตช์ซ่อนชื่อพร้อมคำเตือนความจริงเรื่องห้อง/รูป/คอมเมนต์ (3) หน้าตรวจสอบ เปลี่ยนวิธีดำเนินการได้ทันทีโดยข้อมูลไม่หาย
    - คง dirty guard 3 ชั้น (`onBeforeRouteLeave`, `beforeunload`, `sessionStorage` draft) และส่ง `POST /api/issues` (`main_category`, `category`, `requested_destination`, `is_anonymous`) ตามด้วย `POST /api/issues/{id}/images` พร้อม retry เฉพาะรูปที่พลาดโดยไม่สร้างเคสซ้ำ
  - **Batch 03-B (My Issues, Detail, Edit, Cancel, Timeline & Comments):**
    - สร้างหน้า `ของฉัน` (`/app/issues/mine` และ `/app/me` สำหรับประวัติกิจกรรมและรายการที่บันทึกไว้), รายละเอียดเรื่อง (`/app/issues/:id`), และแก้ไขเรื่อง (`/app/issues/:id/edit`)
    - แสดงภาพหลักฐานผ่าน signed URL + ใบเสร็จการเปิดดู (`receipt` เฉพาะผู้แจ้ง/แอดมิน), ไทม์ไลน์ประวัติ (`status_history` + `escalations`), เช็กลิสต์ขั้นตอน, การแก้ไข/ยกเลิกเรื่องที่ยังไม่จบ และช่องแสดงความคิดเห็น (ซ่อนปุ่มแนบรูปในคอมเมนต์เรื่องเพราะ Backend ไม่รองรับ + แสดงคำเตือนชื่อจริงเมื่อผู้แจ้งแบบซ่อนชื่อกำลังจะตอบ)
- **เกณฑ์ผ่าน:** ทดสอบครบ 9 หมวดย่อย × 3 ปลายทาง; ยืนยัน payload parity กับระบบเดิม; เทียบภาพ `10`, `17`–`20`

---

### Phase 04 — Role-Scoped Work Queues, Escalation Pyramid & Council Casework
- **ระดับโมเดล:** Strong / very high
- **แบ่งเป็น 2 Batches:**
  - **Batch 04-A (Room, Deputy & Grade Queues):**
    - สร้างโครง `พื้นที่ทำงาน → เรื่องที่รับผิดชอบ` (`/app/issues/received`) พร้อมป้ายขอบเขตงาน 4 บัตรตัวเลขกรองสถานะ (`ทั้งหมด`, `รอรับ`, `กำลังทำ`, `ใกล้ครบ / เกิน` + สลับดู `จบแล้ว`), ช่องค้นหา และตัวกรองหมวดหลัก/หมวดหน้าที่ (`responsibilities` / รอง 4 ฝ่าย)
    - แสดงแถวตารางบนจอคอม (`>=761px`) และการ์ด 2 บรรทัดบนมือถือ (`<=760px`) โดยซ่อนปุ่มรับเรื่องหากเป็นเรื่องที่ตนเองแจ้งเอง
  - **Batch 04-B (Accept/Countdown, Steps, Escalate, Resolve, Reject, Destination & Board Approval):**
    - เชื่อมคำสั่งจัดการเรื่องตามสิทธิ์จริง (`_can_manage_issue`): รับเรื่องพร้อมตั้งเวลา (`POST /accept`, ค่าเริ่ม 3 วัน), แก้เวลานับถอยหลัง (`PATCH /countdown`), เพิ่มและติ๊กเสร็จขั้นตอน (`POST /steps`, `PATCH /steps/{sid}/complete` แบบทางเดียว + อัปโหลดรูป `progress` สูงสุด 3 รูปสำหรับผู้รับงาน), ส่งต่อ (`POST /escalate` จาก `room → level → council`), ปิดเรื่อง (`POST /resolve`), ปฏิเสธเรื่องพร้อมบังคับกรอกเหตุผลใน UI (`POST /cancel`), เปลี่ยนปลายทาง (`PATCH /destination`), และอนุมัติขึ้นบอร์ดสาธารณะ (`POST /approve-to-public` — สะท้อนพฤติกรรมจริงของ Backend ที่คัดลอกหัวข้อ/รายละเอียดและเปลี่ยนสถานะเรื่องเป็น `resolved` ทันที)
- **เกณฑ์ผ่าน:** ทดสอบส่งต่อข้ามบทบาทตั้งแต่ นักเรียน → หัวหน้าห้อง/รองฝ่าย → ประธานระดับ → สภา → ปิดเรื่อง/อนุมัติโหวต; เทียบภาพ `27`–`33`

---

### Phase 05 — Events (Registration, Waitlist, QR Check-in) & Announcements / Notifications
- **ระดับโมเดล:** Medium to strong / high
- **แบ่งเป็น 2 Batches:**
  - **Batch 05-A (Events Public & Staff Management):**
    - หน้ากิจกรรมนักเรียน (`/app/events`, `/app/events/:id`): กรอง `กำลังจะมาถึง / ผ่านไปแล้ว` + หมวดกิจกรรม 7 หมวด, สมัคร/คิวสำรอง/ยกเลิก (`POST/DELETE /register`), และแสดงบัตรเข้างาน QR (`PIRI-EVT1:...` ด้วย `qrcode-generator`) พร้อมสถานะเช็กอิน (หมายเหตุ: ไม่ทำแท็บ `"ของฉัน"` ที่กรองเฉพาะหน้าแรกฝั่ง client เพื่อไม่ให้ข้อมูลผิดเมื่อมีหลายหน้า แต่แสดงป้ายสถานะสมัครบนการ์ดและใน `ของฉัน` ตามข้อมูลจริง)
    - หน้าจัดการกิจกรรมในพื้นที่ทำงาน (`/app/events/manage`, `/app/events/new`, `/app/events/:id/edit`, `/app/events/:id/registrations`, `/app/events/:id/check-in`): สร้างร่าง, แก้ไข (พร้อม dirty guard + อัปโหลดรูปปก 1 รูป), เผยแพร่, ยกเลิก, ลบ/กู้คืน, รายชื่อผู้สมัคร + เช็กอินมือ (แบบทางเดียวตาม API จริง), และหน้ากล้องสแกน QR (`jsQR`) เต็มจอที่มีปุ่มปิดชัดเจนเสมอ
  - **Batch 05-B (Announcements, Notification Inbox, Push & Quiet Hours):**
    - หน้าจัดการประกาศ (`/app/announcements`): แท็บ `เผยแพร่อยู่ / ปลดระวาง / ถังขยะ`, สร้าง/แก้ไขพร้อมตัวอย่างก่อนเผยแพร่ (`normal / high ("สำคัญ") / urgent ("ด่วนมาก")`, รูปแนบ 1 รูป, และแปลงลิงก์ภายในให้เป็น absolute `https?://` ก่อนส่ง API), ปลดระวาง/นำกลับมาใช้/ลบ/กู้คืน
    - กล่องแจ้งเตือน (`/app/notifications` และแผ่นกระดิ่งบน Header): แท็บ `ทั้งหมด / ยังไม่อ่าน / โรงเรียน` (`group_type=announcement`) + กรองรายกลุ่ม, อ่านรายรายการ/อ่านทั้งหมด, เชื่อม `notificationsStore` (SSE + 30s polling fallback)
    - ตั้งค่าการแจ้งเตือน (`/app/settings` ของนักเรียน และหมวด `ตั้งค่าโรงเรียน` ในพื้นที่ทำงานสำหรับผู้มี `MANAGE_SETTINGS`): Web Push subscribe/unsubscribe, สวิตช์ 5 กลุ่ม + แถวประกาศโรงเรียนแบบล็อกอ่านอย่างเดียว (ไม่ส่ง `"announcement"` ใน `PUT`), และตั้งค่าช่วงเงียบระดับโรงเรียน (`GET/PUT /api/settings/quiet-hours`)
- **เกณฑ์ผ่าน:** เปิดประกาศที่ถูกปลดระวางแล้วไม่พัง; ทดสอบกล้องถูกปฏิเสธสิทธิ์ในหน้า QR; เทียบภาพ `04`, `08`, `09`, `21`, `24`, `25`, `34`, `38`, `39`, `44`

---

### Phase 06 — Dashboards, Moderation, Members/Special Accounts, Rollover & Audit Logs
- **ระดับโมเดล:** Strong / very high
- **แบ่งเป็น 3 Batches:**
  - **Batch 06-A (Dashboards & Content Moderation):**
    - หน้า `ภาพรวม` (`/app/dashboard`): บัตรสรุป 4 ช่อง, กราฟแท่งแนวนอนแยกตามหมวดหลักและระดับงานคงค้าง (`.statsgrid` / `.barline`), กราฟแนวโน้ม/ทราฟฟิกตามสิทธิ์ (`all` vs `teacher` level-scoped ที่ไม่เรียก `/traffic`), และรายการ `สิ่งที่ต้องดูต่อ`
    - หน้า `รายงานเนื้อหา` (`/app/boards/reports`): แท็บ `รอตรวจ / ตรวจแล้ว`, กรองสาเหตุ (`bullying|profanity|spam|privacy|other`), คำสั่ง `ซ่อนเนื้อหา` (ซ่อนคอมเมนต์และลูกหลาน) และ `ยกคำรายงาน`
  - **Batch 06-B (Students, Officers & Special Accounts):**
    - หน้า `สมาชิกและสิทธิ์` (`/app/students`, `/app/users`, `/app/admin/special-accounts`): แท็บ `นักเรียน / เจ้าหน้าที่ / บัญชีพิเศษ` (ซ่อนแท็บบัญชีพิเศษเมื่อไม่ใช่ `is_admin`), ค้นหา/กรองห้อง/ปีการศึกษา/ค้นข้ามปี, เพิ่ม/แก้ไขข้อมูลและบทบาทพร้อมหน้าทบทวนก่อน-หลัง, รีเซ็ตรหัสผ่านชั่วคราว, ดูประวัติรายคน, และจัดการบัญชีบุคลากรพิเศษ
  - **Batch 06-C (Excel Import, Academic Years/Terms, Rollover, Moves, Reconciliation, Handoff & Audit/System):**
    - นำเข้ารายชื่อ Excel (`/app/students/import`): อัปโหลด `.xlsx`, ดูตัวอย่าง Dry-run รายแถว เลือกแถวที่จะนำเข้า (`selected_rows`), ติดตามสถานะงานพื้นหลัง
    - ย้ายห้อง (`/app/students/moves`), ปีการศึกษาและภาคเรียน (`/app/settings/years*`, `/app/settings/terms` พร้อมขั้นตอนเตรียมเปิดปีใหม่ที่เชื่อมเครื่องมือจริงทั้ง 6 ขั้น), เลื่อนชั้น (`/app/students/promote`), กระทบยอดรายชื่อ (`/app/students/reconciliation`), ส่งมอบเรื่องค้างที่ผู้รับหมดวาระ (`/app/issues/orphaned`), บันทึกการทำงานแบบ keyset cursor (`/app/audit-logs`), และหน้าสถานะเซิร์ฟเวอร์สำหรับแอดมิน (`/app/system` ด้วย primitives ชุดใหม่)
- **เกณฑ์ผ่าน:** ใช้ข้อมูลสังเคราะห์ทั้งหมด; ตรวจทุกประตูคู่ (`MANAGE_STUDENTS` + `requiresCouncil` vs `isAdmin`); เทียบภาพ `35`–`37`, `40`–`43`

---

### Phase 07 — Public Landing, Auth, Profile/Password, Playbooks & Remaining Inferred Screens
- **ระดับโมเดล:** Medium / medium-high (ยกระดับเป็น Strong เมื่อแตะ auth/redirect flow)
- **ขอบเขต:**
  - สร้างหน้าสาธารณะและพิสูจน์ตัวตนใหม่ด้วยระบบดีไซน์ v2: `Landing` (`/` — ใช้เฉพาะสถิติและประกาศจาก `/api/v1/public/*` ห้ามเปิดข้อมูลภายใน), `Login` (`/login` — คง `safeRedirect` และบังคับเปลี่ยนรหัสเมื่อ `mustChangePassword`), `ChangePassword` (`/app/profile/password`), `SsoLogout` (`/app/sso/logout`)
  - สร้างหน้าบัญชีและคู่มือ: `Profile` (`/app/profile` — รองรับทั้งบัญชีนักเรียนและ fallback สำหรับบัญชีพิเศษ `account_type='special'` ที่ไม่มีแถวใน `students`!), `ProfileEdit` (`/app/profile/edit` + อัปโหลดรูปโปรไฟล์ 1 รูป), `More` (`/app/more`), `PlaybooksCatalog` (`/app/playbooks` — 6 เล่มเดิม), `PlaybookReader` (`/app/playbooks/:id` — เครื่องอ่านรายหน้าพร้อมจำหน้าที่อ่านค้าง), และแบนเนอร์ติดตั้ง PWA (`PvInstallBanner` ผูกกับ `src/pwa.ts` เดิม)
  - บันทึกภาพหน้าจอทุกหน้าที่ไม่มีต้นแบบตรง (Inferred Screens) เพื่อตรวจรับแยกชัดเจน
- **เกณฑ์ผ่าน:** ทดสอบ deep link ก่อน login → บังคับเปลี่ยนรหัส → เข้าถึงหน้าปลายทางเดิมครบ; เทียบภาพ `26`, `45` และตรวจชุด Inferred Captures

---

### Phase 08 — Independent Full Audit, Legacy Presentation Removal & Release Readiness
- **ระดับโมเดล:** Strong with vision / very high
- **ขอบเขต:**
  1. ตรวจกราฟการ import ทั้ง `frontend/src/**` ยืนยันว่าไม่มีไฟล์ใดอ้างถึง `src/layouts/MainLayout.vue`, `src/components/**` เดิม, `src/views/**` เดิม หรือคลาสธีมเก่า
  2. ถอดไฟล์แสดงผลเก่าที่ถูกแทนที่ครบแล้ว ถอดสวิตช์ `?ui=legacy` อัปเดต unit/component/e2e specs ที่ผูกกับ DOM เก่าให้ชี้ `data-testid` ของ v2 โดยไม่ลดความเข้มของเทสต์
  3. รันชุดทดสอบเต็มรูปแบบ: `type-check`, `lint`, `test:unit`, `build`, `docs:build`, Playwright E2E ข้ามบทบาทและขนาดจอ, และ `compare-visual.mjs` ครบทุกเป้าหมาย
  4. จัดทำรายงานเปรียบเทียบภาพ (Reference / Actual / Diff), รายงาน API Regression, รายการความสามารถ Class C ที่ปิดไว้ตามจริง และคู่มือ Rollback (`./rollback.sh <image-tag>` / git revert plan) โดย **ไม่ deploy อัตโนมัติขึ้น Production**
