# PIRIvoice · Full Frontend UI Rewrite (Engineering Reference)

เอกสารชุดนี้เป็น **แหล่งความจริงทางวิศวกรรมประจำโปรเจกต์ (Project-Local Persistent Documentation)** สำหรับงานสร้างชั้นแสดงผลใหม่ทั้งหมด (Full Presentation-Layer Replacement) ของ PIRIvoice โดยอ้างอิงต้นแบบที่อนุมัติแล้วใน `~/reports/PIRIvoice-Rewrite-Kit/`:

1. `~/reports/PIRIvoice-Rewrite-Kit/START-HERE.md` — กติกาหลัก แผน 9 เฟส (Phase 00–08) และเกณฑ์ตรวจรับภาพ
2. `~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-UX-Contract.md` — สัญญา UX ขอบเขตข้อมูล และทะเบียนผลกระทบ API (A / B / C)
3. `~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-Lite.html` — ต้นแบบภาพ โครงสร้าง DOM, CSS Tokens, Breakpoints และลำดับปฏิสัมพันธ์ (SHA-256: `82c9848a7432f6770b3f6a37c1c1309cbfd5d526f01df4050830ffaf208a73c1`)

> **หมายเหตุเรื่อง VitePress:** โฟลเดอร์ `docs/4-developer-playbook/**` อยู่ใน `srcExclude` ของ `docs/.vitepress/config.mts` อยู่แล้ว จึงเก็บใน Git เพื่อให้ AI Agent ทุกเซสชันอ่านได้ถาวรโดย **ไม่รั่วขึ้นเว็บคู่มือสาธารณะ (`/docs/`)**

---

## สารบัญเอกสาร Phase 00

| ไฟล์ | เนื้อหาหลัก |
|---|---|
| [`../../UI-REWRITE-STATE.md`](../../UI-REWRITE-STATE.md) | **ไฟล์สถานะหลักที่ต้องอ่านเป็นไฟล์แรกทุกเซสชัน** — บันทึกเฟสปัจจุบัน งานที่เสร็จ ไฟล์ที่สร้าง ผลรันเทสต์ ข้อจำกัด และงานถัดไป |
| [`01-implementation-roadmap.md`](./01-implementation-roadmap.md) | แผนการดำเนินงานครบทุกเฟส (Phase 00–08) แยกเป็น Batch ย่อย ลำดับพึ่งพา สถาปัตยกรรมแยก Namespace (`src/v2/`) และกลไกสลับเทียบหน้าเดิม |
| [`02-route-inventory.md`](./02-route-inventory.md) | ทะเบียนครบทั้ง 45 Routes + 16 Legacy Redirects จับคู่ URL/Name/Guard เดิม กับหน้า/Sheet ใหม่ในต้นแบบ และแนวทางออกแบบหน้าที่ไม่มีในต้นแบบ (Inferred Screens) |
| [`03-component-replacement-matrix.md`](./03-component-replacement-matrix.md) | ตารางแทนที่ไฟล์ `.vue` เดิมครบทั้ง 105 ไฟล์ (`App.vue` + 1 Layout + 59 Components + 44 Views) พร้อมแยกโครงสร้างไร้ภาพ (Headless Infrastructure) ที่นำกลับมาใช้ซ้ำได้ |
| [`04-api-compatibility-matrix.md`](./04-api-compatibility-matrix.md) | ทะเบียน API ครบ 111 Endpoints การจำแนกระดับ A / B / C ตาม UX Contract §08 จำนวน Request Baseline ต่อหน้า และ **14 กับดักสัญญา API** ที่ห้ามเดาจาก HTML ต้นแบบ |
| [`05-permission-matrix.md`](./05-permission-matrix.md) | ตารางสิทธิ์ RBAC 13 บทบาท × 13 Permissions พีระมิดการส่งต่อเรื่อง กฎการมองเห็นคิว (`received=true` vs `_is_involved`) บัญชีพิเศษ (`special`) และขอบเขตโหมดนักเรียน/พื้นที่ทำงาน |
| [`06-visual-testing-and-prototype-audit.md`](./06-visual-testing-and-prototype-audit.md) | ผลวิเคราะห์ DOM & Computed CSS เชิงลึกจาก `PIRIvoice-Lite.html` (ค่า `:root` จริง, Breakpoints 6 จุด, เรขาคณิตกล่องหลัก) และคู่มือรันชุดเปรียบเทียบภาพใน `reports/ui_rewrite_visual/` |

