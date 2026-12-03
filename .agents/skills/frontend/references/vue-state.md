# Vue state & reactivity

กฎการจัดการ state ฝั่ง client: reactivity ของ Vue, สัญญาของ type, และ cache ชั้น axios
ทุกข้อเป็นกฎที่ใช้ได้ทันที

## `as` cast: ทำ inline ใน expression เดียว

- `services/api.ts` เป็น axios instance ที่ type ยังเป็น `Promise<AxiosResponse>` — interceptor
  ปลด `response.data` ให้ตอน runtime เท่านั้น TS จึงยังเห็น `AxiosResponse`
- การ cast ผ่าน type-check เมื่อทำ inline แต่ล้ม `TS2352` เมื่อ assign ลงตัวแปรก่อน:

```ts
// ✅ ผ่าน
return (await api.get('/api/rooms')) as Room[]

// ❌ TS2352: Conversion of type 'AxiosResponse<...>' to type 'Room[]'
const res = await api.get('/api/rooms')
return res as Room[]
```

- ถ้าจำเป็นต้อง assign ก่อน ใช้ `as unknown as Room[]` — ถูกต้องแต่ไม่สวย ใช้เมื่ออ่านง่ายกว่าจริง ๆ
- ต้องการ ground truth ของ type ทั้งโปรเจกต์: `npx vue-tsc --noEmit -p tsconfig.app.json`
  (`--build` ใช้ incremental cache — ลบ `node_modules/.tmp/tsconfig.app.tsbuildinfo` ก่อน)
- ห้ามใช้ `@ts-expect-error`/`any` เพื่อปิด error ที่เกิดจากสัญญา type ไม่ตรง — แก้ที่สัญญา

## `localStorage` ไม่ reactive — ต้องมี `ref` คู่ขนาน

- Vue ตามรอยเฉพาะ `ref`/`reactive`/`computed`; ฟังก์ชันที่อ่าน `localStorage` ในเทมเพลตจะไม่ถูก
  เรียกใหม่เมื่อ storage เปลี่ยน ⇒ ค่าบนจอค้างจน refresh
- เก็บ `ref` คู่ขนานกับทุกค่าที่ต้องแสดง และให้ **ฟังก์ชันเขียนตัวเดียว** sync ทั้งสองฝั่ง:

```ts
const dismissedState = ref(false)

function setFlag(key: string, on: boolean): void {
  if (on) writeFlag(key); else clearFlag(key)
  if (key === DISMISS_KEY) dismissedState.value = on
  else if (key === AUTO_ASKED_KEY) autoAskedState.value = on
  else if (key === INSTALLED_KEY) installedState.value = on
}
```

- ห้ามเรียก `writeFlag`/`clearFlag` จากที่อื่น — ถ้ามีทางที่สอง จะมีทางที่ ref กับ storage ไม่ตรงกัน
- ตอน init ต้อง **seed ref ทุกตัวจาก storage** (ใน `registerPwa()`) ไม่งั้นค่าเริ่มต้นเพี้ยน
- ทุก read/write ห่อ `try/catch` — โหมดส่วนตัวบางเบราว์เซอร์มี `localStorage` แต่ throw ตอนเขียน
- เทสต์: กดปิด → assert ทั้ง `installDiagnostics.value.dismissed` และ `localStorage` เปลี่ยน

## ขยาย union type = สัญญาที่แตกผู้บริโภคที่รู้แคบกว่า

- type กลางที่ทุกคนใช้ร่วม (`BoardType`) พอเพิ่มสมาชิก จะกลายเป็น "กว้างกว่า" สัญญาของผู้บริโภค
  บางรายทันที และ error จะโผล่ที่ไฟล์ที่เราไม่ได้แก้
- ถามก่อนแก้: *ผู้บริโภครายนี้ควรรู้จักค่ามากขึ้นจริงไหม* — ถ้าไม่ นั่นคือ **type ใหม่ที่แคบกว่า**
  ไม่ใช่ cast ใหม่:

```ts
export type BoardType = 'vote' | 'talk' | 'suggestion'
// board ที่สายอนุมัติของสภาเลือกได้ — ไม่รวม 'suggestion' โดยเจตนา (ตรงกับ PUBLIC_BOARD_TYPES)
export type PublicBoardType = 'vote' | 'talk'

interface ApproveToPublicPayload { board_type: PublicBoardType }
```

- ห้ามแก้ด้วย `as 'vote' | 'talk'`, `@ts-expect-error`, หรือขยาย payload ให้รับค่าที่ endpoint
  ไม่รองรับ — compiler จะเงียบ แต่สัญญายังผิด
- สัญญาณว่าเจอของจริง: type error โผล่ที่ไฟล์ที่ไม่ได้แตะ + มี endpoint/ค่าคงที่ฝั่ง backend
  ที่จำกัดชุดค่าเดียวกัน

## `ref(obj)` คืน Proxy — เทียบตัวตนด้วย `===` ไม่มีวันจริง

- `ref(obj)` แปลงค่าเป็น reactive proxy ⇒ `result.value` ไม่ใช่ object ตัวเดียวกับที่ใส่เข้าไป:

```ts
const r = ref(null); const o = { a: 1 }; r.value = o
r.value === o        // false
toRaw(r.value) === o // true
```

- อาการจริง: timer ที่เช็ค `if (result.value === next) result.value = null` **ไม่เคยล้างจอ** เพราะ
  เงื่อนไขเป็น false ตลอด ⇒ ข้อมูลค้างและดูเหมือนข้อมูลถูก ซึ่งแย่กว่าจอว่าง
