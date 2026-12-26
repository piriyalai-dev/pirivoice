# Migrations และ schema — PIRIvoice

ทุกตารางสร้างจาก `backend/core/init_db.py` และทุกการเปลี่ยน schema ต้องมีไฟล์ใน
`backend/migrations/` ที่รันซ้ำได้ เป้าหมายคือ **fresh DB กับ DB ที่อัปเกรดแล้ว
ต้องออกมาเหมือนกัน**

## ลำดับใน init_db

- **`CREATE TABLE IF NOT EXISTS` → `run_migrations` → สร้าง index ที่อ้างคอลัมน์ใหม่**
  ห้ามสร้าง index ทั้งหมดใน transaction เดียวกับ table ก่อน migration
- ถ้าสร้าง index ที่อ้างคอลัมน์ซึ่งยังไม่มีใน DB เก่า `init_db` จะ crash-loop ตั้งแต่
  startup ด้วย `UndefinedColumnError` และ API ทุกตัวจะกลายเป็น "Not found"
  เพราะ backend เริ่มไม่ติด
- แยก block ของ index ที่อ้างคอลัมน์จาก migration ไว้ **หลัง** `run_migrations` เสมอ
- คอลัมน์ที่เพิ่มผ่าน migration ต้องมีอยู่ก่อน statement ที่อ้างมัน — ตรวจเส้นทาง
  **upgrade DB เดิม** ไม่ใช่แค่ fresh install

## Migration ต้อง idempotent

- ทุกคำสั่งใช้ `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`,
  `CREATE INDEX IF NOT EXISTS`, `DROP CONSTRAINT IF EXISTS`
- migration ถูกเรียกทุกครั้งที่ backend start ⇒ การรันซ้ำต้องไม่ error และไม่เปลี่ยน
  ข้อมูลซ้ำ
- เขียน migration เป็นไฟล์ชื่อ `00X_ชื่อสั้น.py` เรียงเลขต่อเนื่อง และอย่าแก้ไฟล์เก่า
  หลัง deploy แล้ว — เพิ่มไฟล์ใหม่แทน

## Placeholder ใน migration

- **เลข placeholder ต้องเลื่อนตาม parameter ที่มาก่อน** ใน query เดียวกัน
  ถ้ามี `$1` (main_category) อยู่แล้ว dynamic list ต้องเริ่มที่ `f"${i + 2}"`
  ไม่ใช่ `f"${i + 1}"`
- อาการคือ `InterfaceError: the server expects 5 arguments for this query, 6 were passed`
- ตรวจชุดเลข placeholder ด้วย [ตัวอย่าง `_assert_placeholders`](asyncpg-sql.md) ก่อนรัน
  โดยเฉพาะ migration ที่ประกอบ `NOT IN (...)` หรือ `ANY($n::int[])` แบบ dynamic

## ตารางใหม่ต้องเข้าครบ 3 ที่

1. `backend/core/init_db.py` — `CREATE TABLE IF NOT EXISTS` + index
2. `backend/migrations/00X_*.py` — `CREATE TABLE IF NOT EXISTS` + index เดียวกัน
3. `backend/tests/conftest.py` — เพิ่มชื่อตารางใน `TRUNCATE` list

ลืมข้อ 3 แล้วข้อมูลจะรั่วข้ามเทสต์ และ deep-DB count จะผิดแบบเงียบ ๆ
ลืมข้อ 2 แล้ว DB เก่าจะไม่มีตาราง แต่ fresh DB ผ่าน — อาการจะโผล่เฉพาะ staging/production

## ตรวจชนิดคอลัมน์ก่อนเขียนโค้ด

- เปิด `core/init_db.py` ดูชนิดจริงของทุกคอลัมน์ที่จะเขียน อย่าเทียบกับตารางที่
  "ชื่อคล้ายกัน" โดยเฉพาะคอลัมน์ polymorphic อย่าง `entity_type`/`entity_id`
  ที่ตั้งใจให้ต่างชนิดกันในคนละตาราง
- ถ้า error พูดว่า `expected X, got Y` บนคอลัมน์ที่ชื่อคุ้นเคย ให้สงสัยชนิดของ
  คอลัมน์ในตารางนั้นก่อนสงสัยว่าโค้ดส่งค่าผิด

## FK บนตาราง audit/ประวัติ

