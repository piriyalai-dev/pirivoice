# 06 · ผลวิเคราะห์ภาพต้นแบบเชิงลึกและกลยุทธ์การทดสอบภาพ (Prototype Visual Audit & Visual Testing Strategy)

ผลลัพธ์ทั้งหมดในเอกสารนี้ได้จากการรันเบราว์เซอร์จริง (**Playwright Chromium 151.0.7922.34**, `locale: th-TH`, `timezoneId: Asia/Bangkok`, `deviceScaleFactor: 1`, ฟอนต์ `Noto Sans Thai` ติดตั้งในระบบ) บนไฟล์ต้นแบบ `~/reports/PIRIvoice-Rewrite-Kit/PIRIvoice-Lite.html` (SHA-256: `82c9848a7432f6770b3f6a37c1c1309cbfd5d526f01df4050830ffaf208a73c1`)

---

## 1. ค่า Design Tokens จริงหลังคำนวณ CSS Cascade (`:root` ชนะ `html`)

> **ข้อค้นพบสำคัญจาก CSS ของ `PIRIvoice-Lite.html`:**  
> บรรทัดที่ `7–14` ประกาศตัวแปรชุดแรกบน `html { --red: #bc2339; --bg: #f6f7fa; ... }` แต่บรรทัดที่ `1126–1132` ประกาศทับบน `:root` ซึ่งมีค่า specificity สูงกว่าและอยู่หลังกว่า ค่าที่เบราว์เซอร์วาดจริงทุกหน้าจึงเป็นชุด `:root` ด้านล่างนี้ (ต้องใช้ค่าชุดนี้เท่านั้นใน `src/v2/styles/tokens.css`):

| Token ในต้นแบบ | ชื่อใน `src/v2/` | ค่า Computed จริง | การใช้งานในต้นแบบ |
|---|---|---|---|
| `--red` | `--pv-red` | **`#bc1e37`** (`rgb(188, 30, 55)`) | ปุ่มหลัก `.primary`, แท็บที่เลือก `.on`, ลิงก์ `.textbtn`, สวิตช์เปิด, จุดแจ้งเตือน `.unread` *(หมายเหตุ: SVG โลโก้ speech-bubble ใช้ `fill="#bc2339"`, hover ปุ่มหลักใช้ `#9c1528`, hover ปุ่มสร้างใช้ `#a5182e`, แท่งกราฟ `.barline div` ใช้ `#ba2338`)* |
| `--ink` | `--pv-ink` | **`#1d2130`** (`rgb(29, 33, 48)`) | สีตัวอักษรหลักทั้งระบบ (ห้ามใช้ `stone-900` เดิม) |
| `--dim` | `--pv-dim` | **`#666e7c`** (`rgb(102, 110, 124)`) | ข้อความรอง `<small>`, `.muted`, แท็บที่ยังไม่เลือก, ไอคอนรอง |
| `--line` | `--pv-line` | **`#e3e6ed`** (`rgb(227, 230, 237)`) | เส้นขอบการ์ด `.paper`, เส้นคั่นแถว, ขอบล่าง Header และขอบบน Bottom Nav |
| `--pale` | `--pv-pale` | **`#fbebed`** (`rgb(251, 235, 237)`) | พื้นหลังเมนูซ้ายที่เลือก `.nav button.on`, กล่องวันที่แรก `.datebox`, ป้ายประกาศ, ชิปที่เลือก |
| `--bg` | `--pv-bg` | **`#f5f6f9`** (`rgb(245, 246, 249)`) | พื้นหลังหน้าจอหลัก `html`/`body`, ช่องค้นหา `.finder`, กล่องตัวอย่างคอมเมนต์ `.reply` |
| `--green` | `--pv-green` | **`#10765e`** (`rgb(16, 118, 94)`) | ข้อความสถานะสำเร็จ `.good` และป้าย `.tag` มาตรฐาน (พื้น `#e3f5ed`) |
| *(focus ring)* | `--pv-focus` | **`#5989da`** | `:focus-visible { outline: 3px solid #5989da; outline-offset: 2px; }` |

