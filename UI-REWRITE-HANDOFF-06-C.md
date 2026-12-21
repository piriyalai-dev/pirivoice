# Phase 06 · Batch 06-C — ส่งต่องานรอบตรวจสุดท้าย

2026-12-21 · `feat/ui-rewrite-v2` · ฐานตาม STATE `6153378` · งานอยู่ใน working tree ยังไม่ commit สถานะใน STATE ยังเป็น 06-B จนกว่าจะปิดด่าน 06-C ครบ

## ขอบเขตที่ต้องรักษา

อ่าน `UI-REWRITE-STATE.md` ช่วงต้นและท้าย แล้วรัน `git status -sb -uall` ก่อนแก้ เก็บงานค้าง 04-B, 05-A/B, 06-A/B และ 06-C ทั้ง tracked และ untracked รวมถึง `.agents/skills/**`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs` ห้าม reset, clean, stage, commit หรือแก้ backend ใช้ข้อมูลสังเคราะห์สำหรับงานเขียนทั้งหมด หยุดที่ 06-C

อ่าน `.agents/skills/{frontend,testing}/SKILL.md` และ references ที่เกี่ยวข้อง รวมทั้ง `CLAUDE.md`, `docs/4-developer-playbook/ui-rewrite/` โดยเฉพาะ roadmap, route inventory แถว 39–49, API compatibility และ permission matrix อ่าน `~/reports/PIRIvoice-Rewrite-Kit/{START-HERE.md,PIRIvoice-UX-Contract.md,PIRIvoice-Lite.html}` ดู yearPage, yearStep(2), auditPage และ targets 41–43

## สิ่งที่มีในต้นไม้แล้ว

- `frontend/src/router/index.ts` กับ `frontend/src/v2/composables/useUiVersion.ts` เปิด 11 route ผ่าน `src/v2/views/admin/PvSchoolPage.vue` เลือก lazy view และตรวจสิทธิ์ใน `schoolOperations.ts` มีงานเดิมปนในไฟล์สวิตช์และ router
- ใน `frontend/src/v2/views/admin/` มีร่าง PvImportView, PvMovesView, PvAcademicYearsView, PvAcademicYearFormView (สร้างและแก้ไข), PvAcademicTermsView, PvPromoteView, PvReconcileView, PvHandoffView, PvAuditView, PvSystemView มีทางเข้าย้ายห้องเพิ่มใน PvPeopleView ของ 06-B และเพิ่ม date ใน PvField
- เพิ่ม noCache ใน services year, settings, rollover, issue และปรับ settings.spec.ts ตรวจซ้ำกับ callers เดิม ส่วน student และ specialAccount มี diff จาก 06-B
- ภาพใช้ `frontend/src/main.ts`, `src/v2/fixtures/{referenceAdapter,academicReference}.ts`, `reports/ui_rewrite_visual/{targets.json,check-batch-06-c.mjs}` สคริปต์มี comparator, ตรวจ hash ภาพอ้างอิง และตัวเลือก --scan

## ผลที่ตรวจแล้ว

- เพิ่ม `frontend/src/__tests__/v2Batch06C.spec.ts` 18 ข้อ ผ่านรอบเจาะจงและในชุดเต็มรอบแรก ตรวจการปฏิเสธสิทธิ์ทุก route, ขอบเขตครู/สภา/admin, membership IDs, เลือกแถว import, run_id กับ 409, ส่งต่อและโหลดใหม่, cursor และ PATCH ปี
- Mutation check ที่สำเนา `/tmp/pv06c.SutbDUmn` ลดเงื่อนไข school เป็น manage อย่างเดียว ล้มตรง assertion สมาชิกสภา 1 ข้อ อีก 17 ผ่าน ต้นฉบับคงเงื่อนไข school ไว้ ห้ามนำโค้ดจากสำเนามาทับ repo
- type-check และ lint ผ่าน ชุดเต็มรอบแรก 1,024 ผ่าน 2 ล้มจาก expectation ว่า academic-years และ orphaned-assignments ยังเป็น legacy แก้ `v2Phase01.spec.ts` และ `v2Batch03B.spec.ts` ให้คาด v2 และรักษา negative case ด้วย unknown-route แล้ว `vitest list` นับ 1,026 ข้อ
- สคริปต์เทียบภาพผ่าน exit 0 ตรวจ 3 เป้าหมายที่ความกว้าง 360/390/768/1366 px ไม่พบ overflow หรือ request legacy visual modules เปิดผลกระทบยอดและรายละเอียด audit ได้ เปิดตรวจ SBS/diff ทั้ง 6 คู่แล้ว ไม่มี mask ภาพอ้างอิง 141 PNG SHA-256 รวม `113ffb325a41c5a51756d43623e7cd12cfdce5846ba0a4d5159393569fa8d498`

## งานที่เหลือ

1. สี่ด่านเริ่มรันซ้ำหลังแก้สองเทสต์แล้ว (session 27324 ของรอบนี้) ถ้าเข้าถึงผลไม่ได้ให้รันใหม่ ตรวจ exit code และ summary ครบทั้ง 63 ไฟล์ก่อนปิดงาน
2. หลัง build สำเร็จรันสคริปต์พร้อม --scan เพื่อตรวจ dist และจดจำนวนไฟล์กับ marker จริง ตรวจ deep link production ด้วย mock API หากทำได้ มีสคริปต์ชั่วคราว `/tmp/pv06c.SutbDUmn/probe.mjs` ใช้ preview 127.0.0.1:5197 ต้องตรวจว่าไฟล์ยังอยู่ก่อนใช้
3. ตรวจความเสี่ยงที่ยังทดสอบไม่ครบ เช่น เปลี่ยนปีและ mapping ระหว่าง preview/apply, การตอบกลับผิดลำดับ, ระบบ monitor หลายแท็บและสถานะขณะ pause, การสร้าง/แก้ภาคเรียนและฟอร์มกู้ draft การทดสอบใช้ข้อมูลสังเคราะห์ ยังไม่มีผล staging
4. ตรวจ git status และ diff หลัง lint --fix แล้วบันทึกผลปิด Batch ที่หัวและท้าย STATE หยุดก่อน Phase 07

จาก frontend/ รัน

```sh
npm run type-check && npm run lint && CI=1 npm run test:unit && npm run build
```

ตรวจ diff หลัง lint เพราะใช้ --fix ตรวจว่ามี Vite fixture เดิมที่ 5196 หรือยัง ถ้าต้องเปิดใหม่ให้รันจาก frontend/

```sh
VITE_UI_FIXTURE=1 npm run dev -- --host 127.0.0.1 --port 5196 --strictPort
```

จากราก repo หลัง production build ที่ปิด fixture

```sh
node reports/ui_rewrite_visual/check-batch-06-c.mjs http://127.0.0.1:5196 --scan
```

## ผลภาพล่าสุด

ผลใน `reports/screenshot_capture/out/ui-rewrite/batch-06-c/` ดู `comparison-report.json`, `geometry.json`, `diff/` และ `actual/` ทุก selector ผ่านเกณฑ์ 2 CSS px ตัวเลขเป็นพิกเซลต่างของ viewport และ rect (x,y,w,h) ตามลำดับ selector

| Target | 390×844 | 1366×768 |
|---|---|---|
| 41 ปี · paper, line | 10,387 · (12,179.55,366,215.33), (29,467.64,332,63) | 12,387 · (350,146.19,924,223.33), (372,450.28,880,63) |
| 42 กระทบยอด · dialog, #from-year, foot | 10,302 · (0,396.94,390,447.06), (18,504.63,354,50), (0,759,390,64) | 12,357 · (418,160.47,530,447.06), (440,268.16,486,50), (418,522.53,530,64) |
| 43 audit · paper, line | 7,297 · (12,179.55,366,167.78), (29,195.55,332,68.39) | 11,701 · (350,146.19,924,175.78), (372,166.19,880,68.39) |

41 แสดงจำนวนสมาชิก วันที่ และลำดับขั้นแทนเครื่องหมายตรวจสำเร็จจำลอง 42 จับคู่ #resolve0 กับ #from-year ใช้ปีต้นทาง ปลายทาง และตัวกรอง missing/added ตาม API อ่านอย่างเดียว 43 แสดง action, วันเวลา, status และปุ่มกรอง ต่างจากข้อความตัวอย่าง ทั้งสามหน้าตัดปุ่มเปลี่ยนบทบาทจำลองและ footer เดโม

## พรอมป์เปิดเซสชันถัดไป

> ต่อ Phase 06 Batch 06-C บน feat/ui-rewrite-v2 เริ่มอ่าน UI-REWRITE-STATE.md และตรวจ git status -sb -uall แล้วอ่าน UI-REWRITE-HANDOFF-06-C.md ทั้งไฟล์ ใช้สกิล frontend และ testing อ่านเอกสารและต้นแบบตาม handoff ตรวจร่างกับ API และสิทธิ์จริงใหม่ทุกหน้า แล้วลงมือแก้และทดสอบให้ครบตามรายการที่เหลือ รักษางานค้างทุก batch และไฟล์เครื่องมือทั้งหมด ห้ามแก้ backend หรือ commit ใช้ข้อมูลสังเคราะห์ ทำ mutation check สี่ด่าน frontend และ fixture scan เปิดตรวจ SBS/diff 41–43 สองขนาด บันทึก geometry และความต่างใน UI-REWRITE-STATE.md เมื่อจบ หยุดที่ 06-C
