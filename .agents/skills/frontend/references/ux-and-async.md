# UX, async & client utilities

กฎของ async UI, mobile UX และไลบรารี client ที่พังเงียบ: polling, animation, avatar, QR และการตรวจ
API จากหน้าเว็บ

## `URL.revokeObjectURL` ต้องหน่วงหลัง `link.click()`

- `link.click()` เป็นแค่ "เริ่มต้น" การดาวน์โหลด เบราว์เซอร์ทำงาน async ⇒ revoke ทันทีทำให้ได้ไฟล์
  0 byte/aborted
- หน่วง revoke เสมอ:

```ts
const url = URL.createObjectURL(blob)
const link = document.createElement('a')
link.href = url
link.click()
setTimeout(() => URL.revokeObjectURL(url), 1000)
```

- ถ้าต้องชัวร์ ให้ตรวจ `blob.size` ก่อนสร้าง URL ด้วย
- การคลิกยังอยู่ใน user gesture ทันที มีแค่ revoke ที่เลื่อนออกไป

## อย่าโฆษณานามสกุลไฟล์ที่ pipeline อ่านไม่ได้

- UI ที่ `accept=".xlsx,.xls"` + regex `\.(xlsx|xls)$` แต่ backend ใช้ `openpyxl` ซึ่งอ่าน BIFF/OLE
  (`.xls`) ไม่ได้ ⇒ ผู้ใช้เลือกไฟล์ผ่าน gate แล้วได้ 400 "อ่านไฟล์ Excel ไม่สำเร็จ"
- จำกัด `.xlsx` อย่างเดียวทุกจุดที่จับ extension: `accept=".xlsx"`, regex `/\.xlsx$/i`, backend
  `endswith(".xlsx")`
- กฎ: รูปแบบไฟล์ที่โฆษณาต้องตรงกับสิ่งที่ parser รองรับ และเช็ค ext แนวเดียวกันทุกเลเยอร์

## Short-polling ต้องมี `loadError` แยกจาก empty state และนับ failure

- `catch {}` ว่างใน poll ทำให้ progress bar ค้างเงียบ; `refreshJobs` ที่กลืน error ทำให้ขึ้น
  "ยังไม่มีไฟล์ในคิว" ทั้งที่มีไฟล์จริง ⇒ ครูอัปโหลดซ้ำ = duplicate job
- แยกสอง state: `loadError` (โหลดครั้งแรก/refresh พลาด) กับ `isPollError` (poll พลาดติดกันเกิน
  `POLL_FAIL_LIMIT = 3`)
- `refreshJobs` สำเร็จ → เคลียร์ error + `pollFailStreak = 0`; ไม่มีงานวิ่ง → `stopPolling()`;
  พลาด → `loadError = true` แต่ **เก็บรายการเดิมไว้ ไม่ลบ**
- `pollOnce()` แยกเป็นฟังก์ชัน: สำเร็จ reset streak; พลาด `streak++` แล้ว `isPollError = true`
  ถ้าเกินลิมิต — **ไม่หยุด poll** เพื่อให้ network กลับมาแล้วอัปเดตเอง/แบนเนอร์หายเอง
- template: `v-else-if="loadError"` → error panel + ปุ่ม "ลองใหม่" (แทน empty state)
- empty state โชว์เฉพาะเมื่อ fetch สำเร็จจริง
- loop poll ต้องมี in-flight guard กันคำขอซ้อน

## Mobile UX ที่ต้องเช็คทุกหน้า

- **iOS auto-zoom:** Safari ซูมทุกครั้งที่แตะ input ที่ font-size < 16px (Tailwind `text-sm` = 14px
  ตกทุกจุด) ⇒ เพิ่มใน `main.css`:

```css
@media (max-width: 640px) {
  input, textarea, select { font-size: 16px !important; }
}
```

