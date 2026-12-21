# PIRIvoice UI Rewrite — Visual Reference & Comparison Harness

ชุดเครื่องมือตรวจวัด DOM, CSS และเปรียบเทียบภาพหน้าจอสำหรับงาน **Full Frontend UI Rewrite** ตามเกณฑ์ใน `~/reports/PIRIvoice-Rewrite-Kit/START-HERE.md` โดยไม่แตะต้องซอร์สโค้ดแอปพลิเคชันและไม่เพิ่ม dependency ใน `frontend/package.json`

## โครงสร้างไฟล์

- `targets.json` — นิยามเป้าหมาย 46 สถานะ × 5 ขนาดหน้าจอ (`390×844`, `1366×768`, `320×740`, `768×1024`, `1366×650`) และคู่พิกัดสองฝั่งของ CSS Breakpoint ทั้ง 6 จุด (`365/366`, `480/481`, `760/761`, `945/946`, `1080/1081`, `1100/1101`)
- `capture-reference.mjs` — สกัดค่า Computed CSS, Bounding Rectangles และจับภาพต้นแบบแบบ Immutable จาก `~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-Lite.html` เท่านั้น
- `reference-metrics.json` — ฐานข้อมูลค่าตัวเลข CSS Tokens, พิกัดกล่อง DOM (`x, y, width, height`) และผลตรวจ Breakpoint จากไฟล์ต้นแบบ
- `compare-visual.mjs` — รันเปรียบเทียบหน้าเว็บจริง (`--base-url=...`) กับภาพต้นแบบ สร้างภาพ `actual`, `diff` และ `side-by-side (Ref | Actual | Diff)` พร้อมตรวจเกณฑ์คลาดเคลื่อนเรขาคณิต `2 CSS px`

> **กฎเหล็ก (`START-HERE.md`)**  
> ห้ามใช้แอปที่พัฒนาขึ้นใหม่สร้างภาพทับโฟลเดอร์ `reference/` เด็ดขาด ภาพใน `reports/screenshot_capture/out/ui-rewrite/reference/` ต้องมาจาก `PIRIvoice-Lite.html` เท่านั้น

## คำสั่งใช้งาน

```bash
# 1. สร้างภาพต้นแบบ Immutable Reference + reference-metrics.json (รันใน Phase 00 แล้ว)
node reports/ui_rewrite_visual/capture-reference.mjs

# 2. ทดสอบความแม่นยำของท่อเปรียบเทียบ (Self-test: ต้องได้ 0 px diff และ 0 geometry violation)
node reports/ui_rewrite_visual/compare-visual.mjs --self-test

# 3. เปรียบเทียบหน้าเว็บ Vue จริงใน Phase 01–08
node reports/ui_rewrite_visual/compare-visual.mjs --base-url=http://localhost:5173 --phase=01
node reports/ui_rewrite_visual/compare-visual.mjs --base-url=http://localhost:5173 --only=01-student-home
```

ผลลัพธ์ภาพทั้งหมดจะถูกเก็บไว้ใน `reports/screenshot_capture/out/ui-rewrite/` (อยู่ใน `.gitignore` เดิมของโปรเจกต์แล้ว):
- `reference/` — ภาพต้นแบบจาก `PIRIvoice-Lite.html` (ห้ามเขียนทับจากแอปจริง)
- `actual/` — ภาพจากแอปจริงในการรันรอบล่าสุด
- `diff/` — ภาพ `--diff.png` และ `--sbs.png` (Reference | Actual | Diff)
- `comparison-report.json` — รายงานจำนวนพิกเซลที่ต่างกันและรายการ DOM selector ที่คลาดเคลื่อนเกิน `2 CSS px`
