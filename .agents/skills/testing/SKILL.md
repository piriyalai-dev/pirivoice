---
name: testing
description: PIRIvoice testing and verification rules. Use when writing or fixing pytest integration tests, vitest unit tests, Playwright e2e tests, or validating a change before commit. Covers randomized fixtures, deep DB verification, fail-first and mutation checks, gate exit codes, cross-endpoint parity, jsdom/Playwright traps, and probe honesty.
---

# Skill: testing — เทสต์และด่านตรวจของ PIRIvoice

## เมื่อไหร่ควรใช้

- เขียนหรือแก้ pytest integration test ใน `backend/tests/` (โดยเฉพาะ fixture, DB assertion, SSE, migration)
- เขียนหรือแก้ vitest unit test ใน `frontend/src/**/*.spec.ts` (โดยเฉพาะ fake timers, module state, router, jsdom)
- เขียนหรือแก้ Playwright e2e ใน `frontend/e2e/` หรือสคริปต์ probe ตรวจ staging
- ตัดสินใจว่าจะรันเทสต์ชุดไหนก่อน commit และจะเชื่อตัวเลขผลรันอย่างไร
- เทสต์เขียวแต่สงสัยว่าไม่ได้ตรวจอะไร / probe รายงานบั๊กที่ขัดกับสิ่งที่เห็น / staging แสดงผลแปลก
- ไม่ใช้กับ: กฎ repo-wide ทั่วไป (prettier, ประตูด่าน 4 ตัว, การไม่ทำให้ type อ่อนลง, plan-vs-code)
  ซึ่งอยู่ใน `CLAUDE.md` — skill นี้เก็บเฉพาะกับดักเชิงเทคนิคของเทสต์

## หลักคิด

เทสต์มีไว้ *จับการถอยหลัง* ไม่ใช่มีไว้ *ผ่าน* — ทุกข้อตรวจต้องตอบได้ว่า
"ถ้าโค้ดส่วนที่มันอ้างหายไป มันจะแดงไหม และแดงด้วยเหตุผลที่ตั้งใจไหม"
ถ้าตอบไม่ได้ ข้อตรวจนั้นให้ความมั่นใจปลอมซึ่งแย่กว่าไม่มีเทสต์

ข้อตรวจที่ "ผ่านเพราะไม่ได้ตรวจอะไร" อันตรายกว่าเทสต์แดง เพราะคนอ่านจะไม่ตรวจซ้ำ
และเมื่อผลขัดกันเองในรันเดียว (นับได้ 1 แต่กรองแล้วได้ 0, ผ่านทั้งที่ควรแดง) ให้สงสัย
เครื่องมือวัดของตัวเองก่อนสรุปว่าผลิตภัณฑ์พัง — false negative มีต้นทุนเท่ากับบั๊กจริง
เพราะมันส่งเราไปแก้ผิดไฟล์

## กฎเหล็ก

1. **แดงก่อน เขียวหลังทุกครั้ง** — เขียนเทสต์ใหม่แล้วผ่านตั้งแต่รันแรก ให้ทำ mutation
   (ถอดโค้ดที่แก้ / `git stash` ไฟล์นั้น) แล้วยืนยันว่า FAIL ก่อนเชื่อว่ามีฟัน
2. **ตรวจ DB ให้อิสระจาก service** — ห้าม copy query ของ service มาตรวจซ้ำ และต้องสร้าง
   scenario ที่ทำให้กฎ "มองเห็นได้" (เช่น countdown 2 แถว เก่าเกิน + ใหม่ยังไม่เกิน)
3. **Fixture สร้าง record จริง** — `admin_user` ผ่าน `register_user` สร้างทั้ง user และ student
   ⇒ assert แบบ scope ด้วย username/ID ไม่ใช่ `count(*)` ทั้งตาราง
4. **`TestClient` ใช้กับ stream ไม่จบไม่ได้** — SSE จะ *ค้าง* ไม่ใช่ช้า ให้ขับ ASGI app
   ตรง ๆ ด้วย scope/send/receive และจำลอง disconnect ด้วย `{"type": "http.disconnect"}`
5. **ทุกฟังก์ชันที่ถูก `monkeypatch` ต้องมีเทสต์ที่รันของจริงอย่างน้อย 1 ตัว** —
   ไม่งั้น signing/encryption/HTTP จริงกลายเป็นจุดบอดถาวรโดยไม่มีสัญญาณ
6. **401 ต้องพิสูจน์ว่ามาจาก guard ของเรา** — `get_current_user` โยน 401 เองก่อนถึงโค้ดเรา
   ⇒ ต้องมีเทสต์ที่ยิงด้วย `X-API-Key` (เส้นทางที่ `user_id` เป็น `None`) แยกต่างหาก