- **ห้ามใส่ FK ที่มี `ON DELETE CASCADE` หรือ `SET NULL` บนคอลัมน์อ้างอิงของตาราง
  ประวัติ** — ลบห้องหนึ่งห้องจะลบประวัติทั้งห้อง และลบผู้ใช้จะไม่รู้ว่าใครทำ
  ซึ่งขัดกับวัตถุประสงค์ของตารางเอง
- เก็บ id เป็นเลข/สตริงล้วน แล้ว `LEFT JOIN` เอาเองตอนอ่าน (`LEFT` เพราะแถวที่ไม่มี
  ห้องต้องยังออกมา)
- ค่าที่ไม่ระบุใช้ sentinel `-1` (คอลัมน์ข้อความใช้ `'-'`)
- **ห้ามกรอง `deleted_at IS NULL` ตอน join ประวัติ** — ต้องอ่านชื่อห้องที่ถูกลบไปแล้วได้
  ประวัติต้องตรงกับความจริง ณ เวลาที่เกิดเหตุ ไม่ใช่สถานะปัจจุบัน
- ถ้าจำเป็นต้องมี FK จริง ๆ ให้ใช้ `ON DELETE RESTRICT`/`NO ACTION` เพื่อบังคับให้คิด
  ก่อนลบ ไม่ใช่ให้ DB ลบประวัติให้เงียบ ๆ

## Migration ที่ถอด FK หรือเปลี่ยนไปใช้ sentinel

- ต้อง `DROP CONSTRAINT` **ก่อน** `UPDATE` เติมค่า sentinel เสมอ ไม่งั้นได้
  `ForeignKeyViolationError`
- ถ้าจะสร้าง sentinel row จริงในตารางปลายทาง ระวัง fixture ที่ `TRUNCATE` ระหว่างเทสต์
  จะลบมันทิ้ง — ทางที่ถูกคือถอด FK ไม่ใช่สร้างแถวปลอม
- หลังถอด FK ต้องมี index บนคอลัมน์ที่เคยเป็น FK ถ้ายัง join บ่อย

## Batch import และ rollback

worker ที่ทยอย insert เป็น batch (1 transaction ต่อ chunk) มีกับดักสองอย่างเมื่อ
fallback ทีละแถวหลังจาก batch ล้ม:

- **ตัวนับที่เพิ่มใน `try` ก่อน commit จะค้าง** ⇒ ก่อน `try` เก็บ
  `snapshot = (imported, skipped, len(errors))` และใน `except asyncpg.PostgresError`
  คืนค่า snapshot + `del errors[snapshot_len:]` ก่อน fallback
- **cache ที่เก็บ id จากแถวที่ rollback ไปแล้วเป็น phantom ID** ⇒
  `ctx.room_cache.clear()` / `ctx.user_cache.clear()` ก่อน fallback
- เขียนเทสต์ที่ทำให้ batch พังกลาง chunk (เช่น `room_code` ยาวเกิน `VARCHAR(10)` →
  `StringDataRightTruncationError`) แล้ว assert ว่า `imported` ไม่นับซ้ำ

## Regression test สำหรับ upgrade path

- สร้าง DB ทิ้ง → สร้างตารางเวอร์ชันเก่าที่ไม่มีคอลัมน์ใหม่ → รัน `init_db` →
  assert ว่าคอลัมน์และ index ถูกสร้าง
- เทสต์ fresh install อย่างเดียวไม่พอ เพราะมันไม่เคยเจอเส้นทางที่ DB มีข้อมูลเดิม
- index ที่สร้างใน migration ต้องมีคำสั่งเดียวกันใน `init_db.py` ด้วย ไม่งั้น fresh DB
  กับ DB จริงจะมี index ต่างกัน

## ค่าเริ่มต้นของบัญชี

- รหัสผ่านเริ่มต้นของนักเรียน = **เลขรหัสนักเรียนของคนนั้น** (ไม่ใช่ `1234` เหมือนกัน
  ทุกคน) ทั้งตอน import Excel และ seed
- ถ้ามี `default_password` ถูก override มา ให้ใช้ค่านั้นแทน
- UI ไม่ต้องมีช่องกรอก "รหัสผ่านเริ่มต้น" — hint บอกว่า "รหัสผ่านเริ่มต้น =
  เลขรหัสนักเรียน"
- ต้องมี `POST /api/auth/change-password` ที่ verify รหัสเดิมด้วย bcrypt และเข้าถึงได้
  จากหน้าโปรไฟล์
