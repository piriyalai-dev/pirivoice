# Forms, datetime & navigation

กฎสำหรับฟอร์ม การป้องกันข้อมูลหาย การนำทาง และการแปลงวันเวลา ทุกข้อมีจุดพังที่เงียบและ
ผ่าน type-check ได้ทั้งนั้น

## Router transition ครอบเฉพาะ content ไม่ใช่ทั้ง layout

- `App.vue` วาง `<RouterView />` เปล่า ๆ — เป็น shell เท่านั้น ห้ามครอบด้วย `<Transition>`
  เพราะ sidebar/header จะกระตุกและหน้าเก่าหายก่อนหน้าใหม่มา
- `MainLayout.vue` เป็นที่ครอบ content:

```vue
<RouterView v-slot="{ Component }">
  <Transition name="page" mode="out-in" appear>
    <component :is="Component" :key="route.fullPath" />
  </Transition>
</RouterView>
```

- `mode="out-in"` ต้องให้ enter ช้า/leave เร็ว (เช่น enter `.35s`, leave `.15s`) ไม่งั้นรู้สึกหน่วง
- `appear` ทำให้ animate ครั้งแรก (login → หน้าแรก) ด้วย; รายการใช้ `<TransitionGroup name="list">`

## วินิจฉัย routing: "route จริง" กับ "route มั่ว" ต้องให้ผลต่างกัน

- ยิง route ที่มีจริงได้ `404` เท่ากับ route มั่ว (`/api/__nope__`) ⇒ **คำขอไม่เคยถึงแอป** ปัญหาอยู่ที่
  routing/proxy ไม่ใช่โค้ด Vue หรือ router ที่ไม่ถูก mount
- ห้ามเดาโดเมน — อ่าน `API_DOMAIN` / `WEB_DOMAIN` จาก `.env` ของ clone นั้น เพราะ compose ต่อค่า
  เข้า `traefik.http.routers.<env>_backend.rule=Host(...)` ไม่ได้ฝังในโค้ด
- ร่องรอยแยกชั้น: `401`/`405`/`422` = ถึงแอปแล้ว · `404` = ไม่ถึงแอป · `405` ที่ path มีจริงแต่ผิด
  method = หลักฐานว่า path มีอยู่ · `401` จาก route ที่มีจริง = ตรวจการมีอยู่ของ endpoint ได้โดยไม่ต้องมี token
- ใช้ route มั่วเป็น **กลุ่มควบคุม** ทุกครั้งที่ทดสอบ routing ไม่ใช่แค่ตอนสงสัย

## `<input type="datetime-local">` ต้องอ่านด้วย `formatToParts()`

- ค่าของ input คือ "เวลาบนหน้าปัด" ไม่มีเขตเวลา ⇒ ต้องป้อนด้วยชิ้นส่วนของ `Asia/Bangkok`
- `new Date(iso).toISOString().slice(0, 16)` ให้เวลา UTC ⇒ เปิดฟอร์มเห็นน้อยไป 7 ชั่วโมง และถ้า
  ผู้ใช้กดบันทึกโดยไม่แตะฟิลด์ ค่าที่ส่งกลับเพี้ยนทันที — **ไม่มี error**

```ts
const BKK_PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const parts = BKK_PARTS.formatToParts(new Date(iso))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}
```

- `hourCycle: 'h23'` ต้องมี — `en-GB` + `hour12: false` อาจให้ `24` แทน `00` ในบางรันไทม์ และ input
  ปฏิเสธค่าแบบเงียบ (ช่องว่างเปล่า)
- สร้าง `Intl.DateTimeFormat` **ครั้งเดียวระดับโมดูล** ไม่ใช่ทุกครั้งที่เรียก
- ใช้ `toLocalInput()` ทั้งตอน **เติมฟอร์ม** และตอน **สร้าง baseline** เพื่อให้ diff เทียบกันได้
- การ **แสดงผล** ใช้ `toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', … })` ได้ตรง ๆ — "การแสดง"
  กับ "การป้อนกลับ" เป็นคนละหน้าที่ ห้ามใช้ฟังก์ชันเดียวกัน
- ตรรกะวันเวลาทั้งหมดอยู่ที่ `frontend/src/datetime.ts` ที่เดียว (`fmtDateTime()` เคยถูกก๊อป 4 ไฟล์)
- วันที่ล้วน (date-only) ห้ามใช้ `new Date('YYYY-MM-DD')` เพราะ parse เป็น UTC เที่ยงคืน; ส่วน
  timestamptz ใช้ `new Date(iso)` ได้ แต่ยังต้องอ่านชิ้นส่วนในโซน Bangkok
