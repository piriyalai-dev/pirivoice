# PIRIvoice · Full Frontend UI Rewrite — Execution State

> **คำสั่งสำหรับ AI Agent ทุกเซสชัน:**  
> อ่านไฟล์นี้ร่วมกับ `~/reports/PIRIvoice-Rewrite-Kit/START-HERE.md`, `~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-UX-Contract.md`, `CLAUDE.md` และชุดเอกสารใน [`docs/4-developer-playbook/ui-rewrite/`](./docs/4-developer-playbook/ui-rewrite/README.md) ก่อนเริ่มงานทุกครั้ง อัปเดตไฟล์นี้เมื่อจบทุก Batch ห้ามรีเซ็ตงานที่ผ่านการตรวจแล้ว

---

## 1. สถานะปัจจุบัน (Current Execution Position)

| รายการ | ค่าปัจจุบัน |
|---|---|
| **Current Phase** | **Phase 08 — Independent Full Audit, Legacy Presentation Removal & Release Readiness (Complete)** |
| **Next Assigned Task** | **Owner Review, Staging Verification & Merge to `main`** *(หลัง merge ให้สลับ clone staging `prsc_test/` บน `pirivoice-prod` กลับ `main` แล้วรัน `./pull_all.sh`)* |
| **Active Git Branch / Base** | `feat/ui-rewrite-v2` · ต่อจาก commit `7af6e13` |
| **Affected Routes** | ทุกเส้นทางใน `frontend/src/router/index.ts` (v2 โดยตรงทุก route ยกเว้น `/` คง `src/views/Landing.vue` เดิมตามคำขอเจ้าของระบบ) |
| **ขอบเขต Working Tree** | frontend, เทสต์ยูนิต/คอมโพเนนต์/E2E, ชุดเทียบภาพ Phase 08 และเอกสารปิดงาน แยกจากงานค้าง `.agents/skills/**`, `CLAUDE.md` และ `scripts/sync-shared-skills.mjs` (0 backend changes) |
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

### งานถัดไปตาม roadmap **Phase 05 · Batch 05-A**

กิจกรรม ลงทะเบียน รายชื่อสำรอง และเช็กอิน QR ดูผลการส่งมอบ Batch 04-B ท้ายไฟล์

---

## 5. ประวัติการดำเนินงาน (Batch Log)

| วันที่ | Phase / Batch | สถานะ | สรุปผลงาน |
|---|---|---|---|
| 2026-12-20 | **Phase 00** | ✅ DONE | สำรวจ Repository ครบทั้ง Frontend (105 Vue files, 25 services, 45 routes) และ Backend (111 endpoints, 13 roles × 13 permissions), วิเคราะห์ `PIRIvoice-Lite.html` ด้วย Playwright, จับภาพ Immutable Reference 141 ภาพ, สร้างชุดเปรียบเทียบภาพ `reports/ui_rewrite_visual/` และชุดเอกสาร `docs/4-developer-playbook/ui-rewrite/` โดยไม่แก้ซอร์สโค้ดแอปพลิเคชัน |
| 2026-12-20 | **Phase 01** | ✅ DONE | สร้าง branch `feat/ui-rewrite-v2`, แยก CSS scope `html[data-ui="legacy"]` vs `html[data-ui="v2"]`, สร้าง Design Tokens, Icons (4), Primitives (14), Shell (8), Composables (6), Deterministic Fixture Adapter และ Vertical Slice หน้า `วันนี้` (`PvTodayView.vue`), เทียบภาพผ่านทุกเป้าหมาย (`0px` diff บน 6/8 captures, `geomViolations=0` ทุกจอและครบ 12 ความกว้าง Breakpoints) และผ่านครบ 4 ด่าน (`type-check`, `lint`, `test:unit` 847 tests, `build`) |
| 2026-12-20 | **Phase 02 · Batch 02-A** | ✅ DONE | Home เรียก API สองชุดและรวมรายการตาม ID, เปิด Pixel SSO และแผ่นค้นหา, ผ่าน 4 ด่านและ geometry ทุกภาพของ Batch 02-A |
| 2026-12-20 | **Phase 02 · Batch 02-B** | ✅ DONE | ย้ายบอร์ดสี่เส้นทาง เชื่อม API เดิม ผ่านสี่ด่านและตรวจภาพ 33 คู่ ความต่างที่เหลืออยู่ในหัวข้อ 7 |
| 2026-12-20 | **Phase 03 · Batch 03-A** | ✅ DONE | สร้าง Wizard แจ้งเรื่อง 3 ขั้น (`/app/issues/new`), 9 หมวดย่อย × 3 ปลายทาง, แนบรูปหลักฐาน + retry รายรูป และ dirty guard 3 ชั้น |
| 2026-12-20 | **Phase 03 · Batch 03-B** | ✅ DONE | ย้ายหน้าเรื่องของฉัน รายละเอียดเรื่อง แก้ไข ยกเลิก ไทม์ไลน์ และความคิดเห็น (`919` tests ผ่านครบ 4 ด่าน) |
| 2026-12-20 | **Phase 04 · Batch 04-A** | ✅ DONE | ย้ายหน้า `พื้นที่ทำงาน → เรื่องที่รับผิดชอบ` (`/app/issues/received`) รองรับคิวห้อง รอง 4 ฝ่าย ประธานระดับ ครู และสภา/แอดมิน (`941` tests ผ่านครบ 4 ด่าน, `geomViolations=0` ทุกภาพของ targets 27–29) |
| 2026-12-21 | **Phase 04 · Batch 04-B** | ✅ DONE | คำสั่งผู้รับงานและสภาในรายละเอียดเรื่อง ตรวจ 23 ภาพและ 34 เทสต์ใหม่ |
| 2026-12-21 | **Phase 05 · Batch 05-A** | ✅ DONE | ย้ายกิจกรรมนักเรียน (สมัคร/คิวสำรอง/ยกเลิก/บัตร QR) และจัดการกิจกรรม (ร่าง/แก้ไข/เผยแพร่/ยกเลิก/ลบ/กู้คืน/รายชื่อเช็กอินมือ/สแกน QR พร้อม fallback กล้องถูกปฏิเสธ), `983` tests ผ่านครบ 4 ด่าน, ตรวจ 10 ภาพ (`08`, `09`, `21`, `38` `geomViolations=0`) |
| 2026-12-21 | **Phase 05 · Batch 05-B** | ✅ DONE | ย้ายจัดการประกาศ (สร้าง/ทบทวน/แก้/ปลดระวาง/นำกลับมาใช้/ลบ/กู้คืน + รูปแนบ + แปลงลิงก์), กล่องแจ้งเตือนและกระดิ่ง, ตั้งค่า Push + 5 กลุ่ม (ล็อก `announcement`) และช่วงเงียบ, `989` tests ผ่านครบ 4 ด่าน, ตรวจ 10 ภาพ (`34`, `44` `geomViolations=0`) |
| 2026-12-21 | **Phase 06 · Batch 06-C** | ✅ DONE | ย้าย 11 เส้นทางปฏิบัติการโรงเรียน ปีการศึกษา/ภาคเรียน นำเข้า ย้ายห้อง เลื่อนชั้น กระทบยอด ส่งมอบงานค้าง บันทึกการทำงาน และสถานะระบบ (`1,030` tests ผ่านครบ 4 ด่าน, 0 fixture hits) |
| 2026-12-21 | **Phase 07** | ✅ DONE | ย้าย Public Landing, Login (`safeRedirect` + `mustChangePassword`), ChangePassword, SsoLogout, More, Profile (รองรับบัญชี `special` 404 fallback + `getMyStats` + PWA diagnostic), ProfileEdit (dirty guard 3 ชั้น + อัปโหลดรูป), PlaybooksCatalog, PlaybookReader และ `PvInstallBanner` (`1,040` tests ผ่านครบ 4 ด่าน, 0 fixture hits, ตรวจ `26`, `45` และชุด Inferred 6 หน้า) |
| 2026-12-21 | **Phase 08** | ✅ DONE | ถอด legacy presentation (`layouts/`, `components/`, `views/*` ยกเว้น `Landing.vue` เดิมตามคำขอ, `uiSwitch.ts`, `useUiVersion.ts`, `main.css`, `html[data-ui='legacy']`), เปลี่ยนปุ่มรหัสผ่านใน `PvLoginView.vue` เป็นไอคอนตาเปิด/ปิด, แก้ `/docs/` ใน `PvMoreView.vue` ให้เปิดแท็บเดิม, รักษาการ์ด Pixel Stand + ข้อความไร้คำว่า SSO (`7af6e13`), อัปเดต unit/E2E specs, ผ่านครบ 5 ด่าน (`1,019` unit tests + `docs:build`) + Playwright E2E ข้ามบทบาท (`4/4`) + `compare-visual.mjs` ครบ 46 เป้าหมาย (99 ภาพ) และจัดทำรายงานปิดงาน `07-phase-08-audit-and-release-readiness.md` |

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

งานที่ส่งต่อเมื่อจบ Batch 02-B คือ **Phase 03 · Batch 03-A** สร้าง wizard แจ้งเรื่องสามขั้น เปิดได้จาก `/app/issues/new` และแผ่นสร้างพร้อม `requested_destination` รองรับสามหมวดหลัก เก้าหมวดย่อย รูปหลักฐาน การซ่อนชื่อ ร่าง และขั้นทบทวนก่อนส่ง

## Phase 03 · Batch 03-A — 3-Step Issue Wizard

ทำงานบน `feat/ui-rewrite-v2` ต่อจาก `bf4245d` ฟอร์ม v2 เป็นหน้าเต็มเมื่อเปิดจาก URL หรือแผ่นสร้าง ใช้ตัวสลับเดิมกับ `new-issue` ทางเข้าปกติใช้ URL เดิม ส่วนขอพูดคุยและขอโหวตใช้ `dest=talk` และ `dest=vote` ตามเดิม ย้อนขั้น เปลี่ยนหมวด หรือเปลี่ยนปลายทางแล้วเก็บข้อความ สวิตช์ซ่อนชื่อ และรูปที่เลือกไว้

### ไฟล์ที่แก้

| ไฟล์ | งาน |
|---|---|
| `frontend/src/router/index.ts`, `frontend/src/v2/composables/useUiVersion.ts`, `frontend/src/v2/shell/PvAppShell.vue` | เชื่อม route เดิมกับ view v2 ใช้หน้าเต็ม และคง shell เดิมในโหมดเปรียบเทียบ |
| `frontend/src/v2/views/issues/PvIssueNewView.vue` | ฟอร์มสามขั้น ตรวจข้อความ สรุปผู้รับและความเป็นส่วนตัว ป้องกันข้อมูลหาย แสดงเลขเรื่องและลองแนบรูปที่เหลือ |
| `frontend/src/v2/views/issues/issueDraft.ts` | ตรวจค่าจาก URL และร่าง กู้ปลายทางที่แก้ไว้เมื่อโหลด URL ทางเข้าเดิม เมื่อเข้าด้วยปลายทางอื่นจะใช้ปลายทางของทางเข้าและกู้ข้อความเดิม |
| `frontend/src/v2/views/issues/PvIssueAttachments.vue` | เลือกรูปหรือถ่ายภาพ ดูรูปเต็ม เอารูปออก และจำกัดรูปตามค่าเดิม |
| `frontend/src/__tests__/v2Batch03A.spec.ts` | เทสต์ UI ทั้ง 27 คู่หมวดและปลายทาง รวมการย้อนขั้น ระดับเริ่มต้นตามบทบาท ร่าง guard และ retry |
| `reports/ui_rewrite_visual/targets.json`, `reports/ui_rewrite_visual/compare-visual.mjs` | เปิดเป้าหมาย 17–19 ด้วยปฏิสัมพันธ์จริงใน wizard สร้าง PNG หลักฐานในตัวตรวจภาพ และวัดกรอบหน้าเต็มกับกรอบ dialog ต้นแบบ |
| `reports/ui_rewrite_visual/check-batch-03-a.mjs` | ตรวจทางเข้าสามแบบ ลิงก์เดิม login redirect, multipart, retry และทางเข้าข้อเสนอแนะบน Chromium |
| `UI-REWRITE-STATE.md` | บันทึกสถานะ Batch 03-A และหลักฐาน |

### สัญญา API และสิทธิ์ที่ตรวจ

