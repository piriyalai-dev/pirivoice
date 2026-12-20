# 04 · ตารางความเข้ากันได้ของ API และสัญญาข้อมูล (API Compatibility Matrix)

ตรวจสอบจาก `backend/main.py`, `backend/routers/*.py`, `backend/models/*.py`, `backend/services/*.py` และ `frontend/src/services/*.ts` ณ คอมมิต `f0efd8d` (รวม **111 HTTP Endpoints** ใน `backend/routers/` + `GET /health`) เทียบกับทะเบียนผลกระทบใน `PIRIvoice-UX-Contract.md` หัวข้อ 08

---

## 1. 🚨 14 กับดักสัญญา API ที่ต่างจาก HTML ต้นแบบ (ต้องยึด Backend จริง 100%)

| # | จุดที่ HTML ต้นแบบจำลองไว้ | ความจริงใน Backend ปัจจุบัน (ห้ามเดาผิด) | หลักฐานในซอร์สโค้ด |
|---|---|---|---|
| 1 | `VIEW_AUDIT_LOGS` (พหูพจน์) ในเอกสาร UX §05 | ชื่อสิทธิ์จริงคือ **`VIEW_AUDIT_LOG`** (เอกพจน์) | `backend/core/rbac.py:22`, `config/roles.json:48`, `services/audit_service.py:76` |
| 2 | เดาว่าหน้าแรกเรียก `/api/home` | Endpoint จริงคือ **`GET /api/home/summary`** | `backend/routers/home_router.py:30`, `frontend/src/services/home.ts:6` |
| 3 | Draft แจ้งเรื่องใช้ชื่อ `sub` / `subcategory` และ `dest` / `destination` | `POST /api/issues` รับฟิลด์ชื่อ **`main_category`**, **`category`** (แทนหมวดย่อย) และ **`requested_destination`** (`"normal" \| "talk" \| "vote"`) | `backend/models/issue_schemas.py:9-24` |
| 4 | อนุมัติคำขอขึ้นบอร์ดให้เขียนหัวข้อ/เนื้อหาสาธารณะแยก และเปิดเคสค้างไว้ติดตามต่อ | `POST /api/issues/{id}/approve-to-public` รับเฉพาะ `{ board_type, vote_choices?, allow_comments }` โดย **คัดลอก `issue.title` และ `issue.description` ตรง ๆ**, ไม่คัดลอกรูปเคส และ **เปลี่ยนสถานะเรื่องเป็น `resolved` ทันที** (ไม่ต้องกด `accept` ก่อนก็อนุมัติได้) | `backend/models/issue_schemas.py:103-131`, `services/issue_service.py:424-465` |
| 5 | ความสำคัญประกาศเป็นตัวเลข `0/1/2` หรือ `important` และลิงก์เป็นเลข index กิจกรรม | `priority` เป็นสตริง **`"normal" \| "high" \| "urgent"`** (จับคู่ `"high"` = `"สำคัญ"`) และ `link` **ต้องขึ้นต้นด้วย `http://` หรือ `https://` เท่านั้น** (ส่ง path สั้น `/app/events/2` จะโดน 422 — ต้องต่อ `window.location.origin` ก่อนส่ง!) | `backend/models/announcement_schemas.py:16-35` |
| 6 | รายงานได้ทั้งโพสต์และคอมเมนต์ พร้อมเหตุผล `harassment` | Backend รองรับ **เฉพาะการรายงานคอมเมนต์** (`POST /api/boards/{bid}/comments/{cid}/report`) และค่า enum คือ **`"bullying" \| "profanity" \| "spam" \| "privacy" \| "other"`** | `backend/models/board_schemas.py:18`, `routers/boards.py:255` |
| 7 | โพสต์แนบได้ 6 รูป, คอมเมนต์โพสต์ 3 รูป, คอมเมนต์ในเรื่องแนบรูปได้ | • **เรื่องที่แจ้ง (`issue_images`)**: แนบได้สูงสุด **3 รูป `report` + 3 รูป `progress`** (`POST /api/issues/{id}/images`)<br>• **บอร์ด / คอมเมนต์บอร์ด / ประกาศ / กิจกรรม / โปรไฟล์ (`media_images`)**: แนบได้ **สูงสุด 1 รูปต่อรายการ** (`uq_media_single_cover` อัปโหลดซ้ำจะแทนที่รูปเดิม) และคอมเมนต์บอร์ดต้องมีข้อความ `body >= 1 ตัวอักษร` ก่อนจึงอัปโหลดรูปตามหลังได้<br>• **คอมเมนต์ในเรื่อง (`issue_comments`)**: **ไม่รองรับรูปแนบ (0 รูป)** — ต้องซ่อนปุ่มเลือกรูปในช่องตอบของเรื่อง | `backend/core/config.py:72-74`, `services/media_policies.py:249-269`, `routers/issue_router.py:210,470` |
| 8 | การ์ดโหวตในฟีดแสดงตัวเลือกและกดโหวตได้ทันทีจากรายการ | `GET /api/boards` (`BoardSummaryOut`) **ไม่มี `choices`, `my_vote_choice_id` และไม่มีตัวอย่างคอมเมนต์** (มี `cover_image`, `reaction_counts`, `my_reaction`, `comment_count`, `share_count`, `total_votes`) — **ห้ามยิง `GET /api/boards/{id}` รายการ์ด** เพราะเกิด N+1 และทำให้ `view_count` บวกปลอม! ให้แสดงปุ่มกดเปิดรายละเอียดเพื่อโหวต | `backend/models/board_schemas.py:107-130`, `routers/boards.py:98` |
| 9 | ติ๊กเช็กลิสต์ขั้นตอนย้อนกลับได้ และสวิตช์เช็กอินกิจกรรมเปิด-ปิดย้อนกลับได้ | ทั้งสองคำสั่งเป็น **One-Way Mutation**: `PATCH /api/issues/{id}/steps/{sid}/complete` ติ๊กเสร็จแล้วถอนไม่ได้ และ `POST /api/events/{id}/check-in` เช็กอินแล้วยกเลิกไม่ได้ | `backend/routers/issue_router.py:404`, `routers/event_router.py:314` |
| 10 | ตั้งเวลานับถอยหลังจำกัด `1–30` วัน | Backend รับ `estimated_days` ได้ `1..365` วัน (ใน UI ตั้งค่าเริ่มต้น 3 วัน และให้เลือก/กรอกตามช่วงที่เหมาะสมได้โดยไม่ขัด API) และผู้รับงานที่ไม่ใช่แอดมิน/ครูประจำชั้น **ต้องกด `/accept` ก่อน** จึงจะเพิ่มขั้นตอน/ส่งต่อ/ปิด/ปฏิเสธได้ | `backend/models/issue_schemas.py:85`, `services/issue_service.py:99-113` |
| 11 | คิวรับเรื่องกรองตามฝ่ายของรองหัวหน้าห้องและสภาให้อัตโนมัติจากเซิร์ฟเวอร์ | `GET /api/issues?received=true` กรองระดับพีระมิด (`room` / `level` / `council`) และห้อง/ระดับชั้นที่เซิร์ฟเวอร์ แต่ **ไม่กรอง `category` ตาม `responsibilities` ให้อัตโนมัติ** — หน้าบ้านต้องส่ง `?category=...` เป็นค่ากรองเริ่มต้นตามหน้าที่ของผู้ใช้ (และสลับดูทุกหมวดในระดับตนเองได้หากต้องการ) | `backend/services/issue_service.py:919-977` |
| 12 | กลุ่มแจ้งเตือนชื่อ `ann` และ `emergency` | `GROUP_TYPES` จริงมี 6 ค่า: **`issue_mine`, `issue_received`, `board`, `report`, `announcement`, `event`** ส่วน `PUT /api/notifications/preferences` รับเฉพาะ **5 ค่าแรก (ห้ามส่ง `"announcement"` มิฉะนั้นได้ 422)** | `backend/services/notification_service.py:34-35` |
| 13 | หน้าแรกรู้ว่านักเรียนคนไหนอยู่ทีมแปรอักษร Pixel และมีนัดซ้อมเมื่อไร | Backend ของ PIRIvoice **ไม่มีข้อมูลสมาชิกหรือตารางซ้อมของ Pixel Stand** มีเฉพาะ `POST /api/sso/ticket` เพื่อส่งตัวตนข้ามเว็บ (`PIXEL-02` = Class C) — ห้ามสร้างแบนเนอร์นัดซ้อมปลอมบนหน้าวันนี้ | `backend/routers/sso_router.py:24` |
| 14 | บัญชีครู/แอดมินทุกคนมีข้อมูลใน `/api/students/me/profile` | บัญชี `users.account_type = 'special'` (Migration 033 เช่น บัญชีครู/แอดมินที่สร้างใหม่หรือ seed) ไม่มีแถวในตาราง `students` ทำให้ `GET /api/students/me/profile` ตอบ `404` (และ `issue_service.py` บางจุดยังอ่านบทบาทจาก `students` อย่างเดียว) — หน้าโปรไฟล์ใน `v2` ต้องรองรับ `404` แล้วแสดงข้อมูลจาก `authStore.user` ได้อย่างราบรื่น | `backend/services/student_service.py:725`, `services/issue_service.py:75,119,336` |