### พาเลตต์ป้ายสถานะ (`.tag` & `.badge` & `.note`)
- `.tag` (ค่าเริ่มต้น / `resolved`): พื้น `#e3f5ed` · ตัวอักษร `#10765e` · `12px` weight `600` · radius `8px` · padding `4px 9px`
- `.tag.yellow` (`pending` / สำคัญ): พื้น `#fff0da` · ตัวอักษร `#92520e`
- `.tag.blue` (`in_progress`): พื้น `#e7f1ff` · ตัวอักษร `#245798`
- `.tag.purple` (`escalated`): พื้น `#f0ebff` · ตัวอักษร `#6943a4`
- `.tag.pink` (`rejected` / ด่วนมาก / badge ตัวเลขคิว): พื้น `#fce5e9` · ตัวอักษร `#a92236`
- `.tag.grey` (`cancelled` / ปกติ): พื้น `#eff1f6` · ตัวอักษร `#555e70`
- `.urgent` (การ์ดประกาศด่วนมากบนสุดของหน้าวันนี้): พื้น `#ffedef` · ขอบ `1px solid #f3ced5` · radius `13px` · `.badge` พื้น `#bc1e37` ตัวอักษรขาว
- `.note`: พื้น `#f3f5fa` · radius `13px` · padding `13px` · `14px`; `.note.private` (คำเตือนความเป็นส่วนตัว): พื้น `#fff3e2` · ตัวอักษร `#74401f`

---

## 2. สเกลตัวอักษรและเรขาคณิตคอมโพเนนต์ที่วัดจาก DOM จริง (`reference-metrics.json`)

- **ฟอนต์หลักทั้งหน้า (`html`)**: `15px / 1.55` (`line-height: 23.25px`) `"Noto Sans Thai", Tahoma, system-ui, sans-serif` (**ห้ามบังคับ `Anuphan` บน `h1..h3`** เพราะต้นแบบใช้ `Noto Sans Thai` กับหัวข้อทั้งหมด ยกเว้น `.brand` `bold 25px/1 Arial`, `.datebox strong` `700 19px Arial`, `.metric strong` `700 28px/1.1 Arial`)
- **ขนาดหัวข้อ**:
  - `h1`: `24px` บน Desktop (`>=761px`), ลดเหลือ `22px`–`21px` ที่ `<=760px`, และ `19px` ในโหมด `.work` ที่ `<=365px`
  - `h2`: `18px / 1.48` (โพสต์ `.post .title` หลัง cascade บรรทัด 1301 คือ `17px` บน Desktop และ `16px` ที่ `<=760px`; `.hero h2` คือ `22px` → `20px` @1080 → `19px` @760 → `17px` @390 → `16px` @365)
  - `<input>`, `<textarea>`, `<select>`: `font-size: 16px` (ป้องกัน iOS Safari ซูมหน้าจออัตโนมัติ), `border: 1px solid #d5d7df`, `border-radius: 12px`, `padding: 11px 13px`
- **เรขาคณิต Layout หลักที่ `1366×768` (`01-student-home-for-me` & `27-work-room-queue`)**:
  - `header .top`: สูง `68px` (+ `1px` border-bottom = เนื้อหาเริ่มที่ `y = 69px`), กว้าง `1230px` จัดกึ่งกลาง (`x = 68px`), padding ซ้ายขวา `24px`
  - **Student `.frame.body`**: `grid-template-columns: 210px minmax(0, 630px) 286px; gap: 28px;` → คอลัมน์ซ้าย `x=92, w=210` · คอลัมน์กลาง `x=330, w=630` · คอลัมน์ขวา `x=988, w=286`
  - **Staff `.work .frame.body`**: `grid-template-columns: 224px minmax(0, 1fr); gap: 34px;` (ซ่อน `#side` เสมอ) → คอลัมน์ซ้าย `w=224` · คอลัมน์งานกว้างเต็มที่เหลือ (`924px` ที่จอ 1366)
