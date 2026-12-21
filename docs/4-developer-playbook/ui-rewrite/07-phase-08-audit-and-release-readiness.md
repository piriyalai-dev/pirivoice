# 07 · รายงานปิดงาน Phase 08 — Independent Full Audit, Legacy Presentation Removal & Release Readiness

- **Branch:** `feat/ui-rewrite-v2` (ต่อจาก `7af6e13`)
- **ขอบเขต Backend:** ไม่มีการแก้ไขไฟล์ใน `backend/` (`git diff --name-only -- backend/` = `0` ไฟล์) และไม่มี migration ใหม่
- **ขอบเขตงานค้างเครื่องมือ/เอกสาร:** คง `.agents/skills/**`, `CLAUDE.md` และ `scripts/sync-shared-skills.mjs` ไว้ครบถ้วน ไม่ได้ reset/clean ทิ้ง
- **สถานะ Deploy:** **ยังไม่ได้ deploy ขึ้น Production** (รอเจ้าของระบบตรวจสอบและอนุมัติ)

---

## 1. ผลการตรวจกราฟ Import และการถอด Legacy Presentation

### 1.1 รายการที่ถอดออกครบถ้วน
- ถอด `frontend/src/layouts/MainLayout.vue` (ลบโฟลเดอร์ `src/layouts/` ทั้งหมด)
- ถอด `frontend/src/components/**` ทั้งหมด (53 ไฟล์)
- ถอด `frontend/src/views/**` เดิมจำนวน 39 ไฟล์ (คงไว้เฉพาะ `frontend/src/views/Landing.vue` หน้าเดียวตามคำขอเจ้าของระบบ)
- ถอดสวิตช์ `?ui=legacy` และ `localStorage['piri_ui_version']`: ลบ `frontend/src/router/uiSwitch.ts` และ `frontend/src/v2/composables/useUiVersion.ts`
- ถอด `frontend/src/assets/main.css` และกฎ `html[data-ui='legacy']` ออกจากทั้ง `src/assets/` และ `src/App.vue`
- ถอดคอมโพเซเบิล/ไฟล์ค้างที่ไม่มีผู้ใช้งานแล้ว: `src/composables/useChartCrosshair.ts`, `src/composables/useMediaQuery.ts`, `src/v2/fixtures/PvFixtureWorkStub.vue`

### 1.2 การปรับแต่งเพิ่มเติมที่ตรวจพบและยืนยันใน Phase 08
1. **คงหน้า `Landing.vue` เดิมเฉพาะ `/`:** แยกสไตล์ที่จำเป็นเฉพาะหน้า `/` ไว้ใน `frontend/src/assets/landing.css` (lazy-load เฉพาะตอนเปิด path `/` เท่านั้น — หน้า `/login` และ `/app/**` ไม่โหลด Tailwind หรือ `bootstrap-icons` เลย) พร้อมสลับ `document.documentElement.dataset.ui` เป็น `'landing'` เมื่ออยู่ `/` และ `'v2'` สำหรับทุกเส้นทางอื่น
2. **ปุ่มแสดง/ซ่อนรหัสผ่านใน `PvLoginView.vue`:** เพิ่มไอคอนเส้น `eye` / `eyeOff` ใน `src/v2/icons/PvIcon.vue` และเปลี่ยนปุ่มข้อความ `"แสดง"`/`"ซ่อน"` เป็นปุ่มไอคอนตาเปิด/ปิดขนาด 44×44 px (`data-testid="toggle-password-visibility"`) พร้อม `aria-label` และ `aria-pressed`
3. **ปักหมุดการ์ด Pixel Stand ด้านบนสุดของหน้าวันนี้ให้ทุกคนและคงข้อความไร้คำว่า SSO (`7af6e13`):** ยืนยันทั้งใน unit test (`v2Batch02A.spec.ts`, `schoolSystems.spec.ts`), E2E (`v2-audit-cross-role.spec.ts`) และภาพเทียบ `22-sheet-pixel-sso` ว่า `PvTodayView.vue` แสดงการ์ดทางลัด `"ระบบแปรอักษร (Pixel Stand)"` (`data-testid="today-pixel-card"`) ด้านบนสุดสำหรับผู้ใช้ทุกคนเสมอโดยไม่ให้ประกาศด่วน กิจกรรม หรือโหวตมาแทรกแทนที่ (รายการเหล่านั้นแสดงครบในแท็บด้านล่าง) และ `PvPixelInfoSheet.vue` ใช้ข้อความภาษาไทยเข้าใจง่าย (`"เข้าใช้งานได้เลยด้วยบัญชีโรงเรียนของคุณ ไม่ต้องกรอกรหัสผ่านใหม่"`, `"เข้าสู่ระบบพิกเซล"`, `"หากเข้าไม่ได้ ให้ลองกดใหม่อีกครั้ง"`) โดยไม่มีศัพท์เทคนิค `SSO`
4. **แก้บั๊กทางเข้า `/docs/` ใน `PvMoreView.vue`:** ถอด `:external="true"` ออกจากแถว `"คู่มือการใช้งานระบบ"` เพื่อให้เปิดในแท็บเดิม (ไม่มี `target="_blank"`) ตามสัญญา PWA ใน `userGuideEntry.spec.ts`

