# PIRIvoice · Full Frontend UI Rewrite — Execution State

> **คำสั่งสำหรับ AI Agent ทุกเซสชัน:**  
> อ่านไฟล์นี้ร่วมกับ `~/reports/PIRIvoice-Rewrite-Kit/START-HERE.md`, `~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-UX-Contract.md`, `CLAUDE.md` และชุดเอกสารใน [`docs/4-developer-playbook/ui-rewrite/`](./docs/4-developer-playbook/ui-rewrite/README.md) ก่อนเริ่มงานทุกครั้ง อัปเดตไฟล์นี้เมื่อจบทุก Batch ห้ามรีเซ็ตงานที่ผ่านการตรวจแล้ว

---

## 1. สถานะปัจจุบัน (Current Execution Position)

| รายการ | ค่าปัจจุบัน |
|---|---|
| **Current Phase** | **Phase 02 · Batch 02-B — COMPLETED** ✅ |
| **Next Assigned Task** | **Phase 03 · Batch 03-A** — 3-Step Issue Wizard |
| **Active Git Branch / Base** | `feat/ui-rewrite-v2` (แตกจาก `main` @ `f0efd8d`) |
| **Affected Routes** | `/app/boards`, `/app/boards/:id`, `/boards/:id`, `/app/boards/new` ใช้ v2 ร่วมกับ Home และ Pixel ของ Batch 02-A ใน dev/test ใช้ `?ui=legacy` เพื่อเทียบ |
| **Backend Modified?** | **NO (0 บรรทัด)** — ไม่ได้แตะต้องโค้ดใน `backend/**` และไม่แก้/ลบไฟล์เดิมที่ค้างอยู่ใน `.agents/skills/**` หรือ `CLAUDE.md` |
| **Prototype Reference Hash** | `~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-Lite.html` (SHA-256: `82c9848a7432f6770b3f6a37c1c1309cbfd5d526f01df4050830ffaf208a73c1`) — โฟลเดอร์ `reports/screenshot_capture/out/ui-rewrite/reference/` (141 PNG) คงเดิม 100% ไม่มีการเขียนทับ |

---

## 2. รายการไฟล์ที่สร้างและแก้ไขใน Phase 01

### 2.1 ระบบแสดงผลใหม่ภายใต้ `frontend/src/v2/` (35 ไฟล์ใหม่ — 0 legacy visual imports)
- **Styles (`frontend/src/v2/styles/`):**
  - `tokens.css` — ตัวแปรสีและพื้นผิวตามค่า computed `:root` จริงจาก `PIRIvoice-Lite.html` (`--pv-red: #bc1e37`, `--pv-ink: #1d2130`, `--pv-dim: #666e7c`, `--pv-line: #e3e6ed`, `--pv-pale: #fbebed`, `--pv-bg: #f5f6f9`, `--pv-green: #10765e`, `--pv-focus: #5989da`)
  - `base.css` — กฎรีเซ็ต ตัวอักษร (`15px/1.55 "Noto Sans Thai"`), โฟกัสริง (`3px solid #5989da`), เลย์เอาต์ และ CSS Breakpoints ครบ 6 จุด ภายใต้ scope `html[data-ui='v2']` (รวมการคืนค่า `display: revert` บน `img/svg/canvas` และ `box-sizing: content-box` บน `::before/::after` เพื่อไม่ให้ Tailwind Preflight บิดขนาด `.unread:after` และ inline SVG)
- **Icons (`frontend/src/v2/icons/`):**
  - `PvIcon.vue` — 34 ไอคอนเส้น SVG (`stroke-width` 1.85 / `more` 3.5) + โลโก้ `PIRIvoice` (`#bc2339`) + ป้ายบัญชีทางการสีน้ำเงิน (`#3473cb`)
  - `PvAvatar.vue` — รองรับรูปโปรไฟล์จริง (signed URL พร้อม fallback อัตโนมัติเมื่อ `@error`), โลโก้สภา/หน่วยงานทางการ, ชุดอวตาร SVG ต้นแบบ และตัวอักษรย่อภาษาไทย (`avatarCharOf`)
  - `PvPixelScene.vue` — วาดภาพอาคารพิกเซลแบบ deterministic 100% (LCG seed `72`, ขนาด `222×84`)
  - `PvPollArt.vue` — ภาพประกอบ SVG 5 แบบสำหรับตัวเลือกโหวตและหมวดกิจกรรม (`.art` / `.artbig`)
- **Primitives (`frontend/src/v2/primitives/`):**
  - `PvButton.vue`, `PvPaper.vue`, `PvTabs.vue`, `PvSheet.vue` (`<Teleport to="body">` + native `<dialog>` `showModal()`), `PvTag.vue`, `PvField.vue`, `PvSwitchLine.vue`, `PvNote.vue`, `PvEmpty.vue` (แยก `empty` / `loading` / `error` ชัดเจน), `PvToast.vue`, `PvLightbox.vue`, `PvLinkRow.vue`, `PvChip.vue`, `PvTitleBar.vue`
- **Responsive Shell (`frontend/src/v2/shell/`):**
  - `PvAppShell.vue`, `PvTopBar.vue`, `PvStudentNav.vue`, `PvWorkNav.vue`, `PvRightRail.vue`, `PvCreateSheet.vue`, `PvSchoolTools.vue`, `PvFooterNote.vue`