- **เรขาคณิต Layout หลักที่ `390×844`**:
  - `header .top`: สูง `57px` (+ `1px` border = `58px`), `padding-inline: 10px` (กฎ `@media (max-width: 390px)`), โลโก้ `20px` ไอคอน `29px`
  - `.frame.body`: `display: block; padding-inline: 12px;` → การ์ดกว้าง `366px` (`x = 12px`)
  - `.nav` (Fixed Bottom Bar): สูงรวม `64px` (ปุ่มสูง `55px` × 5 ปุ่ม กว้างปุ่มละ `78px`, padding `5px 0 4px` + `safe-area-inset-bottom`), ลำดับปุ่ม: **`วันนี้ · พูดคุย · สร้าง · กิจกรรม · ของฉัน`**
  - `<dialog>` (Sheet): บน Desktop กว้าง `530px` กึ่งกลางจอ `border-radius: 23px`; บน Mobile (`<=760px`) ชิดขอบล่างเต็มจอ `width: 100%` (`390px`) `border-radius: 22px 22px 0 0`

---

## 3. พฤติกรรมสองฝั่งของ CSS Breakpoints ทั้ง 6 จุด (ยืนยันผลวัดจริงจาก Playwright)

| Breakpoint | ฝั่ง `<=` (At or Below) | ฝั่ง `>=` (Above) | จุดสำคัญที่ต้องเขียนให้ตรงเป๊ะ |
|---|---|---|---|
| **`365px` / `366px`** | ซ่อนปุ่มแว่นขยาย `.profile .optional` บนหัวแถบมือถือ (`mobSearchVisible: false`), `.paper` padding ซ้ายขวา `12px`, `.gallery` margin `-12px`, `.hero h2` `16px` | แสดงปุ่มแว่นขยายบนหัวแถบมือถือ (`mobSearchVisible: true`), `.paper` padding ซ้ายขวา `16px` | ที่จอ `320×740` ผู้ใช้ยังเข้าค้นหาได้ผ่าน `เมนูของฉัน` |
| **`480px` / `481px`** | `.hero` เปลี่ยนพื้นเป็น `linear-gradient(#a0dcf3, #fff7d5)`, `.actions` gap `15px`, ไอคอนปุ่มโพสต์ `19px` | `.hero` พื้น `#faeedc`, `.actions` gap `14px`–`18px`, ไอคอน `23px` | ตรวจการตัดบรรทัดของปุ่มรีแอ็กชันในโพสต์ |
| **`760px` / `761px`** *(จุดเปลี่ยนหลัก มือถือ ↔ แท็บเล็ต)* | • Header สูง `57px`, ซ่อน `.role .portrait`<br>• `.nav` เป็น **Fixed Bottom Bar 5 ปุ่ม** (`สร้าง` อยู่ลำดับที่ 3 ตรงกลาง!)<br>• `<dialog>` เป็น **Bottom Sheet** (`radius: 22px 22px 0 0`)<br>• `.gallery .big` `aspect-ratio: 1.48`<br>• Staff `.metricrow` เป็น **2 คอลัมน์แนวนอน** และ `.tr` เป็น **การ์ด 2 บรรทัด** (ซ่อน `.tr.hd`) | • Header สูง `68px`, แสดง `.role .portrait`<br>• Student `.frame` เป็น **Grid 2 คอลัมน์** (`176px + <=630px`), `.nav` เป็น **Left Rail แนวตั้ง** (`สร้าง` อยู่ลำดับที่ 5 ล่างสุด!)<br>• `<dialog>` เป็น **Centered Modal** (`radius: 23px`)<br>• `.gallery .big` `aspect-ratio: 1.98`<br>• Staff `.metricrow` เป็น **4 คอลัมน์** และ `.tr` เป็น **ตาราง 5 คอลัมน์พร้อม `.tr.hd`** | ต้องใช้ `matchMedia('(max-width: 760px)')` แบบซิงโครนัสตอน setup เพื่อสลับตำแหน่งปุ่ม `สร้าง` (index 2 vs index 4) ให้ตรงกับต้นแบบ |
| **`945px` / `946px`** *(จุดเปลี่ยน แท็บเล็ต ↔ เดสก์ท็อป)* | • Student: **ซ่อนคอลัมน์ขวา `#side`** และซ่อนช่องค้นหา `.finder` (ใช้ไอคอนแว่นขยาย `.mob` แทน)<br>• Staff (`.work`): **ซ่อนเมนูซ้าย `#left`** และซ่อน `.scope.desk` แล้วแสดงแถบปุ่ม **`[เมนูงาน]` (`.staffMobile`)** | • Student: แสดงครบ **3 คอลัมน์** (`175px / 1fr / 248px`) + ช่องค้นหา `.finder` บนหัวแถบ<br>• Staff (`.work`): แสดง **2 คอลัมน์** (`190px / 1fr`) พร้อมเมนูซ้าย `#left` และป้าย `.scope.desk` | โหมด `.work` เปลี่ยนเมนูซ้ายที่ `945px` (ไม่ใช่ `760px`!) เพื่อให้ตาราง 5 คอลัมน์มีพื้นที่กว้างพอ |
| **`1080px` / `1081px`** | Student `.frame`: `175px / 1fr / 248px`, `gap: 17px`, `padding-inline: 16px`, `.nav button` `15px` | Student `.frame`: `210px / minmax(0,630px) / 286px`, `gap: 28px`, `padding-inline: 24px`, `.nav button` `16px` | ตรวจความกว้างคอลัมน์อ่านกลางไม่เกิน `630px` |
| **`1100px` / `1101px`** | Staff `.work .frame.body`: `190px / 1fr`, `gap: 18px`, **ซ่อนไอคอนมุมขวาล่างของการ์ดตัวเลข (`.metric .badge`)** | Staff `.work .frame.body`: `224px / 1fr`, `gap: 34px`, **แสดง `.metric .badge` 34×34** และตาราง `.tr` กว้างเต็ม `2.1fr / 1fr / 1.05fr / 90px / 18px` | ระวัง `.metric .badge` ที่ต้องซ่อนเมื่อ `<=1100px` |

