# PWA & install

กฎของ service worker, การติดตั้ง และข้อจำกัดที่แก้ด้วยโค้ดไม่ได้ — ห้ามสัญญากับผู้ใช้ว่าสิ่งที่
เบราว์เซอร์ไม่ให้ทำนั้นทำได้

## precache: รายการคงที่ไม่พอ ต้อง parse `index.html`

- Vite ตั้งชื่อ bundle มี content hash (`/assets/index-DHUqUxjD.js`) ซึ่งเปลี่ยนทุก build และ
  hardcode ใน `sw.js` ไม่ได้ ⇒ cache เฉพาะ `/`, `/index.html`, manifest, ไอคอน ไม่พอ: offline
  ได้ HTML มาแต่โหลด JS/CSS ไม่ได้ ⇒ Vue ไม่ mount ⇒ `#app` ว่าง = จอขาว
- ตอน `install` ให้ดึง `index.html` ตัวจริงมาแกะหา URL แล้ว cache ต่อ:

```js
const html = await (await fetch('/index.html', { cache: 'reload' })).text()
const urls = [...html.matchAll(/["'](\/assets\/[^"']+)["']/g)].map((m) => m[1])
await Promise.allSettled(urls.map((u) => cache.add(u))) // allSettled ไม่ใช่ all
```

- `{ cache: 'reload' }` กันได้ HTML เก่าจาก HTTP cache มาแกะ (จะได้ชุด asset เก่า)
- ใช้ `Promise.allSettled` + `try/catch` — `cache.add` throw เมื่อ response ไม่ใช่ 2xx และ
  **`install` ที่ throw = SW ทั้งตัวติดตั้งไม่สำเร็จ** ซึ่งแย่กว่าไม่มี asset
- วิธีเทสที่เชื่อได้คือ `context.setOffline(true)` แล้ว reload จริง — สถานะ `activated` ไม่ได้แปลว่า
  app shell ครบ
- ขอบเขตที่ตั้งใจ: เฉพาะ app shell — `/api/*` **ห้ามเข้า cache** เพราะ SW cache เป็น per-origin
  ไม่ใช่ per-session ⇒ ผู้ใช้คนถัดไปบนเครื่องเดียวกัน (หรือหลัง logout) จะเห็นข้อมูลคนก่อน
- cross-origin (Google Fonts, jsdelivr) ห้าม cache — เป็น opaque response ที่อ่านค่าไม่ได้

## ตรวจ `Content-Type` ก่อนเก็บ — `try_files` ตอบ 200 HTML ให้ทุก path

- nginx `try_files $uri /index.html` ทำให้ path ที่ไม่มีไฟล์จริงตอบ `200 text/html`
- `cache.addAll()` ตัดสินจาก `res.ok` เท่านั้น ⇒ เก็บหน้า HTML ไว้ใต้คีย์ของไอคอน/JS และถ้า
  `handleStatic` เป็น cache-first ของเสียจะติดถาวรในเครื่องผู้ใช้
- ห้ามใช้ `cache.addAll` กับรายการที่ path คงที่ — เขียนตัวช่วยที่ตรวจเนื้อก่อนเก็บ:

```js
const type = res.headers.get('Content-Type') || ''
const wantsHtml = u === '/' || u.endsWith('.html')
if (!res.ok || (!wantsHtml && type.includes('text/html'))) return // ไม่เก็บ
await cache.put(u, res)
```

- ตรวจ **ทั้งขาเข้าและขาออก** — ตอน `cache.match()` ถ้าได้ `text/html` ให้มองข้ามแล้วดึงใหม่ ไม่งั้น
  ของเสียจากรุ่นก่อนยังถูกเสิร์ฟ
- อย่า `throw` เมื่อไฟล์ใดหาย — ใช้ `Promise.allSettled` + `console.warn` รายงาน
- ขึ้น `SHELL_CACHE` (`piri-shell-v1` → `v2`) เมื่อแก้กลไก precache เพื่อล้างของเสียในเครื่องเดิม
- กฎที่กว้างกว่า: โค้ดใดก็ตามที่ตัดสินจาก HTTP status ว่ามีไฟล์จริง (curl, health check, precache,
  `fetch().ok`) จะเชื่อผิดทุกครั้ง — ดู `Content-Type` เสมอ

## `beforeinstallprompt` ยิงครั้งเดียวและกู้คืนไม่ได้ — ผูก listener ตอน import