- **Composables (`frontend/src/v2/composables/`):**
  - `useUiVersion.ts` — สวิตช์ `?ui=legacy` / `localStorage['piri_ui_version']` พร้อม allowlist และการซิงก์ `html[data-ui]`
  - `useWorkMode.ts` — จัดการสถานะมุมมองนักเรียน ↔ พื้นที่ทำงาน และคลาส `body.work`
  - `usePvBreakpoints.ts` — ซิงโครนัส `matchMedia` ที่ `760px` และ `945px`
  - `usePvNav.ts` — คำนวณเมนูนักเรียนและเมนูพื้นที่ทำงานจาก RBAC จริงของ `authStore` (ไม่มี `Swal`, ไม่มีปุ่มสลับบทบาทจำลองใน production)
  - `usePvToast.ts` — สถานะข้อความแจ้งเตือนเบา ๆ คู่กับ `PvToast`
  - `usePvRightRailData.ts` — แชร์ข้อมูลคอลัมน์ขวาร่วมกับหน้าวันนี้โดยไม่ยิง API ซ้ำ
- **Test-Only Fixtures (`frontend/src/v2/fixtures/`):**
  - `referenceAdapter.ts` — ข้อมูล deterministic ตรงกับ `PIRIvoice-Lite.html` (ทำงานเฉพาะเมื่อ `VITE_UI_FIXTURE=1` และถูกตัดทิ้งด้วย dead-code elimination 100% ใน production build)
  - `PvFixtureWorkStub.vue` — โครงขั้นต่ำสำหรับตรวจแผ่น `#staff-menu` บนมือถือในโหมด `VITE_UI_FIXTURE=1` โดยยังไม่ขยาย Primitives ไปหน้า Dashboard จริงก่อนถึง Phase 06
- **Vertical Slice View (`frontend/src/v2/views/student/`):**
  - `PvTodayView.vue` — หน้าวันนี้ (`วันนี้` / `/app/home`) รองรับทั้งโหมด deterministic fixture สำหรับตรวจพิกเซล และการดึงข้อมูลจริงผ่าน `services/home.ts` + `services/board.ts` แบบแยกสถานะ `loading` / `error` / `empty`

### 2.2 การแยก CSS Scope เดิม, สวิตช์ Router และชุดทดสอบ (7 ไฟล์)
- `frontend/src/assets/main.css` — จำกัดกฎ global เดิม (`Anuphan` บน `h1..h5`, `body`, สี/โฟกัส `#b91c1c` ของ `input`, `:focus-visible`, custom `::-webkit-scrollbar`) ให้อยู่ภายใต้ `html[data-ui='legacy']`
- `frontend/src/App.vue` — จำกัด `body { @apply bg-[#FAFAF9] text-stone-900 }` ให้อยู่ภายใต้ `html[data-ui='legacy'] body`
- `frontend/src/router/uiSwitch.ts` *(ไฟล์ใหม่)* — `AppShellSwitch` และ `resolveUiView` แบบ lazy `defineAsyncComponent` (ไม่โหลด `MainLayout.vue` หรือ `Home.vue` เข้ากราฟโมดูลเมื่อเปิดโหมด `v2`)
- `frontend/src/router/index.ts` — เชื่อม `AppShellSwitch` และ `PvTodayView` บน `/app/home` โดยคง URL, `name`, `meta` (`GATES`), redirects และ `beforeEach` guards เดิมครบทุกตัว
- `frontend/src/main.ts` — โหลด `tokens.css` + `base.css`, เรียก `syncInitialUiMode()` ก่อน mount และจำลอง session เฉพาะเมื่อ `VITE_UI_FIXTURE=1`
- `frontend/vite.config.ts` — เมื่อ `VITE_UI_FIXTURE=1` ปิด overlay ของ `vite-plugin-vue-devtools` และตรึงให้ใช้ฟอนต์ระบบ `Noto Sans Thai` ชุดเดียวกับตอนสร้างภาพต้นแบบ
- `frontend/src/__tests__/v2Phase01.spec.ts` *(ไฟล์ใหม่)* — Unit & Component Tests ตรวจกราฟ import ของ `src/v2/**`, สวิตช์ `useUiVersion`, ลำดับปุ่ม `PvStudentNav` สองฝั่งของ `760px`, การกรองสิทธิ์ `usePvNav`, และ `PvTabs` / `PvEmpty`

---

## 3. ผลการทดสอบและเปรียบเทียบภาพใน Phase 01

### 3.1 ด่านตรวจมาตรฐาน Frontend ครบ 4 ด่าน + ตรวจ Production Bundle
| คำสั่ง | ผลลัพธ์ |
|---|---|
| `cd frontend && npm run type-check` | **PASS** (`vue-tsc --build` — 0 errors, strict TypeScript ไร้ `any`) |
| `cd frontend && npm run lint` | **PASS** (`oxlint` 0 warnings/0 errors · `eslint` PASS · `lint:colors` ตรวจ 282 ไฟล์ PASS · `lint:palette` ตรวจ 280 ไฟล์ PASS) |
| `cd frontend && CI=1 npm run test:unit` | **PASS** (**52/52 test files, 847/847 tests passed** — รวม `routeMeta`, `moreRoute`, `navRegistry`, `redirectRoute`, `deepLinkRoutes`, `v2Phase01`) |
| `cd frontend && npm run build` | **PASS** (`dist/` สร้างสำเร็จใน 10.52s และตรวจยืนยันแล้วว่า **ไม่มีสตริงข้อมูลจำลองจาก `referenceAdapter.ts` หลุดเข้า `dist/`**) |

### 3.2 ผลเปรียบเทียบภาพกับ Immutable Reference (`compare-visual.mjs --phase=01`)
พาธผลลัพธ์ทั้งหมดอยู่ที่ `reports/screenshot_capture/out/ui-rewrite/` (`comparison-report.json`, `actual/*.png`, `diff/*--diff.png`, `diff/*--sbs.png`):