---

## 4. กลยุทธ์การทดสอบภาพและการยอมรับงานทุกเฟส (Visual Testing Strategy)

### 4.1 สภาพแวดล้อมมาตรฐานที่ตรึงไว้แล้ว (Pinned Environment)
1. **เบราว์เซอร์:** Playwright Chromium (`151.0.7922.34` จาก `frontend/node_modules/playwright`)
2. **ภาษาและเวลา:** `locale: 'th-TH'`, `timezoneId: 'Asia/Bangkok'`, `deviceScaleFactor: 1` (1 พิกเซลภาพ = 1 CSS px เพื่อให้เกณฑ์ `2 CSS px` วัดตรงกับพิกัดภาพ 1:1)
3. **ฟอนต์:** `Noto Sans Thai` ติดตั้งอยู่ใน `~/.local/share/fonts/NotoSansThai.ttf` แล้ว (สคริปต์บังคับตรวจ `document.fonts.check('15px "Noto Sans Thai"')` ก่อนถ่ายภาพทุกใบ)
   - ⚠️ **หมายเหตุเรื่อง Color Emoji บนเครื่อง Linux นี้:** ระบบยังไม่มีฟอนต์ `Noto Color Emoji` ทำให้อักขระอีโมจิ Unicode (เช่น `🏀` ในโพสต์ตัวอย่าง หรือ `👍 ❤️ 😆 😮 😢` ในแผ่นรีแอ็กชัน) แสดงเป็นกรอบสี่เหลี่ยม `▯` เหมือนกันทั้งในภาพ Reference และ Actual — การเทียบพิกเซลแบบ deterministic บนเครื่องเดียวกันจึงตรงกัน 100% แต่สำหรับการใช้งานจริงแนะนำให้เรนเดอร์รีแอ็กชันด้วย SVG คมชัดหรือฟอนต์ระบบที่มี fallback ครบ
