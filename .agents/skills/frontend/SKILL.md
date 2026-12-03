---
name: frontend
description: PIRIvoice frontend engineering rules. Use when editing frontend/ (Vue 3 + TypeScript + Vite), changing UI components, styles/Tailwind, forms and navigation guards, PWA/service-worker behavior, or client-side security. Covers reactivity traps, dirty-state protection, CSS stacking/sticky, install prompts, XSS, and async/empty-state UX.
---

# Frontend — Vue 3 + TypeScript + Vite

กฎเฉพาะชั้น `frontend/` ของ PIRIvoice สิ่งที่ต้องจำก่อนอ่านต่อ: **repo นี้ไม่มีเทสต์ที่ mount
component** ⇒ ตรรกะที่อยู่ในเทมเพลต (`v-if`, เงื่อนไข empty state, การประกอบ patch) คือตรรกะที่
**ทดสอบไม่ได้** ต้องแยกออกเป็นฟังก์ชันบริสุทธิ์ใน `src/*.ts` แล้วเทสต์ที่นั่น

## เมื่อไหร่ควรใช้

- แก้ไฟล์ใน `frontend/src/**` — view, component, composable, store, router
- แตะ `services/api.ts`, `services/queryCache.ts` หรือ service ที่เรียก API
- ทำฟอร์ม, modal, dirty guard, route guard, การนำทางหลังบันทึก
- ปรับ Tailwind/CSS, z-index, sticky, layout มือถือ
- แตะ `pwa.ts`, `sw.js`, `manifest`, ไอคอนติดตั้ง
- แสดงค่าที่มาจาก URL / `localStorage` / ชื่อไฟล์ของผู้ใช้ (XSS)
- สร้างหน้าที่มี loading / error / empty state หรือ polling
- แปลงวันเวลาไป-กลับระหว่าง API กับ input

## กฎเหล็ก

1. **ตรรกะที่ตัดสินใจเรื่อง UI ต้องเป็นฟังก์ชันบริสุทธิ์ใน `.ts`** — `buildPatch`, `isDirty`,
   `inputToDate`, `pendingOnMeBlockState`, `avatarCharOf` ฯลฯ อยู่ใน `src/` ไม่ใช่ใน `v-if`
   ของเทมเพลต เพราะนั่นคือที่เดียวที่เทสต์เอื้อมถึง
2. **`ref(obj)` เก็บ Proxy** ⇒ ห้ามเทียบตัวตนด้วย `===` กับ object ที่เพิ่งใส่ลง ref ให้ใช้
   **sequence counter** ตัดสินรอบของ callback/`setTimeout` แทน
3. **`localStorage` ไม่ reactive** — ต้องมี `ref` คู่ขนานและฟังก์ชันเขียนตัวเดียวที่ sync ทั้งคู่
4. **ฟอร์มที่ผู้ใช้ต้องพิมพ์ ต้องเป็นหน้าเต็มหน้า** ไม่ใช่ modal ที่กดฉากหลังปิดได้ และการกัน
   ข้อมูลหายต้องครบ **3 ชั้น** (`onBeforeRouteLeave` + `beforeunload` + `sessionStorage`)
5. **ตั้ง `savedOk = true` ก่อน `router.push` ทุกเส้นทางที่จบงานสำเร็จ** รวมเส้นทางที่ patch ว่าง
   (ไม่ยิง API) ไม่งั้นผู้ใช้เห็น "ยังไม่บันทึก" หลังบันทึกสำเร็จ
6. **`PATCH` ส่งเฉพาะฟิลด์ที่เปลี่ยน และเทียบจาก baseline ที่ normalize ด้วยฟังก์ชันเดียวกับฟอร์ม**
   — `isDirty` มีนิยามเดียว = `Object.keys(buildPatch(...)).length > 0` ห้ามใช้
   `JSON.stringify(form) !== JSON.stringify(original)`
7. **`z-index` แพ้ stacking context** — modal ต้องอยู่ใน `<Teleport to="body">` และ content ที่ถูก
   ดึงด้วย margin ลบต้องมี `relative z-10` ของตัวเอง
8. **`sticky` ตายถ้ามี `overflow != visible` ที่บรรพบุรุษชั้นไหนก็ได้** — ไล่ขึ้นถึง `<main>`;
   ตัด overflow แนวนอนใช้ `overflow-x: clip` ไม่ใช่ `hidden`
9. **อย่าโฆษณาสิ่งที่ทำไม่ได้** — ติดตั้ง PWA อัตโนมัติไม่มี, ไอคอนลงหน้าจอเองไม่มี,
   `prompt()` ต้องอยู่ใน user gesture และ iOS ไม่มี API ติดตั้ง ⇒ บอกข้อจำกัดตรง ๆ