- **Dropdown ถูกตัด:** container ที่ `overflow-hidden` clip dropdown ที่อยู่ข้างใน ⇒ แยกโครงสร้าง —
  `overflow-hidden` อยู่เฉพาะพื้นหลัง/ลวดลาย ส่วนปุ่มเมนู + dropdown อยู่ใน `<div class="relative">`
  ครอบนอก และจัด z (overlay ปิดเมนู `z-20` ใต้ปุ่ม `z-30`)
- **ตารางบนจอแคบ:** ใช้ dual layout — `md:hidden` = การ์ดรายการ + `hidden md:block` = `<table>` เดิม;
  ฟังก์ชัน action ใช้ร่วมกันได้
- **Filter row:** `grid grid-cols-1 sm:flex sm:flex-wrap` + select `w-full sm:w-auto` ⇒ มือถือเรียง
  แนวตั้งเต็มแถว ไม่เบียดกัน
- **ข้อความล้น:** เติม `min-w-0` + `break-words` ที่ element ใน flex/grid (ชื่อคน, หัวข้อ) — กัน flex
  ตัดหรือกว้างเกินจอ

## Count-up/อนิเมชันหลังโหลด ต้อง watch ทั้ง data และ loading flag

- `watch(stats, () => nextTick(() => animate(grid)))` ไม่เคยวิ่งเมื่อ grid อยู่ใน `v-else` ของ Skeleton:
  `stats` ถูก set ขณะ `isLoadingStats` ยัง true ⇒ ตอน watch fire element ยังไม่ mount ⇒ `ref` เป็น null
- watch สองแหล่งและรอ flag ปิด:

```ts
watch([stats, isLoadingStats], () => {
  if (!stats || isLoadingStats) return
  nextTick(() => animate(grid.value))
})
```

- ครอบทั้งโหลดครั้งแรกและ retry — เงื่อนไขเดียวกัน
- กฎ: element ที่ถูก conditional render จาก flag loading ⇒ animation ต้องรอ flag เป็น false

## Avatar ไทย: ใช้ `first_name` ไม่ใช่ `full_name.charAt(0)`

- ชื่อไทยเก็บเป็น `prefix + first_name + last_name` ⇒ ตัวแรกของ `full_name` คือคำนำหน้า (`ด`, `น`)
  ไม่ใช่ชื่อ
- backend ต้อง expose `first_name` แยก (ไม่ใช่ให้ frontend ประกอบเอง) — `UserOut`, คอมเมนต์ที่ snapshot
  ชื่อตอน insert ต้องมีคอลัมน์ first_name; ตารางที่ JOIN ตอนอ่านทุกครั้ง derive จาก JOIN ได้เลย
- ทุก avatar ใช้ fallback สายเดียวกัน: `first_name → full_name/commenter_name → username`
- `avatarCharOf()` (`frontend/src/utils/avatar.ts`) ล้าง `[ADMIN]`/`[STAFF]` และคำนำหน้า
  (เด็กหญิง/เด็กชาย/นางสาว/ด.ช./ด.ญ./นาง/นาย/ครู — เรียงยาว→สั้น) ก่อนเลือกอักษร
- ต้องข้ามสระนำหน้า (`เแโใไ`) และวรรณยุกต์/สระบน-ล่าง เพื่อดึงพยัญชนะฐาน — `name.charAt(0)` ให้ "แ"
  ลอย ๆ สำหรับ "แอดมิน"
- ใช้ `Array.from()` ไม่ใช่ index ของ UTF-16 code unit — emoji/อักขระประกอบจะถูกตัดกลางตัว
- มี unit test ที่ `frontend/src/__tests__/avatar.spec.ts` — เพิ่มเคสทุกครั้งที่เจอรูปแบบชื่อใหม่

## `qrcode-generator`: default ตัดข้อความไทยทิ้งเงียบ ๆ

- ค่า default ของ `stringToBytes` คือ `charCodeAt(i) & 0xff` ⇒ ข้อความไทยเหลือ 1 ไบต์/ตัวอักษร และ
  คืนตัวอักษรมั่วโดยไม่มี error