- เทสต์ต้องเทียบ **ค่าคงที่ที่เขียนตายตัว** ไม่ใช่คำนวณค่าคาดหมายด้วย `Date` เอง (ถ้าคำนวณเอง
  เทสต์จะผ่านทุกโซนรวมทั้งโซนที่โค้ดพัง)

## Date picker: จับคู่ local ↔ local เท่านั้น

- ไลบรารี (`@vuepic/vue-datepicker@14`) รับ/คืน `Date` แต่ฟอร์มเก็บสตริง ⇒ แปลงด้วย local ทั้งขาเข้า
  และขาออก:

```ts
export function inputToDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!m) return null
  const [, y, mo, d, h, mi] = m
  const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)) // local ctor
  if (dateToInput(date) !== value) return null // 31 ก.พ. ถูก JS เลื่อนเป็น 2–3 มี.ค. เงียบ ๆ
  return date
}

export function dateToInput(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`
}
```

- ห้ามใช้ `toISOString()` หรือ `new Date(s)` (ISO parse) ในเส้นทางนี้ — `"2026-10-15"` ถูกตีเป็น UTC ส่วน `"2026-10-15T09:00"` เป็น local ⇒ ต่างกัน 7 ชั่วโมงโดย type ไม่ช่วยจับ
- ห้ามตั้ง `timezone` prop ของ picker — จะกลายเป็นสองระบบโซนปนกัน (บั๊กเงียบ)
- ต้อง import CSS ของไลบรารี (`@vuepic/vue-datepicker/dist/main.css`) ไม่งั้นกดเปิดปฏิทินแล้วไม่มีอะไรขึ้น
- `@vuepic/vue-datepicker@14` เป็น named export: `import { VueDatePicker } from '…'`
- พ.ศ.: ปล่อยช่องเป็น ค.ศ. (ตรงกับค่าที่ส่ง backend) แล้วแสดงคำอ่าน พ.ศ. ใต้ช่อง — ไลบรารีไม่รองรับ
  พุทธศักราช
- คำอ่าน พ.ศ. ใช้ `Date.UTC(...)` + `timeZone: 'UTC'` (UTC ไม่มี DST ตัวเลขจึงตรงเสมอ) และระบุ
  `'th-TH-u-ca-buddhist'` ให้ชัด — บาง ICU build ไม่มีปฏิทินพุทธและเงียบ ๆ กลับมาเป็น ค.ศ.

## PATCH เฉพาะฟิลด์ที่เปลี่ยน ต้องมี baseline ที่ normalize แล้ว

- เทียบ **ค่าดิบจาก API** กับ **ค่าจากฟอร์ม** ตรง ๆ จะได้ "ต่าง" ทุกครั้งที่ชนิด/รูปแบบไม่ตรง:
  `null` กับ `''`, `2026-10-15T02:00:00Z` กับ `2026-10-15T09:00`, `null` กับ `'null'`
  ⇒ PATCH ส่งทุกฟิลด์ทุกครั้ง audit log ท่วม และเขียนทับคอลัมน์ที่ไม่ได้แตะ
- `baseline` ต้องจับ **ตอนเปิดฟอร์ม** ไม่ใช่ตอนกดบันทึก (ถ้าจับตอนบันทึก diff ว่างตลอด)
- ทั้งสองฝั่งของ diff ต้องผ่าน normalization ชุดเดียวกัน โดยโครงสร้าง ไม่ใช่โดยวินัย:

```ts
const baseline = ref<EventCreate | null>(null)      // จับตอน openEdit()

function toBaseline(e: Event): EventCreate {        // ใช้ buildCreate ตัวเดียวกับฟอร์ม
  return buildCreate(rowToValues(e))
}

