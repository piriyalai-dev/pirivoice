# PIRIvoice · Full Frontend UI Rewrite — Execution State

> **คำสั่งสำหรับ AI Agent ทุกเซสชัน:**  
> อ่านไฟล์นี้ร่วมกับ `~/reports/PIRIvoice-Rewrite-Kit/START-HERE.md`, `~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-UX-Contract.md`, `CLAUDE.md` และชุดเอกสารใน [`docs/4-developer-playbook/ui-rewrite/`](./docs/4-developer-playbook/ui-rewrite/README.md) ก่อนเริ่มงานทุกครั้ง อัปเดตไฟล์นี้เมื่อจบทุก Batch ห้ามรีเซ็ตงานที่ผ่านการตรวจแล้ว

---

## 1. สถานะปัจจุบัน (Current Execution Position)

| รายการ | ค่าปัจจุบัน |
|---|---|
| **Current Phase** | **Phase 02 · Batch 02-A — COMPLETED** ✅ |
| **Next Assigned Task** | **Phase 02 · Batch 02-B** — PIRI Boards, Media, Reactions, Comments, Poll & Create |
| **Active Git Branch / Base** | `feat/ui-rewrite-v2` (แตกจาก `main` @ `f0efd8d`) |
| **Affected Routes** | `/app/home` (`home`) และ `/app/sso/pixel` (`sso-pixel`) ใช้ v2 ค่าเริ่มต้น ใน dev/test ใช้ `?ui=legacy` เพื่อเทียบหน้ารุ่นเดิม |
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

### งานถัดไปตาม roadmap **Phase 02 · Batch 02-B**

สร้างหน้า v2 สำหรับรายการบอร์ด รายละเอียดทั้งในแอปและสาธารณะ และหน้าสร้างข้อเสนอแนะตาม roadmap

---

## 5. ประวัติการดำเนินงาน (Batch Log)

| วันที่ | Phase / Batch | สถานะ | สรุปผลงาน |
|---|---|---|---|
| 2026-12-20 | **Phase 00** | ✅ DONE | สำรวจ Repository ครบทั้ง Frontend (105 Vue files, 25 services, 45 routes) และ Backend (111 endpoints, 13 roles × 13 permissions), วิเคราะห์ `PIRIvoice-Lite.html` ด้วย Playwright, จับภาพ Immutable Reference 141 ภาพ, สร้างชุดเปรียบเทียบภาพ `reports/ui_rewrite_visual/` และชุดเอกสาร `docs/4-developer-playbook/ui-rewrite/` โดยไม่แก้ซอร์สโค้ดแอปพลิเคชัน |
| 2026-12-20 | **Phase 01** | ✅ DONE | สร้าง branch `feat/ui-rewrite-v2`, แยก CSS scope `html[data-ui="legacy"]` vs `html[data-ui="v2"]`, สร้าง Design Tokens, Icons (4), Primitives (14), Shell (8), Composables (6), Deterministic Fixture Adapter และ Vertical Slice หน้า `วันนี้` (`PvTodayView.vue`), เทียบภาพผ่านทุกเป้าหมาย (`0px` diff บน 6/8 captures, `geomViolations=0` ทุกจอและครบ 12 ความกว้าง Breakpoints) และผ่านครบ 4 ด่าน (`type-check`, `lint`, `test:unit` 847 tests, `build`) |
| 2026-12-20 | **Phase 02 · Batch 02-A** | ✅ DONE | Home เรียก API สองชุดและรวมรายการตาม ID, เปิด Pixel SSO และแผ่นค้นหา, ผ่าน 4 ด่านและ geometry ทุกภาพของ Batch 02-A |

---

## 6. Phase 02 · Batch 02-A — หน้า Today, ทางลัดโรงเรียน, Pixel SSO และการค้นหา

ผลอยู่บน `feat/ui-rewrite-v2` บนฐานเดิม `f0efd8d` เส้นทางที่เปิดใน v2 คือ `/app/home` และ `/app/sso/pixel` โดยใช้สวิตช์ `?ui=legacy` ใน dev/test ได้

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