- `qrcode.stringToBytesFuncs['UTF-8']` มีเฉพาะบิลด์ CJS (`dist/qrcode.js`) — บิลด์ ESM ที่ Vite โหลด
  ไม่มี ⇒ โค้ดที่อ้างถึงมันเงียบ/พังในเบราว์เซอร์ทั้งที่ผ่านใน Node
- เขียน UTF-8 เองด้วย `TextEncoder` ที่ระดับโมดูล (ไลบรารีอ่านค่าตอน `make()` ไม่ใช่ตอน import):

```ts
qrcode.stringToBytes = (s: string): number[] => Array.from(new TextEncoder().encode(s))
```

- ASCII ไม่กระทบเพราะ UTF-8 ของ ASCII = ไบต์เดิม ⇒ ไม่มีอะไรแลกมา
- ต้องมีเทสต์ round-trip ข้อความไทยเสมอ — เป็นด่านเดียวที่พิสูจน์ว่าการเขียนทับมีผล
- ความเสียหายแพงเป็นพิเศษ: QR ที่พิมพ์ติดหน้าโรงเรียนแล้วสแกนได้ตัวมั่ว = ต้องพิมพ์ใหม่ทั้งชุด ⇒
  กันที่โมดูลกลางจุดเดียว
- สัญญาณของคลาสนี้: ไลบรารีที่พึ่ง global monkey-patch และโปรเจกต์ที่มีทั้ง CJS/ESM — ผลทดลองใน
  Node ไม่ใช่หลักฐานพฤติกรรมบนเบราว์เซอร์

## `jsQR`: ตรวจขนาดเฟรมเองก่อนเรียก และใช้ `dontInvert`

- ไลบรารีไม่ตรวจ `data.length` เทียบ `width * height * 4` ⇒ เฟรมที่ข้อมูลสั้นกว่าอ่านเลยขอบเขต ได้
  `undefined` แล้วคืนข้อความที่ดูเหมือนจริงแต่ไม่จริง (แย่กว่า throw)
- เพิ่มด่านที่ไลบรารีไม่มี:

```ts
if (width <= 0 || height <= 0) return null
if (data.length < width * height * 4) return null
const found = jsQR(data, width, height, { inversionAttempts: 'dontInvert' })
return found ? found.data : null
```

- `inversionAttempts: 'dontInvert'` ตัดเวลาต่อเฟรมครึ่งหนึ่ง — เราไม่เคยแสดง QR กลับสี (บัตรพื้นขาว
  เสมอ) ⇒ จ่ายฟรี; ถ้าวันหน้าจะรองรับโหมดมืดเต็มรูปแบบค่อยเปิดพร้อมยอมรับเวลา
- ผู้เรียกได้ `null` ที่ "เงียบแต่ถูก" ตรงกับสัญญาของฟังก์ชัน (ไม่พบ = `null`) ไม่ใช่ค่าที่สองความหมายปนกัน

## QR ต้องเป็น SVG ไม่ใช่ raster

- raster ที่ถูกขยายจะเบลอตรงมุมจุด ซึ่งเป็น finder pattern ที่ตัวอ่านใช้หาตำแหน่ง ⇒ สแกนไม่ติด;
  ย่อบนจอเล็กก็เสียหายแบบเดียวกัน
- ใช้ `createSvgTag({ scalable: true })` ⇒ ได้ `viewBox` ล้วน ไม่มี width/height ตายตัว คมทุกระดับซูม:

```ts
const svg = qr.createSvgTag({ cellSize: CELL_SIZE, margin: MARGIN, scalable: true })
return `data:image/svg+xml;base64,${btoa(svg)}`
```

- `btoa` ใช้ได้เพราะ SVG ที่ไลบรารีสร้างเป็น ASCII ล้วน; ถ้าวันหน้าฝังข้อความไทย/อีโมจิลง SVG จะ throw
  `InvalidCharacterError` ⇒ ห่อ `try/catch` ที่ **ผู้เรียก** ไม่ใช่ที่ฟังก์ชันนี้ (ฟังก์ชันควรพังให้เห็น)