---

## 2. การจำแนกทะเบียนผลกระทบ API (UX Contract §08 — Class A / B / C Verification)

- **Class A** = ใช้ Endpoint และ Payload เดิมได้ตรงตัว 100%
- **Class B** = ใช้ Endpoint เดิมได้ทั้งหมด แต่ต้องระวังชื่อฟิลด์ ขีดจำกัดไฟล์ หรือจำนวน Request (ป้องกัน N+1)
- **Class C** = ความสามารถที่ Backend ยังไม่มี Endpoint/ตารางรองรับ **ห้ามสร้าง UI หลอกผู้ใช้ในงาน UI Rewrite นี้** (ตามกฎ repo ข้อ 11 และ `START-HERE.md`)

| รหัส UX | รายการความสามารถ | ระดับที่ตรวจพบ | แนวทางเชื่อมระบบใน `src/v2/` |
|---|---|---|---|
| **UI-01** | โครงหน้าจอ Responsive + สวิตช์โหมด นักเรียน/พื้นที่ทำงาน | **A** | ใช้ `authStore.user` จาก `GET /api/auth/me` สลับมุมมองใน client state โดยไม่ยิง API เปลี่ยนสิทธิ์ |
| **UI-02** | Wizard แจ้งเรื่อง 3 ขั้น + เลือกปลายทางล่วงหน้า | **A** | ส่ง `POST /api/issues` (`main_category`, `category`, `title`, `description`, `is_anonymous`, `requested_destination`) 1 ครั้ง + `POST /api/issues/{id}/images` 1 ครั้งเมื่อมีรูป |
| **UI-03** | แกลเลอรีรูป ย่อ/ขยาย Lightbox และหน้าตรวจสอบก่อนส่ง | **A** | ใช้ `thumb_url` (480px WebP) ในการ์ด/รายการ และ `url` (≤1600px WebP) ใน Lightbox (Signed URL อายุ 15 นาที) |
| **MEDIA-01** | ตัวเลือกรูป บีบอัด อัปโหลด ลบ และ Retry รายรูป | **B** | ใช้ `PvAttachmentPicker` ตัวเดียวกันแต่กำหนดเพดานตามระบบจริง: เรื่อง=3 รูป (`report`)/3 รูป (`progress`), บอร์ด=1 รูป, คอมเมนต์บอร์ด=1 รูป (ต้องมีข้อความ), ประกาศ=1 รูป, กิจกรรม=1 รูป, โปรไฟล์=1 รูป, คอมเมนต์เรื่อง=0 รูป |
| **FEED-01** | หน้าวันนี้รวมประกาศ กิจกรรมใกล้ปิด โหวต และบอร์ด | **B** | เรียก `GET /api/home/summary` + `GET /api/boards?limit=20` (และ `GET /api/bookmarks?entity_type=board&limit=100` เมื่อต้องแสดงไอคอนบันทึกไว้) — รวมสูงสุด 3 GET ตอนเปิดหน้า ไม่มี N+1 ต่อการ์ด |
| **FEED-02** | Cursor เดียวรวมข้ามชนิดข้อมูล / Personalization ถาวร | **C (ปิดไว้)** | ไม่ทำ cursor ปลอมข้ามตาราง; แท็บ `สำหรับฉัน` จัดลำดับจากบล็อกจริงของ `/api/home/summary` + รายการบอร์ดล่าสุดอย่างตรงไปตรงมา |
| **BOARD-01** | รีแอ็กชัน แชร์ บันทึก คอมเมนต์ และโหวต | **B** | รีแอ็กชัน 5 แบบ + แชร์ + บันทึก กดได้จากการ์ดทันที; ส่วนตัวเลือกโหวตและคอมเมนต์ซ้อนให้กดเปิด `BoardDetail` (`GET /api/boards/{id}`) เพื่อไม่ยิง N+1 |
| **BOARD-02** | สร้างโพสต์ทันที vs ป้ายย่อย/ติดตามโพสต์/ซ่อนเฉพาะตน/รายงานโพสต์ | **B (สร้างข้อเสนอ) / C (ที่เหลือ)** | • **เปิดใช้ (B)**: ปุ่ม `เขียนโพสต์ (เสนอไอเดีย)` ส่งเข้า `POST /api/boards/suggestions` เผยแพร่ทันที ส่วน `ขอเปิดพูดคุย/โหวต` ส่งเข้า `POST /api/issues`<br>• **ไม่สร้าง UI ปลอม (C)**: ไม่แสดงป้ายย่อย `ถามเพื่อน/ชวนคุย` ที่ไม่มีใน DB, ไม่ทำปุ่ม `ติดตามโพสต์` แยกจาก `บันทึกไว้`, ไม่ทำ `ซ่อนโพสต์เฉพาะฉัน`, และรายงานได้เฉพาะคอมเมนต์ |
| **CASE-01** | คิวงานตามบทบาท สถานะ และการนับถอยหลัง | **B** | ใช้ `GET /api/issues?received=true` พร้อมตัวกรอง `status`, `main_category`, `category`, `q`; บังคับรับเรื่องก่อนจัดการขั้นตอน/ส่งต่อ/ปิด; ซ่อนปุ่มรับเรื่องเมื่อตนเองเป็นผู้แจ้ง |
| **CASE-02** | แยกข้อความสาธารณะตอนอนุมัติขึ้นบอร์ด & เปิดเรื่องค้างไว้ vs บังคับเหตุผลปฏิเสธ | **C (แยกข้อความ/เปิดค้าง) / A (เหตุผลปฏิเสธ)** | • **บังคับกรอกเหตุผลปฏิเสธ (A)**: บังคับ `min_length` ในฟอร์มก่อนเรียก `POST /api/issues/{id}/cancel`<br>• **อนุมัติขึ้นบอร์ด (ยึด Backend จริง)**: แจ้งผู้ใช้อย่างซื่อสัตย์ใน `PvApproveBoardSheet` ว่าระบบจะนำหัวข้อและรายละเอียดไปเปิดบอร์ด (ไม่คัดลอกรูปเคส) และเปลี่ยนสถานะคำขอเป็น `แก้ไขเสร็จ (เผยแพร่แล้ว)` |
| **ANN-01** | ประกาศตามระดับความสำคัญ + ลิงก์ปลายทาง | **A / B** | ใช้ `priority: "normal" \| "high" \| "urgent"` และแปลงลิงก์ภายในแอปเป็น URL เต็ม (`${location.origin}/app/...`) ก่อนบันทึก |
| **NOTIFY-01** | กระดิ่ง Badge อ่านแล้ว ตั้งค่ากลุ่ม และช่วงเงียบ | **A / B** | เชื่อม `GET /api/notifications`, `/unread-count`, `POST /read`, SSE `/stream`, `/preferences` (5 กลุ่ม), `/push/*` และ `/api/settings/quiet-hours` |
| **NOTIFY-02** | Fanout ทุกประกาศปกติ / เลือกห้องเป้าหมาย / ตั้งเวลาหมดอายุ | **C (ปิดไว้)** | ปัจจุบันประกาศ `urgent` fanout แจ้งเตือน+Push ทั้งโรงเรียนอัตโนมัติอยู่แล้ว ส่วนประกาศปกติแสดงในหน้าวันนี้และแท็บประกาศ ไม่สร้างตัวเลือกเจาะจงห้องหรือวันหมดอายุที่ Backend ไม่มี |
| **PIXEL-01** | เปิดระบบแปรอักษร Pixel ผ่าน SSO | **A** | แผ่น Pixel นำเข้าสู่ `/app/sso/pixel` ซึ่งขอ `POST /api/sso/ticket` และฝัง `<iframe>` พร้อมรับ `postMessage` ตามสัญญาเดิมครบถ้วน |
| **PIXEL-02** | แสดงการ์ดนัดซ้อม Pixel เฉพาะคนที่มีหน้าที่ | **C (ปิดไว้)** | ไม่แสดงแบนเนอร์นัดซ้อมสมมติบนหน้าวันนี้ของจริง เก็บทางเข้า Pixel ไว้ใน `ระบบโรงเรียน` (Left Rail / แผ่นทางลัด / ของฉัน) ตามกฎ fallback ใน UX Contract §07 |
| **STAFF-01** | จัดการสมาชิก บัญชีพิเศษ กิจกรรม ปีการศึกษา เลื่อนชั้น แดชบอร์ด Audit และ Monitor | **A / B** | เชื่อมครบทุก Endpoint เดิม (ระวัง `:student_id` ใน `/api/students/*` คือ `students.id` PK ไม่ใช่ `users.id` และ `/api/audit-logs` ใช้ `cursor` keyset pagination) |
| **STAFF-02** | เพิ่มสิทธิ์ใหม่ให้ครูอัตโนมัติ / โอนงานอัตโนมัติตอนเลื่อนชั้น | **C (ปิดไว้)** | ยึดสิทธิ์จริงจาก `/api/auth/me` และใช้หน้า `/app/issues/orphaned` มอบหมายงานค้างด้วยคนตามการออกแบบของ Backend |