---

## กฎเหล็กทางสถาปัตยกรรมสำหรับทุกเซสชัน (Phase 01–08)

1. **แยก Namespace ใหม่ทั้งหมด (`frontend/src/v2/`)**
   - สร้าง Layout, Primitives, Domain Components, Route Views, Styles และ Design Tokens ใหม่ทั้งหมดภายใต้ `frontend/src/v2/`
   - **ห้าม** `import` หรือห่อหุ้ม (wrap) คอมโพเนนต์ภาพเดิมใน `src/layouts/MainLayout.vue`, `src/components/**`, หรือ `src/views/**` แม้แต่ไฟล์เดียว
2. **ตัดขาด Global CSS เดิมอย่างสะอาด (Zero Legacy Theme Bleed)**
   - การตรวจสอบใน Phase 00 พบว่า `src/assets/main.css` บังคับ `h1..h5 { font-family: 'Anuphan', ... }` และ `input:focus { border-color: #b91c1c; outline: none }`, ส่วน `src/App.vue` บังคับ `body { @apply bg-[#FAFAF9] text-stone-900 }` ซึ่ง **ขัดแย้งโดยตรงกับ `PIRIvoice-Lite.html`** ที่ใช้ `"Noto Sans Thai"` ทั้งหน้า, พื้นหลัง `#f5f6f9`, สีตัวอักษร `#1d2130` และ `:focus-visible { outline: 3px solid #5989da; outline-offset: 2px }`
   - ใน Phase 01 ต้องจำกัดขอบเขตกฎ CSS เดิมให้อยู่เฉพาะเมื่อเปิดสวิตช์โหมดเปรียบเทียบหน้าเก่า (`html[data-ui="legacy"]`) เพื่อให้โหมดใหม่ (`html[data-ui="v2"]` ค่าเริ่มต้นในสาขา rewrite) ใช้ Tokens และ Reset ของ `src/v2/styles/` เท่านั้น
3. **ระวังด่าน Lint เดิมของโปรเจกต์ (`npm run lint`)**
   - `lint:colors` (`scripts/check-brand-colors.mjs`) ห้ามเขียน `[#B91C1C]` หรือ `[#991B1B]` ในโค้ด
   - `lint:palette` (`scripts/check-status-palette.mjs`) ห้ามใช้คลาส `emerald-*`, `green-*`, `teal-*`, `lime-*` ใน `src/**/*.{vue,ts,js,mjs,css}` ทุกไฟล์ (รวมถึงใน `src/v2/`) — ให้ใช้ CSS Custom Properties ของ v2 (`var(--pv-green)`, `var(--pv-mint-bg)`, ฯลฯ) หรือ Token ของ v2 แทน
4. **ความจริงของ Backend ชนะข้อมูลจำลองใน HTML เสมอ**
   - ห้ามสร้างปุ่มสำหรับความสามารถที่ Backend ไม่มีรองรับ (Class C เช่น ติดตามโพสต์แยกจากบุ๊กมาร์ก, ซ่อนโพสต์เฉพาะตัวเอง, รายงานทั้งโพสต์, แนบรูปในคอมเมนต์ของเรื่อง, หรือสร้างแบนเนอร์นัดซ้อม Pixel ปลอม)
   - ห้ามเพิ่มปุ่มสลับบทบาทจำลอง (`roleList()`) ในโค้ดใช้งานจริง มีได้เฉพาะปุ่มสลับมุมมอง **"นักเรียน ↔ พื้นที่ทำงาน"** ภายใต้สิทธิ์จริงของบัญชีที่ล็อกอินอยู่เท่านั้น
5. **ผ่านครบ 4 ด่านก่อนจบทุก Batch + ตรวจภาพเทียบ Immutable Reference**
   - ต้องรัน `npm run type-check`, `npm run lint`, `npm run test:unit`, `npm run build` ผ่านครบ และรัน `node reports/ui_rewrite_visual/compare-visual.mjs` เทียบกับภาพต้นแบบใน `reports/screenshot_capture/out/ui-rewrite/reference/` (ห้ามเขียนทับโฟลเดอร์ `reference/` จากแอป Vue เด็ดขาด)