function buildPatch(): EventUpdate {
  const next = buildCreate()
  const base = baseline.value
  if (!base) return next
  const patch: EventUpdate = {}
  if (base.title !== next.title) patch.title = next.title
  /* …ทีละฟิลด์… */
  return patch
}
```

- โหมด "สร้างใหม่" ก็ต้องมี baseline (`buildCreate(EMPTY_EVENT_FORM)`) ไม่ต้องมีสาขา
  `if (mode === 'add')` ในตรรกะกันข้อมูลหาย — สาขานั้นคือที่ที่บั๊กซ่อน
- ช่องว่างของฟิลด์ที่ไม่บังคับ = `null` (สั่งล้างค่า) ไม่ใช่ `undefined` (ไม่แตะ) — ตัดสินให้ชัดใน
  `buildCreate()` ที่เดียว
- `Object.keys(patch).length === 0` ⇒ ไม่ยิง API แต่ยังปิดฟอร์ม/นำทางสำเร็จ; `ref` ของ object ที่แก้ทีละฟิลด์ต้อง **สร้าง object ใหม่** ไม่ mutate ไม่งั้น diff เห็น "ไม่เปลี่ยน"
- `isDirty(baseline, values)` นิยามเดียว = `Object.keys(buildPatch(...)).length > 0` และต้องเท่ากับ
  "patch ไม่ว่าง" ทุกเคส — ห้ามใช้ `JSON.stringify` (จะนับ "พิมพ์แล้วลบ" และ "เคาะท้ายช่อง")

## หน้าที่ว่างต้องถอยกลับ ใน `load()` ไม่ใช่หลังทุก mutation

- วาง guard ที่จุดเดียวใน `load()` ครอบทั้งลบ/กู้คืน/สร้าง:

```ts
async function load() {
  isLoading.value = true; hasError.value = false
  try {
    const res = await listEvents({ offset: (page.value - 1) * PAGE_SIZE })
    items.value = res.items; total.value = res.total
    if (items.value.length === 0 && page.value > 1) { page.value -= 1; await load() }
  } catch { hasError.value = true; items.value = []; total.value = 0 }
  finally { isLoading.value = false }
}
```

- ต้องมี `page.value > 1` ไม่งั้นหน้า 1 ที่ว่างจริงจะเรียกตัวเองวนไม่จบ; เรียก `load()` ซ้ำแบบ recursive ได้ เพราะ `finally` ของชั้นในทำงานก่อนชั้นนอก สถานะ loading จึงจบถูก
- ย้าย `<PaginationBar>` ออกจากกิ่ง `v-else` ให้แสดงเมื่อ `total > 0` เสมอ — ไม่งั้นพอ items ว่าง
  ปุ่มเปลี่ยนหน้าหายไปด้วย ผู้ใช้ไม่มีทางกลับไปดูแถวที่เหลือ (ทำทั้งสองอย่าง)

## ฟอร์มที่ผู้ใช้ต้องพิมพ์ ต้องเป็นหน้าเต็มหน้า

- ห้ามวางฟอร์มใน modal ที่ฉากหลังกดปิดได้ (`@click="closeModal"` บน overlay) — คลิกพลาดครั้งเดียวข้อมูลที่พิมพ์หายทั้งก้อนโดยไม่มีคำถาม
- ฟอร์ม → `<RouterView>` ปกติ; ปุ่ม "ยกเลิก" ต้องเป็นปุ่มที่ผู้ใช้ตั้งใจกด; modal ใช้เฉพาะงานที่ปิดแล้วเสียเปล่าน้อย (ยืนยัน · เลือกจากรายการ · ดูข้อมูลสั้น ๆ)
- หน้าเต็มต้องเปิดตรง/refresh ได้จริง ⇒ ต้องมี endpoint อ่านของตัวเอง (`GET /api/events/{id}`) ห้ามพึ่ง
  state ที่ส่งข้ามหน้าจอ
- ฟิลด์เหมือนกันเป๊ะ ⇒ ใช้ **1 คอมโพเนนต์รับ 2 route** (`events/new`, `events/:id/edit`) ไม่ใช่สองไฟล์ (ถ้าแยก วันหนึ่ง normalization/isDirty ของสองหน้าจะเพี้ยนจากกัน)
- ถ้าจำเป็นต้องมี modal จริง ๆ ให้ปิดด้วยปุ่มหรือ `Esc` เท่านั้น อย่าผูกฉากหลังกับ "ทิ้งงาน"

## กันข้อมูลหายต้องมี 3 ชั้น

| ชั้น | กลไก | กันเส้นทาง |
|---|---|---|
| 1 | `onBeforeRouteLeave` + `Swal.fire` ถาม | ปุ่มยกเลิก · back · เมนูข้าง · bottom tab |
| 2 | `beforeunload` (`e.preventDefault()` **และ** `e.returnValue = ''`) | F5 · ปิดแท็บ · 401 hard-nav ที่หลุด router |
| 3 | `sessionStorage` autosave + ถาม "กู้คืนไหม" ตอน mount | ครอบทุกกรณีข้างบน |

```ts
// 🔴 ต้องเรียกที่ top level ของ <script setup> แบบ sync
onBeforeRouteLeave(async (to) => {
  if (savedOk.value) return true
  if (saving.value) return false
  if (to.name === 'login' || !authStore.isAuthenticated) return true
  if (!dirty.value) return true
  const res = await Swal.fire({ icon: 'warning', title: 'ยังไม่ได้บันทึก', showCancelButton: true })
  if (res.isConfirmed) { clearDraft(); return true }
  return false
})
```

- `onBeforeRouteLeave` ที่เรียกใน `onMounted` หลัง `await` **จะไม่ถูกผูกเลย** (มีแค่ warning ใน dev)
- ชั้น 1 ต้องปล่อยผ่านเมื่อออกจากระบบ ไม่งั้น logout ไม่ได้และผู้ใช้ติดอยู่ในฟอร์ม
- ชั้น 3 ต้องเก็บ `mode` + `eventId` ในร่าง ไม่งั้นร่าง "สร้างใหม่" ไปโผล่ใน "แก้ไข #42" = ข้อมูลผิดใบ
- `baseline` ตอนกู้คืนต้องมาจากเซิร์ฟเวอร์หรือ `EMPTY` เท่านั้น ห้ามตั้งจากร่าง — ไม่งั้น "กู้คืนแล้วกด
  บันทึก" ได้ patch ว่าง ⇒ ไม่ยิง API แต่ผู้ใช้เชื่อว่าบันทึกแล้ว
- `sessionStorage` ไม่ใช่ `localStorage` โดยเจตนา — ร่างของเมื่อวานไม่ควรโผล่เอง; เก็บเฉพาะเมื่อ dirty และลบเมื่อค่ากลับมาเท่าตั้งต้น; ห่อ `try/catch` ทุก read/write เพราะโหมดส่วนตัวบางเบราว์เซอร์ throw ตอนเขียน

## ตั้ง `savedOk = true` ก่อน `router.push` เสมอ

```ts
await updateEvent(id, patch)
savedOk.value = true      // 🔴 บรรทัดแรกหลัง API สำเร็จ — ก่อน push
clearDraft()
await router.push({ name: 'event-management' })
```

- ถ้าตั้งหลัง `push` guard จะทำงานก่อน ⇒ ผู้ใช้เห็น "ยังไม่บันทึก" หลังบันทึกสำเร็จ และอ่านว่า
  "บันทึกไม่ติด" แล้วกดซ้ำ
- ทุกเส้นทางที่จบงานสำเร็จต้องตั้ง `savedOk` **รวมเส้นทางที่ไม่ยิง API** (patch ว่าง) ซึ่งคนลืมบ่อยที่สุด
- เทสต์ UI จับคลาสนี้ไม่ได้ ⇒ ต้องกดทดสอบบน staging ข้อ "บันทึกสำเร็จ → ต้องไม่ขึ้นกล่องยังไม่บันทึก"
- เวลาเพิ่ม guard กั้นการนำทาง ให้ถามว่า "การนำทางใดที่โค้ดเราสั่งเอง" แล้วปลดล็อกเส้นทางนั้นให้ครบ

## สตริงว่าง ≠ `null` — `filter(Boolean)` กลืนชื่อผู้ใช้

- ค่าจาก DB อาจเป็น `''` ไม่ใช่ `NULL` (เช่น `e2e_seed.py` เขียน `''`) ⇒ null-check ทุกแบบไม่จับ
- `[prefix, first_name, last_name].filter(Boolean).join(' ').trim()` คืน `''` เมื่อทุกส่วนว่าง ⇒ หน้าโปรไฟล์เหลือหัวเรื่องใหญ่ที่ว่างเปล่า
- ค่าที่ "ประกอบจากหลายส่วน" ต้องมี fallback ระดับสุดท้ายเสมอ:

```ts
const name = [prefix, first_name, last_name].filter(Boolean).join(' ').trim()
  || p.full_name || p.username