| Target | Viewport | Geometry Violations (`> 2px`) | Pixel Diff (Viewport) | Full-Page Diff |
|---|---|---:|---:|---:|
| `01-student-home-for-me` | `mobile` (`390×844`) | **0** | **0 px** | **0 px** (`390×2343`) |
| `01-student-home-for-me` | `desktop` (`1366×768`) | **0** | **0 px** | **0 px** (`1366×2358`) |
| `01-student-home-for-me` | `smallMobile` (`320×740`) | **0** | **0 px** | **0 px** (`320×2364`) |
| `01-student-home-for-me` | `tablet` (`768×1024`) | **0** | **1 px** *(subpixel AA)* | **1 px** (`768×2336`) |
| `01-student-home-for-me` | `shortDesktop` (`1366×650`) | **0** | **0 px** | **0 px** (`1366×2358`) |
| `12-sheet-create-menu` | `mobile` (`390×844`) | **0** | **0 px** | — |
| `12-sheet-create-menu` | `desktop` (`1366×768`) | **0** | **0 px** | — |
| `46-work-mobile-staff-menu` | `mobile` (`390×844`) | **0** | **22 px** *(subpixel AA บนโค้งโลโก้ใต้ backdrop)* | — |

### 3.3 ผลตรวจสองฝั่งของ CSS Breakpoints ทั้ง 6 คู่ (`12 ความกว้าง × 844px` บน `/app/home`)
- `365px` (**0 px diff**) / `366px` (**0 px diff**) — ซ่อน/แสดงปุ่มแว่นขยาย `.profile .optional` และปรับ padding การ์ดตรงตามต้นแบบ
- `480px` (**0 px diff**) / `481px` (**0 px diff**) — เปลี่ยนพื้นหลัง `.hero` และขนาดไอคอนแถบปฏิกิริยาโพสต์ตรงตามต้นแบบ
- `760px` (**0 px diff**) / `761px` (**0 px diff**) — สลับแถบล่าง 5 ปุ่ม (`วันนี้ · พูดคุย · สร้าง · กิจกรรม · ของฉัน`) กับ Left Rail (`วันนี้ · พูดคุย · กิจกรรม · ของฉัน · สร้าง`) แบบซิงโครนัสไร้การกระโดด
- `945px` (**7 px AA diff**, 0 property mismatch) / `946px` (**0 px diff**) — ซ่อน/แสดงคอลัมน์ขวา `#side` และช่อง `.finder` บนหัวแถบตรงตามต้นแบบ
- `1080px` (**0 px diff**) / `1081px` (**0 px diff**) — ขยายความกว้างคอลัมน์ซ้าย/ขวา (`175/248` → `210/286`) และคอลัมน์กลางไม่เกิน `630px`
- `1100px` (**9 px AA diff**, 0 property mismatch) / `1101px` (**0 px diff**) — คงสัดส่วน 3 คอลัมน์ของโหมดนักเรียนครบถ้วน
- **ตรวจ Active DOM & Network Module Graph บน `/app/home` (โหมด `v2`):**
  - `html[data-ui="v2"]`, พื้นหลัง `rgb(245, 246, 249)`, ตัวอักษร `rgb(29, 33, 48)`, หัวข้อ `h2` ใช้ `"Noto Sans Thai"` (ไม่มี `Anuphan`), โฟกัสริง `rgb(89, 137, 218)` หนา `3px`
  - จำนวนคลาส `bi-*` ใน DOM = `0`, โมดูลจาก `/src/layouts/*`, `/src/components/*`, `/src/views/*` ที่ถูกโหลด = `0` ไฟล์
  - สวิตช์ `/app/home?ui=legacy` สลับกลับเป็น `html[data-ui="legacy"]` (`rgb(250, 250, 249)`) และเปิดหน้าเดิมเพื่อเปรียบเทียบได้ตามปกติ

---

## 4. ข้อสังเกตคงเหลือและงานถัดไป (Remaining Notes & Next Exact Task)

### ข้อแตกต่างย่อยระดับ Subpixel ที่บันทึกไว้
1. ที่ `768×1024` (`01-student-home-for-me`) มีความต่าง `1 px` จาก `786,432 px` และที่ `390×844` (`46-work-mobile-staff-menu`) มีความต่าง `22 px` จาก `329,160 px` บริเวณขอบโค้ง anti-aliasing ของ SVG โลโก้ภายใต้เลเยอร์โปร่งแสง `dialog::backdrop` โดย **ไม่มีความคลาดเคลื่อนทางเรขาคณิต (`geometryViolations = 0` ทุก selector)**
2. ในโหมดใช้งานจริง (ไม่เปิด `VITE_UI_FIXTURE=1`) เบราว์เซอร์จะยังคงโหลด Google Fonts `Noto Sans Thai` จาก `index.html` สำหรับเครื่องผู้ใช้ที่ไม่ได้ติดตั้งฟอนต์ไว้ในระบบปฏิบัติการ ขณะที่โหมด `VITE_UI_FIXTURE=1` จะตรึงฟอนต์ระบบตัวเดียวกับชุดจับภาพ Reference ตามกฎ Visual Acceptance ข้อ 1

### งานถัดไปตาม roadmap **Phase 03 · Batch 03-A**

เริ่ม wizard แจ้งเรื่องสามขั้นตาม [roadmap](docs/4-developer-playbook/ui-rewrite/01-implementation-roadmap.md) โดยอ้างอิงผล Batch 02-B ในหัวข้อ 7

---

## 5. ประวัติการดำเนินงาน (Batch Log)

