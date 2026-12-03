# Vitest unit tests (frontend)

เทสต์ frontend รันด้วย vitest ใน `environment: 'jsdom'` และต้องผ่าน `type-check` + `lint` ด้วย
ไฟล์นี้เก็บกับดักที่ทำให้เทสต์ "เขียวแต่โกหก" หรือค้างโดยหาสาเหตุไม่ได้

## แยกตรรกะออกจาก environment

- โค้ดที่ต้อง "อธิบายสาเหตุ" (เช่น `installHintFor` ที่แยก 5 สาเหตุ) ต้องเป็น **ฟังก์ชันบริสุทธิ์**
  รับ object เข้ามา ไม่ใช่ `computed` ที่อ่าน state ของโมดูลตรง ๆ
- เหตุผล: jsdom ตั้งค่า `import.meta.env.PROD`, service worker, `matchMedia`, install event
  ไม่ได้ ⇒ กิ่งหลังจากนั้นกลายเป็นโค้ดตายในเทสต์
  ```ts
  export interface InstallDiagnostics { standalone: boolean; promptReady: boolean }
  export function installHintFor(d: InstallDiagnostics): string { /* ลำดับ if ล้วน */ }
  export const installDiagnostics = computed<InstallDiagnostics>(() => ({ /* state จริง */ }))
  export const installHint = computed(() => installHintFor(installDiagnostics.value))
  ```
- เทสต์ป้อน `{ ...base, over }` ได้ทุกชุด และมีเทสต์ "ต่อสายจริง" แยกอีกตัวที่ยืนยันว่า
  `computed` ต่อกับ state จริง
- `import type` ถูกลบตอนคอมไพล์ ⇒ ไม่สร้างโมดูลอินสแตนซ์ที่สอง ปลอดภัยที่จะ
  `import type { InstallDiagnostics } from '@/pwa'` ในไฟล์ที่ใช้ `await import('@/pwa')`
  เป็น singleton — ถ้า import แบบมีค่าจะได้คนละอินสแตนซ์ state ไม่ตรงกัน
- **ลำดับ `if` คือสเปก**: `promptReady` ต้องชนะ `dismissed` ⇒ assert ทั้งขาบวกและขาลบ
  (`toContain('กดปุ่ม')` และ `not.toContain('เคยกดปิดแบนเนอร์')`) ไม่งั้นสลับลำดับแล้วเทสต์ยังผ่าน

## Fake timers

- `vi.restoreAllMocks()` คืนเฉพาะ spy/mock **ไม่คืน `Date`/`setTimeout`** ที่ถูกแทนด้วยเวลาเทียม
  ⇒ เทสต์ที่ใช้ `vi.useFakeTimers()` ต้องมี `vi.useRealTimers()` ใน `afterEach` แยกต่างหาก
  ทั้งคู่จำเป็นและไม่ได้แทนกัน
- ห่อเทสต์ที่ใช้เวลาเทียมด้วย helper ที่คืนเวลาให้เสมอ:
  ```ts
  async function withFakeTimers(fn: () => Promise<void>) {
    vi.useFakeTimers()
    try { await fn() } finally { vi.useRealTimers() }
  }
  ```
- promise ที่กำลังจะ reject ต้องมี `catch` ก่อน `await vi.runAllTimersAsync()`
  (`void task.catch(() => {})` แล้วค่อยเดินเวลา) ไม่งั้นได้ unhandled rejection ที่ไม่บอกตำแหน่ง
- สัญญาณวินิจฉัย "เวลาเทียมรั่ว": เทสต์ค้าง (ไม่ fail) · ค้างที่เทสต์ *ถัดไป* ไม่ใช่ตัวที่ใช้เวลาเทียม ·
  ไฟล์เดียวผ่านแต่ทั้งไฟล์ค้าง ⇒ ให้สงสัยเวลาก่อนตรรกะ
- จำหลัก: `localStorage`, state ระดับโมดูล, และเวลาเทียม เป็น "สถานะที่ไม่มีใครเป็นเจ้าของ" —
  `restoreAllMocks()` ไม่คืนให้ ต้องมีบรรทัดที่คืนมันตรง ๆ

