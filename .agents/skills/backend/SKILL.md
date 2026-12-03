---
name: backend
description: PIRIvoice backend engineering rules. Use when editing backend/ (FastAPI routers/services/models), writing or debugging asyncpg raw SQL, changing transactions or audit logging, adding migrations, or touching RBAC and ARQ workers. Covers layering, parameter typing, pool safety, migration order, audit context, queue isolation, and known Postgres gotchas.
---

# Backend — PIRIvoice

FastAPI + asyncpg raw SQL ผูกกับ PostgreSQL คนละตัวกับ frontend โดยสิ้นเชิง
ธุรกิจทั้งหมดอยู่ใน `backend/services/` — router เป็นชั้น HTTP บาง ๆ และห้ามแตะ DB
เอง เอกสารนี้สรุปกับดักที่พบบ่อยในโปรเจกต์นี้ พร้อมรูปแบบที่ถูกต้องที่ใช้อยู่

## ภาพรวมการไหลของ request

```
HTTP → routers/ (DI, header, exception→HTTPException)
     → services/ (business logic, raw SQL, transaction, audit)
     → asyncpg pool (10 connection) → PostgreSQL
```

- `main.py` สร้าง pool ใน lifespan แล้วเรียก `init_db` — pool ถูกส่งผ่าน DI
  (`get_db_pool`) ลงไปถึง service
- `models/` เป็น Pydantic v2; router ใช้ `response_model=` เพื่อกรอง field ลับ
- งานพื้นหลังแยก entrypoint: `workers/import_worker.py`, `workers/push_worker.py`
  รันด้วย `python -m arq` ⇒ ไม่มี middleware, ไม่มี request context, ไม่มี logging
  config ของ API
- `core/` เป็นที่ของ config, rbac, logger, request context, queues และ init_db —
  service ห้าม import worker และ router ไม่ถือ connection เอง

## เมื่อไหร่ควรใช้

- แก้หรือเพิ่ม `backend/routers/`, `backend/services/`, `backend/models/`
- เขียน/แก้ SQL ด้วย asyncpg, transaction, audit log, หรือ pagination
- เพิ่มตาราง คอลัมน์ index หรือ migration ใน `backend/migrations/`
- แตะ RBAC (`core/rbac.py`), request context, หรือ audit action ใหม่
- เพิ่ม/แก้ ARQ worker (`backend/workers/`) หรือคิวงานพื้นหลัง
- debug อาการ 500 ที่มาจาก parameter, timezone, pool ค้าง, งานหายจากคิว
- เพิ่ม audit action, เปลี่ยน label, หรือแตะ `core/request_context.py`
- ตรวจว่างานพื้นหลัง (import, push, monitor) ยังถูกจัดคิวและบันทึก log ครบ

## กฎเหล็ก

- **แยกชั้น:** router ทำ DI + แปลง exception เป็น `HTTPException` (400/403/404) เท่านั้น
  SQL และ business logic อยู่ใน service; ทุก endpoint ประกาศ `response_model=`
- **`$n` เริ่มที่ `$1` และเรียงต่อเนื่องเสมอ** แม้ค่าบางคอลัมน์มาจาก `SELECT`
  ห้าม reuse `$1` กับสองคอลัมน์คนละชนิด; cast ให้ชัดใน recursive CTE และ `SELECT DISTINCT`
- **ตรวจ placeholder ด้วยเลขสูงสุด** ไม่ใช่ `sql.count("$")` (คิวรีที่ `$1` ซ้ำจะพัง)
  `max(int(m) for m in re.findall(r"\$(\d+)", sql))` ต้องเท่ากับ `len(params)`
- **dynamic SQL สร้างเงื่อนไขกับ params พร้อมกันในสาขาที่ใช้** อย่าสร้างล่วงหน้าแล้วทิ้ง
  PATCH ใช้ `req.model_dump(exclude_unset=True)` และจอง `$1` ไว้ `WHERE id`
- **pool มี 10 connection:** service ที่รับ `pool` เรียกได้เฉพาะชั้น router หรือที่ยังไม่ถือ
  connection; ข้างในต้องใช้เวอร์ชันรับ `conn`; ห้าม `asyncio.gather` ข้ามการ acquire
- **service ที่ไม่เปิด transaction เอง** (`notify`, `notify_bulk`, `notify_fanout`) ต้องรับ
  `conn` จาก caller ต่อ — ห้ามเปิด connection ใหม่กลาง transaction
- **เวลา:** อย่าเทียบ `date` กับ `timestamptz` ตรง ๆ — แปลงด้วย
  `AT TIME ZONE 'Asia/Bangkok'` และ `end_date + 1` เมื่อขอบเขต inclusive