| วันที่ | Phase / Batch | สถานะ | สรุปผลงาน |
|---|---|---|---|
| 2026-12-20 | **Phase 00** | ✅ DONE | สำรวจ Repository ครบทั้ง Frontend (105 Vue files, 25 services, 45 routes) และ Backend (111 endpoints, 13 roles × 13 permissions), วิเคราะห์ `PIRIvoice-Lite.html` ด้วย Playwright, จับภาพ Immutable Reference 141 ภาพ, สร้างชุดเปรียบเทียบภาพ `reports/ui_rewrite_visual/` และชุดเอกสาร `docs/4-developer-playbook/ui-rewrite/` โดยไม่แก้ซอร์สโค้ดแอปพลิเคชัน |
| 2026-12-20 | **Phase 01** | ✅ DONE | สร้าง branch `feat/ui-rewrite-v2`, แยก CSS scope `html[data-ui="legacy"]` vs `html[data-ui="v2"]`, สร้าง Design Tokens, Icons (4), Primitives (14), Shell (8), Composables (6), Deterministic Fixture Adapter และ Vertical Slice หน้า `วันนี้` (`PvTodayView.vue`), เทียบภาพผ่านทุกเป้าหมาย (`0px` diff บน 6/8 captures, `geomViolations=0` ทุกจอและครบ 12 ความกว้าง Breakpoints) และผ่านครบ 4 ด่าน (`type-check`, `lint`, `test:unit` 847 tests, `build`) |
| 2026-12-20 | **Phase 02 · Batch 02-A** | ✅ DONE | Home เรียก API สองชุดและรวมรายการตาม ID, เปิด Pixel SSO และแผ่นค้นหา, ผ่าน 4 ด่านและ geometry ทุกภาพของ Batch 02-A |
| 2026-12-20 | **Phase 02 · Batch 02-B** | ✅ DONE | ย้ายบอร์ดสี่เส้นทาง เชื่อม API เดิม ผ่านสี่ด่านและตรวจภาพ 33 คู่ ความต่างที่เหลืออยู่ในหัวข้อ 7 |

---

## 6. Phase 02 · Batch 02-A — หน้า Today, ทางลัดโรงเรียน, Pixel SSO และการค้นหา

บันทึกงานถึง Batch 02-A ใน commit `9112f0d` บน `feat/ui-rewrite-v2` เส้นทางที่เปิดใน v2 คือ `/app/home` และ `/app/sso/pixel` โดยใช้สวิตช์ `?ui=legacy` ใน dev/test ได้

### ไฟล์ที่สร้างใน Batch 02-A

| ไฟล์ | หน้าที่ |
|---|---|
| `frontend/src/v2/views/student/todayFeed.ts` | จัดลำดับไฮไลต์ รวมรายการตาม ID และตีความลิงก์ประกาศที่ชี้ไปยังกิจกรรมหรือบอร์ดในระบบ |
| `frontend/src/v2/views/sso/PvPixelEmbedView.vue` | หน้า iframe เต็มจอ ส่ง ticket และรับข้อความจาก Pixel |
| `frontend/src/v2/shell/PvPixelInfoSheet.vue` | แผ่นแนะนำ Pixel Stand และปุ่มเข้าใช้งานด้วย SSO |
| `frontend/src/v2/shell/PvSearchSheet.vue` | ค้นหาประกาศ กิจกรรม และบอร์ด พร้อมเปิดรายละเอียด |
| `frontend/src/__tests__/v2Batch02A.spec.ts` | ทดสอบลำดับ การรวมข้อมูล สถานะ การนำทาง หน้าค้นหา และสัญญา Pixel |

### ไฟล์ที่แก้ใน Batch 02-A

| ไฟล์ | การเปลี่ยนแปลง |
|---|---|
| `frontend/src/v2/views/student/PvTodayView.vue` | เชื่อม Home กับ summary และ board list ใช้แผ่นประกาศเดิมของ v2 และเก็บแท็บใน URL |
| `frontend/src/v2/shell/PvAppShell.vue` | เปิดแผ่นค้นหาและ Pixel, เชื่อมประกาศในรางขวา และแสดง iframe แบบเต็มจอ |
| `frontend/src/v2/shell/PvRightRail.vue` | แสดงสถานะข้อมูลและเชื่อมรายการกับปลายทางจริง |
| `frontend/src/v2/shell/PvSchoolTools.vue` | ใช้ URL ESS และเว็บโรงเรียนจาก `SCHOOL_SYSTEMS` |
| `frontend/src/v2/composables/usePvRightRailData.ts` | ส่งต่อสถานะโหลดและข้อมูลสรุปไปยังรางขวา |
| `frontend/src/v2/composables/useUiVersion.ts` | เพิ่ม `sso-pixel` ในรายการ route v2 และเลือกธีมให้ถูกต้องเมื่อเปิด URL ตรง |
| `frontend/src/v2/fixtures/referenceAdapter.ts` | เพิ่มกรณีประกาศด่วนสำหรับจับภาพในโหมด fixture |
| `frontend/src/router/index.ts` | โหลด Pixel v2 หรือ legacy ผ่าน `resolveUiView` ตามโหมด |
| `frontend/src/__tests__/v2Phase01.spec.ts` | ตรวจ import graph แบบ transitive จาก shell, Home และ Pixel |
| `reports/ui_rewrite_visual/targets.json` | กำหนด URL fixture และปฏิสัมพันธ์สำหรับเป้าหมาย 02, 03, 22 และ 23 |
| `reports/ui_rewrite_visual/compare-visual.mjs` | รอ DOM ตามเป้าหมาย เปิดแผ่นด้วย Playwright และกำหนดโฟลเดอร์ภาพอ้างอิงแยกจากผลรัน |
| `UI-REWRITE-STATE.md` | บันทึกผล Batch 02-A และระบุงาน Batch 02-B |

### API และขอบเขตที่ยืนยัน