---

## 3. Baseline จำนวน API Calls ต่อหน้าหลัก (ห้ามถอยหลังเกิด Request Fan-Out)

| หน้าจอ | Endpoint ที่เรียกเมื่อเปิดหน้า (Cold Load) | จำนวน Request สูงสุดที่อนุญาต | กฎป้องกัน Request Fan-Out |
|---|---|---|---|
| **App Shell Bootstrap** (`/app/*` ครั้งแรก) | `GET /api/auth/me`, `GET /api/notifications/unread-count`, `GET /api/notifications/stream` (SSE 1 เส้น) | 2 GET + 1 SSE | ใช้ `notificationsStore` เดียวทั้งแอป ห้าม view ย่อยเปิด SSE หรือ poll ซ้ำ |
| **วันนี้ (`PvTodayView`)** | `GET /api/home/summary`, `GET /api/boards?limit=20`, `GET /api/bookmarks?entity_type=board&limit=100` | ≤ 3 GET | ห้ามยิง `GET /api/boards/{id}` หรือ `GET /api/bookmarks/status` รายการ์ด; ข้อมูลคอลัมน์ขวา (`นัดของฉัน`, `ประกาศโรงเรียน`) ดึงจาก `/api/home/summary` ชุดเดียวกัน |
| **พูดคุย (`PvBoardsView`)** | `GET /api/boards?limit=20&offset=0...`, `GET /api/bookmarks?entity_type=board&limit=100` (ใช้ cache ร่วมกับหน้าวันนี้) | 1–2 GET | เปลี่ยนแท็บประเภทส่ง `?board_type=` 1 ครั้ง; ค้นหาใช้ debounce ≥ 300ms |
| **รายละเอียดบอร์ด (`PvBoardDetailView`)** | `GET /api/boards/{id}`, `GET /api/bookmarks/status?entity_type=board&entity_id={id}` | 2 GET | คอมเมนต์ ตัวเลือกโหวต รีแอ็กชัน และรูปแนบมาครบใน `BoardDetailOut` ก้อนเดียวแล้ว |
| **เรื่องของฉัน / คิวรับเรื่อง** | `GET /api/issues?mine=true...` หรือ `GET /api/issues?received=true...` | 1 GET (+1 เมื่อสลับนับยอดจบแล้วถ้าแยกตัวกรอง) | ห้ามยิง `GET /api/issues/{id}` หรือ `/images` รายแถวในตารางคิว |
| **รายละเอียดเรื่อง (`PvIssueDetailView`)** | `GET /api/issues/{id}`, `GET /api/issues/{id}/images`, `GET /api/bookmarks/status?entity_type=issue&entity_id={id}` | 3 GET | ไทม์ไลน์ เช็กลิสต์ เวลานับถอยหลัง และคอมเมนต์อยู่ใน `IssueOut` ก้อนเดียวแล้ว |
| **กิจกรรม (`PvEventsView`)** | `GET /api/events/public?scope=upcoming&limit=50` | 1 GET | `my_registration_status` ติดมากับแต่ละแถวแล้ว ห้ามยิง `/my-registration` รายการ์ด |
| **ภาพรวม (`PvDashboardView`)** | `GET /api/dashboard/summary` (+ `GET /api/dashboard/traffic` และ `GET /api/boards/reports?status=open&limit=1` เฉพาะขอบเขตระดับโรงเรียน) | 1–3 GET | บัญชี `teacher` (ขอบเขตระดับชั้น) เรียกเฉพาะ `/summary` 1 ครั้งเพื่อไม่ให้โดน `403` จาก `/traffic` |