### 1.3 การยืนยันความสะอาดของกราฟโมดูลและ Production Bundle
- เทสต์ `v2Phase01.spec.ts` ตรวจทุกไฟล์ใต้ `frontend/src/**` (ยกเว้น `__tests__/`, `views/Landing.vue`, `assets/landing.css`): **0 violations** (ไม่พบการอ้าง `@/layouts/`, `@/components/`, `uiSwitch`, `useUiVersion`, `bootstrap-icons`, `data-ui="legacy"` หรือ `sweetalert2` ใน `src/v2/**`)
- สแกน production build `frontend/dist/` ด้วยตัวระบุ fixture (`fixture-visual-test-token`, `VITE_UI_FIXTURE`, `*Reference`, `MainLayout`, `useUiVersion`, `uiSwitch`): **0 hits** (ข้อความ `bootstrap-icons` ที่พบใน `public/sw.js` บรรทัด 11 เป็นคอมเมนต์อธิบายเดิมเท่านั้น)

---

## 2. ผลด่านตรวจมาตรฐาน, Docs Build และ E2E

| ชุดตรวจ | คำสั่ง | ผลลัพธ์ |
|---|---|---|
| Type Check | `cd frontend && npm run type-check` | **PASS** (`vue-tsc --build`, 0 errors) |
| Lint + Color/Palette Gates | `cd frontend && npm run lint` | **PASS** (`oxlint` 0w/0e บน 276 ไฟล์ · `eslint` PASS · `lint:colors` 267 ไฟล์ PASS · `lint:palette` 265 ไฟล์ · ยกเว้น 1 คือ `src/views/Landing.vue`) |
| Unit & Component Tests | `cd frontend && CI=1 npm run test:unit` | **PASS** (**64/64 test files, 1,019/1,019 tests passed**) — อัปเดต `appEmptyRow.spec.ts`, `boardReactions.spec.ts`, `moreRoute.spec.ts`, `schoolSystems.spec.ts`, `userGuideEntry.spec.ts` และ `v2*.spec.ts` ให้ชี้ v2 โดยไม่ลดความเข้ม |
| Production Build | `cd frontend && npm run build` | **PASS** (`9.27s`, แยก chunk `Landing` ออกเป็น lazy chunk อิสระ) |
| Documentation Build | `cd frontend && npm run docs:build` | **PASS** (VitePress `19.24s`) |
| Playwright E2E (Cross-Role & Responsive) | `CI=1 E2E_BASE_URL=http://127.0.0.1:4179 ./node_modules/.bin/playwright test e2e/v2-audit-cross-role.spec.ts --project=chromium` (บน `vite preview`) | **PASS** (**4/4 passed** ใน `14.3s`: Public Landing + Login eye toggle @320/390/1366, Student Home Pixel Stand + Escape + no N+1 + `/docs/` + RBAC guard, Teacher level-scoped dashboard no `/traffic` + special account 404 fallback @768, Admin work shell + `/system` @1366) |
| Playwright E2E (Backend Seam Spec) | `frontend/e2e/piri-boards-flow.spec.ts` | อัปเดต DOM และ `data-testid` ทั้งหมดให้ชี้ v2 (ไม่ใช้ `.swal2-*` หรือ `.bg-ok-bright`) และตรวจ type/lint ผ่าน *(หมายเหตุ: ยังไม่ได้รันกับ `e2e_piri_db` จริงในเซสชันนี้)* |