- เปิด Home ครั้งแรกเรียก `GET /api/home/summary` และ `GET /api/boards?limit=20` อย่างละหนึ่งครั้งตามการตรวจ network ใน Chromium โหมด v2 ที่ปิด fixture จำนวน `GET /api/boards/{id}` ระหว่างแสดงรายการเป็นศูนย์ เมื่อเลือกโหวตจึงเปิด `board-detail` เพื่อเข้าถึงตัวเลือก
- ลำดับไฮไลต์เป็นประกาศด่วน → กิจกรรมใกล้ปิดที่ยังไม่มีสถานะสมัคร → โหวตที่ยังไม่ลงคะแนน → ประกาศระดับอื่น กิจกรรมที่สมัครแล้วมาจาก summary และเปิดได้จากรายการนัด แผ่นประกาศรองรับลิงก์กิจกรรมและบอร์ดของ origin เดียวกัน รวมถึงลิงก์ HTTP(S) ภายนอก การรวมรายการอาศัย ID ใน payload หรือ ID ในลิงก์ที่ตรงกับ route ของแอป
- ค้นหาใช้ประกาศที่เปิดอยู่จาก summary, กิจกรรมเผยแพร่ที่กำลังจะมาถึงหน้าแรกจาก `GET /api/events/public?limit=200&offset=0` และผลค้นหาบอร์ดหน้าแรกจาก `GET /api/boards?limit=20&q=…` โดยหน่วงคำค้น 300 ms API กิจกรรมไม่มีพารามิเตอร์คำค้น จึงกรองชื่อ สถานที่ และคำอธิบายในรายการที่โหลด
- Pixel เรียก `POST /api/sso/ticket` ผ่าน `requestPixelTicket` แล้วส่ง `ticket` และ `next` ไป `/auth/sso-callback` ใน iframe คง `allow`, `referrerpolicy`, timeout 5/8 วินาที การจำกัด reauth 2 ครั้งต่อ 30 วินาที และชนิดข้อความ `PIXEL_READY`, `PIXEL_EXIT`, `PIXEL_LOGOUT`, `PIXEL_REAUTH` โดยตรวจทั้ง origin และ iframe source
- อ่าน schema และ handler ของ backend เพื่อยืนยันพารามิเตอร์และขอบเขตสิทธิ์ ตรวจเบราว์เซอร์ด้วย HTTP response จำลองตามสัญญา API และ iframe คนละ origin สำหรับ `PIXEL_READY` ยังไม่ได้ยืนยันการออก ticket และสิทธิ์ปลายทางด้วยบัญชี staging หรือ production

### ด่านตรวจและภาพเปรียบเทียบ

| คำสั่งจาก `frontend/` | ผล |
|---|---|
| `npm run type-check` | ผ่าน |
| `npm run lint` | ผ่าน Oxlint, ESLint, `lint:colors`, `lint:palette` |
| `CI=1 npm run test:unit` | ผ่าน 855 tests ใน 53 files เพิ่ม 7 กรณี Batch 02-A และ 1 กรณี transitive import graph |
| `npm run build` | ผ่าน Vite production build ใน 12.11 วินาที |

ทดสอบถอยหลังในสำเนาแยกโดยสลับการเลือกประกาศจาก `urgent` เป็น `normal` แล้ว assertion ของลำดับไฮไลต์ล้มตามคาด โค้ดใน working tree ผ่านเทสต์ดังกล่าว

ใช้ Reference Phase 00 จาก `reports/screenshot_capture/out/ui-rewrite/reference/` ตรวจ SHA-256 ครบ 141 PNG ก่อนและหลังเทียบภาพ ผลอยู่ใน `reports/screenshot_capture/out/ui-rewrite/batch-02-a/` มี `comparison-report.json`, `actual/*.png`, `diff/*--sbs.png` และ `diff/*--diff.png` ตรวจภาพข้างกันและ diff แล้ว ตัววัดทุกเป้าหมายอยู่ในเกณฑ์ 2 CSS px โดยไม่มีการ mask

| เป้าหมาย | 390×844 | 1366×768 |
|---|---:|---:|
| `01-student-home-for-me` | 0 px | 0 px |
| `02-student-home-no-pixel` | 0 px | 253 px |
| `03-student-home-urgent-ann` | 0 px | 0 px |
| `22-sheet-pixel-sso` | 4,740 px | 4,909 px |
| `23-sheet-global-search` | 0 px | 0 px |

ตารางแสดงจำนวนพิกเซลที่ต่างตาม comparator ภาพ 01 ที่ 320×740, 768×1024 และ 1366×650 ต่าง 0 px เช่นกัน ภาพ 02 บน desktop ต่างเฉพาะขอบโค้งของ badge ในรางขวา ภาพ 22 ใช้ข้อความ SSO และคำช่วยเหลือจริงแทนข้อความสมาชิกสมมติและปุ่มเปลี่ยนสถานะทีมในต้นแบบ ตำแหน่งของ dialog, hero และปุ่ม SSO ตรงเกณฑ์ทั้งสองขนาด

```sh
UI_REWRITE_OUT_DIR=reports/screenshot_capture/out/ui-rewrite/batch-02-a \
UI_REWRITE_REFERENCE_DIR=reports/screenshot_capture/out/ui-rewrite/reference \
node reports/ui_rewrite_visual/compare-visual.mjs --base-url=http://127.0.0.1:5175 \
  --only=01-student-home,02-student-home,03-student-home,22-sheet,23-sheet
```

ตรวจขอบเขต dialog, ปุ่มเข้า Pixel และผลค้นหาจาก fixture เพิ่มที่ 320×740, 768×1024, 1366×650 และทั้งสองฝั่งของ breakpoint 365/366, 480/481, 760/761, 945/946, 1080/1081 และ 1100/1101 ผ่านทั้ง 15 ขนาด