4. **การปิดแอนิเมชันเฉพาะตอนแคปภาพ:** สคริปต์ฉีด `transition-duration: 0s !important; animation-duration: 0s !important; caret-color: transparent !important;` และย้ายเมาส์ไปที่ `(0, 0)` ก่อนวัดเสมอเพื่อไม่ให้สถานะ `:hover` ปนเปื้อน

### 4.2 ชุดข้อมูลทดสอบ Deterministic Fixture Adapter (เริ่มสร้างใน Phase 01)
- สร้าง `frontend/src/v2/fixtures/referenceAdapter.ts` ซึ่งทำงาน **เฉพาะเมื่อรันชุดทดสอบเทียบภาพ (`VITE_UI_FIXTURE=1`)** เท่านั้น (ห้าม bundle หรือเปิดใช้ใน production build เด็ดขาด)
- Adapter นี้จะส่งข้อมูลจำลองชุดเดียวกับ `PIRIvoice-Lite.html` (วันที่อ้างอิง 21 ธันวาคม 2569, สัดส่วนภาพสีเทา 3 รูป `1080×810`, `1080×1723`, `1080×720`, รายการเรื่อง `#101`–`#109`) เพื่อให้เปรียบเทียบ Layout, ระยะห่าง, ฟอนต์ และสีกับภาพใน `reference/` ได้ในระดับพิกเซล

### 4.3 ขั้นตอนรันตรวจสอบสำหรับ AI Agent ใน Phase 01–08
1. **ห้ามรัน `capture-reference.mjs --force-init` ทับจากแอป Vue เด็ดขาด** — โฟลเดอร์ `reports/screenshot_capture/out/ui-rewrite/reference/` (141 ภาพ) คือต้นแบบคงที่จาก `PIRIvoice-Lite.html`
2. เปิดเซิร์ฟเวอร์โหมดทดสอบ fixture แล้วรัน:
   ```bash
   node reports/ui_rewrite_visual/compare-visual.mjs --base-url=http://localhost:5173 --phase=01
   ```
3. ตรวจผลลัพธ์ใน `reports/screenshot_capture/out/ui-rewrite/`:
   - `comparison-report.json` — ดู `geometryViolations` (ทุก selector หลักต้องคลาดเคลื่อน `<= 2 CSS px`) และ `mismatchedPixels`
   - เปิดภาพ `--sbs.png` (`Reference | Actual | Diff`) ด้วยเครื่องมืออ่านภาพ (`read_file`) เพื่อตรวจด้วยสายตาทุกจุดที่มีสีแดงในช่อง Diff
   - แก้ที่ Shared Primitive (`src/v2/primitives/` หรือ `src/v2/shell/`) ก่อนแก้เฉพาะหน้าเสมอ
4. หากต้อง Mask เนื้อหาที่เปลี่ยนตามเวลาจริงบนหน้าข้อมูลสด ต้องระบุเหตุผลผ่าน `--mask="selector:เหตุผล"` เท่านั้น **ห้าม Mask ขอบการ์ด เมนู ฟอนต์ ไอคอน หรือทั้งการ์ดเด็ดขาด**
5. ควบคู่กับการเทียบภาพ ต้องรันครบ 4 ด่านของโปรเจกต์เสมอ:
   ```bash
   cd frontend && npm run type-check && npm run lint && npm run test:unit && npm run build
   ```