## Module-level state: latch กับ listener

กติกาเดิม "อย่า `vi.resetModules()` ต่อเทส" ใช้กับสถานะบางชนิดเท่านั้น — ต้องแยกบริบท:

| สถานะระดับโมดูล | ตัวอย่าง | ต้องทำตอนเทสต์ |
|---|---|---|
| latch / หน่วยความจำภายใน | `isRedirectingToLogin` (กัน 401 ซ้ำ) | `vi.resetModules()` + `await import()` ต่อเทสต์ |
| listener ที่แปะนอกโมดูล | `onFirstGesture` ของ PWA | import ครั้งเดียวตลอดไฟล์ |

- คำถามที่ตอบแล้วรู้ทันที: **"โมดูลนี้แปะอะไรไว้กับวัตถุที่อยู่นอกโมดูลหรือเปล่า?"**
  ไม่แปะ = รีเซ็ตได้เสมอ (ปลอดภัยกว่า) · แปะ = ห้ามรีเซ็ต
- ถ้าจำเป็นต้องรีเซ็ตทั้งที่โมดูลแปะ listener ทางออกคือเพิ่ม `dispose()` ให้โมดูลถอด listener
  แล้วเรียกตอนรีเซ็ต — ไม่ใช่ปล่อยให้ค้าง
- ตัวอย่าง latch:
  ```ts
  async function loadApi(): Promise<ApiModule> {
    vi.resetModules()
    return import('@/services/api')
  }
  beforeEach(async () => { localStorage.clear(); mod = await loadApi(); api = mod.api })
  ```
- listener ที่ค้างหลายรุ่นจะถูกเรียกซ้ำ N ครั้งต่อการแตะครั้งเดียว ⇒ เทสต์ล้มด้วยเหตุผลของ
  การทดสอบเอง ไม่ใช่ของโค้ด
- สัญญาณของคลาสนี้: เทสต์ผ่านตอนรันเดี่ยวแต่ล้มตอนรันทั้งไฟล์ (หรือกลับกัน)
  ⇒ สงสัยสถานะระดับโมดูลก่อนเสมอ

## Router

- `router.resolve()` เป็นการ **คำนวณเส้นทาง ไม่ใช่การนำทาง** ⇒ ไม่ประมวลผล `redirect:`
  เทสต์ที่ใช้ `resolve()` จะเขียวทั้งที่การนำทางพัง
  ```ts
  // ❌ เขียวตลอดแม้ถอด redirect: ออก
  expect(router.resolve('/').name).toBe('login')

  // ✅ ผ่านกลไกเดียวกับที่ผู้ใช้เจอ
  await router.push('/')
  await router.isReady()
  expect(router.currentRoute.value.name).toBe('login')
  ```
- ต้อง `await router.isReady()` ก่อนอ่าน `currentRoute` ไม่งั้นเกิด race ที่ล้มสลับไปมา
- กติกาทั่วไป: **เรียกกลไก ไม่ใช่แบบจำลองของกลไก** — เมธอดที่ขึ้นต้นด้วย
  `resolve`/`match`/`can*`/`validate` เป็น "คำนวณ" ทั้งหมด ถ้าสิ่งที่ต้องพิสูจน์คือ
  "แล้วมันเกิดขึ้นจริงไหม" เมธอดกลุ่มนี้ตอบไม่ได้
- สัญญาณ: เทสต์ที่ไม่มี `await` ของ navigation เลย หรือผ่านแม้คอมเมนต์โค้ดนำทางออก

## `window.location` ใน jsdom

- jsdom ไม่ implement navigation (`Error: Not implemented: navigation`) และ `window.location`
  เป็น getter ที่เขียนทับด้วย `= {}` ไม่ได้ (silent fail)
- แทนที่ *คุณสมบัติของ global*:
  ```ts
  type FakeLocation = { pathname: string; search: string; href: string }
  function stubLocation(pathname: string, search = ''): FakeLocation {
    const loc: FakeLocation = { pathname, search, href: '' }
    vi.stubGlobal('location', loc)
    return loc
  }
  afterEach(() => vi.unstubAllGlobals())
  ```
