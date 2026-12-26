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

อ่าน [แนวทาง backend ที่ใช้ร่วมกัน](references/shared.md) เมื่องานแตะ HTTP contract, PATCH,
asyncpg, transaction, migration หรือขอบเขตวันตามเวลาไทย รายละเอียดต่อไปนี้ใช้กับ PIRIvoice

- ทุก endpoint ประกาศ `response_model=` ส่วน PATCH ที่สร้าง SQL แบบ dynamic ให้จอง `$1` สำหรับ `WHERE id`
- **pool มี 10 connection:** service ที่รับ `pool` เรียกได้เฉพาะชั้น router หรือที่ยังไม่ถือ
  connection; ข้างในต้องใช้เวอร์ชันรับ `conn`; ห้าม `asyncio.gather` ข้ามการ acquire
- **service ที่ไม่เปิด transaction เอง** (`notify`, `notify_bulk`, `notify_fanout`) ต้องรับ
  `conn` จาก caller ต่อ — ห้ามเปิด connection ใหม่กลาง transaction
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

- ข้อมูลสำคัญใช้ soft delete (`UPDATE ... SET deleted_at = NOW()`) โดยปริยาย
  hard delete ทำในฟังก์ชัน `permanent` หลังตรวจ FK

## เช็กลิสต์ก่อนปิดงาน

- [ ] SQL แต่ละ query ใช้ placeholder ครบตั้งแต่ `$1` ถึงจำนวน params และ cast เมื่อ SQL อนุมานชนิดไม่ได้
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