```

- `filter(Boolean)` เป็นกับดักเดียวกับ `??` — ตัวแรกจับ `''`/`0`/`false` เพิ่ม ส่วน `??` จับแค่
  `null`/`undefined`; ทั้งคู่ตัดสินจากค่าที่ "เป็น" ไม่ใช่ค่าที่ "ควรจะมาแทน" ⇒ เมื่อปลายทางเป็นข้อความ
  ที่ผู้ใช้ต้องอ่าน ต้องมี `||` ต่อท้าย
- หน้าที่ตอบคำถามเดียว ("ฉันเป็นใคร") — คำตอบว่างคือ failure ที่แย่ที่สุด และไม่มีเทสต์ไหนจับได้
  (ไม่มีเทสต์ render view) ⇒ ต้องเห็นด้วยตาและเพิ่ม fallback

## ถอดทางเข้าที่ซ้ำ ทำให้ route ที่ `hiddenFromMenu` กำพร้า

- ก่อนถอดทางเข้า ให้ grep ทุก route ที่จะเสียทางเข้า:

```bash
grep -rn "name: 'profile-edit'\|name: 'profile-password'" src/ --include=*.vue
```

- เหลือ **0 ไฟล์** = route กำพร้า (route definition เองไม่นับ ต้องมี `.vue` ที่ `RouterLink`/`push`)
- `hiddenFromMenu: true` แปลว่า "มีทางเข้า แต่ไม่ใช่ทางเข้าในเมนู" ไม่ใช่ "ไม่ต้องมีทางเข้า"
- ต้องหา **1 ที่ใหม่ต่อ 1 route** ไม่ใช่ยัดกลับเข้าเมนู (จะสร้างปัญหาซ้ำรอยเดิม)
- `type-check` และ `navRegistry.spec.ts` ไม่จับ — spec ตรวจว่าแถวอยู่ในโมเดลเมนู (จริงเสมอ) แต่ไม่ได้บอกว่ามี UI ไหนวาดแถวนั้น

## ยุบบล็อกที่ว่าง: แยก "ว่าง/กำลังโหลด/อ่านไม่ได้"

- `list.length === 0` ในเทมเพลตแยกไม่ออกระหว่าง 3 สถานะที่ให้ผลเหมือนกัน: ว่างจริง · ยังโหลดไม่เสร็จ ·
  **โหลดพัง** (`data?.items ?? []` ⇒ error ได้ `[]` และ `loading=false` ⇒ จอขึ้น "ไม่มี…" ทั้งที่ API ล่ม)
- แยกเป็นฟังก์ชันบริสุทธิ์ที่ทดสอบได้ใน `src/types/home.ts` คืน `'hidden' | 'collapsed' | 'full'`
  (แบบเดียวกับ `checkInCardState()`) — รับ `error`/`loading`/`loaded` เข้ามาเอง ไม่พึ่ง `v-if` ที่อื่น
- `?? []` ห้ามเป็นต้นทางของเงื่อนไข "ว่าง" — `null` = *ยังไม่รู้* ต้อง fail closed (`statsAllZero(null) === false`)
- "ว่าง" ที่มีสองสัญญาณต้องเช็คทั้งคู่ — "รอฉันตอบ" (`current_assignee_id = ฉัน`) กับ "ยังไม่อ่าน"
  (`issue_received`) เป็นคนละชุดข้อมูล; ยุบเมื่อยอดแรกเป็น 0 แต่ยอดหลัง > 0 ⇒ badge หายไป
- คอมโพเนนต์ที่ใช้ร่วมสองหน้าต้องไม่เก็บกติกาของหน้าใดหน้าหนึ่ง — `PersonalStatsCard` ใช้ทั้ง `Home`
  (ยุบได้) และ `Profile` (ต้องเห็นกล่อง "ยังไม่มีสถิติ" เต็ม) ⇒ กติกาอยู่ที่ `Home`, ดึง `statsAllZero()`
  ออกมาใช้ร่วม
- ยุบ ≠ ซ่อน: บล็อก *ของที่ต้องทำ* ซ่อนเมื่อว่างได้ แต่ *ของของฉัน* ความว่างเป็นข้อมูล ⇒ เหลือแถว 44dp
  (`AppEmptyRow`) พร้อมทางออกท้ายแถว
- ทุกบล็อกที่มี `v-if` loading/error/data ต้องมีสาขาสุดท้าย ไม่งั้น `!loading && !error && !data` ขึ้น
  หัวการ์ดลอยที่ไม่มีเนื้อใน
- เทสต์ต้องล็อกรายตัวว่าแถวไหนต้องมีทางออก/ต้องไม่มี — เทสต์แบบ "มีแถวที่มี `:to` ต้องมี `action-label`" ผ่านทั้งที่ของหายจากแถวอื่น