- `POST /api/issues` ใช้ `main_category`, `category`, `title`, `description`, `requested_destination` และ `is_anonymous` ตรวจคู่หมวดด้วย `MAIN_CATEGORIES` และ trim ข้อความก่อนส่ง `IssueCreateRequest` กำหนดค่าเริ่มต้น `start_level=room` จึงส่ง `start_level` เพิ่มเมื่อเลือกเริ่มที่ระดับชั้นหรือสภาด้วยสิทธิ์เดิมและปลายทางเป็น `normal` อ่าน `NewIssue.vue`, `issue_schemas.py`, `issue_router.py` และ `issue_service.py`
- การแจ้งตามสายงานเริ่มที่ห้องตามข้อมูลนักเรียนของ backend ผู้มีบทบาทตาม view เดิมเลือกเริ่มที่ระดับชั้นหรือสภาได้ตามสิทธิ์ คำขอ `talk` และ `vote` เริ่มที่สภาและต้องได้รับการอนุมัติก่อนขึ้นบอร์ด หากอนุมัติ backend ใช้หัวข้อและรายละเอียดจากเรื่อง รูปหลักฐานอยู่ในเรื่องเดิม
- ขณะเปิดซ่อนชื่อ `_issue_to_dict` ซ่อน `reporter_name` และ `reporter_room` แต่ยังคืน `room_name` ของเรื่องและ `reporter_id` ผู้แจ้งและผู้ที่ผ่าน `assert_can_view` ตามระดับ ขอบเขตระดับชั้น หรือความเกี่ยวข้อง เปิดเรื่องและรูปได้ตามสิทธิ์ คอมเมนต์คืนชื่อจริงของผู้เขียน `image_service.py` ออก signed URL สำหรับรูปและส่ง receipt เฉพาะผู้แจ้งหรือแอดมิน
- `POST /api/issues/{id}/images` ใช้ multipart `files` กับ `kind=report` และย่อด้วยตัวช่วยเดิม Preview เก็บในหน่วยความจำ ตรวจได้สูงสุด 3 รูป ขนาดตามค่าเริ่มต้น 10 MB ต่อรูป Backend กำหนดประเภทตามผู้แจ้งและผู้รับปัจจุบัน ใช้หนึ่งคำขอต่อรูปเพื่อรักษาผลสำเร็จรายไฟล์ เมื่อบางรูปล้มเหลวจะใช้ ID เดิมลองเฉพาะไฟล์ที่ยังไม่ได้รับผลสำเร็จ กรณีการเชื่อมต่อขาดหลังเซิร์ฟเวอร์รับไฟล์แล้วไม่สามารถยืนยันผลจาก response ที่หายไปได้
- ป้องกันข้อมูลหายด้วย `onBeforeRouteLeave`, `beforeunload` และร่าง `sessionStorage` แยกตามบัญชี ร่างเก็บข้อความ หมวด ปลายทาง ระดับเริ่มต้นและสถานะซ่อนชื่อ การรีเฟรชต้องเลือกรูปใหม่ตามพฤติกรรมเดิม ร่าง legacy ที่ใช้คีย์รวมยังอยู่ในโหมดเดิม ความสำเร็จลบร่างเมื่อได้เลขเรื่อง และยังเตือนออกจากหน้าขณะที่รูปค้างอยู่

### ภาพเทียบและความต่างที่เหลือ

เปิดตรวจ `--sbs.png` และ `--diff.png` ครบ 6 คู่ของเป้าหมาย 17–19 ที่ 390×844 และ 1366×768 ใช้ภาพต้นแบบใน [reference](reports/screenshot_capture/out/ui-rewrite/reference/) ภาพจริงอยู่ที่ [actual](reports/screenshot_capture/out/ui-rewrite/batch-03-a/actual/) และภาพเทียบอยู่ที่ [diff](reports/screenshot_capture/out/ui-rewrite/batch-03-a/diff/) พิกัดทั้งสองฝั่งและผลต่างอยู่ใน [comparison-report.json](reports/screenshot_capture/out/ui-rewrite/batch-03-a/comparison-report.json) ใช้ Chromium, DPR 1, `th-TH` และ `Asia/Bangkok` ภาพทั้งหกตรงกันระดับไบต์เมื่อรันซ้ำ ไม่มีการ mask

| เป้าหมาย | พิกเซลต่าง 390×844 | พิกเซลต่าง 1366×768 |
|---|---:|---:|
| 17 เลือกหมวด | 180,891 | 725,666 |
| 18 กรอกรายละเอียด | 151,704 | 706,557 |
| 19 ทบทวน | 151,192 | 702,740 |

ผลต่างจริงลบอ้างอิงตามลำดับ `x / y / width / height` หน่วย CSS px แสดงทุก selector ที่ต่างเกิน 2 px

| ภาพ / ขนาด | Selector และผลต่าง |
|---|---|
| 17 · 390×844 | `dialog[open]` → `.issue-form` 0 / −160.75 / 0 / +160.75<br>`.stepper`, `.choice`, `.choice.chosen`, `.subchoices`, `.subpick` 0 / −160.75 / 0 / 0 |
| 18 · 390×844 | `dialog[open]` → `.issue-form` 0 / −84.41 / 0 / +84.41<br>`.stepper`, `#it` 0 / −84.41 / 0 / 0<br>`#ib`, `.thumb`, `.switchline` 0 / −84.40 / 0 / 0<br>`.foot` 0 / −38.34 / 0 / 0 |
| 19 · 390×844 | `dialog[open]` → `.issue-form` 0 / −139.14 / 0 / +139.14<br>`.stepper`, `#dest`, `.note.private`, `.foot` 0 / −139.14 / 0 / 0 |
| 18 · 1366×768 | `dialog[open]` → `.issue-form` 0 / −0.02 / 0 / +93.64<br>`.foot` 0 / +38.41 / 0 / 0 |

ที่ 1366×768 ทุก selector ของภาพ 17 และ 19 อยู่ในเกณฑ์ 2 CSS px ฟอร์มหน้าเต็มเริ่มจากขอบบนในมือถือ ส่วนต้นแบบใช้แผ่นลอยชิดล่างและมีหน้า Today อยู่ด้านหลัง ภาพ 18 แสดงแถวซ่อนชื่อพร้อมข้อความจริงและมีคำสั่งถ่ายรูป ปุ่มท้ายฟอร์มจึงมีตำแหน่งต่างจากแผ่นลอย ตรวจจอเสริม 15 ขนาดจาก 320×740 ถึง 1366×650 รวมสองด้านของ breakpoint ทั้งหก ยืนยันว่าไปถึงปุ่มส่งได้และไม่มีการล้นแนวนอน ดู [responsive.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/responsive.log)

ภาพ 12 ของแผ่นสร้างตรงทุกพิกเซลทั้งสองขนาด ภาพ 13 ของหน้าสร้างข้อเสนอแนะตรงกับภาพ actual ของ Batch 02-B ทุกไบต์ ดู [visual.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/visual.log) และ [integrity.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/integrity.log)

### หลักฐานการทำงานและขอบเขตการตรวจ

- Chromium บน Vite dev ใช้ **HTTP responses จำลอง** ครบทั้งสองขนาด ตรวจทางเข้าจากแผ่นสร้างสามแบบ กู้ร่างเมื่อเปิดลิงก์ตรง รักษา query และ fragment ผ่าน redirect เดิมและหน้า login ตรวจ request body และ multipart จริงจาก frontend จำลองแนบรูปแรกไม่สำเร็จและรูปสองสำเร็จ จากนั้นลองเฉพาะรูปแรก รวม 1 POST สร้าง + 3 POST แนบรูปที่ ID เดิม ทั้งสองขนาดพบ legacy visual module requests เป็นศูนย์ในโหมด v2 และยืนยันการเปิดโหมด legacy ใน dev ดู [browser-dev.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/browser-dev.log)
- Regression ของ Batch 02-B ผ่านใน Chromium ทั้งสองขนาดด้วย HTTP responses จำลอง การสร้างข้อเสนอแนะหนึ่งครั้งและ retry รูปปกยังทำงาน ดู [boards-regression-dev.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/boards-regression-dev.log)
- เทสต์ retry ล้มตามคาดในสำเนาทดสอบเมื่อจงใจเก็บรูปที่อัปโหลดสำเร็จไว้ในคิว เทสต์ตรวจพบว่า request ครั้งสุดท้ายส่งไฟล์คนละไฟล์กับที่ล้มเหลวจริง ดู [mutation.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/mutation.log)
- ตรวจสัญญาและขอบเขตสิทธิ์จากซอร์ส backend ของระบบ เบราว์เซอร์ใช้ข้อมูลสังเคราะห์กับ HTTP responses จำลองตลอดการทดสอบ ไม่มีการทดสอบกับฐานข้อมูล บัญชี staging หรือ production
- จาก `frontend/` ผ่าน `npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build` ทั้งสี่ด่าน เทสต์ผ่าน 901 รายการใน 55 ไฟล์ ตรงกับจำนวนที่ Vitest รวบรวมไว้ รวม 34 รายการของ Batch 03-A ดู [frontend-gates.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/frontend-gates.log) และ [unit-collection.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/unit-collection.log)
- Chromium บน production preview ผ่านการตรวจเหมือน dev ทั้งสองขนาดด้วย HTTP responses จำลอง รวม regression การสร้างข้อเสนอแนะและ retry รูปปก ดู [browser-production.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/browser-production.log) และ [boards-regression-production.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/boards-regression-production.log)
- สแกน production `frontend/dist/` ครบ 483 ไฟล์ด้วยตัวระบุ fixture 40 รายการ พบ 0 รายการ ตรวจ SHA-256 ภาพอ้างอิง 141 PNG และไฟล์งานค้างทุกไฟล์ตามรายการก่อนเริ่ม ดู [fixture-scan.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/fixture-scan.log) และ [integrity.log](reports/screenshot_capture/out/ui-rewrite/batch-03-a/integrity.log)

งานถัดไปคือ **Phase 03 · Batch 03-B** ย้ายหน้าเรื่องของฉัน รายละเอียด แก้ไข ยกเลิก ไทม์ไลน์ ความคิดเห็น และรูปหลักฐาน ยึด `assert_can_view`, signed URL และขอบเขต receipt ของ backend และตรวจภาพเป้าหมาย 10 กับ 20


## Phase 03 · Batch 03-B — My Issues, Detail, Edit, Cancel, Timeline & Comments