ตรวจ network ใน Chromium ทั้ง dev และ production preview โดยใช้ HTTP responses ตามสัญญา API บน desktop/mobile และเปิด deep link ของ Pixel ตรง ๆ พบคำขอโมดูลแสดงผล legacy เป็นศูนย์ การตรวจ import graph แบบ transitive ผ่านด้วย สแกนไฟล์ `frontend/dist/` 458 ไฟล์กับตัวระบุและข้อความเฉพาะ fixture 24 รายการ พบศูนย์รายการ หลักฐานอยู่ใน `frontend-gates.log`, `browser-dev.log`, `browser-production.log` และ `fixture-scan.log` ในโฟลเดอร์ผล Batch 02-A

## 7. Phase 02 · Batch 02-B — PIRI Boards, Media, Reactions, Comments, Poll & Create

บันทึกงาน Batch 02-B บน `feat/ui-rewrite-v2` ต่อจาก commit ฐาน Batch 02-A `9112f0d` เส้นทาง `boards`, `board-detail`, `public-board-detail` และ `board-new` ใช้สวิตช์ UI เดิม การเปิดลิงก์สาธารณะจากบัญชีที่ล็อกอินจะคง ID, query และ hash เมื่อส่งต่อเข้ารายละเอียดในแอป

### ไฟล์ที่สร้างหรือแก้ใน Batch 02-B

| ไฟล์ | การเปลี่ยนแปลง |
|---|---|
| `frontend/src/v2/views/boards/PvBoardsView.vue` | เพิ่มรายการ ฟิลเตอร์ ค้นหา แบ่งหน้า และคืนสถานะจากประวัติการนำทาง |
| `frontend/src/v2/views/boards/PvBoardDetailView.vue` | เพิ่มรายละเอียดในแอปและสาธารณะ พร้อมเธรด โหวต จัดการรูป และคำสั่งตามสิทธิ์ |
| `frontend/src/v2/views/boards/PvBoardNewView.vue` | เพิ่มฟอร์มหน้าเต็ม ดูตัวอย่าง เก็บร่าง และลองแนบรูปซ้ำหลังโพสต์สำเร็จ |
| `frontend/src/v2/views/boards/PvBoardCard.vue`, `PvBoardActions.vue` | เพิ่มการ์ดข้อความและรูป รีแอ็กชัน แชร์ บันทึก และแผ่นตัวเลือก |
| `frontend/src/v2/views/boards/PvBoardComment.vue`, `PvBoardPoll.vue` | เพิ่มเธรดตามข้อมูลเซิร์ฟเวอร์ และเลือกตัวเลือกก่อนยืนยันโหวต |
| `frontend/src/v2/views/boards/boardPresentation.ts`, `useBoardBookmarks.ts` | เพิ่มการแปลง URL รูป ประวัติย้อนกลับ สัญญาแชร์และบันทึกแบบรวม |
| `frontend/src/v2/primitives/PvGallery.vue`, `PvAttachmentPicker.vue` | เพิ่มแกลเลอรีตามจำนวนรูปจริงและตัวเลือกรูปเดี่ยว พร้อมคืน object URL |
| `frontend/src/v2/fixtures/boardReference.ts` | เพิ่มข้อมูลเทียบภาพที่สร้างเฉพาะเมื่อเปิดโหมด fixture |
| `frontend/src/router/index.ts`, `frontend/src/v2/composables/useUiVersion.ts` | เปิดสี่ route ด้วยตัวสลับเดิมและรักษา query/hash จาก public deep link |
| `frontend/src/services/board.ts` | เพิ่มตัวเลือกอ่านรายละเอียดแบบสดเพื่อให้ผลโหวตและ URL สื่อมาจากเซิร์ฟเวอร์ |
| `frontend/src/v2/primitives/PvSheet.vue`, `frontend/src/v2/shell/PvAppShell.vue` | ส่งเหตุการณ์ปิดครั้งเดียวและผูกทางเข้า Pixel กับหน้า Home |
| `frontend/src/v2/views/student/PvTodayView.vue` | คืนตำแหน่งเลื่อนและรูปของ Home เมื่อกลับจากรายละเอียด |
| `frontend/src/__tests__/v2Batch02B.spec.ts`, `v2Phase01.spec.ts` | เพิ่มการตรวจพฤติกรรมบอร์ดและขยายการตรวจ transitive import graph |
| `reports/ui_rewrite_visual/targets.json`, `compare-visual.mjs` | ผูก route และปฏิสัมพันธ์สำหรับเป้าหมาย Batch 02-B พร้อมข้อมูลว่างสำหรับหน้าเดิมในเป้าหมาย 11 |
| `reports/ui_rewrite_visual/check-batch-02-b.mjs` | เพิ่ม Chromium probe สำหรับ dev และ production preview ด้วย HTTP responses จำลอง |
| `UI-REWRITE-STATE.md` | บันทึกผล Batch 02-B และงานถัดไป |

### API และสิทธิ์ที่ตรวจ