- `registerPwa()` ถูกเรียกหลัง `app.mount()` ⇒ เกิด race: Chrome ประเมิน installability แล้วยิง event
  ได้ทันทีที่โหลดหน้า ถ้า event ยิงก่อน listener ผูก มันหายไปเลย ไม่มี replay
- ผูกที่ระดับโมดูลของไฟล์ที่ `main.ts` import ก่อน `mount()`:

```ts
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); /* … */ })
}
```

- แยกคีย์ `piri_installed` ออกจาก `piri_install_dismissed` — "ติดตั้งแล้ว" กับ "ไม่อยากติดตั้ง"
  คนละเรื่อง; ใช้คีย์เดียวจะทำให้คนที่ถอนแอปไม่ถูกชวนอีกตลอดไป
- ต่อ `?v=<build-id>` ท้าย URL ของ `sw.js` (`vite.config.ts` ฉีด `__BUILD_ID__` จาก short git SHA)
  ⇒ CDN ไม่มี URL เก่าให้เสิร์ฟ เป็นวิธีที่ทนที่สุด
- `showInstallBanner` ต้องเช็ค `isDismissed()` ตอนอ่านค่า ไม่ใช่แค่ตอน event ยิง

## "ติดตั้งอัตโนมัติ" ทำได้แค่ยิง prompt ตอน user gesture แรก

- เบราว์เซอร์ห้ามเว็บติดตั้งเอง: `BeforeInstallPromptEvent.prompt()` ต้องเรียกระหว่าง user gesture
- gesture **ไม่จำเป็นต้องเป็นปุ่มติดตั้ง** — การแตะที่ไหนก็ได้ในหน้าเป็น gesture และ Chromium
  ไม่ consume gesture นั้น ⇒ ยิง dialog ตอนแตะแรกได้โดยผู้ใช้ไม่ต้องหาปุ่ม:

```ts
function onFirstGesture() {
  if (!autoPromptArmed) return
  disarmAutoPrompt()                 // ถอด listener — ยิงครั้งเดียว
  if (!deferredPrompt.value) return
  writeFlag(AUTO_ASKED_KEY)
  void promptInstall()               // ทุกบรรทัดก่อนนี้ต้อง synchronous
}
document.addEventListener('click', onFirstGesture, { capture: true })
document.addEventListener('keydown', onFirstGesture, { capture: true })
```

- ห้ามมี `await` คั่นก่อนเรียก `prompt()` ไม่งั้น gesture หลุดและปุ่มเงียบโดยไม่มี error
- ยิงเองได้ครั้งเดียวตลอดไป ⇒ ใช้คีย์แยก `piri_install_auto_asked` ไม่งั้นยิงซ้ำทุกเซสชัน
- ซ่อนแบนเนอร์ระหว่างรอแตะแรก (`autoAskPending`) ไม่งั้นผู้ใช้เห็นทั้ง dialog ของเบราว์เซอร์และ
  แบนเนอร์ของเราพร้อมกัน
- `dismissInstall()` ต้องยกเลิกคำขอที่รออยู่ด้วย — "ไม่เอา" ต้องชนะ "กำลังจะถาม"
- iOS Safari ไม่มี API ติดตั้งและไม่ยิง event นี้ ⇒ ทางเดียวคือสอน "แชร์ → เพิ่มไปที่หน้าจอ"
  (Chrome/Firefox บน iOS ทำไม่ได้เลย) อย่าเดาจาก user agent ว่าติดตั้งได้ — แสดงปุ่มเมื่อได้ event จริง
- กับดักในเทสต์: อย่า `vi.resetModules()` ต่อเทส (listener โมดูลเก่าค้างบน `document` แล้วแตะครั้งเดียว
  ยิงซ้ำทุกรุ่น) · jsdom ไม่มี `window.matchMedia` ต้อง stub · `beforeinstallprompt` ไม่ใช่ event
  มาตรฐาน ต้องสร้าง `new Event(...)` แล้วแปะ `prompt`/`userChoice` เอง · `typeof undeclaredVar`
  ไม่มีวัน throw ใช้ `try/catch` หรือ `in` แทน

## "ติดตั้งแล้ว" ≠ "ติดตั้งอยู่" — การถอนแอปไม่ล้าง site data

- สถานะติดตั้งมีสองแหล่ง: `window.matchMedia('(display-mode: standalone)').matches` = ความจริงสด ๆ
  ที่รีเซ็ตเองเมื่อถอนแอป; ธง `piri_installed` ใน `localStorage` = ความจำของเราที่ค้างตลอดไป