---

## 3. สรุปผลเทียบภาพครบทุกเป้าหมาย (`compare-visual.mjs`)

- **Immutable Reference (141 PNGs):** `reports/screenshot_capture/out/ui-rewrite/reference/` (SHA-256 รวม: `a6b588f9581c857ea0f9fa32bce7da2d3a808c1e510afd56f4d5689b9dcfe45c` — คงเดิม 100% ไม่ถูกเขียนทับ)
- **โฟลเดอร์ผลลัพธ์ Phase 08:** `reports/screenshot_capture/out/ui-rewrite/phase-08/` (`comparison-report.json`, `actual/*.png`, `diff/*--diff.png`, `diff/*--sbs.png`, `inferred/{landing-restored,login-eye-icon}--desktop.png`)
- **ภาพรวมครบ 46 เป้าหมาย (99 captures, 0 masks):**
  - **18/99 captures:** `0 px` diff และ `0` geometry violations (`01-student-home-for-me` ครบทั้ง 5 ขนาดจอ, `02-student-home-no-pixel` ทั้ง 2 จอ, `03-student-home-urgent-ann` ทั้ง 2 จอ, `05-student-home-votes` ทั้ง 2 จอ, `16-overlay-lightbox` ทั้ง 2 จอ, `23-sheet-global-search` ทั้ง 2 จอ, `27-work-room-queue` mobile/smallMobile, `40-work-admin-people` mobile)
  - **74/99 captures:** `geomViolations = 0` (ทุก selector หลักคลาดเคลื่อน `<= 2 CSS px`)
  - **25/99 captures ที่มีความต่างเรขาคณิตที่ตั้งใจ (ตรวจภาพ SBS จริงยืนยันแล้ว — ไม่มี layout พังหรือถอยหลัง):**
    - `04-student-home-announcements` (mobile): ประกาศจริงขึ้นบรรทัดสั้นกว่าต้นแบบ 1 บรรทัด (`dh=-21.69px`)
    - `06-student-home-vote-cast` (mobile/desktop): ถอดปุ่มจำลอง `"ประกาศผล"` ของต้นแบบออกตามสัญญา UX (`dh=-52px`)
    - `12-sheet-create-menu` (mobile/desktop): ผู้ใช้ทดสอบมีสิทธิ์ `MANAGE_ANNOUNCEMENTS` จึงมีแถว `"ประกาศโรงเรียน"` เพิ่ม 1 แถว (`dh=+77.83px`)
    - `13-sheet-post-form`, `17`, `18`, `19` (ฟอร์มสร้างโพสต์และแจ้งเรื่อง 3 ขั้น): ทำเป็นหน้าเต็มตามกฎฟอร์มของโปรเจกต์แทน modal `<dialog>`
    - `15-sheet-post-menu-reactions` (mobile/desktop): ถอดคำสั่ง Class C ที่ backend ไม่มี (`ติดตามโพสต์`, `ซ่อนโพสต์เฉพาะฉัน`, `รายงานโพสต์`) ออก (`dh=-81.65px`)
    - `24-sheet-notifications` (mobile/desktop): ชุด fixture มี 3 รายการเทียบ 5 รายการในต้นแบบ
    - `26-sheet-account-profile` (mobile/desktop): ถอดแถวจำลอง `"สลับบทบาท"` ออก (`dh=-77.83px`, ขนาด `#nickname` และ `.linkrow` ตรง `0.00px`)
    - `35-work-teacher-moderation` (mobile/desktop): เพิ่มแถบ `.queueTools` ค้นหา/กรองสาเหตุตาม API จริง (`dy=+69/+75px`)
    - `36-work-president-dashboard` & `37-work-teacher-dashboard`: แสดง 4 สถานะจริงจาก `DashboardSummary` (`dh=+52.25px`)
    - `39-work-events-checkin-sheet`: เพิ่มปุ่มเปิดกล้องสแกน QR จริงและหมายเหตุเช็กอินทางเดียว (`dh=+8px`)
  - **ความต่างที่ตรวจยืนยันเพิ่มเติม:**
    - `22-sheet-pixel-sso` (`geomViolations = 0`): แสดงข้อความใหม่จาก `7af6e13` ไร้คำว่า `SSO`
    - `inferred/landing-restored--desktop.png` & `inferred/login-eye-icon--desktop.png`: ตรวจด้วยตาแล้วว่าหน้า Landing เดิมครบทุกองค์ประกอบและหน้า Login แสดงไอคอนตาเปิด/ปิดคมชัด

