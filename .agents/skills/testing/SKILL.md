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

## กฎเหล็ก

อ่าน [แนวทาง testing ที่ใช้ร่วมกัน](references/shared.md) สำหรับ red-first, mutation,
การตรวจผลชุดเทสต์, HTTP/DB assertions, Vitest และ Playwright

- `admin_user` ผ่าน `register_user` จึงสร้างทั้ง user และ student ให้ scope ค่า assert ด้วย username หรือ ID
- SSE ที่ stream ไม่จบให้ทดสอบ ASGI app ด้วย scope/send/receive และจำลอง
  `{"type": "http.disconnect"}` ตาม [pytest backend](references/pytest-backend.md)
- ฟังก์ชันที่ถูก `monkeypatch` ต้องมีเทสต์ของ implementation จริงอย่างน้อยหนึ่งตัว
- ถ้า `get_current_user` อาจตอบ 401 ก่อนถึง guard ที่ทดสอบ ให้เพิ่มเคส `X-API-Key`
  ที่ `user_id` เป็น `None` เพื่อไปถึง guard
- สวิตช์ปิดฉุกเฉินใช้ autouse fixture เปิดฟีเจอร์และ reset module cache ก่อนและหลังเทสต์
  เพิ่มเคสที่จงใจปิดสวิตช์
- ถ้า staging probe รายงานจำนวนเท่ากันเป๊ะหลายหน้า ได้ 0 หรือผลขัดกันในรันเดียว
  ให้ตรวจ query และข้อมูลที่ probe เห็นก่อนสรุปตามผลที่รายงาน

## เช็กลิสต์ก่อนปิดงาน

- [ ] เทสต์ regression ล้มด้วยเหตุผลที่ตั้งใจบนโค้ดเดิม และผ่านหลังแก้พร้อมคืน mutation ครบ
- [ ] assert ฝั่ง DB ตรวจค่าจริง (`deleted_at IS NOT NULL`, total, field-by-field) ไม่ใช่แค่ status
- [ ] เคส 401/403 พิสูจน์เส้นทางที่ไปถึง guard ของเรา ไม่ใช่แค่ "ไม่มี header"
- [ ] สาขา error และสาขาที่ข้อมูลทดสอบเข้าไม่ถึง ถูกเปิดและตรวจแล้ว (หรือบันทึกว่าไม่ได้ตรวจ)
- [ ] vitest: `useRealTimers` ครบ, mock reset ระดับไฟล์, ไม่มี probe `expect` ตกค้าง
- [ ] module state: แยกว่าเป็น latch หรือ listener แล้วจัดการตรงตามนั้น
- [ ] e2e/probe: selector ไม่ได้ใช้ URL prefix ปนชนิด element, กรอง visible เมื่อนับ/อ่าน
- [ ] เทียบผลรันกับ `--collect-only` ของทรีนี้ และอธิบาย skip/xfail ที่ทำให้จำนวนต่างกัน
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
