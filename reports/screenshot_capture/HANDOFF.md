# HANDOFF — งานคู่มือ PIRIvoice (.odt) + แคปหน้าจอ

> อัปเดต: 30 พ.ย. 2026 · ใช้ต่อในแชทใหม่ได้ทันที

## 1. สถานะปัจจุบัน

| รายการ | สถานะ |
|---|---|
| สคริปต์สร้างเล่ม | ✅ `reports/build_odt.py` (ODF ตรงด้วย lxml+zipfile+Pillow) |
| อัปเดตสารบัญ + PDF | ✅ `reports/odt_update_indexes.py` (UNO) |
| เล่มล่าสุด | **263 หน้า** · A4 · ระยะขอบ 3.0/2.0/2.5/2.0 ซม. |
| ฟอนต์ | TH Sarabun New (Regular/Bold) ฝังใน PDF จริง |
| สารบัญ / ภาพ / ตาราง | 313 / 98 / 66 รายการ (อัปเดตอัตโนมัติ) |
| กล่องหมายเหตุ | ย่อหน้าพื้นขาว + ตัวหนา (ไม่มีแถบสี) |
| ข้อความใน `` `...` `` | แสดงเป็น **ตัวหนา** (ไม่ใช้ monospace) |
| วงกลมครบตามบท | **63 / 64 ภาพที่มีรายการหมายเลข** (เหลือ `dashboard-activity-chart` — รอ deploy) |
| ไฟล์ส่งมอบ | `reports/คู่มือการใช้งานระบบ_PIRIvoice.odt` + `.pdf` · สำเนาใน `~/reports/` |

## 2. เครื่องมือแคป (ใช้ต่อ)

```bash
CHROME_PATH=$(ls -d ~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome | tail -1) \
  node reports/screenshot_capture/capture.mjs --all            # ทั้งหมด
  node reports/screenshot_capture/capture.mjs user/home        # เป้าหมายเดียว
```

- targets อยู่ใน `reports/screenshot_capture/targets.json`
- ผลลัพธ์ PNG → `out/` · สถานะอยู่ `out/_status.json` (`ok` = วงกลมครบ)
- **ตรวจ contact sheet ก่อนทับไฟล์จริงเสมอ** แล้วค่อย copy เป็น `.webp` (quality 82) ลง `docs/assets/screenshots/`

ความสามารถของ target:
`user` · `anon` · `path` · `width` (760 สำหรับแอดมิน) · `height` · `wait`
`click` (`text=`, `button:has-text()`, `js:ข้อความ`, ลงท้าย `|last`) ·
`type` · `setFiles` · `scrollFirst` · `scrollToText` + `scrollAdjust` · `replace` · `setToken` · `afterWait`
`marks`: `{text|sel|selText|selN|selAll, n, box, radius, at, within}`
(`at`: `left` · `outside-left` · `outside-right` — ใช้กับข้อความล้วนไม่ให้วงทับตัวอักษร)

## 3. สถานะหลังปิดรอบแคป (30 พ.ย. 2026)

**แคปใหม่ + วงครบรอบนี้ 20 ภาพ** (ตรวจ contact sheet + DEBUG_MARKS ทุกใบ):

| กลุ่ม | รูป (จำนวนหมายเลข) |
|---|---|
| admin แดชบอร์ด | `dashboard-overview` (5) · `dashboard-categories` (4) · `dashboard-issue-trend` (1) · `dashboard-system` (3) · `dashboard-traffic` (4) · `dashboard-login-chart` (1) |
| admin อื่น | `users-list` (4) · `terms-list` (5) · `term-new` (5) |
| user บอร์ด | `boards` (2) · `board-vote` (4) · `board-comment` (4) · `new-suggestion` (5) |
| user กิจกรรม | `events-list` (2) · `event-detail` (3) |
| staff เรื่อง | `issue-in-progress` (3) · `issue-escalated` (3) · `issue-pending` (2) · `issue-approve` (3) |
| staff บอร์ด | `moderation-queue` (4) |

**เหลือ 1 ภาพ: `admin/dashboard-activity-chart`**
- สาเหตุ: Legend แผนภูมิวงกลมแสดง `READ_PUBLIC_BOARDS` เป็นชื่อดิบอังกฤษ
- แก้แล้วใน PR #169 (merge เข้า main แล้ว: `bd41e30`) — เติมป้ายทั้ง backend/frontend
- **ยังไม่ deploy staging** เพราะต้องมีคำอนุญาตจากเจ้าของเครื่อง (`ssh pirivoice-prod`)
- หลัง deploy: `node reports/screenshot_capture/capture.mjs admin/dashboard-activity-chart.webp`
  → ตรวจภาพ → แปลง WebP → rebuild เล่ม