- ถ้าเอา `isInstalled()` ไปบล็อก `canInstallState`/`armAutoPrompt()` ผู้ใช้ที่ติดตั้งแล้วถอนจะไม่มีทาง
  ติดตั้งกลับ
- `beforeinstallprompt` ที่ยิงมา = เบราว์เซอร์ยืนยันสด ๆ ว่าติดตั้งได้ (Chrome ไม่ยิงให้แอพที่ติดตั้งอยู่)
  ⇒ ใช้จังหวะนั้นซ่อมธง:

```ts
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  deferredPrompt.value = event
  clearFlag(INSTALLED_KEY)          // หลักฐานสดชนะความจำเก่า
  canInstallState.value = !isDismissed()
  armAutoPrompt()
})
```

- `armAutoPrompt()` ไม่ต้องเช็ค `isInstalled()` เลย — เป็นโค้ดตายที่กลายเป็นกับดักถาวร
- ต้องมีทางกลับเมื่อผู้ใช้กด ✕ เอง: ปุ่ม "ติดตั้งเลย" ในการ์ด Profile ที่ไม่ผูก `DISMISS_KEY` และ
  `installNow()` ล้างค่านั้นก่อนเรียก `promptInstall()`
- เทสต์ที่ยืนยันพฤติกรรมเก่าต้องเขียนใหม่ ไม่ใช่ลบ — เปลี่ยนเป็นยืนยันกติกาใหม่พร้อมคอมเมนต์ว่าทำไม
- `deferredPrompt` เป็น state ระดับโมดูลและ `dismissInstall()` ไม่ล้างมัน ⇒ เทสต์ที่ dispatch event
  แต่ไม่ยิง prompt จะทิ้ง event ค้างไปเทสถัดไป ต้องบริโภคทิ้งด้วย API สาธารณะใน `beforeEach`

## ไอคอนลงหน้าจอเองไม่ได้ — เป็นสิทธิ์ของ launcher/OS

- ไม่มี Web API ใดสั่งให้ launcher วางไอคอนบนหน้าจอหลักได้; การที่ไอคอนไม่อยู่บนหน้าจอแต่แอพอยู่ใน
  app drawer = ติดตั้งเป็น WebAPK สำเร็จแล้ว (shortcut ธรรมดาจะอยู่แค่หน้าจอหลักและไม่มีใน drawer)
- สาเหตุอยู่นอกเหนือเว็บ: ตั้งค่า launcher ("เพิ่มไอคอนแอพใหม่ไปหน้าจอหลัก" ปิด) หรือบั๊กของ
  Android + Chrome บางรุ่น
- สิ่งที่เว็บทำได้และต้องครบ: manifest ถูกต้อง + ไอคอนครบ + SW ที่มี fetch handler (จำเป็นต่อ WebAPK)
  + ยิง dialog ตอนแตะแรก
- ที่เหลือบอกผู้ใช้ตรง ๆ: ตั้งค่า launcher · หาแอพใน app drawer แล้วลากออกมา · กดค้างที่ไอคอนใน
  dialog ตอนติดตั้งแล้วลากไปวาง
- อย่าลดรูปเป็น shortcut เพื่อบังคับให้ได้ไอคอน — เสีย `display: standalone` และไอคอนติดตราเบราว์เซอร์
- ไอคอนแอพควรเป็นโลโก้ล้วน ไม่ซ้อนวงกลม/พื้นซ้ำ (โลโก้โรงเรียนมีขอบในตัวอยู่แล้ว):
  `any` = โลโก้เต็มกรอบโปร่งใส · `maskable` = พื้นขาว + โลโก้ 76% ใน safe zone 80% ·
  `apple-touch-icon` = พื้นขาว + โลโก้ 86% (iOS ไม่รองรับความโปร่งใส ถ้าปล่อยโปร่งจะกลายเป็นพื้นดำ)

## ลบไอคอนออกจากหน้าจอไม่ใช่การถอนแอพ

- การลบ shortcut ไม่แตะทะเบียน WebAPK และการถอนแอพก็ไม่ล้าง site data ⇒ Chrome ยังถือว่าติดตั้งอยู่
  ⇒ ไม่ยิง `beforeinstallprompt` อีก
- ตรวจที่ `chrome://webapks` บน Android (ไม่ใช่หน้าจอหลัก) — ถ้ายังเห็นแอพอยู่ ให้กด Uninstall ที่นั่น
  แล้วเปิดเว็บใหม่