- ขาด `vi.unstubAllGlobals()` = รั่วไปไฟล์ถัดไป
- โค้ดที่เทสต์ควรอ่าน `location.pathname` ผ่าน global เปล่า ๆ ไม่ใช่ `window.location`
- สิ่งที่พิสูจน์ได้คือ "การตัดสินใจ" ไม่ใช่ "การไปจริง" — อย่าเขียนคอมเมนต์ว่า
  "พิสูจน์การนำทางแล้ว" การไปจริงต้องดูที่ staging

## Probe ใน vitest 4

- `--reporter=basic` ถูกถอดออกแล้ว และ vitest ดัก `console.log` ของเทสต์ไปแต่งผลลัพธ์
  ⇒ ทั้งสองวิธีที่จำมาจากรุ่นเก่าไม่เห็นอะไร
- ใช้ `expect()` เป็นเครื่องมือ probe — เขียนค่าที่อยากดูลงใน "คำถาม" ให้ diff บอกค่าจริง:
  ```ts
  expect({ calls: mock.mock.calls.length, href: loc.href }).toBe('ดูค่าตรงนี้')
  ```
- ทางเลือก: `expect(...).toEqual('')` เพื่อดูโครงสร้างทั้งก้อน หรือ `expect.hasAssertions()`
  เพื่อบังคับว่าเทสต์ที่ไม่มี assert ต้องล้ม
- **ลบ probe ทิ้งก่อนคอมมิต** — มันคือ `expect` ที่ตั้งใจให้แดง ถ้าตกค้างจะกลายเป็นเทสต์ผิดความหมาย

## `import.meta.url` ใต้ jsdom

- ภายใต้ `environment: 'jsdom'` ค่า `import.meta.url` ไม่ใช่ `file:///...`
  ⇒ `fileURLToPath(new URL(..., import.meta.url))` ล้มด้วย
  `TypeError: The URL must be of scheme file`
- อาการคือ **เทสต์ไม่รันเลย (0 test)** ไม่ใช่เทสต์แดง — อ่านผิดเป็น "เขียนเทสต์ผิด" ได้ง่าย
- ให้ Node หาไฟล์เอง:
  ```ts
  import { createRequire } from 'node:module'
  import { join } from 'node:path'
  createRequire(join(process.cwd(), 'package.json'))
    .resolve('bootstrap-icons/font/bootstrap-icons.css')
  ```
- ไล่ลองทั้ง `process.cwd()` และ `process.cwd()/frontend` เพื่อให้รันได้จาก `frontend/`
  และจาก root ของ monorepo — และโยน Error ที่บอกวิธีแก้ ("ต้องรันหลัง `npm install` ใน frontend/")
  ไม่ใช่ปล่อย `ENOENT` เปล่า ๆ
- สัญญาณ: `Test Files 1 failed` + `Tests no tests` + error ที่บรรทัดระดับโมดูล
  (ไม่ใช่ใน `it()`) ⇒ ปัญหาอยู่ที่การโหลดไฟล์ ไม่ใช่ตรรกะของเทสต์

## Mutation ในเทสต์ frontend

- "เทสต์เขียว" ไม่ได้แปลว่าคุณสมบัติที่คอมเมนต์อ้างถูกคุมอยู่ — ถอดโค้ดออกแล้วรันก่อนเชื่อคอมเมนต์
- ตัวอย่างจริง: คอมเมนต์อ้างว่า `hourCycle: 'h23'` ห้ามถอดและมีเทสต์เคส `23:30` คุม
  แต่ถอดออกแล้วเทสต์ยังเขียว 21/21 ⇒ เทสต์ยืนยัน *ผลลัพธ์* ไม่ได้ยืนยัน *บรรทัดที่อ้าง*
- ทุกครั้งที่คอมเมนต์อ้างว่ามีเทสต์คุม ต้องพิสูจน์ด้วย mutation ก่อนเขียนประโยคนั้น
  (ถอด → รัน → ต้องแดง → ใส่กลับ) ถ้าไม่แดง ให้เขียนตามจริงว่า "เทสต์บนเครื่องนี้จับไม่ได้
  แต่คงไว้เพราะกันรันไทม์อื่น"