- ใช้ **sequence counter** ตัดสินรอบ — อ่านออกกว่าและไม่ผูกกับ internals ของ Vue:

```ts
let resultSeq = 0
function showResult(next: CheckInResult) {
  clearTimeout(resultTimer)
  const seq = ++resultSeq
  result.value = next
  if (next.kind !== 'ok') return
  resultTimer = window.setTimeout(() => {
    if (resultSeq === seq) result.value = null
  }, SUCCESS_HOLD_MS)
}
```

- ทางเลือก `toRaw(result.value) === next` ถูกต้อง แต่ต้องจำใส่ทุกจุด — ใช้เมื่อจำเป็นจริง ๆ
- ตรวจทั้งโปรเจกต์ด้วย `grep -rn '\.value ===' src/` แล้วถามทีละจุดว่าฝั่งขวาเป็น object ที่เพิ่ง
  ใส่ลง ref หรือไม่ — การเทียบกับ primitive (`'live'`, `null`, ตัวเลข) ปลอดภัย
- เทสต์ที่ครอบพฤติกรรมนี้ต้อง render หรือแยกตรรกะออกมา — การ assert ทางอ้อมที่ไม่ได้แตะพฤติกรรม
  จริงจะผ่านทั้งที่บั๊กยังอยู่

## Stale-while-revalidate ที่ชั้น axios (`services/queryCache.ts`)

- เป้าหมาย: กลับมาหน้าเดิมเห็นค่าเก่าทันที + ยิงเงียบ + ตัวเลขอัปเดตเอง ไม่ใช่ skeleton กระพริบทั้งหน้า
- **คืน proxy ตัวเดียวกับที่เก็บ** ตอน cache miss — ถ้าคืน `response.data` ดิบ คน reconcile จะไม่มี
  reference ของ proxy ⇒ จอไม่ขยับ
- เก็บ **envelope** ไว้แล้วอ่านผ่าน `computed` — `reactive()` เป็น deep proxy แต่ไม่ตาม primitive
  ที่ถูกคัดลอก (`total.value = res.total`)
- `watch([stats, ...])` ไม่ยิงตอน reconcile เพราะ identity ของ proxy ไม่เปลี่ยน ⇒ watch ค่า/computed
  ที่เปลี่ยนจริง (เช่น array ที่ computed สร้างใหม่)
- request interceptor: GET + ไม่มี `noCache` + `responseType: 'json'` ⇒ แทน `config.adapter` ด้วย
  closure ที่คืน `AxiosResponse` ครบ (`AxiosHeaders`, `status`, `config`, …) เพราะ
  `transformResponse` รันหลัง adapter และแตะเฉพาะ string
- response interceptor: hit → `api.request({ noCache: true })` แล้ว `reconcile(entry.data, fresh)`;
  miss → เขียน cache แล้วคืน proxy ของ entry
- กันแย่งกันเขียน: `entry.revalidating` (dedupe), `isCurrentEntry()` (mutation ลบ entry ระหว่างรอ ⇒
  ห้าม resurrect); 403/404 ระหว่าง revalidate ⇒ ลบ entry
- mutation สำเร็จ (POST/PUT/PATCH/DELETE) ⇒ ล้าง cache ตาม **resource segment แรก** ของ path
  (`/api/issues/3/resolve` → `issues`) — เทียบ segment เต็ม ไม่ใช่ `startsWith`
- cache key = token + url + stable-stringified params ⇒ ล้างทั้งชุดตอน login/logout/401
- endpoint ที่ poll หรือฟอร์มที่คัดลอกค่าลง local state ต้อง `noCache` เสมอ: unread-count,
  import-jobs, quiet-hours, prefill ของ `EditIssue`/`EventForm`/`ProfileEdit`
- `responseType: 'blob'` ห้าม cache — อย่าห่อด้วย reactive proxy

## signed URL ใน state ต้องมีทางถอย

- `UserOut.avatar` เป็น signed URL อายุสั้น (เช่น 15 นาที) ที่ auth store persist ลง
  `localStorage` ⇒ URL หมดอายุระหว่างเปิดแอปค้างได้ และ `<img>` จะพังเป็นรูปแตก
- ทุกจุดที่แสดง avatar จาก signed URL ต้องมี `@error` → ถอยไปใช้ `avatarCharOf(...)` และ reset
  flag เมื่อ URL เปลี่ยน (`watch`)
- หลังอัป/ลบรูป ให้เรียก `authStore.loadMe()` (ใช้ `noCache: true` อยู่แล้ว) — อย่าหวังพึ่ง cache
  invalidation ข้าม resource
- ข้อเท็จจริงเรื่องลายเซ็น: signature ผูกกับ `viewer` แต่ URL ที่เซ็นแล้วเป็น bearer — ใครถือก็เปิดได้
  จนหมดอายุ ⇒ เทสต์ที่ถูกคือ "แก้ `viewer` แล้วต้อง 403" ไม่ใช่ "คนอื่นเปิด URL ต้อง 403"
- `invalidateForMutation()` จัดกลุ่มด้วย segment แรก ⇒ `/api/media/user/{id}` ไม่ล้าง cache ของ
  `/api/students/me/profile` หรือ `/api/auth/me` — ต้อง `loadMe()` เองหลัง mutation ข้าม resource