7. **สวิตช์ปิดฉุกเฉินต้องมี fixture เปิด** — autouse fixture ตั้งค่าให้ฟีเจอร์เปิด + reset cache
   ระดับโมดูลทั้งก่อนและหลัง และมีเทสต์ที่จงใจปิดสวิตช์แยกอีกตัว
8. **Mutation ต้อง faithful และต้องพิสูจน์ว่า mutant ทำงานจริง** — อ่านข้อความ assert
   ไม่ใช่แค่นับจำนวนที่ล้ม; mutant ที่ "ผ่าน" ให้สงสัย mutant ก่อนเสมอ
9. **vitest: `vi.restoreAllMocks()` ไม่คืนเวลาเทียม** — `afterEach` ต้องมี
   `vi.useRealTimers()` แยก และห่อเทสต์ที่ใช้ fake time ด้วย helper `try/finally`
10. **Module state มีสองแบบที่ต้องการตรงข้ามกัน** — latch (เช่น `isRedirectingToLogin`)
    ต้อง `vi.resetModules()` + `await import()` ต่อเทสต์; listener ที่แปะ `document`/`window`
    ต้อง import ครั้งเดียวตลอดไฟล์ (ถ้าจำเป็นต้องรีเซ็ต ต้องมี `dispose()`)
11. **Playwright: query locator match โหนดที่ซ่อนอยู่** — `isVisible() === false` ไม่ได้แปลว่า
    locator ไม่ match และ `innerText()` บน `display:none` ยังคืนข้อความ ⇒ กรอง `:visible`
    หรือใช้ `getByRole`/`data-testid` ที่ไม่ปนกับ route prefix
12. **ตัวเลขต้องบอกว่ามันเทียบกับอะไร** — เป้าจาก `--collect-only` ของทรีปัจจุบัน (พร้อม commit),
    `collected == passed`; และตัวเลขที่เท่ากันเป๊ะหลายหน้า / 0 การ์ด / probe "ไม่พบ"
    ให้ตรวจเครื่องมือวัดก่อนสรุปว่าผลิตภัณฑ์พัง

## เช็กลิสต์ก่อนปิดงาน

- [ ] เทสต์ใหม่ทุกตัวเคยเห็นสถานะแดง (mutation หรือ `git stash`) และย้อน mutation แล้วจริง
- [ ] assert ฝั่ง DB ตรวจค่าจริง (`deleted_at IS NOT NULL`, total, field-by-field) ไม่ใช่แค่ status
- [ ] เคส 401/403 พิสูจน์เส้นทางที่ไปถึง guard ของเรา ไม่ใช่แค่ "ไม่มี header"
- [ ] สาขา error และสาขาที่ข้อมูลทดสอบเข้าไม่ถึง ถูกเปิดและตรวจแล้ว (หรือบันทึกว่าไม่ได้ตรวจ)
- [ ] vitest: `useRealTimers` ครบ, mock reset ระดับไฟล์, ไม่มี probe `expect` ตกค้าง
- [ ] module state: แยกว่าเป็น latch หรือ listener แล้วจัดการตรงตามนั้น
- [ ] e2e/probe: selector ไม่ได้ใช้ URL prefix ปนชนิด element, กรอง visible เมื่อนับ/อ่าน
- [ ] ตัวเลขผลรันมาจาก `--collect-only` ของทรีนี้ และ `collected == passed`
- [ ] ถ้าแก้ข้อมูลบน staging ชั่วคราว: บันทึกค่าเดิม + กู้คืนในสคริปต์เดียวกัน + วัดซ้ำยืนยัน
- [ ] ข้อสรุปเชิงลบ (ไม่มีบั๊ก/ไม่มี element) ยืนยันด้วยสองมุมมองก่อนรายงาน
- [ ] ถ้าผลขัดกันเองในรันเดียว อธิบายได้ว่าตัวที่หายไปคืออะไร ก่อนสรุปว่าเป็นบั๊ก
- [ ] ถ้าเทสต์ตัวใดไม่ได้ทดสอบอะไรโดยเจตนา เขียนกำกับไว้ ไม่ปล่อยให้คนอ่านเข้าใจผิด

## References

- [references/pytest-backend.md](references/pytest-backend.md) — pytest integration: fixtures/DB isolation,
  deep DB verification, migration tests, SSE, monkeypatch blind spots, mutation discipline
- [references/vitest-frontend.md](references/vitest-frontend.md) — vitest/jsdom: pure functions,
  fake timers, module state, router/location, probe technique, mock hygiene
- [references/playwright-e2e.md](references/playwright-e2e.md) — Playwright: hidden DOM traps,
  visible counting, sticky/fullPage measurement, selector rot, staging data coverage
- [references/verification-gates.md](references/verification-gates.md) — gate design: fail-first,
  gate honesty, 401 provenance, cross-endpoint parity, delta scope, contract tests, liveness checks