> หมายเหตุ: บท 7.1 ปรับให้เหลือ 2 หมายเลข (ถอด "รูปปกบนการ์ด" ออกเพราะข้อมูลตัวอย่างไม่มีรูปปก)
> และบท 15.1 ปรับข้อความสถานะว่างให้ตรง UI ("ไม่มีรายงานค้าง")

## 4. ข้อมูล staging ที่แก้ไว้แล้ว (ตามที่เจ้าของเครื่องอนุญาต)

- ให้สิทธิ์ `is_admin` + permissions ครบกับ `e2ehead` / `e2eadm`
- แก้ชื่อเรื่องทดสอบ: `gggg` → "ขอพัดลมเพิ่มในห้องเรียน", `คิดว่างบโรงเรียนไปไหนหมด` → "ขอถังน้ำดื่มเพิ่มบริเวณอาคาร 3", `ทดสอบอัตโนมัติ…` → ข้อความจริง, `เทส`/`abc`/หัวข้อไม่สุภาพ
- ล้างข้อความทดสอบใน `notifications` (เช่น `[PR4 verify]`, `E2E e2ehead`, อีโมจิที่ขึ้นเป็นกล่อง)
- กระทู้ 2 ใช้ "ผมอยากให้มีการทัศนศึกษา" + แก้คำผิด `ตอนนนั้น`/`รึปล่าว`
- สร้างเรื่องทดสอบ 38 (pending) / 39 (in_progress) / 40 (escalated) — ไม่ระบุตัวตน ไม่มีรูป
- แก้ `main_category`/`category` ของ 38/39/40 ที่ค้างเป็นค่าไม่จริง `ecc` (ทำ UI ขึ้น "· ecc"
  เหนือหัวเรื่อง) เป็น `suggestion/academic` (38, 40) และ `report/complaint` (39) — 27 พ.ย. 2026
  ⇒ แคป `issue-pending` · `issue-in-progress` · `issue-escalated` · `issue-add-step` ·
  `issue-accept-dialog` · `issue-close` · `my-issues-filter` ใหม่ให้ไม่มีอักขระค้าง
- สร้างรายงานความคิดเห็น 4 รายการ (2 open · 1 resolved · 1 dismissed)
- สร้างกิจกรรม 4 (กีฬาสี 2569) + ผู้ลงทะเบียน (ยังอยู่บน staging — ลบได้เมื่อไม่ใช้)
- **30 พ.ย. 2026:** เปลี่ยนชื่อบัญชี e2e เป็นชื่อจริง → `นาย ภาคิน ใจดี` (e2estu) ·
  `นางสาว พิมพ์ชนก แสงทอง` (e2ecou) · `นาย ธนกฤต ศรีสุข` (e2ehead) · `นาง วราภรณ์ บุญมี` (e2eadm)
  (avatar/คำนำหน้าถูกต้อง ไม่ต้อง `replace` ชื่อ E2E อีก)
- issue 34 → `requested_destination='talk'` (ใช้ทั้งภาพ 12.11 และ 12.12)
- issue 36 → เพิ่ม 2 ขั้นตอน (ทำเสร็จ 1) + แก้คำอธิบายเป็นเรื่องจริง + **ลบรูปทดสอบ 4 รูป**
  (ลายตารางหมากรุก) ที่ทำให้ภาพ 12.4 รก
- ปิดรายงานค้าง 2 รายการ (dismiss) ⇒ คิว "รอจัดการ" ว่างจริง ใช้ภาพสถานะว่างของ 15.1
- อัปโหลดภาพปก: บอร์ด 7 (แยกขยะ) + กิจกรรม 4 (กีฬาสี) · คอมเมนต์บอร์ด 7 สองรายการ

## 5. ข้อควรระวัง

- รูปที่วงกลมไม่ครบ **ห้ามทับของเดิม** — บทอ้าง "หมายเลข 1–4" จะชี้ผิด
- ตรวจ `out/_status.json` + contact sheet ทุกครั้ง
- `python3 reports/build_odt.py` จะอัปเดตสารบัญและ export PDF เอง (ต้องมี LibreOffice + python3-uno)
- ถ้าไฟล์ `.odt` ค้าง lock (`reports/.~lock.*`) ให้ลบก่อนรัน
- ทุกงานต้องเข้า branch + PR (ห้ามคอมมิตเข้า `main` ตรง)

## 6. คำสั่งที่ใช้บ่อย

```bash
python3 reports/lint_manual.py reports/formal-manual      # ตรวจคำ/โครงสร้าง (ต้อง 0 error)
python3 reports/build_odt.py                              # สร้างเล่ม + PDF
pdfinfo reports/คู่มือการใช้งานระบบ_PIRIvoice.pdf | grep Pages
pdffonts reports/คู่มือการใช้งานระบบ_PIRIvoice.pdf         # ต้องเห็น THSarabunNew
```