- `QR_MAX_LENGTH` ต้องเป็น `export const` ให้เทสต์ใช้ค่าจริง ไม่ใช่คัดลอกเลขไปเขียนซ้ำ (คัดลอกแล้ว
  วันหน้าขยับเพดาน เทสต์จะยังผ่านด้วยเลขเก่า)

## หน้าเว็บกับ API อยู่คนละโดเมน — relative `/api` ได้ 200 + HTML

- `VITE_API_BASE_URL` ถูกอบใส่ bundle ตอน build และชี้คนละโฮสต์กับเว็บ (เช่น
  `https://prsc-api-test.pirivoice.com`) ⇒ `fetch('/api/...')` จากหน้าเว็บไปโดน SPA fallback ของ
  โดเมนเว็บ ซึ่งตอบ `index.html` สถานะ `200` ให้ทุก path ที่ไม่รู้จัก
- `r.ok` เป็น true แล้ว `r.json()` ระเบิดด้วย `SyntaxError: Unexpected token '<'` — อ่านเหมือน
  backend พัง/proxy ผิด ซึ่งชี้ผิดทาง
- ดักโดเมนจริงจากทราฟฟิกของแอปเอง อย่าฮาร์ดโค้ด:

```js
let origin = ''
page.on('response', (r) => {
  const u = r.url()
  if (!origin && u.includes('/api/')) origin = new URL(u).origin
})
```

- ตรวจ `content-type` ก่อน `r.json()` เสมอ และโยน error ที่บอกสถานะ + เนื้อหาจริง:

```js
const ct = r.headers.get('content-type') || ''
if (!ct.includes('json')) {
  throw new Error(`${p} → HTTP ${r.status} ${ct} · ${(await r.text()).slice(0, 120)}`)
}
```

- `200` ไม่ได้แปลว่า "ได้ของที่ต้องการ" เมื่อปลายทางเป็น SPA ที่มี fallback — `r.ok` เชื่อไม่ได้ถ้า
  ไม่ได้ตรวจชนิดเนื้อหา
- เมื่อ probe รายงานสิ่งที่ "เป็นไปไม่ได้" ให้สงสัยสมมติฐานของ probe เองก่อนสรุปว่าเซิร์ฟเวอร์พัง

## รัน dev server คนละพอร์ตกับ CORS = แอปเด้ง `/login` เงียบ ๆ

- `backend/main.py` ตั้ง `allow_origins` ฮาร์ดโค้ดไว้แค่ `localhost:5173`, `127.0.0.1:5173`,
  `0.0.0.0:5173` + โดเมนจริง ⇒ รัน Vite ที่พอร์ตอื่นทำให้ทุกคำขอถูกบล็อกที่ CORS → axios ไม่ได้
  response → `api.ts` ล้าง token + เด้ง `/login` → element ที่กำลังทดสอบถูกถอดออก
- อาการที่เห็น (element ไม่ stable/detached วน) ไม่เกี่ยวกับสาเหตุเลย — ก่อนหาบั๊ก re-render ให้เช็ค
  `location.href` กับ `localStorage.access_token` ก่อนทุกครั้ง
- ยึดพอร์ต 5173: ถ้าถูกโปรเจกต์อื่นถือ ให้เช็คว่ามันยึดอินเทอร์เฟซไหน

```bash
ss -ltnp | grep 5173   # [::1]:5173 = IPv6 เท่านั้น ⇒ ผูก IPv4 ทับได้
npx vite --host 127.0.0.1 --port 5173 --strictPort
```

- `playwright.config.ts` อ่าน `E2E_BASE_URL` ได้ ⇒ ชี้เป้าโดยไม่ต้องแก้ไฟล์:
  `CI=1 E2E_BASE_URL=http://127.0.0.1:5173 npx playwright test --project=chromium`
- `page.on('response')` ไม่ยิงสำหรับคำขอที่ถูกบล็อกที่เบราว์เซอร์ ⇒ ถ้าสงสัย CORS ให้ฟัง
  `requestfailed` ด้วย