---

## 4. รายงาน API Regression & Cold-Load Budget

- **Backend Diff:** `0` ไฟล์ — ไม่มีการเปลี่ยน endpoint, schema, RBAC หรือ migration ใด ๆ
- **Cold-Load Request Counts (ยืนยันผ่าน Playwright network tracker และ unit tests):**
  - `/app/home`: `GET /api/home/summary` + `GET /api/boards?limit=20` (+ bookmarks รวม) — **0** `GET /api/boards/{id}` รายการ์ด
  - `/app/dashboard` (บทบาท `teacher` ขอบเขตระดับชั้น): เรียกเฉพาะ `GET /api/dashboard/summary`, **0** calls ไป `/api/dashboard/traffic` (ไม่เกิด 403)
  - `/app/profile` (บัญชีพิเศษ `account_type='special'`): รองรับ `404` จาก `/api/students/me/profile` และแสดงข้อมูลจาก `authStore.user` ได้ตามปกติ
  - `/app/events`: 1 GET รายการ (`my_registration_status` มากับ payload แล้ว) — ไม่มี fan-out รายการ์ด
- **ขอบเขตหลักฐาน:** การตรวจเบราว์เซอร์และ E2E ใน Phase 08 ใช้ HTTP responses ตามสัญญา backend จริงบน production preview ยังไม่ได้รันทดสอบการเขียนข้อมูลกับ staging/production database

---

## 5. รายการความสามารถ Class C ที่ปิดไว้ตามจริง (ห้ามสร้าง UI หลอกผู้ใช้)

อ้างอิง `docs/4-developer-playbook/ui-rewrite/04-api-compatibility-matrix.md` และกฎ repo ข้อ 11:

| รหัส UX | ความสามารถที่ปิดไว้ | เหตุผลตาม Backend จริง | พฤติกรรมที่แสดงใน v2 |
|---|---|---|---|
| **FEED-02** | Cursor เดียวรวมข้ามชนิดข้อมูล / Personalization ถาวร | ไม่มี unified feed cursor ข้ามตาราง | แท็บ `สำหรับฉัน` จัดลำดับจากบล็อกจริงของ `/api/home/summary` + บอร์ดล่าสุดอย่างตรงไปตรงมา |
| **BOARD-02** | ป้ายย่อย `ถามเพื่อน/ชวนคุย`, ปุ่ม `ติดตามโพสต์`, `ซ่อนโพสต์เฉพาะฉัน`, `รายงานตัวโพสต์` | DB/API รองรับเฉพาะ `vote/talk/suggestion`, บุ๊กมาร์ก และรายงานคอมเมนต์เท่านั้น | เปิดเฉพาะ `เสนอไอเดีย` (`POST /api/boards/suggestions`), บันทึกไว้ (`bookmarks`) และรายงานคอมเมนต์ (`bullying\|profanity\|spam\|privacy\|other`) |
| **CASE-02** | แก้ข้อความสาธารณะแยกตอนอนุมัติขึ้นบอร์ด และปล่อยเคสค้างหลังอนุมัติ | `POST /api/issues/{id}/approve-to-public` คัดลอก title/description เดิมและเปลี่ยนสถานะเป็น `resolved` ทันที | แผ่น `PvCaseAction` แสดงหัวข้อ/รายละเอียดแบบ read-only และแจ้งชัดว่าจะเผยแพร่และปิดเรื่องทันที |
| **NOTIFY-02** | Fanout ประกาศปกติทั้งหมด, เลือกห้องเป้าหมายเฉพาะ, ตั้งวันหมดอายุประกาศ | Backend fanout เฉพาะประกาศ `urgent` ทั้งโรงเรียน และไม่มีฟิลด์ห้องเป้าหมาย/วันหมดอายุ | ฟอร์มประกาศส่งเฉพาะฟิลด์จริง (`message`, `priority`, `link`, รูปแนบ 1 รูป) |
| **PIXEL-02** | การ์ดนัดซ้อม Pixel เฉพาะสมาชิกทีมแปรอักษร | PIRIvoice ไม่มีข้อมูลรายชื่อทีมหรือตารางซ้อมของ Pixel Stand | แสดงการ์ดทางลัดทั่วไป `"ระบบแปรอักษร (Pixel Stand)"` + แผ่นเปิดเข้าสู่ระบบพิกเซลผ่าน `/app/sso/pixel` (ไม่จำลองตารางซ้อมปลอม) |
| **STAFF-02** | เพิ่มสิทธิ์ใหม่ให้ครูอัตโนมัติ / โอนเคสค้างอัตโนมัติตอนเลื่อนชั้น | ยึดสิทธิ์จาก `/api/auth/me` และมอบหมายงานค้างด้วยคนผ่าน `/app/issues/orphaned` | ไม่เพิ่มสิทธิ์ฝั่ง client และคงหน้าส่งมอบเรื่องค้าง `/app/issues/orphaned` ตามเดิม |