- สถานะติดตั้งเป็น **per-เบราว์เซอร์/per-origin ไม่ใช่ per-บัญชี** — สลับบัญชี PIRIvoice ไม่มีผลใด ๆ
- การ์ด "ติดตั้งแอป" ใน `Profile.vue` เป็นเครื่องมือวินิจฉัย: เห็นปุ่ม "ติดตั้งเลย" = event ยิงแล้ว
  (ปัญหาอยู่ที่แบนเนอร์); เห็น "เปิดด้วย Chrome แล้วเลือก ⋮" = event ไม่ยิง (ปัญหาอยู่ที่ Chrome/OS)

## `beforeinstallprompt` ยิงบนเดสก์ท็อปด้วย — "ติดตั้งได้" ไม่เท่ากับ "ควรชวน"

- Chrome/Edge บน desktop ก็ยิง event นี้ ⇒ ถ้าไม่ gate ผู้ใช้แค่คลิกที่ไหนก็ได้จะได้ dialog ติดตั้งเด้งใส่
- gate **การชวน** ด้วย pointer หลัก ไม่ใช่ user agent (UA ปลอมได้ และ iPadOS รายงานเป็น Macintosh):

```ts
function detectTouchPrimary(): boolean {
  return window.matchMedia('(pointer: coarse)').matches
}
```

- gate ที่ `showInstallBanner` · `showIosHint` · `armAutoPrompt()` **เท่านั้น**
- ห้าม gate `canPromptInstall` / `installNow()` — การ์ด "ติดตั้งแอป" ใน Profile คือทางกลับที่ตั้งใจให้
  ใช้ได้บนคอม ถ้าใส่เงื่อนไขมือถือไปด้วยจะกลายเป็น "ติดตั้งไม่ได้เลยในคอม"
- `armAutoPrompt()` ต้องอ่านค่า **สด ๆ จาก `matchMedia`** ไม่ใช่จาก `ref` เพราะ handler ผูกตอน import
  และอาจยิงก่อน `registerPwa()`
- กับดักในเทสต์: stub `matchMedia` แบบ `mockReturnValue({ matches: false })` ตอบค่าเดียวทุก query
  ⇒ พอเพิ่ม `(pointer: coarse)` ทุกเทสต์กลายเป็น "เดสก์ท็อป" เงียบ ๆ ต้อง stub แบบ
  `Record<query, boolean>` และตั้งค่าตั้งต้น = มือถือ

## ไฟล์ HTML ต้องประกาศ UTF-8 เอง ไม่ใช่แค่มีไบต์ที่ถูก

- เบราว์เซอร์ตัดสิน encoding ตามลำดับ HTTP header → BOM → `<meta charset>` → เดา; ถ้าไม่มีคำประกาศ
  และ header ไม่มี `charset=` จะตกไปขั้นเดา (locale ของเครื่อง) ⇒ UTF-8 ที่ถูกต้องถูกอ่านเป็น Latin-1
  และข้อความไทยกลายเป็นตัวขยะ
- ทุกไฟล์ HTML ที่เสิร์ฟเองต้องมีครบชุดนี้ โดย `<meta charset>` อยู่ใน **1024 byte แรก** (spec ให้
  parser prescan เฉพาะช่วงนั้น):

```html
<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
```

- เติม head ให้ไฟล์เดิมเปลี่ยนพฤติกรรม render สองอย่าง: `<!doctype html>` พาจาก quirks mode →
  standards mode (box model เปลี่ยน) และ viewport meta เปลี่ยนมือถือจาก virtual ~980px → ความกว้างจริง
  ⇒ ต้อง render ดูจริง ไม่ใช่แค่ตรวจว่าแท็กครบ
- ตรวจ: `document.compatMode === 'CSS1Compat'`, `document.documentElement.scrollWidth <=
  window.innerWidth` (ห้าม scroll แนวนอน), `document.characterSet === 'UTF-8'`
- ตรวจด้วย offset จริง: `open(f, 'rb').read().find(b'<meta charset="utf-8">')` ต้อง `< 1024`
- แก้ที่ไฟล์ปลอดภัยกว่าแก้ header ของ server (ตัวไฟล์พกความจริงของตัวเองไปทุกที่); header เป็นชั้นสอง
- ตรวจหมู่ ไม่ใช่ตรวจไฟล์: ไฟล์ที่ "เพื่อนพัง" มักพังด้วยกันเพราะสคริปต์สร้างเดียวกันตัดหัวทิ้ง