- **list ทุกตัวมี tie-break:** `ORDER BY created_at` เดี่ยวไม่กำหนดลำดับ เพราะ
  `CURRENT_TIMESTAMP` คือเวลาเริ่ม transaction; keyset cursor ใช้ `(created_at, id)`
- **audit ทุก create/update/delete ใน transaction เดียวกัน** และ `entity_id=str(...)`
  เสมอเมื่อเขียน `audit_logs`; read audit เป็น best-effort ห้ามทำให้ request หลักพัง
- **ตารางใหม่เข้าครบ 3 ที่:** `core/init_db.py` + `migrations/00X_*.py` + `TRUNCATE`
  ใน `tests/conftest.py`; migration ต้อง idempotent ทุกตัว
- **ตาราง audit/ประวัติห้าม FK แบบ `ON DELETE CASCADE`/`SET NULL`** — เก็บ id เปล่า
  แล้ว `LEFT JOIN` เอง; อ่านประวัติต้องไม่กรอง soft-delete ของตารางที่ถูกอ้าง
- **worker ใหม่ต้องตั้ง `queue_name`** และผู้ส่งต้องระบุ `_queue_name=` ให้ตรงกัน;
  entrypoint ของ worker ต้องเรียก `logging.basicConfig` เอง

## ขอบเขตของ transaction

- **mutation หลาย statement ต้องอยู่ใน `async with conn.transaction():` เดียวกัน**
  รวม audit log ด้วย — audit ที่เขียนนอก transaction จะเหลือแถวทั้งที่ข้อมูล rollback
- **service ที่รับ `conn` ไม่เปิด transaction เอง** แต่ใช้ transaction ของ caller
  (`notification_service.notify*` เป็นตัวอย่าง) — อย่าเปลี่ยน signature เป็น `pool`
  เพื่อความสะดวก
- อ่านแล้วเขียนต่อ (check-then-act) ต้องล็อกแถวด้วย `SELECT ... FOR UPDATE`
  เพื่อกัน TOCTOU กับ resolve/cancel ที่วิ่งมาพร้อมกัน
- soft delete เป็นค่าตั้งต้นของข้อมูลสำคัญ (`UPDATE ... SET deleted_at = NOW()`)
  hard delete เฉพาะในฟังก์ชัน `permanent` และหลังตรวจ FK เท่านั้น
- ก่อนใช้ `pool` ในโค้ดใหม่ ให้ถามว่าฟังก์ชันนี้อาจถูกเรียกจากใน transaction
  ของ service อื่นหรือไม่ — ถ้าใช่ ต้องมีเวอร์ชันรับ `conn`

## เช็กลิสต์ก่อนปิดงาน

- [ ] `$n` เรียงต่อเนื่อง, เลขสูงสุดตรงกับจำนวน params, cast ครบทุกจุดที่ asyncpg เดาไม่ได้
- [ ] query ที่แตะ pool/conn อยู่ชั้นที่ถูก และไม่มี service ที่ acquire ซ้อนขณะถือ connection
- [ ] mutation ทุกตัวอยู่ใน transaction เดียวกับ audit; rollback แล้วตัวนับ/cache ไม่ค้าง
- [ ] เทียบเวลาข้ามชนิดใช้ `AT TIME ZONE 'Asia/Bangkok'` และมีเทสต์เคสขอบเวลาไทย
- [ ] list มี tie-break ที่ไม่ซ้ำ, cursor/index สอดคล้อง, cursor เสียตอบ 400
- [ ] ตาราง/คอลัมน์/index ใหม่ครบ `init_db` + migration + conftest และเรียงถูกตอน upgrade
- [ ] audit action ใหม่มี label ครบทุก map (backend `ACTION_LABELS` + frontend)
- [ ] worker: `queue_name`, `logging.basicConfig`, ลูปมี shutdown, task มี done-callback
- [ ] เทสต์ยืนยันค่าใน DB จริง (ไม่ใช่แค่ status) และถอดโค้ดที่แก้แล้วเทสต์ต้องล้ม

## References

- [asyncpg-sql.md](references/asyncpg-sql.md) — parameter numbering, dynamic SQL, pool 10 ใบ,
  timezone, pagination/keyset, idempotent write และชนิดที่ asyncpg ไม่แปลงให้
- [migrations-and-schema.md](references/migrations-and-schema.md) — ลำดับ `init_db`,
  migration idempotent, ตารางใหม่ 3 ที่, FK บนตารางประวัติ, batch import rollback
- [audit-and-security.md](references/audit-and-security.md) — request context, ความครบถ้วนของ
  audit, action labels, การฝ่าฝืนกฎอย่างเปิดเผย, VAPID/push, สมมติฐานเรื่อง auth
- [arq-workers.md](references/arq-workers.md) — queue isolation, health-check key, logging,
  job state, enqueue-time gate, cron lag, task supervision และ `gather`