10. **ค่าใด ๆ จาก URL / `localStorage` / response ถือเป็น input ที่ไม่เชื่อถือ** — กรองด้วย
    allowlist และ **ปฏิเสธ ไม่ใช่ซ่อม**; `in` เดิน prototype chain, `?? []` กลืน error,
    `filter(Boolean)` กลืนสตริงว่าง
11. **user data ห้าม interpolate ลง `html:` ของ Swal หรือ `href`/`src` ดิบ** — `{{ }}` escape ให้
    แต่ `html:` และ URL attribute ไม่
12. **แยก "ว่าง" / "กำลังโหลด" / "อ่านไม่ได้" เป็นสามสถานะเสมอ** — empty state โผล่เฉพาะเมื่อ
    fetch สำเร็จจริง และ `200`/`r.ok` ไม่ได้แปลว่าเนื้อหาถูกชนิด (SPA fallback ตอบ HTML)

## เช็กลิสต์ก่อนปิดงาน

- [ ] ตรรกะใหม่ที่ตัดสินใจเรื่อง UI อยู่ในฟังก์ชันบริสุทธิ์และมี unit test (ไม่ใช่ `v-if` ล้วน)
- [ ] ไม่มี `===` เทียบ object ที่มาจาก `ref` / ไม่มี `in` กับค่าจาก URL
- [ ] ฟอร์ม: `baseline` จับตอนเปิด, `buildPatch` เทียบผ่าน normalization เดียวกัน, patch ว่างไม่ยิง API
- [ ] dirty guard ครบ 3 ชั้น และ `savedOk` ถูกตั้งก่อน `push` ทุกเส้นทาง
- [ ] modal อยู่ใน `<Teleport to="body">`; ไม่มี `overflow-hidden` คั่น `sticky`
- [ ] ตรวจที่ความกว้าง ~360dp ไม่ใช่แค่ desktop (แถว `flex-1` + `shrink-0`, ตาราง, ปุ่ม 3 ปุ่ม)
- [ ] วันที่: ใช้ `Intl.DateTimeFormat().formatToParts()` กับ `Asia/Bangkok`, `hourCycle: 'h23'`;
      ห้าม `toISOString()` ในเส้นทาง input
- [ ] empty state ไม่ได้มาจาก `?? []` และมีสาขา error แยกจากสาขาว่าง
- [ ] ค่าที่แสดงผ่าน `html:`/URL attribute ถูก escape/validate; ลิงก์มี `rel="noopener noreferrer"`
- [ ] ถ้าแตะ `sw.js`: precache parse `index.html`, ตรวจ `Content-Type`, ขึ้น `SHELL_CACHE`
- [ ] ถ้าแตะ PWA: listener ผูกตอน import, คีย์ `installed` แยกจาก `dismissed`, gate การชวนด้วย
      `(pointer: coarse)` แต่ไม่ gate `installNow()`
- [ ] ผ่านด่านของ repo ตาม `CLAUDE.md` (type-check / lint / test:unit / build) และทดสอบบน staging

## หลักการเดียวที่ครอบทุกข้อ

ค่าที่ผู้ใช้เห็นต้อง "เป็นความจริง" มากกว่า "ดูเหมือนทำงาน" — จอที่บอกว่าไม่มีข้อมูลทั้งที่อ่านไม่ได้
แย่กว่าจอ error เพราะผู้ใช้เชื่อและตัดสินใจต่อทันที บั๊กใน References ทั้งหมดมาจากจุดนี้

## References

| ไฟล์ | เนื้อหา |
|---|---|
| [references/vue-state.md](references/vue-state.md) | reactivity ของ `ref`, Proxy identity, `localStorage`, type contracts, `queryCache` stale-while-revalidate, signed URL |
| [references/forms-and-navigation.md](references/forms-and-navigation.md) | ฟอร์มหน้าเต็ม, dirty guard 3 ชั้น, `savedOk`, PATCH baseline/`isDirty`, datetime input, routing diagnosis, empty state |
| [references/css-and-layout.md](references/css-and-layout.md) | stacking context, `Teleport`, sticky/overflow, flex breakpoint, SVG, สี focus vs error, token `ok-*` |
| [references/pwa-and-install.md](references/pwa-and-install.md) | service worker precache, `beforeinstallprompt`, self-healing flag, ข้อจำกัดการติดตั้ง, ไอคอน, UTF-8 |
| [references/security-and-data.md](references/security-and-data.md) | Swal `html:`, URL scheme allowlist, `?redirect=` ที่ต้องปฏิเสธ, prototype chain |
| [references/ux-and-async.md](references/ux-and-async.md) | polling/error state, mobile UX, avatar ไทย, QR (`qrcode-generator`/`jsQR`), โดเมน API, CORS/พอร์ต dev |