- "จำเป็น" กับ "มีเทสต์คุม" เป็นสองข้ออ้างคนละเรื่อง — อย่าเขียนข้อหลังแทนข้อแรก
- ก่อนเรียกว่า mutation ต้องยืนยันว่ามันผิดจริง: `bi-person-hearts` (พหูพจน์) มีอยู่จริง
  ใน bootstrap-icons ⇒ นั่นคือการเปลี่ยนไปใช้ไอคอนที่ถูกต้อง ไม่ใช่ mutation
- ทางที่ดีกว่าคือ mutate แบบไม่ต้องเดาชื่อ: ทำให้ไฟล์ที่อ้างถึงหายไป แล้วดูว่า error ที่ออกมา
  ช่วยผู้ใช้จริงไหม
- เทสต์ไอคอนต้องเทียบกับ CSS ของไลบรารีจริง ไม่ใช่รายชื่อที่จำได้ — คลาส `bi-` ที่พิมพ์ผิด
  จะไม่ขึ้นอะไรและไม่ error (ไม่มี `::before` = ไม่มี glyph)
- ห้ามใช้ `git checkout -- <file>` คืนไฟล์ที่ยัง untracked (ล้มเงียบ) — สำรองด้วย
  `cp` ไป `/tmp` ก่อน mutate แล้วคืนด้วย `cp` เสมอ
- ตรวจว่าย้อนแล้วจริง (`grep -c <ค่าที่แก้>` ต้องได้ 0) ไม่งั้นของพังค้างในคอมมิต

## Mock hygiene

- reset ทุก mock ใน `beforeEach` ระดับไฟล์ — การ reset ที่ระดับ `describe` ไม่พอ
  (เทสต์ที่ assert `not.toHaveBeenCalled()` จะผ่านตอนรันไฟล์เดียวแต่ล้มตอนรันทั้งไฟล์)
- `vi.fn()` ทุกตัวต้องมี type parameter **และ type ต้องถูกต้อง** ไม่ใช่แค่มี
  (type กว้างเกินทำให้ lint ผ่านแต่เทสต์โกหก) — mock หลายตัวให้ alias type กลางไฟล์
- harness ที่ติดตั้ง *ทีหลัง* จะเขียนทับ mock ที่เทสต์ตั้งไว้ *ก่อนหน้า* ⇒ เทสต์กลายเป็น no-op
  ที่ยังผ่าน ให้ harness เป็นเจ้าของสถานะจำลองทั้งหมดและรับ "โหมดความล้มเหลว" เป็น flag
  (`unsubscribeError?: boolean`) — อย่าให้เทสต์แก้ object ที่ harness สร้าง
- `localStorage`/module state ที่ production ตั้งใจไม่ล้าง ต้องล้างในเทสต์เอง
- สัญญาณ: เทสต์ที่ไม่เคยล้มเลยไม่ว่าจะ mutate อย่างไร · เทสต์ที่สร้างสถานะด้วยการแก้ object
  ที่ harness สร้าง ⇒ สงสัยลำดับการติดตั้งกลืนของที่ตั้งไว้

## Assertions

- `expect(value, message)` ถูก oxlint (`eslint-plugin-jest valid-expect`) ตีเป็น error
  และข้อความไม่ขึ้นด้วยซ้ำ — เปลี่ยนเป็น assert รายการที่ขาด:
  ```ts
  const missing = ALL_GROUPS.filter((g) => !covered.has(g))
  expect(missing).toEqual([])   // fail แล้วเห็นทันทีว่ากลุ่มไหนหาย
  ```
- assert เป็น "รายการที่ขาด" ดีกว่า boolean ในลูป เพราะ boolean บอกแค่ว่ามีอะไรผิด ไม่บอกอันไหน
- แก้ให้ lint ผ่านต้องรักษาความหมายของเทสต์ — ห้ามลบ assert หรือทำให้อ่อนลง
  ถ้าจำเป็นจริง ๆ ใช้ `// oxlint-disable-next-line <rule>` พร้อมเหตุผล ไม่ใช่ปิดทั้งไฟล์