- รายการของผู้ล็อกอินใช้ `GET /api/boards?limit=20&offset=…&board_type=…&q=…` รองรับ `vote`, `talk`, `suggestion` และหน่วงการพิมพ์ 300 ms ตรวจผลคำขอที่ตอบกลับผิดลำดับ แยก loading, error และ empty success ใช้ URL เก็บแท็บ คำค้น และหน้า ใช้ประวัติเบราว์เซอร์เก็บตำแหน่งและรูปของรายการ
- โหลดชุดบุ๊กมาร์กด้วย `GET /api/bookmarks?entity_type=board&limit=100` หนึ่งครั้งในหน้ารายการ รายละเอียดอ่าน `/api/bookmarks/status` สำหรับโพสต์ที่เปิดอยู่ หากชุดรายการไม่ครบหรือโหลดไม่สำเร็จ จะอ่านสถานะเฉพาะโพสต์ที่ผู้ใช้กดบันทึก ใช้ `POST /api/bookmarks` และ `DELETE /api/bookmarks/{bookmark_id}` ตามเดิม
- รายละเอียดในแอปใช้ `GET /api/boards/{id}` แล้วแจ้งอ่านผ่าน notifications store เดิม ผู้เข้าชมใช้ `GET /api/v1/public/boards/{id}` และแชร์ลิงก์ Open Graph ได้ การเพิ่มยอดแชร์ผ่าน `POST /api/boards/{id}/share` เกิดเมื่อการแชร์หรือคัดลอกสำเร็จในบัญชีที่ล็อกอิน รีแอ็กชันบอร์ดและความเห็นส่งค่า `like`, `love`, `haha`, `wow`, `sad` ผ่าน endpoints เดิม
- โหวตใช้ `POST /api/boards/{id}/vote` พร้อม `choice_id` หลังยืนยัน อ้าง `my_vote_choice_id` และ `status` ของบอร์ดเพื่อล็อกการโหวตซ้ำหรือแสดงผลเมื่อปิด ความเห็นใช้ `POST /api/boards/{id}/comments` พร้อม `parent_id` และรูปเดี่ยวผ่าน `POST /api/media/board_comment/{cid}` เมื่อสร้างความเห็นแล้ว อ่านความเห็นเดิมได้เมื่อปิดช่องตอบ
- ผู้ล็อกอินรายงานความเห็นของผู้อื่นด้วยเหตุผล `bullying`, `profanity`, `spam`, `privacy`, `other` ผ่าน `POST /api/boards/{id}/comments/{cid}/report` การซ่อนจริงใช้สิทธิ์สภาหรือแอดมินตาม `isCouncilAuthority` การเพิ่ม เปลี่ยน หรือลบรูปปกใช้ `cover_editable` จากเซิร์ฟเวอร์
- สร้างข้อเสนอด้วย `POST /api/boards/suggestions` ส่ง `title`, `description`, `is_anonymous` แล้วอัปโหลดรูปปกสูงสุดหนึ่งรูปด้วย `POST /api/media/board/{id}` หลังได้ ID การลองใหม่ส่งเฉพาะ multipart รูปของ ID เดิม ผู้ใช้เลือกเปิดโพสต์ที่เผยแพร่แล้วได้

### ด่านตรวจและขอบเขตหลักฐาน

- จาก `frontend/` ผ่าน `npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build` ทั้ง 4 ด่าน เทสต์ผ่าน 867 รายการใน 54 ไฟล์ ดูผลใน `reports/screenshot_capture/out/ui-rewrite/batch-02-b/frontend-gates.log` การทดสอบ pagination ในสำเนาชั่วคราวล้มตามคาดเมื่อบังคับ offset เป็น 0 หลักฐานอยู่ใน `mutation.log`
- Chromium รัน UI จริงบน Vite dev และ production preview ด้วย **HTTP responses จำลอง** ที่ 390×844 และ 1366×768 รายการ 20 การ์ดเริ่มด้วย 1 GET รายการ + 1 GET บุ๊กมาร์กแบบรวม และ 0 GET รายละเอียดหรือสถานะบุ๊กมาร์กรายการ์ด ตรวจรูปย่อ/รูปเต็ม แชร์ บันทึก รีแอ็กชันห้าแบบ โหวตหนึ่งครั้ง สร้างครั้งเดียวแม้อัปโหลดรูปสองครั้ง Back และทางเข้าจาก Home/Global Search ทั้งสองขนาดพบ legacy visual module requests เป็นศูนย์ ผู้เข้าชมเปิดด้วย public GET เดียวและรักษา query/hash ในลิงก์เข้าสู่ระบบ ดู `browser-dev.log` และ `browser-production.log`
- Fixture ตรวจปัดรูป ไปสุดแกลเลอรี เปิดรายละเอียดจากรูปที่เลือก ใช้ Back ของเบราว์เซอร์ และปิด lightbox ด้วย Escape ตรวจขอบเขตฟีดและ dialog 16 ความกว้าง รวมสองด้านของ breakpoint ทั้งหก ดู `fixture-interaction.log`
- ตรวจสัญญาจากซอร์สโค้ด backend และ service จริง ระบบในเบราว์เซอร์ใช้ HTTP responses จำลองตลอดชุด ไม่มีการทดสอบกับฐานข้อมูลจริง บัญชี staging หรือ production และไม่มีการเรียก mutation ไปยังระบบเหล่านั้น
- สแกน production build 478 ไฟล์ด้วยตัวระบุ fixture 34 รายการ พบ 0 รายการหลังย้ายการสร้างข้อมูลตัวอย่างเข้าเงื่อนไข compile-time ดู `fixture-scan.log` ตรวจ checksum ของภาพอ้างอิง 141 PNG และไฟล์งานค้าง `.agents/skills/**` กับ `CLAUDE.md` ใน `integrity.log`

### ภาพเทียบและความต่างที่เหลือ

ใช้ Reference Phase 00 ใน `reports/screenshot_capture/out/ui-rewrite/reference/` ผลเปรียบเทียบอยู่ใน `reports/screenshot_capture/out/ui-rewrite/batch-02-b/` เปิดตรวจ `diff/*--sbs.png` และ `diff/*--diff.png` ทั้ง 33 คู่ ดูภาพจริงจาก `actual/*.png` และพิกัดอ้างอิงกับพิกัดจริงจาก `comparison-report.json` ใช้ viewport 390×844 และ 1366×768 ทุกเป้าหมายและขนาดเสริมตาม targets ไม่มีการ mask ภาพ