ทำงานบน `feat/ui-rewrite-v2` ต่อจาก `9799959` (Batch 03-A) โดยไม่แตะ backend ยังคงงานค้าง `.agents/skills/**`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs` ตามเดิม หน้าใหม่ทั้งหมดอยู่ใต้ `frontend/src/v2/**` ไม่ import หรือ wrap คอมโพเนนต์ภาพ legacy และยังสลับกลับด้วย `?ui=legacy` ได้

### ไฟล์ที่สร้างและแก้

| ไฟล์ | งาน |
|---|---|
| `frontend/src/router/index.ts`, `frontend/src/v2/composables/useUiVersion.ts` | ผูก route เดิม 4 เส้นทางกับ view v2 ผ่าน `resolveUiView` และเพิ่มชื่อ route ใน `V2_READY_ROUTES` คง path, name, query และ redirect `/issues/*` เดิม |
| `frontend/src/v2/views/me/PvMeHub.vue`, `PvMyActivityView.vue`, `frontend/src/v2/views/issues/PvMyIssuesView.vue` | หน้า `ของฉัน` มีการ์ดโปรไฟล์ แท็บ `เรื่องที่แจ้ง / กิจกรรมของฉัน / บันทึกไว้` ตัวกรองสถานะและค้นหาในแผ่นกรอง คง `?status=` ไว้ในลิงก์เรื่องและส่งกลับจากรายละเอียด กิจกรรมและรายการที่บันทึกไว้ใช้ API เดิม |
| `frontend/src/v2/views/issues/PvIssueDetailView.vue`, `PvIssueImages.vue` | รายละเอียดแบบแผ่น ใช้ `PvSheet` แสดงสถานะ เนื้อเรื่อง รูปผ่าน signed URL และ receipt ตาม response จัดการเรื่อง ยกเลิก ยืนยันด้วยแผ่น ไทม์ไลน์จาก `status_history` + `escalations` เช็กลิสต์อ่านอย่างเดียว ความคิดเห็นแก้/ลบของตัวเอง ช่องความคิดเห็นข้อความล้วน และคำเตือนชื่อจริงก่อนตอบ |
| `frontend/src/v2/views/issues/PvIssueEditView.vue`, `issueEditDraft.ts` | ฟอร์มแก้ไขหน้าเต็ม แก้หมวดหลัก/หมวดย่อย หัวข้อ รายละเอียด สวิตช์ซ่อนชื่อ ส่งเฉพาะฟิลด์ที่เปลี่ยนด้วย `PATCH /api/issues/{id}` กันข้อมูลหาย 3 ชั้น (`onBeforeRouteLeave`, `beforeunload`, ร่าง `sessionStorage` แยกเรื่อง+บัญชี) และกู้ร่าง |
| `frontend/src/v2/views/issues/issueAccess.ts`, `issueTimeline.ts`, `issuePresentation.ts`, `PvIssueTickets.vue` | ตรรกะสิทธิ์ผู้ดู/ผู้แก้ไข/ผู้ยกเลิก/ผู้ตอบ ความเห็น ข้อความ receipt ไทม์ไลน์ และแถวรายการที่ใช้ร่วมกัน |
| `frontend/src/v2/fixtures/issueReference.ts` | ข้อมูล deterministic สำหรับ `VITE_UI_FIXTURE=1` เรื่อง 109/108/105/101 รายการว่าง และภาพว่าง ไม่ถูก import เข้า production build |
| `frontend/src/__tests__/v2Batch03B.spec.ts`, `v2Phase01.spec.ts` | เทสต์ Batch 03-B 18 รายการ และปรับ route ตัวอย่างที่ยังไม่ย้ายใน Phase 01 เป็น `received-issues` |
| `reports/ui_rewrite_visual/compare-visual.mjs`, `targets.json`, `check-batch-03-b.mjs` | รองรับ `appRouteParams` ของเป้าหมาย 20 (`id=108`) และตัวรันเทียบภาพ Batch 03-B รวม regression 17–19 |

### สัญญา API และสิทธิ์ที่ตรวจ

- ตรวจ `backend/routers/issue_router.py`, `backend/services/issue_service.py`, `backend/services/image_service.py`, `frontend/src/services/issue.ts` และ legacy views `MyIssues.vue`, `IssueDetail.vue`, `EditIssue.vue`, `MyActivity.vue`
- `GET /api/issues?mine=true` รับ `status`, `q`, `sort`, `limit`, `offset`; `GET /api/issues/summary`; `GET /api/me/activity`; `GET /api/bookmarks` — ตัวกรองสถานะอ่าน/เขียนที่ URL และส่งต่อไปยังลิงก์รายละเอียด
- `GET /api/issues/{id}` + `GET /api/issues/{id}/images` — รูปใช้ signed URL (`thumb_url`/`url` ผ่าน `absoluteMediaUrl`) และโหลดใหม่ได้ receipt แสดงจากฟิลด์ `receipt` ของ response เท่านั้น (backend คืนเฉพาะผู้แจ้ง/แอดมิน; ผู้รับได้ `null`) ไม่เดาสิทธิ์จาก client
- `PATCH /api/issues/{id}` — ผู้แจ้งหรือ admin และเรื่องต้องยังไม่ปิด (`resolved/cancelled/rejected` ห้ามแก้) ส่งเฉพาะฟิลด์ที่เปลี่ยน ไม่มี patch ว่าง
- `POST /api/issues/{id}/cancel` — ฝั่งผู้แจ้งเท่านั้นใน Batch นี้ เรื่องที่ปิดแล้วไม่แสดงปุ่ม; คำสั่งผู้รับ/ปฏิเสธ/ส่งต่อ/รับเรื่อง/อนุมัติขึ้นบอร์ดอยู่ใน Phase 04
- `POST/PATCH/DELETE /api/issues/{id}/comments` — คอมเมนต์ข้อความล้วน ไม่มีช่องแนบรูปตามสัญญา API ชื่อผู้เขียนเป็นชื่อจริงแม้เรื่องซ่อนชื่อผู้แจ้ง จึงแสดงคำเตือนก่อนตอบสำหรับผู้แจ้งที่ซ่อนชื่อ ปิดช่องตอบเมื่อเรื่องปิด
- `GET /api/bookmarks/status`, `POST /api/bookmarks`, `DELETE /api/bookmarks/{id}` — ปุ่มบันทึกในรายละเอียดใช้ endpoint เดิม

### ภาพเทียบและความต่างที่เหลือ

เปิดตรวจ `--sbs.png` และ `--diff.png` ครบ 6 คู่ของเป้าหมาย 10, 11, 20 ที่ 390×844 และ 1366×768 ใช้ภาพต้นแบบ immutable ใน [reference](reports/screenshot_capture/out/ui-rewrite/reference/) ภาพจริงอยู่ที่ [actual](reports/screenshot_capture/out/ui-rewrite/batch-03-b/actual/) ภาพเทียบอยู่ที่ [diff](reports/screenshot_capture/out/ui-rewrite/batch-03-b/diff/) พิกัดทั้งสองฝั่งและผลต่างอยู่ใน [comparison-report.json](reports/screenshot_capture/out/ui-rewrite/batch-03-b/comparison-report.json) พร้อมรายงานแยกต่อเป้าหมาย `comparison-<target>.json` ใช้ Chromium, DPR 1, `th-TH`, `Asia/Bangkok`, `VITE_UI_FIXTURE=1` และไม่มีการ mask

| เป้าหมาย | พิกเซลต่าง 390×844 | พิกเซลต่าง 1366×768 | Geometry เกิน 2 px |
|---|---:|---:|---:|
| 10 เรื่องของฉัน | 38,017 | 36,293 | 0 |
| 11 บันทึกไว้ (ว่าง) | 11,509 | 11,482 | 0 |
| 20 รายละเอียดเรื่อง 108 | 26,453 | 34,491 | 0 |

- ทุก selector หลัก (`.paper.row`, `.tabs`, `.paper.empty`, `dialog[open]`, `.ticketTitle`, `.history`, `.note.private`, `.replybox`) อยู่ในเกณฑ์ 2 CSS px ทั้งหกภาพ หลังย้าย `.paper.empty` ออกจาก paper ซ้อนและปรับระยะ `.history` ให้ตรงต้นแบบ
- ความต่างระดับพิกเซลที่เหลือเป็นเนื้อหาและรูปแบบที่ตั้งใจ: แท็บของระบบมี 3 แท็บ (`เรื่องที่แจ้ง / กิจกรรมของฉัน / บันทึกไว้`) ไม่มีแท็บ `โพสต์` และ `ติดตาม` เพราะ backend ไม่มี follow, มีปุ่มตัวกรองเพิ่มในหัวข้อ และข้อความว่างใช้ "ยังไม่มีเรื่องที่บันทึกไว้" ตามสัญญา test, รายละเอียดใช้ปุ่มแก้ไข/ยกเลิกตาม v2, แสดงวันที่ในไทม์ไลน์เป็น tooltip แทนข้อความ และ side rail/โปรไฟล์มาจาก shell v2 เดิม
- Regression ของ wizard: ภาพ 17–19 ทั้งสองขนาดตรงกับ Batch 03-A ทุกไบต์ (`cmp` ผ่านทั้ง 6 ไฟล์) และตัวเลข pixel diff ตรงกับรายงาน Batch 03-A ทุกค่า ดู [visual.log](reports/screenshot_capture/out/ui-rewrite/batch-03-b/visual.log)

### หลักฐานการทำงานและขอบเขตการตรวจ

- เทสต์ `frontend/src/__tests__/v2Batch03B.spec.ts` 18 รายการ ครอบสิทธิ์ผู้ดู/ผู้แก้ไข/ผู้ยกเลิก, คำสั่งยกเลิกพร้อมเหตุผล, ขอบเขตรูป signed URL + receipt จาก response, คำเตือนชื่อจริงก่อนตอบ, ร่างและ dirty guard ของหน้าแก้ไข, การกลับจากรายละเอียดพร้อม `?status=` เดิม, ปุ่มออกจาก wizard สองปุ่ม และ route v2-ready — ใช้ **mock ของ service layer (HTTP responses จำลอง)** ไม่มี backend/DB จริง
- จาก `frontend/` ผ่าน `npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build` ทั้งสี่ด่าน เทสต์ผ่าน 919 รายการใน 56 ไฟล์ (เพิ่ม 18 รายการจาก Batch 03-A ที่ 901) ดู [frontend-gates.log](reports/screenshot_capture/out/ui-rewrite/batch-03-b/frontend-gates.log)
- ตรวจภาพและการโต้ตอบด้วย Chromium บน Vite dev โหมด `VITE_UI_FIXTURE=1` (client fixture deterministic) ไม่ใช่ HTTP จริง และไม่ได้ตรวจบน staging/production
- สแกน `frontend/dist/` 498 ไฟล์ด้วยตัวระบุ fixture 6 รายการ (`พัดลมตัวที่ 3`, `อยากให้เพิ่มจุดคัดแยกขยะ`, `FIXTURE_MY_ISSUES`, `FIXTURE_ISSUE_IMAGES`, `FIXTURE_BOOKMARKS_EMPTY`, `issueReference`) พบ 0 รายการ ดู [fixture-scan.log](reports/screenshot_capture/out/ui-rewrite/batch-03-b/fixture-scan.log)
- ไม่มีการแก้ backend, ไม่เขียนทับภาพ reference และไม่ลบ/ย้ายงานค้าง `.agents/skills/**`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs`

งานถัดไปคือ **Phase 04 · Batch 04-A** คิวห้อง รองฝ่าย และประธานระดับ (`/app/issues/received`) พร้อมรับเรื่อง ตั้งเวลา ขั้นตอน ส่งต่อ ปิด/ปฏิเสธ และตรวจขอบเขตผู้กระทำกับ handoff

---

## Phase 04 · Batch 04-A — Work Queues: Room, Deputy & Grade Queues

ทำงานบน `feat/ui-rewrite-v2` ต่อจาก `54cb66d` (Batch 03-B) โดยไม่แตะ backend รักษางานค้าง `.agents/skills/**`, `CLAUDE.md` และ `scripts/sync-shared-skills.mjs` ไว้ตามเดิมครบถ้วน หน้าใหม่ทั้งหมดอยู่ใต้ `frontend/src/v2/**` ไม่ import หรือ wrap คอมโพเนนต์ภาพ legacy ไม่ใช้ `Swal` และสลับเทียบด้วย `?ui=legacy` ได้ใน dev/test

### ไฟล์ที่สร้างและแก้จริง

| ไฟล์ | งาน |
|---|---|
| `frontend/src/v2/views/issues/receivedQueue.ts` *(ไฟล์ใหม่)* | ตรรกะคิวรับเรื่องแบบบริสุทธิ์: คำนวณหมวดหน้าที่เริ่มต้นของรอง 4 ฝ่าย (`vice_*`) และ `responsibilities` (`level_vice_president` / `council_member`), ป้ายขอบเขตตามบทบาทจริง, การแปลง/คัดกรอง query บน URL แบบ fail-closed (`levels` ไม่เกินระดับผู้ใช้), การสร้างพารามิเตอร์ `GET /api/issues?received=true` และตารางความจริงของสถานะหน้าจอ (`error`, `loading`, `unsupported-due`, `empty-filtered`, `empty`, `ready`) |
| `frontend/src/v2/views/issues/PvReceivedIssuesView.vue` *(ไฟล์ใหม่)* | หน้า `พื้นที่ทำงาน → เรื่องที่รับผิดชอบ` (`/app/issues/received`): ป้ายขอบเขตงาน, บัตรตัวเลข 4 ช่อง (`ทั้งหมด`, `รอรับ`, `กำลังทำ`, `ใกล้ครบ / เกิน`) + สลับดู `จบแล้ว`, ช่องค้นหา `q` (debounce 300ms + Enter), ตัวกรองหมวดหลัก/หมวดย่อย/หน้าที่ และแผ่นตัวกรองระดับพีระมิด `levels`/สถานะย่อย/การเรียง, ตารางเดสก์ท็อป (`>=761px`) และการ์ด 2 บรรทัดบนมือถือ (`<=760px`), แบ่งหน้า และลิงก์ไป `/app/issues/:id` |
| `frontend/src/v2/views/issues/issueAccess.ts`, `PvIssueDetailView.vue` | เพิ่ม `canAcceptIssue` (ห้ามรับเรื่องที่ตนเองเป็นผู้แจ้ง `reporter_id === actor.id` และตรวจขอบเขตห้อง/ระดับชั้น/ครู/สภา/แอดมินตรงตาม `issue_service.accept_issue`), `buildQueueDetailQuery` / `selectQueueBackQuery` และการกลับจากรายละเอียดเรื่องสู่ `/app/issues/received` พร้อมคงตัวกรองเดิมโดยไม่ปนสิทธิ์ผู้แจ้งกับผู้รับงาน |
| `frontend/src/v2/composables/useWorkMode.ts`, `usePvNav.ts`, `frontend/src/v2/shell/PvAppShell.vue` | ซิงก์ `RECEIVER_ROLES` ให้ครบทั้ง 12 บทบาทผู้รับงานตาม `config/roles.json`, แสดงข้อความขอบเขตงานจริงในแถบซ้ายและแถบมือถือของพื้นที่ทำงาน และคงโหมด `พื้นที่ทำงาน (queue)` เมื่อเปิด `/app/issues/:id?from=received` |
| `frontend/src/router/index.ts`, `frontend/src/v2/composables/useUiVersion.ts` | ผูก `received-issues` (`/app/issues/received`) ผ่าน `resolveUiView`, เพิ่มใน `V2_READY_ROUTES` และ `syncInitialUiMode()` พร้อมคง legacy redirect `/issues/received` เดิม |
| `frontend/src/v2/fixtures/receivedQueueReference.ts` *(ไฟล์ใหม่)*, `referenceAdapter.ts`, `issueReference.ts` | ชุดข้อมูล deterministic ของคิวห้อง (`#room`), รองฝ่ายปฏิคม (`#deputy`) และประธานระดับ (`#grade`) พร้อมตรึงเวลา `FIXTURE_QUEUE_NOW_MS` สำหรับ `VITE_UI_FIXTURE=1` เท่านั้น (ตัดทิ้ง 100% ใน production build) |
| `frontend/src/__tests__/v2Batch04A.spec.ts` *(ไฟล์ใหม่)*, `v2Phase01.spec.ts`, `v2Batch03B.spec.ts` | เพิ่มเทสต์ Batch 04-A จำนวน 22 รายการ และอัปเดตการตรวจ transitive import graph + สถานะ `received-issues` ในชุดเทสต์เดิม |
| `reports/ui_rewrite_visual/targets.json`, `reports/ui_rewrite_visual/check-batch-04-a.mjs` *(ไฟล์ใหม่)* | ผูก `appRoute`/`appWait` ของเป้าหมาย `27`, `28`, `29` (และเพิ่ม `appWait` ให้ `10`, `20` รอโหลด chunk นิ่ง) พร้อมสคริปต์ตรวจภาพและ Breakpoint แยกสำหรับ Batch 04-A |

### สัญญา API, ข้อค้นพบ Plan-vs-Code และสิทธิ์ที่ตรวจ

- อ่านและเทียบสัญญากับ `backend/routers/issue_router.py`, `backend/services/issue_service.py` (`list_issues`, `user_level`, `accept_issue`, `_can_manage_issue`, `_teacher_scope`), `backend/config/roles.json`, `frontend/src/views/issues/ReceivedIssues.vue`, `04-api-compatibility-matrix.md` และ `05-permission-matrix.md`
- **ความสอดคล้องของพารามิเตอร์ `GET /api/issues?received=true`:**
  - สถานะเริ่มต้นซ่อนเรื่องที่จบแล้วโดยส่ง `status=pending,in_progress,escalated` เหมือน legacy `ReceivedIssues.vue`
  - บัตร `ทั้งหมด` (ยังไม่เสร็จ) อ่านยอดจาก `res.total` ของ `status=pending,in_progress,escalated`; บัตร `รอรับ` อ่านจาก `res.total` ของ `status=pending,escalated` (ใน state machine ของ backend เรื่องที่เปิดอยู่และยังไม่มีผู้รับคือ `pending` กับ `escalated` เท่านั้น); บัตร `กำลังทำ` อ่านจาก `res.total` ของ `status=in_progress`; ปุ่ม `จบแล้ว (N)` อ่านจาก `res.total` ของ `status=resolved,rejected,cancelled`
  - ยอดตัวเลขทั้งหมดมาจาก `IssueListResponse.total` ของ API เท่านั้น (ยิง `limit=1` เฉพาะกลุ่มสถานะที่ยังไม่ได้โหลดในขอบเขตตัวกรองเดียวกัน และไม่ยิงซ้ำเมื่อเปลี่ยนหน้าหรือสลับบัตรสถานะ) **ไม่มีการคำนวณยอดจาก `items.length` ของหน้าปัจจุบัน และมียอดคำขอ `GET /api/issues/{id}` รายการ์ดเป็น `0`**
- **ข้อค้นพบ Plan-vs-Code ของบัตร `ใกล้ครบ / เกิน` (ตามกฎ repo ข้อ 8, 9 และ 11):**
  - ตรวจสอบ `backend/services/issue_service.py:1152-1174` และ `backend/routers/issue_router.py:93-105` พบว่า `GET /api/issues` ไม่ได้ `JOIN issue_countdowns` ในรายการ (`item.countdown` เป็น `null` เสมอใน list response) และไม่มี query parameter กรองเรื่องใกล้ครบกำหนดหรือเกินกำหนด (ขณะที่ `GET /api/dashboard/summary` ต้องใช้สิทธิ์ `VIEW_DASHBOARD` ซึ่งหัวหน้าห้อง/รองฝ่าย/ประธานระดับไม่มี และไม่ได้กรองตาม `received=true`)
  - เพื่อไม่แก้ backend ไม่ยิง N+1 ต่อการ์ด และไม่โกหกผู้ใช้ว่าเป็น `0` ในโหมดใช้งานจริง บัตร `ใกล้ครบ / เกิน` จึงแสดง `—` และเมื่อผู้ใช้กดเลือก (`?metric=due`) จะแสดงข้อความแจ้งอย่างตรงไปตรงมาว่ารายการคิวยังไม่รองรับการกรองตามวันครบกำหนดจากเซิร์ฟเวอร์ พร้อมปุ่มสลับไปดู `กำลังทำ` (`status=in_progress`) ทันที ส่วนโหมด `VITE_UI_FIXTURE=1` ใช้ข้อมูลจำลองที่มี `countdown` ตรึงเวลาเพื่อให้เทียบภาพต้นแบบ targets `27`–`29` ได้ตรงพิกเซล
- **ขอบเขตบทบาทและสิทธิ์ผู้กระทำ:**
  - รองหัวหน้าห้อง 4 ฝ่าย (`vice_academic`, `vice_discipline`, `vice_activity`, `vice_reception`) และผู้มี `responsibilities` (`level_vice_president`, `council_member`) กรอง `category` ตามหมวดหน้าที่เป็นค่าเริ่มต้น และสลับดูทุกหมวดในห้อง/ระดับของตนได้ (`?duty=all`) โดยให้เกียรติ URL เมื่อเปิดมาจากลิงก์ที่ระบุ `status`/`levels`/`main_category`/`category`
  - ตัวกรองระดับพีระมิด `levels` เปิดเฉพาะผู้ที่มีระดับเลือกได้มากกว่า 1 ระดับ (`level` → `[room, level]`, `council` → `[room, level, council]`) และตัดค่าระดับใน URL ที่สูงกว่าสิทธิ์ทิ้งแบบ fail-closed เสมอ ส่วนครูทั่วไป (`teacher`) ใช้ขอบเขต `staff_level` จากเซิร์ฟเวอร์โดยตรง
  - เรื่องที่ผู้ใช้เป็นผู้แจ้งเอง (`issue.reporter_id === authStore.user?.id`) แสดงป้ายกำกับ `เรื่องที่คุณแจ้งเอง` ในแถวคิว ซ่อนสิทธิ์รับเรื่องเสมอใน `canAcceptIssue` และไม่มีปุ่มรับเรื่องใน DOM ทั้งในหน้าคิวและหน้ารายละเอียด (คำสั่ง mutation รับเรื่อง/ตั้งเวลา/ขั้นตอน/ส่งต่อ/ปิด/ปฏิเสธ/เปลี่ยนปลายทาง/อนุมัติขึ้นบอร์ดทั้งหมดแยกไว้ใน Batch 04-B ตามขอบเขตงาน)

### ผลด่านตรวจและชุดเทสต์

| คำสั่งจาก `frontend/` | ผลลัพธ์ |
|---|---|
| `npm run type-check` | **PASS** (`vue-tsc --build` — 0 errors, strict TypeScript ไร้ `any`) |
| `npm run lint` | **PASS** (`oxlint` 0 warnings/0 errors · `eslint` PASS · `lint:colors` 321 ไฟล์ PASS · `lint:palette` 319 ไฟล์ PASS) |
| `CI=1 npm run test:unit` | **PASS** (**57/57 test files, 941/941 tests passed** — ตรงกับ `npx vitest list` = `941` รายการพอดี ไม่มี skip/xfail; เพิ่ม `v2Batch04A.spec.ts` 22 รายการ) |
| `npm run build` | **PASS** (`dist/` สร้างสำเร็จใน 10.90s และสแกนไฟล์ใน `frontend/dist/` 504 ไฟล์กับตัวระบุ fixture 18 รายการ พบ **0 hits**) |

- **Fail-First / Mutation Check:** ทดลองถอดเงื่อนไข `if (isIssueReporter(issue, actor)) return false` ใน `issueAccess.ts` ชั่วคราวแล้วรัน `v2Batch04A.spec.ts` เทสต์ล้มทันทีตามคาด และผ่านครบหลังคืนโค้ดกลับ ดู [mutation.log](reports/screenshot_capture/out/ui-rewrite/batch-04-a/mutation.log)
- หลักฐานบันทึกการรันอยู่ใน [frontend-gates.log](reports/screenshot_capture/out/ui-rewrite/batch-04-a/frontend-gates.log), [unit-collection.log](reports/screenshot_capture/out/ui-rewrite/batch-04-a/unit-collection.log), [fixture-scan.log](reports/screenshot_capture/out/ui-rewrite/batch-04-a/fixture-scan.log) และ [browser-production.log](reports/screenshot_capture/out/ui-rewrite/batch-04-a/browser-production.log)

### ภาพเทียบและค่า Geometry ที่เหลือ

ใช้ภาพต้นแบบคงที่ใน [reference](reports/screenshot_capture/out/ui-rewrite/reference/) (ยืนยัน SHA-256 ครบ 141 PNG ก่อนและหลังรัน `113ffb325a41…` ไม่มีการแก้ไข) ภาพจริงอยู่ที่ [actual](reports/screenshot_capture/out/ui-rewrite/batch-04-a/actual/) ภาพเทียบข้างกัน (`--sbs.png`) และภาพผลต่าง (`--diff.png`) อยู่ที่ [diff](reports/screenshot_capture/out/ui-rewrite/batch-04-a/diff/) รายงานพิกัดอยู่ใน [comparison-report.json](reports/screenshot_capture/out/ui-rewrite/batch-04-a/comparison-report.json) พร้อมไฟล์แยกรายเป้าหมาย `comparison-<target>.json` โดยไม่มีการ mask ภาพใด ๆ

| เป้าหมาย | Viewport | Pixel Diff | Geometry เกิน 2 CSS px |
|---|---|---:|---:|
| `27-work-room-queue` (`#room`) | `mobile` (`390×844`) | **0 px** | **0** |
| `27-work-room-queue` (`#room`) | `smallMobile` (`320×740`) | **0 px** | **0** |
| `27-work-room-queue` (`#room`) | `tablet` (`768×1024`) | **46 px** | **0** |
| `27-work-room-queue` (`#room`) | `desktop` (`1366×768`) | **3,391 px** | **0** |
| `27-work-room-queue` (`#room`) | `shortDesktop` (`1366×650`) | **3,391 px** | **0** |
| `28-work-deputy-queue` (`#deputy`) | `mobile` (`390×844`) | **16 px** | **0** |
| `28-work-deputy-queue` (`#deputy`) | `desktop` (`1366×768`) | **4,445 px** | **0** |
| `29-work-grade-queue` (`#grade`) | `mobile` (`390×844`) | **16 px** | **0** |
| `29-work-grade-queue` (`#grade`) | `desktop` (`1366×768`) | **3,391 px** | **0** |
| `10-student-me-issues` *(Regression 03-B)* | `mobile` / `desktop` | `38,017` / `36,293 px` *(เท่ากับ 03-B)* | **0** |
| `11-student-me-saved-empty` *(Regression 03-B)* | `mobile` / `desktop` | `11,509` / `11,482 px` *(เท่ากับ 03-B)* | **0** |
| `20-sheet-ticket-student-own` *(Regression 03-B)* | `mobile` / `desktop` | `26,453` / `34,491 px` *(เท่ากับ 03-B)* | **0** |
| `46-work-mobile-staff-menu` *(Regression 01)* | `mobile` (`390×844`) | `22 px` *(เท่ากับ 01)* | **0** |

- **ค่า Geometry ที่เหลือ:** **0 selector เกินเกณฑ์ 2 CSS px ในทุกภาพและทุกขนาดจอ (`geometryViolations = 0` ทั้ง 16 ภาพ)** โดยทุก selector หลักของคิว (`.work .frame.body`, `.staffMobile`, `.metricrow`, `.metric`, `.queueTools`, `.tr`) ตรงพิกัดต้นแบบทั้งหมด
- **คำอธิบายความต่างระดับพิกเซลที่เหลือบน Desktop (`3,391` / `4,445 px`):** พื้นที่คอลัมน์เนื้อหา `#main` ทั้งหมด (หัวหน้า ป้ายขอบเขต บัตรตัวเลข ช่องค้นหา ตาราง แถวรายการ ป้ายสถานะ เวลา และส่วนท้าย) มีผลต่าง **0 px**; พิกเซลที่ต่างอยู่ในรางซ้าย `<aside id="left">` เท่านั้น เนื่องจาก `PvWorkNav` ตัดปุ่มจำลอง `สลับบทบาท` ออกตามข้อกำหนดห้ามมีปุ่มสลับบทบาทจำลอง ทำให้ข้อความหมายเหตุท้ายรางซ้ายขยับขึ้น 1 แถว ส่วนบนมือถือ (`28`, `29` ที่ `16 px` และ `27` แท็บเล็ตที่ `46 px`) เป็น subpixel anti-aliasing บนเส้นโค้ง SVG ของอวตาร/โลโก้เท่านั้น
- **การตรวจสองฝั่งของ CSS Breakpoints ครบ 16 ความกว้าง** (`320`, `365/366`, `390`, `480/481`, `760/761`, `768`, `945/946`, `1080/1081`, `1100/1101`, `1366`): ยืนยันการสลับการ์ด 2 บรรทัด (`<=760px`) ↔ ตาราง 5 คอลัมน์ (`>=761px`), แถบ `เมนูงาน` (`<=945px`) ↔ รางซ้าย `PvWorkNav` + ป้าย `.scope.desk` (`>=946px`), และการซ่อน/แสดง `.metric .badge` (`<=1100px` / `>=1101px`) โดยไม่มีการล้นแนวนอนและไม่โหลดโมดูลภาพ legacy แม้แต่ไฟล์เดียว ดู [responsive-breakpoints.json](reports/screenshot_capture/out/ui-rewrite/batch-04-a/responsive-breakpoints.json)

### ขอบเขตสภาพแวดล้อมที่ใช้ตรวจสอบ (ความโปร่งใสของหลักฐาน)

- **ตรวจจากซอร์สโค้ดจริงใน Repo:** อ่านสัญญา HTTP schema, SQL query ของ `list_issues`, กฎพีระมิด/ขอบเขตผู้รับ และ `config/roles.json` ของ backend ร่วมกับ router/stores/types ของ frontend และรัน Vite production build (`dist/`) จริง
- **ใช้ข้อมูล Fixture (`VITE_UI_FIXTURE=1`):** ใช้สำหรับการเทียบภาพพิกเซลและวัดเรขาคณิตกับ `PIRIvoice-Lite.html` (`check-batch-04-a.mjs`) และการตรวจคลิกข้ามหน้าคิว ↔ รายละเอียด ↔ wizard ในโหมดเทียบต้นแบบ
- **ใช้ HTTP Responses จำลอง (Mocked Service / Route Interception):** ใช้ในชุด Vitest (`v2Batch04A.spec.ts` 22 รายการ) และในการรัน Chromium จริงบนทั้ง `vite preview` (production bundle ที่ปิด fixture) และ `vite dev` (โหมดข้อมูลสด + สลับ `?ui=legacy`) เพื่อตรวจ query string `GET /api/issues?received=true`, ยอดรวมจาก `res.total`, legacy redirect `/issues/received` และการไม่เกิดคำขอรายแถว (`browser-production.log`)
- **สิ่งที่ยังไม่ได้รันบนระบบจริง:** ยังไม่ได้รันเชื่อมต่อฐานข้อมูล PostgreSQL จริง หรือทดสอบด้วยบัญชีจริงบนเซิร์ฟเวอร์ staging / production

### งานถัดไป

**Phase 04 · Batch 04-B** — เชื่อมคำสั่งปฏิบัติการของผู้รับงานและสภานักเรียนในหน้ารายละเอียดเรื่อง (`PvIssueDetailView` และแผ่นคำสั่งย่อย): รับเรื่องพร้อมตั้งเวลานับถอยหลัง (`POST /accept`, ค่าเริ่ม 3 วัน), ปรับเวลานับถอยหลัง (`PATCH /countdown`), เพิ่มและติ๊กเสร็จขั้นตอนแบบทางเดียว (`POST /steps`, `PATCH /steps/{sid}/complete`) + อัปโหลดรูปความคืบหน้า `progress` สูงสุด 3 รูป, ส่งต่อตามพีระมิด `room → level → council` (`POST /escalate`), ปิดเรื่อง (`POST /resolve`), ปฏิเสธเรื่องพร้อมบังคับกรอกเหตุผล (`POST /cancel`), เปลี่ยนปลายทาง (`PATCH /destination`), และอนุมัติคำขอขึ้นบอร์ดสาธารณะตามพฤติกรรมจริงของ Backend (`POST /approve-to-public`) พร้อมเทียบภาพเป้าหมาย `30`–`33`


---

## Phase 04 · Batch 04-B — Council Casework

ทำใน working tree ของ `feat/ui-rewrite-v2` จาก `6153378` ใช้ primitive v2 และ service เดิม ตรวจ API จาก `backend/routers/issue_router.py`, `backend/models/issue_schemas.py`, `backend/services/issue_service.py`, `image_service.py` และ `backend/core/rbac.py` โดยไม่มีการแก้ backend

### ไฟล์ที่เปลี่ยน

| พาธ | งาน |
|---|---|
| `frontend/src/v2/views/issues/PvIssueDetailView.vue`, `PvCaseAction.vue` (ใหม่), `casework.ts` (ใหม่) | แผ่นรายละเอียดและฟอร์มยืนยันตามคำสั่ง ตรวจข้อมูล กันส่งซ้ำ และอ่านสถานะใหม่ |
| `frontend/src/v2/views/issues/issueAccess.ts`, `issuePresentation.ts` | สิทธิ์ผู้กระทำและเวลาที่ใช้แสดงผล |
| `frontend/src/v2/views/issues/PvIssueAttachments.vue`, `PvIssueImages.vue` | ตัวเลือกรูปตาม limits, ดูรูป ลองใหม่และลบ |
| `frontend/src/v2/fixtures/issueReference.ts`, `receivedQueueReference.ts`, `referenceAdapter.ts` | ผู้รับงานแต่ละระดับ ข้อมูลสภา ประวัติและขั้นตอน ตรึงเวลา 21 ธ.ค. 2026 เวลา 09.00 น. กรุงเทพฯ |
| `frontend/src/__tests__/v2Batch04B.spec.ts` (ใหม่) | ทดสอบผ่าน Vue, Pinia, router, service จริง และจำลอง HTTP client |
| `reports/ui_rewrite_visual/targets.json`, `check-batch-04-b.mjs` (ใหม่), `UI-REWRITE-STATE.md` | เส้นทางและการคลิกเทียบภาพ วัด geometry และบันทึกผล |

### สัญญาและสิทธิ์ที่ตรวจ

ทุกพาธด้านล่างต่อจาก `/api/issues/{id}` ตัวตนจริงมาจาก auth store และสิทธิ์จากข้อมูลล่าสุดของเรื่อง เมื่อส่งคำสั่งจะอ่านรายละเอียดด้วย `getIssue(id, { fresh: true })` และโหลดรายการรูปพร้อม limits อีกครั้ง รวมถึงเมื่อคำสั่งผิดพลาด หากอ่านสถานะไม่ได้ให้ลองโหลดใหม่ก่อนสั่งซ้ำ

- `POST /accept` เฉพาะ pending/escalated ที่ยังไม่มีผู้รับและผ่านขอบเขตพีระมิด ซ่อนเสมอเมื่อ reporter_id ตรงกับผู้ใช้ ป้อน `estimated_days` เริ่ม 3 วัน บังคับจำนวนเต็ม 1–365 เช่นเดียวกับ `PATCH /countdown` เมื่อมีผู้รับและ countdown
- สิทธิ์จัดการตาม `_can_manage_issue` สำหรับ current_assignee_id, is_admin หรือครูที่ staff_level ตรงกับชั้นของเรื่อง โดยใช้ส่วนหน้าของ room_name เช่น ม.4/1 เมื่อ IssueOut ไม่มีฟิลด์ชั้นแยก คงแก้ไขสำหรับเจ้าของและ admin ตาม 03-B ยกเลิกเฉพาะเจ้าของผ่าน `POST /cancel` ได้ cancelled เหตุผลเลือกกรอก ผู้จัดการที่ไม่ใช่ผู้แจ้งต้องกรอกเหตุผลหลัง trim จึงส่ง cancel เพื่อให้ได้ rejected
- `POST /steps` ส่ง step_title และ step_detail เมื่อกรอก `PATCH /steps/{sid}/complete` ทำได้ทางเดียวตาม complete_step ช่องที่สำเร็จแล้ว disabled ต้นแบบอนุญาตให้ถอนเครื่องหมาย
- `POST /images` ใช้ multipart files และ kind=progress เฉพาะผู้รับปัจจุบัน บีบอัดรูปก่อนส่ง จำกัดด้วย min(3, max_progress) ลบจำนวน progress เดิม ตรวจ max_per_request และ size_limit_mb เก็บไฟล์ให้ลองใหม่เมื่อส่งล้มเหลว `DELETE /images/{image_id}` มีแผ่นยืนยันสำหรับผู้รับที่อัปโหลดเองขณะเรื่องเปิด หรือ admin ผู้รับเก่าที่เสียสิทธิ์จัดการเห็นรูปแบบอ่านอย่างเดียว
- `POST /escalate` room → level → council ซ่อนเมื่อถึงสภา ผู้รับเดิมเห็นผลตามสิทธิ์ใหม่และยังคอมเมนต์ได้ตามสถานะ `POST /resolve` ส่งบันทึกผลผ่าน reason ปิดแผ่นกลับ received-issues พร้อม query ที่ผ่าน allowlist หรือกลับ my-issues ตามที่มา
- `PATCH /destination` ส่ง requested_destination เป็น normal / talk / vote ให้สภาหรือผู้มี RECEIVE_ISSUES ในห้องเดียวกันขณะเรื่องอยู่ระดับ room การเปลี่ยนระดับคืนสถานะ pending ล้างผู้รับและเวลา เปลี่ยน talk ↔ vote ที่สภาคงผู้รับเดิม
- `POST /approve-to-public` ตรวจ isCouncilAuthority แยกจากครูทั่วไปและสิทธิ์จัดการเรื่อง อนุมัติก่อนรับได้เฉพาะคำขอ talk/vote ที่เปิดและยังไม่มี published_board_id ส่ง board_type ตรงคำขอและ allow_comments เพิ่ม vote_choices เฉพาะ vote จำนวน 2–10 ข้อที่ไม่ซ้ำกัน แสดง title และ description ต้นฉบับแบบอ่านอย่างเดียวและแจ้งว่าปิดทันทีเป็น resolved อ่าน published_board_id เพื่อเปิด board-detail ต่างจากต้นแบบที่ให้เขียนข้อความใหม่และติดตามงานต่อ
- รูปแนบ report/progress ใน issue_images ไม่ถูกคัดลอกไปบอร์ด ข้อยกเว้นที่พบใน SQL ของ approve_to_public คือการนำ `issues.image_url` รุ่นเก่าไปใส่ `cover_image_url` พร้อมใช้ reporter_id และ is_anonymous เดิม หน้าตรวจคำขอแสดงคำเตือนเพิ่มเมื่อมีรูปปกเดิม
- จุดที่ต้องยืนยันบน backend จริง ได้แก่ `_ensure_assignee` เลือกเฉพาะ current_assignee_id จึงขาด room_id เมื่อครูทำแทน และสาขาแก้ countdown ของผู้ดูแลที่ไม่มี countdown ของตนเลือกเฉพาะ id, room_id จึงขาด current_assignee_id ที่ `_can_manage_issue` อ่าน บัญชี special อาจมีข้อจำกัดจากการอ่าน students ของ service ด้วย

### ภาพและ geometry

รัน `VITE_UI_FIXTURE=1 npm run dev -- --host 127.0.0.1 --port 5186` ใน frontend และ `node reports/ui_rewrite_visual/check-batch-04-b.mjs http://127.0.0.1:5186` จากราก repo เปิด Lite ที่ #inbox, #room, #president และตรวจทั้ง --sbs.png กับ --diff.png ครบ 8 คู่ของ 30–33 ไม่มี mask ใช้ [reference](reports/screenshot_capture/out/ui-rewrite/reference/) 141 PNG ตรวจ SHA-256 รวมก่อนและหลังเท่ากัน `113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498`

| Target | Pixel diff 390×844 | Pixel diff 1366×768 | สิ่งที่ต่างจาก Lite |
|---|---:|---:|---|
| 30 | 3,686 | 7,283 | ปุ่มเปลี่ยนปลายทาง บันทึกเรื่อง และช่องตอบ |
| 31 | 1,293 | 4,650 | ข้อความช่วง 1–365 วัน |
| 32 | 8,328 | 11,166 | ปุ่มปรับเวลา ช่องที่ติ๊กแล้วล็อก ปุ่มเพิ่มเมื่อยังว่าง และส่วนรูปความคืบหน้า |
| 33 | 11,718 | 55,990 | ข้อความเดิมและคำเตือนจริง โฟกัสช่องโหวตหลังกรอกด้วยสคริปต์ พื้นหลังคิวนับ 3 เรื่องเปิด แยก 1 เรื่องจบแล้ว ต้นแบบรวม 4 เรื่อง |

พิกัด x/y และขนาดกว้าง/สูงต่าง 0.00 CSS px ที่ความละเอียดการวัด 2 ตำแหน่ง ทั้ง 32 ชุดของ dialog[open], .ticketTitle, dialog .primary.wide, .history, #days, .foot, .stafflinks, .opscard, .step, #publicTitle, #publicText, #choices ตาม target ทั้ง 23 ภาพมี 0 selector เกิน 2 CSS px ตรวจ 40 สถานะที่ 320, 390, 480, 481, 760, 761, 768, 945, 946, 1366 px ไม่มี dialog ล้นแนวนอนหรือโหลดโมดูลภาพ legacy รางซ้าย desktop ต่างจาก Lite เพราะไม่มีปุ่มสลับบทบาทจำลอง

ตรวจ regression 10, 11, 20, 27, 28, 29 เทียบกับ actual ของ 04-A โดยตรง 13/15 ภาพตรงทุกพิกเซล เฉพาะ desktop 20 ต่าง 46 px (ค่าสีต่างสูงสุด 3) และ 28 ต่าง 28 px ในขอบเขต x=95–126 ของรางซ้ายและโลโก้

หลักฐานอยู่ใน `reports/screenshot_capture/out/ui-rewrite/batch-04-b/` ได้แก่ [actual](reports/screenshot_capture/out/ui-rewrite/batch-04-b/actual/), [ภาพข้างกันและผลต่าง](reports/screenshot_capture/out/ui-rewrite/batch-04-b/diff/), [รายงานเทียบภาพ](reports/screenshot_capture/out/ui-rewrite/batch-04-b/comparison-report.json), [geometry](reports/screenshot_capture/out/ui-rewrite/batch-04-b/geometry.json), [regression](reports/screenshot_capture/out/ui-rewrite/batch-04-b/regression.log) และ [visual.log](reports/screenshot_capture/out/ui-rewrite/batch-04-b/visual.log)


### ผลทดสอบและขอบเขตหลักฐาน

- รันจาก `frontend/` ตามลำดับ `npm run type-check`, `npm run lint`, `CI=1 npm run test:unit`, `npm run build` ได้ exit 0 ทุกคำสั่ง 58/58 ไฟล์ 975/975 เทสต์ ตรงกับ vitest list รวม 34 เทสต์ใหม่ใน v2Batch04B.spec.ts และชุด 03-B/04-A ดู [frontend-gates.log](reports/screenshot_capture/out/ui-rewrite/batch-04-b/frontend-gates.log) และ [unit-collection.log](reports/screenshot_capture/out/ui-rewrite/batch-04-b/unit-collection.log)
- เทสต์รับเรื่องล้มก่อนเพิ่มปุ่ม ทดลองถอด guard เหตุผลปฏิเสธแล้วเทสต์ล้มที่ปุ่มยืนยันเมื่อกรอกช่องว่าง คืนไฟล์และรันผ่านครบ ดู [red.log](reports/screenshot_capture/out/ui-rewrite/batch-04-b/red.log) และ [mutation.log](reports/screenshot_capture/out/ui-rewrite/batch-04-b/mutation.log)
- สแกน production dist 507 ไฟล์ด้วยตัวระบุ fixture 55 รายการ พบ 0 matches รวมชื่อ chunk ข้อมูลเคส เวลาและ token ทดสอบ การตรวจรอบแรกจับ scopeSubtitle ซึ่งเป็นป้ายงานจริงใน receivedQueue.ts ตั้งแต่ 6153378 จึงปรับการค้นชื่อฟิลด์ title ให้ตรงทั้งคำ ดู [fixture-scan.log](reports/screenshot_capture/out/ui-rewrite/batch-04-b/fixture-scan.log)
- ใช้ fixture เฉพาะฉากเทียบภาพและข้อมูลตั้งต้นในเทสต์ โหมดตรวจภาพแสดงแผ่นคำสั่งโดยไม่ส่ง mutation จัดการเคสจริง กรอกตัวเลือกของ target 33 ด้วย appInput ในสคริปต์ กรณีใช้งานจริงเริ่มด้วยช่องว่าง
- Vitest จำลอง response ที่ชั้น api และการบีบอัดไฟล์ ตรวจ payload ของ service รวม FormData และ retry ส่วน Chromium ปิด fixture ใช้ Playwright intercept HTTP จำลองบน Vite dev และ production preview ทดสอบผู้แจ้ง → หัวหน้าห้อง → ประธานระดับ → สภา → ปิดเรื่อง → ผู้แจ้งเห็นผล และสภาอนุมัติโหวตก่อนรับงาน ดู [browser-dev.log](reports/screenshot_capture/out/ui-rewrite/batch-04-b/browser-dev.log) และ [browser-production.log](reports/screenshot_capture/out/ui-rewrite/batch-04-b/browser-production.log)
- ยังไม่ได้ยืนยันการทำงานกับ FastAPI, PostgreSQL, ที่เก็บรูป, การส่งแจ้งเตือน หรือบัญชีจริงบน staging/production ผลฝั่งเซิร์ฟเวอร์ข้างต้นอิงซอร์สโค้ดและ response จำลอง

### งานถัดไป

**Phase 05 · Batch 05-A** — กิจกรรม ลงทะเบียน รายชื่อสำรอง และเช็กอิน QR


---

## Phase 05 · Batch 05-A & 05-B — Events, Announcements, Notifications, Push & Quiet Hours

ทำงานใน working tree ของ `feat/ui-rewrite-v2` ต่อจาก `6153378` (คงงานค้าง Batch 04-B, `.agents/skills/**`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs` ไว้ครบถ้วน ไม่คอมมิตปน และไม่แก้ backend)

### ไฟล์ที่สร้างและแก้

#### Batch 05-A (Events)
- `frontend/src/v2/views/events/eventPresentation.ts`, `PvQrTicket.vue`, `PvEventsView.vue`, `PvEventDetailView.vue`, `PvEventAdminView.vue`, `PvEventFormView.vue`, `PvEventRegistrationsView.vue`, `PvEventScannerView.vue`
- `frontend/src/v2/fixtures/eventReference.ts` (เฉพาะ `VITE_UI_FIXTURE=1`, ตัดทิ้งจาก production bundle)
- `frontend/src/__tests__/v2Batch05A.spec.ts` (8 tests)
- `reports/ui_rewrite_visual/check-batch-05-a.mjs`, `reports/ui_rewrite_visual/targets.json`

#### Batch 05-B (Announcements, Notifications, Push & Quiet Hours)
- `frontend/src/v2/views/announcements/announcementPresentation.ts`, `PvAnnouncementsAdminView.vue`
- `frontend/src/v2/views/notifications/PvNotificationsView.vue`
- `frontend/src/v2/views/settings/PvNotificationPrefs.vue`, `PvQuietHoursPanel.vue`, `PvSettingsView.vue`
- `frontend/src/v2/fixtures/notificationsReference.ts` (เฉพาะ `VITE_UI_FIXTURE=1`, ตัดทิ้งจาก production bundle)
- `frontend/src/__tests__/v2Batch05B.spec.ts` (6 tests)
- `reports/ui_rewrite_visual/check-batch-05-b.mjs`, `reports/ui_rewrite_visual/targets.json`
- `frontend/src/router/index.ts`, `frontend/src/v2/composables/useUiVersion.ts`, `frontend/src/main.ts`

### ผลด่านตรวจ, Fixture Scan และเทียบภาพ

- **ด่านตรวจ 4 ด่านจาก `frontend/`:** `npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build` ผ่าน exit `0` (**60/60 test files, 989/989 tests passed**, รวม `v2Batch05A.spec.ts` 8 tests และ `v2Batch05B.spec.ts` 6 tests)
- **Fixture Scan (`frontend/dist/`):** สแกนตัวระบุ fixture ของ Batch 05-A/B พบ **0 hits**
- **Immutable Reference SHA-256:** `113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498` (141 PNGs คงเดิม)
- **ผลเทียบภาพ Batch 05-A (`reports/screenshot_capture/out/ui-rewrite/batch-05-a/`):**
  - `08-student-events-upcoming`: `3,674 px` (mobile) / `2,638 px` (desktop), `geomViolations = 0`
  - `09-student-events-mine`: `89,630 px` (mobile) / `139,039 px` (desktop), `geomViolations = 0`
  - `21-sheet-event-detail`: `119,269 px` (mobile) / `197,007 px` (desktop), `geomViolations = 0`
  - `38-work-events-admin`: `42,002 px` (mobile) / `97,242 px` (desktop), `geomViolations = 0`
  - `39-work-events-checkin-sheet`: `125,898 px` (mobile, `dialog[open]` `dh=+8px`) / `370,709 px` (desktop, `dialog[open]` `dh=+8px`, `.switchline` `dy=+4px`) — ตรวจ responsive 50 กรณี (10 ความกว้างจอ) ไม่มี overflow และไม่โหลด legacy visual modules
- **ผลเทียบภาพ Batch 05-B (`reports/screenshot_capture/out/ui-rewrite/batch-05-b/`):**
  - `04-student-home-announcements`: `44,148 px` (mobile, `geomViolations=1`) / `53,287 px` (desktop, `geomViolations=0`)
  - `24-sheet-notifications`: `141,100 px` (mobile) / `257,213 px` (desktop) — `dialog[open]` ต่างความสูงจากจำนวนรายการตัวอย่าง 3 vs 5 รายการ
  - `25-sheet-notification-settings`: `97,420 px` (mobile) / `217,609 px` (desktop) — ขนาด `.switchline` และ `.note` ตรงกัน ต่างระยะ `dy=+18px/+9px`
  - `34-work-council-announcements`: `35,040 px` (mobile) / `52,405 px` (desktop), `geomViolations = 0`
  - `44-work-admin-quiet-hours`: `4,253 px` (mobile) / `39,670 px` (desktop), `geomViolations = 0` — ตรวจ responsive 50 กรณี (10 ความกว้างจอ) ไม่มี overflow และไม่โหลด legacy visual modules

### งานถัดไป

**Phase 06 · Batch 06-B** — สมาชิกและสิทธิ์ (Students, Officers & Special Accounts)

---

## Phase 06 · Batch 06-A — Dashboards & Content Moderation

ทำงานใน working tree ของ `feat/ui-rewrite-v2` ต่อจาก Phase 05 (คงงานค้าง Batch 04-B, Batch 05-A/B, `.agents/skills/**`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs` ไว้ครบถ้วน ไม่คอมมิตปน และไม่แก้ backend)

### ไฟล์ที่สร้างและแก้

- `frontend/src/v2/views/dashboard/PvDashboardView.vue` — หน้าภาพรวม (`/app/dashboard`): บัตรสรุป 4 ช่อง (`.metricrow`) พร้อมลิงก์ไปคิวรับเรื่อง (แนบ `?levels=` เฉพาะเมื่อ `scope === 'all'`), กราฟแท่งแนวนอนแยกตามหมวดหลักและสถานะงานคงค้าง (`.statsgrid` / `.barline`), รายการ `สิ่งที่ต้องดูต่อ` ตามสิทธิ์จริง, กราฟแนวโน้ม 7 วันและสถิติการใช้งาน 30 วัน (`/api/dashboard/traffic` เฉพาะ `scope === 'all'`, ไม่เรียกเมื่อ `scope === 'level'` เพื่อกัน 403), พร้อม empty/error/retry และกรณี `scope === 'none'`
- `frontend/src/v2/views/boards/PvBoardReportsView.vue` — หน้าจัดการรายงานเนื้อหา (`/app/boards/reports`): แท็บ `รอตรวจ / ตรวจแล้ว`, กรองสาเหตุ (`bullying|profanity|spam|privacy|other`), ค้นหา (debounce 300ms), แบ่งหน้า, อ่านแจ้งเตือนกลุ่ม `report` อัตโนมัติ, แผ่นยืนยัน `PvSheet` สำหรับ `ซ่อนเนื้อหา` และ `ยกคำรายงาน` พร้อมช่องหมายเหตุและ double-submit guard (ไม่ใช้ `Swal`)
- `frontend/src/v2/fixtures/dashboardReference.ts` (เฉพาะ `VITE_UI_FIXTURE=1`, ตัดทิ้งจาก production bundle)
- `frontend/src/router/index.ts`, `frontend/src/v2/composables/useUiVersion.ts`
- `frontend/src/__tests__/v2Batch06A.spec.ts` (7 tests; อัปเดต `v2Batch02B.spec.ts` ให้ `isRouteV2Ready('board-reports') === true`)
- `reports/ui_rewrite_visual/check-batch-06-a.mjs`, `reports/ui_rewrite_visual/targets.json`

### ผลด่านตรวจ, Fixture Scan และเทียบภาพ

- **ด่านตรวจ 4 ด่านจาก `frontend/`:** `npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build` ผ่าน exit `0` (**61/61 test files, 996/996 tests passed**, รวม `v2Batch06A.spec.ts` 7 tests; build 15.61s)
- **Fixture Scan (`frontend/dist/`):** สแกนตัวระบุ fixture ของ Batch 06-A พบ **0 hits**
- **Immutable Reference SHA-256:** `113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498` (141 PNGs คงเดิม)
- **ผลเทียบภาพ Batch 06-A (`reports/screenshot_capture/out/ui-rewrite/batch-06-a/`):**
  - `35-work-teacher-moderation`: `132,392 px` (mobile) / `308,022 px` (desktop), `geomViolations = 2` (แถบ `.queueTools` ค้นหา/กรองสาเหตุที่เพิ่มตาม API จริงทำให้การ์ดขยับลง `dy=+69px/+75px`)
  - `36-work-president-dashboard`: `94,203 px` (mobile) / `146,175 px` (desktop), `geomViolations = 4` (`.statsgrid` สูงขึ้น `dh=+52.25px` จาก 4 สถานะจริงใน `DashboardSummary`)
  - `37-work-teacher-dashboard`: `24,940 px` (mobile) / `102,971 px` (desktop), `geomViolations = 1` (`.metricrow` ตรง `0.00 px`, `.statsgrid` `dh=+52.25px`)
  - `46-work-mobile-staff-menu`: `9,957 px` (mobile), `geomViolations = 0`
  - ตรวจ responsive 30 กรณี (10 ความกว้างจอ × 3 targets) ไม่มี horizontal overflow, ไม่โหลด legacy visual modules, และตรวจ interactive moderation confirm sheet ผ่านครบ

### งานถัดไป

**Phase 06 · Batch 06-B** — สมาชิกและสิทธิ์ (Students, Officers & Special Accounts)

---

## Phase 06 · Batch 06-B — สมาชิกและสิทธิ์

- ทำบน `feat/ui-rewrite-v2` ที่ `6153378` ใน working tree เดิม ยังไม่ commit หรือ stage รักษางาน Batch 04-B, 05-A/B, 06-A และไฟล์เครื่องมือเดิมทั้งหมด ไม่แก้ backend
- `frontend/src/router/index.ts` และ `frontend/src/v2/composables/useUiVersion.ts` เปิด v2 สำหรับ `/app/students`, `/app/users`, `/app/admin/special-accounts` พร้อมทางกลับ legacy เดิม
- `frontend/src/v2/views/admin/{PvPeopleView.vue,PvMemberEditor.vue,people.ts}` รวมรายชื่อและแท็บเจ้าหน้าที่ (นักเรียนที่มีตำแหน่ง) กรองห้อง บทบาท ปี และค้นข้ามปีเมื่อมีคำค้น ดูประวัติ แก้ข้อมูลและหน้าที่ ทบทวนก่อนยืนยัน ป้องกันส่งซ้ำ และแสดงรหัสชั่วคราวครั้งเดียว เก็บ draft แยกตามผู้ใช้และแถวโดยตัดรหัสผ่านออก
- `frontend/src/services/{student,specialAccount}.ts` ขอรายชื่อและประวัติโดยไม่ใช้ cache หลังบันทึกล้าง query และโหลดสิทธิ์กับรายชื่อใหม่ ใช้ `students.id` สำหรับประวัติ แก้ไข และรีเซ็ตนักเรียน ใช้ `users.id` สำหรับบัญชีพิเศษ
- สิทธิ์ `MANAGE_STUDENTS` แยก level (ถึง rank 2) และ teacher ตามระดับชั้น ส่วน school จัดการทุกชั้น บัญชีพิเศษใช้ `is_admin` เท่านั้น API ปีการศึกษาต้องมี `MANAGE_SETTINGS` ผู้ไม่มีสิทธิ์นี้ยังใช้ปีปัจจุบันและค้นข้ามปีได้
- API บัญชีพิเศษไม่เปิดเผย `SUPER_ADMIN_ID` หรือ flag ระบุเจ้าของ จึงอาศัย guard เดิมของ server สำหรับการแก้ไข ระงับ ลบ และรีเซ็ต พร้อมแสดงข้อผิดพลาด หน้าเว็บปิดการลบ ระงับ และเปลี่ยนสิทธิ์ตนเอง การทบทวนเตือนเรื่องการส่งต่อเคส แต่ไม่มีจำนวนเคสรายคนจาก API นี้ การสร้างนักเรียนแบบไม่กำหนดรหัสต้องรีเซ็ตเพื่อรับรหัสชั่วคราว เพราะ POST ส่งกลับเพียง ID
- `frontend/src/main.ts`, `frontend/src/v2/fixtures/{peopleReference,referenceAdapter}.ts` ใช้ข้อมูลจำลองเฉพาะโหมดเทียบภาพ แถบข้อความจำลองในต้นแบบเป็นปุ่มเปิดตัวกรองในงานจริง

### ผลตรวจ Batch 06-B

- `frontend/src/__tests__/v2Batch06B.spec.ts` ผ่าน 12 ข้อ ตรวจสิทธิ์ ข้อมูลที่ส่ง การทบทวน การส่งซ้ำ ประวัติ รหัสผ่าน ข้อผิดพลาด และผลตอบกลับผิดลำดับ ทดลองถอดตัวกรอง council ของ level ชั่วคราว เทสต์ล้ม 2 ข้อ คืนเงื่อนไขและรันผ่านแล้ว
- Playwright แบบไม่เปิด fixture ใช้ API สังเคราะห์ เปิด deep link และฟอร์มทั้งสามเส้นทางที่ 390 px สำหรับ teacher, level_president และ admin ผ่าน ไม่มีการเขียนข้อมูลจริง
- `reports/ui_rewrite_visual/targets.json` และ `node reports/ui_rewrite_visual/check-batch-06-b.mjs` ใช้ Vite ที่ 127.0.0.1:5189 พร้อม `VITE_UI_FIXTURE=1` ตรวจ target `40-work-admin-people` ครบ 10 ความกว้าง ไม่ล้น ไม่โหลด legacy visual modules และเปิดฟอร์มได้
- เปิดตรวจ SBS และ diff ทั้งสองขนาดใน `reports/screenshot_capture/out/ui-rewrite/batch-06-b/diff/` ผลอยู่ใน `comparison-report.json` และ `geometry.json` มือถือ 390×844 ต่าง 0 px เดสก์ท็อป 1366×768 ต่าง 3,394 px เฉพาะแถบข้างที่ไม่มีปุ่มสลับบทบาทจำลอง จึงเลื่อนข้อความท้ายแถบขึ้น 44 px ไม่มี mask
- ตำแหน่งและขนาด (x, y, w, h) ของ `.titlebar`, `.tabs`, `#memberList .linkrow` ตามลำดับ ตรง reference ทุกค่าที่ทศนิยมสองตำแหน่ง ไม่มี geometry violation
  - 390×844 — (15, 130, 360, 44), (14, 272.38, 362, 47), (29, 394.17, 332, 70.83)
  - 1366×768 — (350, 92, 924, 44), (350, 212.69, 924, 49), (372, 340.48, 880, 70.83)
- Reference 141 PNG คงเดิม SHA-256 `113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498`
- จาก `frontend/` รัน `npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build` ผ่าน exit 0 ทั้ง 62 ไฟล์ 1,008 เทสต์ Vite build 16.16s สแกนชื่อและเนื้อหาทั้ง 538 ไฟล์ใน `dist/` ด้วยตัวระบุ fixture 11 รายการ รวม `peopleReference`, ข้อความจำลอง, token ทดสอบ และ `VITE_UI_FIXTURE` พบ 0 hits

### งานถัดไป

**Phase 06 · Batch 06-C** — Excel Import, Academic Years/Terms, Rollover, Moves, Reconciliation, Handoff & Audit/System (ดำเนินการแล้ว ดูหัวข้อถัดไป)

---

## Phase 06 · Batch 06-C — School Operations, Academic Years/Terms, Audit & System

- ทำใน working tree ของ `feat/ui-rewrite-v2` ต่อจาก `6153378` โดยคงงานค้างทุก Batch (04-B, 05-A/B, 06-A/B) รวมถึง `.agents/skills/**`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs` ไว้ครบถ้วน ไม่ stage/commit และไม่แก้ backend
- `frontend/src/router/index.ts` และ `frontend/src/v2/composables/useUiVersion.ts` เปิด v2 สำหรับ 11 เส้นทางผ่าน `frontend/src/v2/views/admin/PvSchoolPage.vue` และตรวจสิทธิ์ใน `schoolOperations.ts` (`import-students`, `student-moves`, `orphaned-assignments`, `promote-students`, `year-reconciliation`, `academic-years`, `academic-year-new`, `academic-year-edit`, `academic-terms`, `audit-logs`, `server-status`)
- สร้าง view และคอมโพเนนต์ใหม่ภายใต้ `frontend/src/v2/views/admin/`: `PvImportView.vue`, `PvMovesView.vue`, `PvAcademicYearsView.vue`, `PvAcademicYearFormView.vue`, `PvAcademicTermsView.vue`, `PvPromoteView.vue`, `PvReconcileView.vue`, `PvHandoffView.vue`, `PvAuditView.vue`, `PvSystemView.vue`, เพิ่มทางเข้าย้ายห้องใน `PvPeopleView.vue` และเพิ่ม `kind="date"` ใน `PvField.vue`
- เพิ่มตัวเลือก `noCache` ใน `services/{year,settings,rollover,issue}.ts` และปรับ `settings.spec.ts` ตรวจซ้ำกับ callers เดิม
- ปรับ `PvBoardReportsView.vue` และ `PvDashboardView.vue` (จาก 06-A) ให้โหลด `dashboardReference` แบบ dynamic import เฉพาะเมื่อ `import.meta.env.VITE_UI_FIXTURE === '1'` เพื่อไม่ให้ Vite ปล่อย side-effect chunk `dashboardReference` เข้า `dist/`
- ใช้ `frontend/src/v2/fixtures/{referenceAdapter,academicReference}.ts` และ `frontend/src/main.ts` สำหรับโหมด `VITE_UI_FIXTURE=1` เท่านั้น

### ผลตรวจ Batch 06-C

- **ด่านตรวจ 4 ด่านจาก `frontend/`:** `npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build` ผ่าน exit `0` (**63/63 test files, 1,030/1,030 tests passed**, Vite build `13.03s`)
  - `frontend/src/__tests__/v2Batch06C.spec.ts` ผ่าน **22/22 ข้อ**: สิทธิ์และขอบเขตครู/สภา/admin ทั้ง 11 route, membership IDs, เลือกแถว import, `run_id` กับ `409`, ส่งต่อและโหลดใหม่, cursor, `PATCH` ปี, บล็อก apply เมื่อเปลี่ยนปี/mapping หลัง preview และตรวจปีในผลลัพธ์, สร้าง/แก้ภาคเรียนพร้อมกันวันที่ผิดและทิ้งผลตอบกลับผิดลำดับ, กู้ draft ปีการศึกษาจาก `sessionStorage`, และสลับแท็บ/pause-resume ของระบบ monitor
  - Mutation check บนสำเนา `/tmp/pv06c.SutbDUmn` ลดเงื่อนไข school เป็น `manage` อย่างเดียว ล้มตรง assertion สมาชิกสภา 1 ข้อ (17 ข้อที่เหลือผ่าน); ต้นฉบับคงเงื่อนไข school ไว้
- **Fixture Scan (`node reports/ui_rewrite_visual/check-batch-06-c.mjs http://127.0.0.1:5196 --scan`):** ตรวจ production `dist/` **557 ไฟล์** กับ **16 markers** พบ **0 hits**
- **Production Preview Deep-Link Probe (`/tmp/pv06c.SutbDUmn/probe.mjs` บน `vite preview` `127.0.0.1:5197`):** เปิดทั้ง 11 เส้นทางในโหมด production ด้วย HTTP responses สังเคราะห์ที่ `390×844` ผ่าน exit `0` (`0` overflow, `data-ui="v2"`)
- **ภาพเทียบและ Geometry (`reports/screenshot_capture/out/ui-rewrite/batch-06-c/`):**
  - Immutable Reference SHA-256 (141 PNGs): `113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498` (คงเดิม)
  - ตรวจ `41`, `42`, `43` ที่ความกว้าง `360`, `390`, `768`, `1366` px ไม่มี overflow และไม่โหลด legacy visual modules; เปิดตรวจ SBS/diff ทั้ง 6 คู่ ไม่มี mask; **ทุก selector ผ่านเกณฑ์ 2 CSS px (`geomViolations = 0`)**:
    - `41-work-admin-year`: mobile `390×844` `10,387 px` (`main .paper` `(12, 179.55, 366, 215.33)`, `.line.row` `(29, 467.64, 332, 63)`) · desktop `1366×768` `12,387 px` (`main .paper` `(350, 146.19, 924, 223.33)`, `.line.row` `(372, 450.28, 880, 63)`)
    - `42-work-admin-year-reconcile`: mobile `390×844` `10,302 px` (`dialog[open]` `(0, 396.94, 390, 447.06)`, `#from-year` `(18, 504.63, 354, 50)`, `.foot` `(0, 759, 390, 64)`) · desktop `1366×768` `12,357 px` (`dialog[open]` `(418, 160.47, 530, 447.06)`, `#from-year` `(440, 268.16, 486, 50)`, `.foot` `(418, 522.53, 530, 64)`)
    - `43-work-admin-audit`: mobile `390×844` `7,297 px` (`main .paper` `(12, 179.55, 366, 167.78)`, `.line.row` `(29, 195.55, 332, 68.39)`) · desktop `1366×768` `11,701 px` (`main .paper` `(350, 146.19, 924, 175.78)`, `.line.row` `(372, 166.19, 880, 68.39)`)
  - ตรวจ visual regression เป้าหมาย `35`, `36`, `37` (06-A) และ `40` (06-B) หลังแก้ dynamic import ให้ผลตรงกับรายงานเดิมทุกพิกเซล (`40` mobile `0 px`, desktop `3,394 px`, `geomViolations = 0`)
- **ขอบเขตหลักฐาน:** การทดสอบทั้งหมดใช้ข้อมูลสังเคราะห์และ HTTP responses จำลอง ยังไม่มีผลทดสอบกับ API/ฐานข้อมูลจริงบน staging หรือ production

### งานถัดไป

**Phase 08** — Independent Full Audit, Legacy Presentation Removal & Release Readiness (หยุดที่ Phase 07 ตามขอบเขตที่กำหนด)

---

## Phase 07 — Public Landing, Auth, Profile/Password, More, Playbooks & PWA Install Banner

- ทำใน working tree ของ `feat/ui-rewrite-v2` ต่อจาก `6153378` โดยคงงานค้างทุก Batch (04-B, 05-A/B, 06-A/B/C) รวมถึง `.agents/skills/**`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs` ไว้ครบถ้วน ไม่ stage/commit และไม่แก้ backend
- `frontend/src/router/index.ts`, `frontend/src/v2/composables/useUiVersion.ts`, `frontend/src/v2/composables/useWorkMode.ts` และ `frontend/src/v2/shell/PvAppShell.vue` เปิด v2 สำหรับ 9 เส้นทาง (`landing`, `login`, `sso-logout`, `more`, `profile`, `profile-edit`, `profile-password`, `playbooks`, `playbook-reader`) พร้อมคงสวิตช์ `?ui=legacy`
- สร้างไฟล์ใหม่ภายใต้ `frontend/src/v2/`:
  - `views/public/PvLandingView.vue` — เรียกเฉพาะ `/api/v1/public/{stats,stats/trend,resolved-cases,announcements}`, กรองลิงก์ประกาศ, แยก loading/error+retry/empty
  - `views/auth/PvLoginView.vue` — คง `safeRedirect()` และส่งต่อ `?redirect=` ผ่าน `mustChangePassword`
  - `views/profile/PvChangePasswordView.vue` — เปลี่ยนรหัสผ่าน, `markPasswordChanged()`, กลับปลายทาง `safeRedirect()`
  - `views/sso/PvSsoLogoutView.vue` — `authStore.logout()` + `window.location.replace('/login')`
  - `views/profile/PvMoreView.vue` — เมนูรวม, ทางเข้าพื้นที่ทำงานตามสิทธิ์, `PvSchoolTools`, คู่มือ และออกจากระบบ
  - `views/profile/PvProfileView.vue` — รองรับนักเรียน (แก้ชื่อเล่น + `getMyStats`) และ fallback 404 สำหรับบัญชี `account_type='special'` จาก `authStore.user` + การ์ดวินิจฉัย PWA (`installDiagnostics`/`installNow`)
  - `views/profile/PvProfileEditView.vue` & `profileForm.ts` — `buildProfilePatch`, dirty guard 3 ชั้น (`onBeforeRouteLeave`, `beforeunload`, `sessionStorage`), อัปโหลด/ลบรูปโปรไฟล์
  - `views/playbooks/PvPlaybooksView.vue` & `PvPlaybookReaderView.vue` — คู่มือ 6 เล่ม, จำหน้าล่าสุดใน `localStorage`, ปุ่มลูกศรคีย์บอร์ด, `PvLightbox`
  - `shell/PvInstallBanner.vue` — ผูก `src/pwa.ts` เดิมและซ่อนบนหน้า `navHidden`/`fullscreen`

### ผลตรวจ Phase 07

- **ด่านตรวจ 4 ด่านจาก `frontend/`:** `npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build` ผ่าน exit `0` (**64/64 test files, 1,040/1,040 tests passed**, Vite build `17.43s`)
  - `frontend/src/__tests__/v2Phase07.spec.ts` ผ่าน **10/10 ข้อ**: ตรวจทั้ง 9 route + `?ui=legacy`, public-only endpoints + URL sanitization บน Landing, `safeRedirect` + `mustChangePassword` บน Login/ChangePassword, SsoLogout, Profile 404 fallback สำหรับบัญชีพิเศษ, `buildProfilePatch` + dirty guard บน ProfileEdit, Playbooks 6 เล่ม + `localStorage`, และ `PvInstallBanner` บน `navHidden`
  - Mutation check บน `PvLoginView.vue` (ลบ `query: target ? { [REDIRECT_QUERY]: target } : {}`) ล้มตรง assertion `PvLoginView preserves safeRedirect through mustChangePassword and rejects open redirects` (`MUTATION_EXIT=1`) และคืนค่าต้นฉบับแล้ว
- **Fixture Scan (`node reports/ui_rewrite_visual/check-phase-07.mjs http://127.0.0.1:5198 http://127.0.0.1:5199 --scan`):** ตรวจ production `dist/` **578 ไฟล์** กับ **16 markers** พบ **0 hits**
- **ภาพเทียบ, Geometry และ Inferred Captures (`reports/screenshot_capture/out/ui-rewrite/phase-07/`):**
  - Immutable Reference SHA-256 (141 PNGs): `113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498` (คงเดิม)
  - `45-work-playbooks-catalog`: mobile `4,912 px` (`geomViolations = 0`), desktop `39,749 px` (`geomViolations = 0`)
  - `26-sheet-account-profile`: `#nickname` (`354×48.8` / `486×48.8`) และ `dialog .linkrow` (`354×76.83` / `486×76.83`) ขนาดตรง `dw=0, dh=0`; `dialog[open]` สั้นกว่าต้นแบบ `77.83 px` เพราะตัดแถวจำลองสลับบทบาทออกตามจริง
  - ชุด **Inferred Screens** (`reports/screenshot_capture/out/ui-rewrite/phase-07/inferred/`): จับภาพ `inferred-{landing,login,more,profile-edit,profile-password,playbook-reader}--{mobile,desktop}.png` ครบ 12 ภาพ (0 overflow, 0 legacy visual modules)
- **ขอบเขตหลักฐาน:** ใช้ข้อมูลสังเคราะห์และ HTTP responses จำลอง ยังไม่มีผลทดสอบกับ API/ฐานข้อมูลจริงบน staging หรือ production

---

## Phase 08 — Independent Full Audit, Legacy Presentation Removal & Release Readiness

- ทำใน working tree ของ `feat/ui-rewrite-v2` ต่อจาก commit `7af6e13` โดยรักษางานค้าง `.agents/skills/**`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs` ไว้ครบถ้วน ไม่แก้ `backend/` และไม่ deploy Production อัตโนมัติ
- **ถอด Legacy Presentation & Switch:** ลบ `src/layouts/MainLayout.vue`, `src/components/**`, `src/views/**` (39 ไฟล์ — คงเฉพาะ `src/views/Landing.vue` เดิมตามคำขอเจ้าของระบบพร้อม `src/assets/landing.css` แบบ lazy-load และ `data-ui="landing"`), `src/router/uiSwitch.ts`, `src/v2/composables/useUiVersion.ts`, `src/assets/main.css`, `src/composables/{useChartCrosshair,useMediaQuery}.ts`, `src/v2/fixtures/PvFixtureWorkStub.vue` และกฎ `html[data-ui='legacy']` ใน `src/App.vue`
- **ปรับแต่งและแก้ไขที่ตรวจพบ:**
  - `PvLoginView.vue` + `PvIcon.vue`: เพิ่มไอคอนเส้น `eye` / `eyeOff` และเปลี่ยนปุ่มแสดง/ซ่อนรหัสผ่านจากข้อความ `"แสดง"`/`"ซ่อน"` เป็นปุ่มไอคอนตาเปิด/ปิดขนาด 44×44 px (`data-testid="toggle-password-visibility"`)
  - `PvMoreView.vue`: ถอด `:external="true"` ออกจากลิงก์ `/docs/` ให้เปิดในแท็บเดิมตามสัญญา PWA
  - `PvTodayView.vue`: ปักหมุดการ์ด `"ระบบแปรอักษร (Pixel Stand)"` (`data-testid="today-pixel-card"`) ไว้ด้านบนสุดสำหรับทุกคนโดยไม่ให้ประกาศด่วน กิจกรรม หรือโหวตมาแทรกแทนที่ (รายการทั้งหมดแสดงครบในแท็บด้านล่าง) พร้อมคงข้อความภาษาไทยไร้คำว่า `SSO` ใน `PvPixelInfoSheet.vue` (`7af6e13`)
- **อัปเดตเทสต์และรายงานปิดงาน:**
  - อัปเดต `appEmptyRow.spec.ts`, `boardReactions.spec.ts`, `moreRoute.spec.ts`, `schoolSystems.spec.ts`, `userGuideEntry.spec.ts`, `v2Phase01.spec.ts`, `v2Batch02A..06C.spec.ts`, `v2Phase07.spec.ts` และ `frontend/e2e/piri-boards-flow.spec.ts` ให้ชี้ v2 พร้อมเพิ่ม `frontend/e2e/v2-audit-cross-role.spec.ts`
  - รายงานปิดงานฉบับสมบูรณ์ (Visual Reference/Actual/Diff, API Regression, Class C, คู่มือ Rollback `./rollback.sh <image-tag>` + แผน `git revert` และคำเตือนสลับ staging `prsc_test/` กลับ `main` หลัง merge): [`docs/4-developer-playbook/ui-rewrite/07-phase-08-audit-and-release-readiness.md`](./docs/4-developer-playbook/ui-rewrite/07-phase-08-audit-and-release-readiness.md)
- **ผลตรวจรอบสุดท้าย:**
  - `cd frontend && npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build`: **PASS** (`64/64` test files, `1,019/1,019` tests, build `9.27s`) + `npm run docs:build` **PASS** (`19.24s`)
  - Playwright E2E `v2-audit-cross-role.spec.ts` บน production preview: **4/4 passed** (`14.3s`)
  - `compare-visual.mjs` ครบ 46 เป้าหมาย (99 captures) ใน `reports/screenshot_capture/out/ui-rewrite/phase-08/`: `18/99` ที่ `0 px diff`, `74/99` ที่ `geomViolations = 0`, อีก `25/99` ตรวจ SBS ยืนยันว่าเป็นความต่างตามสัญญาจริง; ตรวจภาพ `inferred/{landing-restored,login-eye-icon}--desktop.png` ยืนยันด้วยตาแล้ว
  - ⚠️ **เตือนปฏิบัติการหลัง Merge:** เมื่อ merge `feat/ui-rewrite-v2` เข้า `main` แล้ว ต้องสลับ clone staging `prsc_test/` บน `pirivoice-prod` กลับ branch `main` และรัน `./pull_all.sh` ซ้ำทันที