---

## 6. คู่มือ Rollback & Release Readiness Checklist

### 6.1 ความปลอดภัยของ Rollback
- รอบนี้แก้เฉพาะ `frontend/` (และเอกสาร/เทสต์) **ไม่มีการแก้ `backend/` หรือ schema/migration ใด ๆ**
- ดังนั้นการสลับ image กลับไปยัง commit ก่อนหน้าด้วย `./rollback.sh` **ปลอดภัย 100%** ไม่ติดปัญหา DB incompatibility

### 6.2 ขั้นตอน Rollback ทันทีบน VPS (ไม่แตะ git)
```bash
# 1. เข้าโฟลเดอร์ clone ของ environment ที่ต้องการ (เช่น piri_voice/ หรือ prsc_test/)
#    และยืนยัน ENV_NAME ทุกครั้งก่อนรันคำสั่งใด ๆ
grep '^ENV_NAME=' .env
docker service ls | grep "^${ENV_NAME}_"

# 2. ดูรายการ image tag ที่มีอยู่ในเครื่อง
./rollback.sh --list

# 3. ตรวจ dry-run ก่อนสลับจริง (แทน <image-tag> ด้วย commit hash เดิม เช่น f0efd8d)
./rollback.sh <image-tag> --dry-run

# 4. สลับ stack กลับไป image เดิม (ระบบจะให้พิมพ์ 'rollback' เพื่อยืนยัน)
./rollback.sh <image-tag>

# 5. ยืนยันผลหลัง rollback
docker service ps "${ENV_NAME}_app_frontend" --format '{{.CurrentState}} {{.Image}}'
```

### 6.3 แผน Git Revert ถาวร (หากต้องถอยโค้ดออกจาก `main`)
```bash
# กรณี merge ด้วย merge commit (แนะนำ):
git checkout main
git pull --ff-only origin main
git revert -m 1 <merge-commit-sha>
git push origin main

# จากนั้น deploy ผ่านขั้นตอนปกติใน clone ที่ต้องการ:
# git fetch && git reset --hard origin/main && ./pull_all.sh
```

### 6.4 คำเตือนสำคัญหลังทดสอบและ Merge เข้า `main`
- ⚠️ **ห้าม deploy Production อัตโนมัติ** จนกว่าเจ้าของระบบจะตรวจรับบน staging ครบถ้วน
- ⚠️ **หลัง merge `feat/ui-rewrite-v2` เข้า `main` แล้ว ต้องสลับ clone staging `prsc_test/` บน `pirivoice-prod` กลับไป branch `main` และรัน `./pull_all.sh` ซ้ำทันที:**
  ```bash
  cd /home/prscportal/prsc_portal/prsc_test
  grep '^ENV_NAME=' .env   # ต้องเห็น pirivoice_staging
  git fetch origin main
  git checkout main
  git reset --hard origin/main
  ./pull_all.sh
  ```
  เพื่อไม่ให้ clone staging ค้างอยู่บน branch `feat/ui-rewrite-v2` ที่ถูกลบหลัง merge ซึ่งจะทำให้ `./pull_all.sh` รอบถัดไปล้มเหลว