| เป้าหมาย | พิกเซลต่าง 390×844 | พิกเซลต่าง 1366×768 |
|---|---:|---:|
| `01-student-home-for-me` | 0 | 0 |
| `02-student-home-no-pixel` | 0 | 253 |
| `03-student-home-urgent-ann` | 0 | 0 |
| `04-student-home-announcements` | 44,148 | 53,287 |
| `05-student-home-votes` | 0 | 42 |
| `06-student-home-vote-cast` | 34,719 | 64,464 |
| `07-student-talk-board` | 433 | 436 |
| `11-student-me-saved-empty` | 112,836 | 530,270 |
| `13-sheet-post-form` | 161,244 | 797,123 |
| `14-sheet-post-detail-comments` | 3,657 | 3,810 |
| `15-sheet-post-menu-reactions` | 53,091 | 110,980 |
| `16-overlay-lightbox` | 0 | 0 |
| `22-sheet-pixel-sso` | 4,740 | 4,909 |
| `23-sheet-global-search` | 0 | 0 |

24 จาก 33 ภาพมีทุก selector อยู่ในเกณฑ์ 2 CSS px และ 13 ภาพตรงทุกพิกเซล Home, Pixel sheet และ Global Search ของ Batch 02-A ให้ผลเท่ากับรายงานเดิม ความต่างในรายการบอร์ดอยู่ที่ปุ่มค้นหาของบอร์ดกับรายละเอียดการวาดไอคอน รูปแบบช่องตอบและสถานะปุ่มส่งทำให้ภาพรายละเอียดต่างระดับพิกเซลโดย geometry อยู่ในเกณฑ์

ค่าด้านล่างเป็นผลต่างจริงลบอ้างอิงตามลำดับ `x / y / width / height` หน่วย CSS px

| ภาพ / ขนาด | Selector ที่ต่างเกิน 2 CSS px หรือหายจากภาพจริง |
|---|---|
| 04 · 390×844 | `.announce` 0 / 0 / 0 / -21.69 |
| 06 · 390×844 | `.poll` 0 / 0 / 0 / -52.00 |
| 06 · 1366×768 | `.poll` 0 / 0 / 0 / -52.00 |
| 11 · 390×844 | `.tabs` ไม่มีในภาพจริง (อ้างอิง 14 / 158.77 / 362 / 47)<br>`.paper.empty` ไม่มีในภาพจริง (อ้างอิง 12 / 216.77 / 366 / 67.38) |
| 11 · 1366×768 | `.tabs` ไม่มีในภาพจริง (อ้างอิง 330 / 189.77 / 630 / 49)<br>`.paper.empty` ไม่มีในภาพจริง (อ้างอิง 330 / 252.77 / 630 / 105.38) |
| 13 · 390×844 | `dialog[open]` ไม่มีในภาพจริง (อ้างอิง 0 / 160.92 / 390 / 683.08)<br>`.sheethead` +11.00 / -74.92 / -22.00 / -11.00<br>`#pt` +11.00 / -178.61 / -22.00 / 0<br>`#pb` +11.00 / -178.61 / -22.00 / 0<br>`.switchline` +11.00 / -178.61 / -22.00 / +20.14<br>`.foot` +29.00 / -158.47 / -58.00 / 0 |
| 13 · 1366×768 | `dialog[open]` ไม่มีในภาพจริง (อ้างอิง 418 / 42.45 / 530 / 683.08)<br>`.sheethead` -38.00 / +66.55 / 0 / -11.00<br>`#pt` -38.00 / -37.14 / 0 / 0<br>`#pb` -38.00 / -37.14 / 0 / 0<br>`.switchline` -38.00 / -37.14 / 0 / 0<br>`.foot` -16.00 / -37.14 / -44.00 / 0 |
| 15 · 390×844 | `dialog[open]` 0 / +81.65 / 0 / -81.65<br>`.reaction` 0 / +81.65 / 0 / 0<br>`dialog .linkrow` 0 / +81.65 / 0 / 0 |
| 15 · 1366×768 | `dialog[open]` 0 / +40.83 / 0 / -81.65<br>`.reaction` 0 / +40.83 / 0 / 0<br>`dialog .linkrow` 0 / +40.83 / 0 / 0 |

- ภาพ 04 ใช้การจัดรายการประกาศของ Batch 02-A ซึ่งกันประกาศที่ถูกใช้เป็นไฮไลต์จากรายการซ้ำ สัญญาหน้าประกาศอยู่ใน Phase 05 ภาพ 06 ต่างจากปุ่มจำลองประกาศผลในต้นแบบ
- ภาพ 11 จับหน้า `/app/me` รุ่นเดิมในแท็บบันทึกว่าง งาน UI ของเส้นทางนี้อยู่ใน Phase 03-B ภาพ 13 ใช้ฟอร์มหน้าเต็ม ป้องกันข้อมูลหายและเผยแพร่ได้ประเภทข้อเสนอแนะตาม API จึงมีตำแหน่งต่างจาก sheet ที่มีตัวเลือกประเภทในต้นแบบ
- ภาพ 15 ใช้เมนูแชร์และบันทึก รวมคำสั่งซ่อนบอร์ดสำหรับผู้มีสิทธิ์ จึงสั้นกว่าเมนูต้นแบบที่มีติดตาม รายงานโพสต์ และซ่อนโพสต์เฉพาะตน

งานถัดไปตาม roadmap คือ **Phase 03 · Batch 03-A** สร้าง wizard แจ้งเรื่องสามขั้น เปิดได้จาก `/app/issues/new` และแผ่นสร้างพร้อม `requested_destination` รองรับสามหมวดหลัก เก้าหมวดย่อย รูปหลักฐาน การซ่อนชื่อ ร่าง และขั้นทบทวนก่อนส่ง
