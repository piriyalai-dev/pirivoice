---
name: frontend
description: PIRIvoice frontend engineering rules. Use when editing frontend/ (Vue 3 + TypeScript + Vite), changing UI components, styles/Tailwind, forms and navigation guards, PWA/service-worker behavior, or client-side security. Covers reactivity traps, dirty-state protection, CSS stacking/sticky, install prompts, XSS, and async/empty-state UX.
---

# Frontend — Vue 3 + TypeScript + Vite

กฎเฉพาะชั้น `frontend/` ของ PIRIvoice ใช้ unit test กับตรรกะข้อมูล เช่น `buildPatch`
และใช้ component test เมื่อผลที่ต้องตรวจอยู่ในเทมเพลตหรือเกิดจากการโต้ตอบกับผู้ใช้
ดูตัวอย่าง `src/__tests__/appEmptyRow.spec.ts`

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

อ่าน [แนวทาง frontend ที่ใช้ร่วมกัน](references/shared.md) เมื่องานแตะ reactivity,
fetch race, สถานะการโหลด, dirty form, CSS, การแสดงข้อมูลผู้ใช้, ดาวน์โหลด หรือ PWA

- ฟอร์มที่ผู้ใช้ต้องพิมพ์ใช้หน้าเต็มและกันข้อมูลหายครบทั้ง `onBeforeRouteLeave`,
  `beforeunload` และ draft ใน `sessionStorage` ตั้ง `savedOk = true` ก่อน `router.push`
  แม้ patch ว่าง ใช้ `buildPatch` ที่ normalize baseline เป็นตัวตัดสิน `isDirty`
- Modal ใช้ `<Teleport to="body">` ถ้าใช้ margin ลบดึง content ให้กำหนด `relative z-10` กับ content ด้วย
- ตรวจค่าจาก URL, `localStorage` และ API ก่อนใช้ ใช้ allowlist สำหรับ redirect และปฏิเสธค่าที่ไม่ผ่าน
- แยก PWA `installed` จาก `dismissed` และใช้ `(pointer: coarse)` เฉพาะตอนตัดสินใจแสดงคำชวน
  รายละเอียดของ precache อยู่ใน [pwa-and-install.md](references/pwa-and-install.md)

## เช็กลิสต์ก่อนปิดงาน

- [ ] ตรวจตรรกะข้อมูลด้วย unit test และตรวจผลการ render หรือ interaction ด้วย component test ตามกรณี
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
