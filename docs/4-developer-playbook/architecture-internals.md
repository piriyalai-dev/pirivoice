# สถาปัตยกรรมภายใน

คำขอหนึ่งครั้งวิ่งจาก TCP เข้ามาถึงแถวในฐานข้อมูลยังไง — บทนี้ไล่ให้ดูทีละชั้น
แล้วต่อด้วยงานที่ไม่ได้เกิดจากคำขอ ได้แก่ worker การแจ้งเตือน และการ deploy หลาย replica

- 🧱 **ชั้นของ backend** — router กับ service แบ่งงานกันยังไง
- 🔄 **งานเบื้องหลัง** — SSE, Web Push และคิวของ worker
- ✨ **เพิ่มฟีเจอร์** — ต้องแตะไฟล์อะไรบ้าง

อ่านบทนี้ก่อนแก้โค้ดข้ามชั้น เพราะข้อผิดพลาดส่วนใหญ่เกิดจากการข้ามชั้นเพียงจุดเดียว

## ใครใช้บทนี้

นักพัฒนาทุกคนที่ต้องเพิ่ม endpoint, แก้ service หรือเปลี่ยนพฤติกรรมร่วมของทั้งระบบ
ถ้าแค่ใช้ API ไม่จำเป็นต้องอ่านบทนี้

## ภาพรวมโปรเซส

| โปรเซส | จำนวน replica | หน้าที่ |
|---|---|---|
| `backend` | 3 | รับ HTTP ทุก endpoint และเปิด SSE stream |
| `frontend` | 3 | เสิร์ฟไฟล์ SPA ผ่าน Traefik |
| `worker` | 1 | ประมวลผลงานนำเข้า Excel จากคิว `arq:queue:import` |
| `push_worker` | 1 | ส่ง Web Push จากตาราง `push_outbox` |

ทั้งสี่โปรเซสใช้ image `pirivoice-${ENV_NAME}-backend` ยกเว้น frontend
ประกาศไว้ใน `docker-compose.app.yml` และใช้ root `.env` ชุดเดียวกัน

backend ทั้งสาม replica ไม่แชร์หน่วยความจำกัน จึงห้ามเก็บ state ที่ต้องตรงกันไว้ในตัวแปรระดับโมดูล
สถานะที่ต้องแชร์กันอยู่ใน PostgreSQL และ Redis เท่านั้น

## เลเยอร์ของ backend

```
HTTP request
  → main.audit_context_middleware     ตั้ง ip, user-agent, trace_id, endpoint
  → router                            ตรวจ dependency, เรียก service, แปลง exception
  → service                           ตรวจสิทธิ์, เปิด transaction, เขียน SQL, เขียน audit
  → asyncpg pool                      คืน connection เมื่อจบคำขอ
```

กฎที่บังคับใช้

- router ไม่มี SQL และไม่มี business logic
- service รับ `pool: asyncpg.Pool` และไม่รู้จัก `Request`
- model เป็น Pydantic v2 และ router ทุกตัวประกาศ `response_model`
- ตัวตนผู้ใช้มาจาก `get_current_user` เท่านั้น ไม่รับ `user_id` จาก body หรือ query

ข้อยกเว้นของ `response_model` มีสามแบบ และต้องมีคอมเมนต์กำกับทุกครั้ง
คือ ดาวน์โหลดไฟล์ `GET /api/import-student-template`, SSE `GET /api/notifications/stream`
และ `204 No Content` ของ `DELETE /api/bookmarks/{id}`

## ลำดับของคำขอหนึ่งครั้ง

```mermaid
sequenceDiagram
    participant C as Client
    participant M as middleware
    participant R as Router
    participant S as Service
    participant D as PostgreSQL
    C->>M: HTTP + Bearer token
    M->>M: ตั้ง audit context และ trace_id
    M->>R: call_next
    R->>R: get_current_user แปลง token เป็น user_id
    R->>S: เรียกฟังก์ชันพร้อม pool และ user_id
    S->>D: BEGIN
    S->>D: SELECT ตรวจสิทธิ์และขอบเขต
    S->>D: INSERT หรือ UPDATE ข้อมูลหลัก
    S->>D: INSERT audit_logs ใน transaction เดียวกัน
    S->>D: COMMIT
    S-->>R: dict หรือ model
    R-->>C: JSON ตาม response_model + X-Trace-Id
```

`X-Trace-Id` ถูกใส่ทุก response และตรงกับ `audit_logs.trace_id`
ใช้เมื่อผู้ใช้แจ้งปัญหาพร้อมรหัสจากเบราว์เซอร์

## การสร้างแอปและ lifespan

`main.py` สร้าง `FastAPI` พร้อม `lifespan` ที่ทำห้าอย่างตามลำดับ

1. **สร้าง `asyncpg` pool** ขนาดต่ำสุด 1 สูงสุด 10
2. **เรียก `init_db`** สร้างตาราง รัน migration แล้วสร้าง index
3. **เรียก `seed_default_users`** สร้างบัญชีผู้ดูแลเริ่มต้นถ้ายังไม่มี
4. **เปิด SSE hub** ด้วย `LISTEN` บน channel ที่กำหนดใน `NOTIFY_CHANNEL`
5. **ตอนปิดแอป ปิด hub ก่อน pool**

ลำดับนี้สำคัญ เพราะ `init_db` เป็นผู้สร้าง trigger ที่ยิง `pg_notify`
และ seed ต้องรันหลังตารางมีอยู่แล้ว

`init_db` ทำงานเป็น idempotent ทั้งไฟล์ เรียกซ้ำได้ทุกครั้งที่ backend เริ่ม
แต่ไม่ควรใช้แทน migration เมื่อแก้โครงสร้างตารางบนฐานข้อมูลจริง

## การยืนยันตัวตนก่อนถึง router

`get_current_user` ใน `core/dependencies.py` คืน dict สองรูปแบบ

- 🔑 **`Authorization: Bearer <jwt>`** — `{"user_id": int, "is_system": False}`
- 🗝️ **`X-API-Key: <key>`** — `{"user_id": None, "is_system": True}`
- 🚫 **ไม่มีทั้งสองอย่าง** — 401 `Not authenticated: Bearer Token required`

JWT ลงนามด้วย `HS256` และมีอายุตาม `ACCESS_TOKEN_EXPIRE_MINUTES` ค่าเริ่มต้น 43200 นาที หรือ 30 วัน
token ไม่มี refresh token และไม่มีรายการเพิกถอน การเปลี่ยนรหัสผ่านจึงไม่ตัด token ที่ออกไปแล้ว

`verify_api_key` ยังอยู่ในไฟล์ แต่ไม่มี router ใดใช้ เพราะ `get_current_user` ตรวจคีย์ให้แล้ว
อย่าเพิ่ม `Depends(verify_api_key)` ซ้อน

## สิทธิ์และขอบเขตข้อมูล

สองอย่างนี้แยกกัน

- `require_permission` และ `require_permission_anywhere` ตอบว่า "มีสิทธิ์หรือไม่"
- `get_access_scope` ตอบว่า "เห็นข้อมูลได้กว้างแค่ไหน"

ครูทั่วไปมี `VIEW_DASHBOARD` เหมือนผู้ดูแล แต่เห็นเฉพาะระดับชั้นที่ตัวเองดูแล
การตรวจสิทธิ์อย่างเดียวจึงไม่พอสำหรับข้อมูลระดับโรงเรียน

รายละเอียดของสิทธิ์ทั้ง 13 ตำแหน่งและตารางสิทธิ์อยู่ใน [การยืนยันตัวตนและสิทธิ์](auth-and-rbac.md)

## Transaction และ audit log

ทุก mutation ที่แตะมากกว่าหนึ่งตารางต้องอยู่ใน `async with conn.transaction()`
และการเขียน audit ต้องอยู่ใน transaction เดียวกัน

```python
async with conn.transaction():
    row = await conn.fetchrow("UPDATE students SET ... WHERE id = $1 RETURNING *", student_id)
    await AuditLogger("student_service").log(
        conn=conn,
        action="UPDATE_STUDENT",
        actor_identifier=str(actor_id),
        client_source="web",
        entity_type="student",
        entity_id=str(student_id),
        old_values=old,
        new_values=new,
    )
```

ถ้าเขียน audit นอก transaction ข้อมูลหลักอาจ rollback แต่ log อยู่ต่อ ทำให้หลักฐานผิด
`AuditLogger` ดึง ip, user-agent, trace_id และเวลาเองจาก contextvar ไม่ต้องส่งจาก router

การอ่านข้อมูลบางประเภทถูกบันทึกแบบ best-effort ผ่าน `audit_service.log_read`
ถ้าเขียน log ไม่ได้ คำขอหลักยังสำเร็จ

## Soft delete

ข้อมูลโดเมนของผู้ใช้ใช้ `UPDATE ... SET deleted_at = NOW()` และทุกคำสั่งอ่านต้องมี `deleted_at IS NULL`
การลืมเงื่อนไขนี้ทำให้ข้อมูลที่ลบแล้วกลับมาแสดง โดยที่เทสต์ปกติอาจไม่จับ

hard delete ใช้ได้เฉพาะแถวชั่วคราวหรือ junction ที่ไม่ต้องเก็บประวัติ

- 🗑️ **`push_subscriptions`** — ปิดรับแจ้งเตือนแล้วไม่ต้องเก็บอุปกรณ์
- 🔖 **`bookmarks`** — ยกเลิกบุ๊กมาร์กคือการลบรายการบันทึก
- 📤 **`push_outbox`** — ตัดแถวเก่าตามอายุเก็บ
- ⏱️ **`issue_countdowns`** — ลบเพื่อตั้งกำหนดใหม่

ทุกคำสั่ง hard delete ต้องมีเงื่อนไขแคบและผูกกับเจ้าของ

## การแจ้งเตือนในแอปและ SSE

เมื่อ service เพิ่มแถวใน `notifications` ภายใน transaction trigger ของ Postgres จะยิง `pg_notify`
บน channel `piri_notifications` หลัง commit

`notification_stream` ในแต่ละ replica ฟัง channel นี้และส่ง event ไปยังผู้เชื่อมต่อที่ตรงกับ `user_id`
ถ้า hub ไม่ทำงาน เบราว์เซอร์ยังได้ badge จากการ poll ทุก 30 วินาที
ดังนั้น SSE จึงเป็นตัวเร่ง ไม่ใช่เงื่อนไขที่ทำให้ระบบทำงานได้

::: tip ปิด SSE ไปก็ยังใช้ระบบได้
badge ยังอัปเดตด้วยการ poll ทุก 30 วินาที แค่ช้ากว่าเดิม ไม่ต้องตกใจถ้า hub มีปัญหา
:::

ข้อจำกัดที่ต้องรู้

- `STREAM_MAX_SUBSCRIBERS` เป็นเพดานต่อหนึ่ง replica ไม่ใช่ทั้งระบบ
- heartbeat ทุก 20 วินาที กัน proxy ตัด connection ที่เงียบ
- การเพิ่ม event ใหม่ต้องส่งผ่านตาราง `notifications` ไม่ใช่เรียก hub ตรง ๆ จาก service

## Web Push

push ไม่ได้ส่งจาก backend ทันที แต่เข้าคิวผ่าน trigger บน `notifications`
เมื่อผู้รับมีอุปกรณ์ลงทะเบียนไว้

`push_worker` วนลูปทุก `PUSH_TICK_SECONDS` แล้ว claim แถวด้วย `FOR UPDATE SKIP LOCKED`
จึงรันได้หลาย replica โดยไม่ส่งซ้ำ รายละเอียดสถานะ การลองใหม่ และ quiet hours อยู่ใน
[งานเบื้องหลัง การแจ้งเตือน และ push](background-jobs-and-push.md)

## คิวของ worker

คิวสองชุดแยกกันเด็ดขาด

| คิว | ผู้รับ | ผู้ส่ง |
|---|---|---|
| `arq:queue:import` | `workers/import_worker.py` | `import_service.enqueue_import_job` |
| `arq:queue:push` | `workers/push_worker.py` | ARQ cron ของ worker เอง |

ARQ ใช้ชื่อ `arq:queue` เป็นค่าเริ่มต้นเมื่อไม่ตั้ง `queue_name`
ถ้าลืมตั้ง งานจะตกไปถึง worker อีกตัวที่ไม่มีฟังก์ชันนั้น แล้วถูกทิ้งโดย API ยังตอบ 200

::: warning ลืมตั้ง `queue_name` แล้วงานหายเงียบ
API ยังตอบ 200 เหมือนปกติ แต่ไม่มีใครประมวลผล และไม่มี error ให้ตามด้วย
งานนำเข้าที่ค้างจึงไม่โผล่ที่ไหนเลย ถ้าเห็นงานค้างที่ `QUEUED` ให้สงสัยข้อนี้ก่อน
:::

มีเทสต์ `tests/test_worker_queue_isolation.py` คุมเรื่องนี้อยู่

## เวลา

ระบบเก็บเวลาเป็น `TIMESTAMPTZ` และแสดงผลเป็น `Asia/Bangkok`
การจัดกลุ่มรายวันในสถิติใช้ `(created_at AT TIME ZONE 'Asia/Bangkok')::date`
ห้ามใช้ `toISOString()` เพื่อแสดงผล เพราะคืน UTC และปี ค.ศ.

## เพิ่มฟีเจอร์หนึ่งอย่างต้องแตะอะไร

1. **ตารางและ index** ใน `core/init_db.py` พร้อม migration ถ้าฐานข้อมูลจริงมีข้อมูลแล้ว
2. **Pydantic schema** ใน `models/`
3. **service ใหม่หรือฟังก์ชันใหม่** ใน `services/` พร้อม transaction และ audit
4. **router บาง ๆ** ใน `routers/` พร้อม `response_model`
5. **ฟังก์ชันเรียก API** ใน `frontend/src/services/`
6. **type** ใน `frontend/src/types/`
7. **view หรือ component** ใน `frontend/src/views/`
8. **route และเมนู** ใน `frontend/src/router/index.ts` และ `constants/nav.ts`
9. **เทสต์ backend** ที่ตรวจ DB จริง และเทสต์ frontend ถ้ามีตรรกะในหน้า
10. **ภาพหน้าจอในคู่มือ** ถ้าผู้ใช้เห็นหน้าจอใหม่

## ข้อจำกัดและข้อควรระวัง

- ไม่มี Redis pub/sub สำหรับแจ้งเตือนในแอป ใช้ Postgres LISTEN/NOTIFY
- ไม่มี WebSocket และไม่มี GraphQL
- ไม่มี service layer ที่เรียกข้ามกันแบบอิสระ ถ้าต้องใช้ร่วมให้แยกเป็นฟังก์ชันใน service ปลายทาง
- backend ทั้งสาม replica ต้องไม่ถือ state ที่ต่างกัน
- `init_db` สร้างตารางแต่ไม่ใช่เครื่องมือแก้ schema บนฐานข้อมูลที่มีข้อมูลแล้ว ให้เขียน migration
- SSE และ push เป็นคนละเส้นทาง ปิดอันหนึ่งไม่กระทบอีกอัน
- การเปลี่ยน `NOTIFY_CHANNEL` ต้องแก้ทั้ง `core/config.py` และ migration 020

## หลักปฏิบัติเฉพาะโดเมนจากบทเรียนจริง

### นำเข้า Excel — planner ตัวเดียวสำหรับ preview และ apply
ถ้า preview คำนวณ diff ด้วยโค้ดคนละชุดกับ worker สองอย่างจะเพี้ยนจากกัน

- `services/import_planner.py` เป็น pure module (`parse_row` / `classify_row` / `apply_plan_to_state`); worker กับ preview เรียกตัวเดียวกัน และ preview simulate แถวตามลำดับบน state ในหน่วยความจำ
- ใช้ `bool(room_code)` ตัดสิน "มีห้อง" ไม่ใช่ `room_id is not None` — ห้องใหม่ที่ยังไม่ถูกสร้างก็มี `room_id = NULL`
- เก็บผลเลือกเป็น `selected_rows JSONB` (row_no) ไม่ใช่ตัวกรอง
- ไฟล์เดียวมีรหัสซ้ำได้ — ต้อง simulate ตามลำดับ ไม่งั้นแถวหลังไม่เห็นผลของแถวก่อน
- `users.username` / `rooms.room_code` unique รวมแถว soft-deleted → preview ต้องตรวจล่วงหน้า
- `import_planner` ห้าม import `import_service` (circular); helper แปลงเซลล์ย้ายมาอยู่ planner แล้วให้ service import กลับ

### สิทธิ์ต้องมาจาก DB ไม่ใช่จากไฟล์ที่อัปโหลด
worker ที่เชื่อ cell "ตำแหน่งในห้องเรียน" จาก Excel เปิดช่องให้ครูระดับชั้นอัปแถว "แอดมิน" แล้วได้ `is_admin = true`

- router ตรวจ `scope == 'none'` → 403
- `allowed_level is None` ⟺ uploader เป็น school-wide (หลัง reject scope `none`); ถ้า `allowed_level` ไม่ใช่ None ให้ปฏิเสธ role ใน `SCHOOL_WIDE_ROLES = {admin, teacher_council, council_president, council_member}`
- `default_password` รับเฉพาะ `{"", "1234"}` เท่านั้น
- แถวตัวอย่างใน template (`student_id` ขึ้นต้น `000`) ต้องถูกปฏิเสธที่ `_process_single_row` ไม่ใช่แค่คำเตือนใน UI

### ค่า identifier จาก spreadsheet ต้องผ่าน cell → string
ไฟล์ .xlsx จากเครื่องมืออื่นเก็บ `<v>40000.0</v>` → openpyxl คืน `float` → `str(40000.0)` = `"40000.0"` กลายเป็นรหัสนักเรียน

- helper `_cell_to_str`: `None → ""`; `float ที่ is_integer() → str(int(value))`; อื่น ๆ `str(value).strip()`
- ใช้กับ `student_id` / `room_code` แทน `str(x or "")`
- float ที่มีเศษ (40000.5) อย่า truncate — ปล่อยให้เห็นข้อมูลผิด

### Seed บัญชีระบบ — username ไม่ใช่ student_id และต้อง idempotent
`users.username` เป็น `VARCHAR(100)` แต่ `students.student_id` เป็น `VARCHAR(10)`

- ใช้คนละค่า: username ยาวเดายาก `piri_<role>_<hex6>`; student_id สั้น `PADM` + hex
- seed แบบ "เช็คมีแล้ว → ข้าม" ไม่ใช่ `INSERT ON CONFLICT` อย่างเดียว (role ซ้ำกับ user ต่างกันได้)
- seed ตั้ง `must_change_password = TRUE`; `change_password` เคลียร์เป็น FALSE
- credentials เขียนไฟล์ gitignored ตาม `SEED_CREDENTIALS_FILE`
- เทสต์ seed ห้ามใช้ fixture `client` (lifespan รัน seed ก่อน test body) — สร้าง `TestClient` เองหลัง seed
- migration ที่ตั้ง flag ทั้งตารางต้องยกเว้นบัญชี e2e หรือ `e2e_seed.py` เคลียร์ flag หลังสร้าง ไม่งั้น Playwright ติดหน้าเปลี่ยนรหัส

### ตัวเลขแดชบอร์ดทุกก้อนต้องมาจาก key set เดียว
ถ้า `total` / `by_status` นับทุกแถว แต่ `main_categories[].total` / `recent_issues` / `top_subcategories` วนเฉพาะ `category_codes` ใน config — แถวที่ `main_category` อยู่นอก config ทำให้ผลรวมไม่ตรง

- สร้าง aggregate ทั้งหมดจาก `category_codes` เดียวกัน (`by_main_status.get(mc, {})`)
- หรือเพิ่ม CHECK บน `issues.main_category`

### การ์ดสถิติที่กดได้คือสัญญาเรื่องตัวเลข
การ์ดกับลิสต์ปลายทางใช้ขอบเขตคนละนิยาม — `dashboard_service._scope_clause` ใช้ `get_access_scope`; `list_issues(received=True)` ใช้ระดับพีระมิดบวกเงื่อนไข "เกี่ยวข้องกับฉัน"

- ก่อนผูก `RouterLink` ยิง API ทั้งสองเส้นด้วยผู้ใช้จริงแล้วเทียบ **ทุกสถานะ** ไม่ใช่ยอดรวม
- ขยายปลายทางด้วย `?levels=room,level,council` และส่งเฉพาะเมื่อ `scope == 'all'`
- `?status=` ว่างแยก "ทุกสถานะ" กับ "ไม่มีคีย์" ไม่ออก → ใช้ token `STATUS_URL_ALL = 'all'` เป็นสัญญาระหว่างไฟล์
- มาทางลิงก์ต้องปิดตัวกรอง "หน้าที่ของฉัน" ที่เปิดเอง (`respFilterOn = false`)
- การ์ดที่ไม่มีตัวกรองปลายทางต้องไม่กดได้ และใส่คอมเมนต์กันคนมาเติมลิงก์

### ฟีดที่ต้องนับเท่ากับตัวนับ — `LEFT JOIN` คือข้อบังคับ
ตารางที่มี `deleted_at` ของตัวเอง (`piri_vote_choices`) ถูก INNER JOIN ตัดแถว → ฟีดหาย แต่ตัวนับอีกหน้าซึ่งนับ `piri_votes` ล้วนยังนับ

- ทุก join ในคิวรีนั้นเป็น `LEFT JOIN`; `deleted_at` ของต้นทางไปอยู่ใน select list เป็นธง ไม่ใช่ `ON` / `WHERE`
- `deleted_at IS NULL` ที่ตัวแถวเอง (`v.deleted_at`) ยังต้องกรองจริง — เป็นแถวของฉันที่ถูกยกเลิก
- `deleted_at` ใน `ON` ทำให้แยก "ต้นทางถูกลบ" กับ "join ไม่ติด" ไม่ออก
- เทสต์: soft-delete ต้นทาง แล้ว assert แถวยังอยู่ + `is_deleted_source = true`

### "เปิดดูไม่ได้" มีหลายแกน อยู่คนละคอลัมน์
`deleted_at IS NOT NULL` กับ `status = 'hidden'` ให้ผล 404 เหมือนกันใน `get_board_detail` — predicate ที่รู้แกนเดียวจะทิ้งลิงก์ที่พาไป 404

- ลอกรายการจากตัวตัดสินจริง: `(pb.id IS NULL OR pb.deleted_at IS NOT NULL OR pb.status = 'hidden')`
- ใช้ predicate ชุดเดียวกันทุกจุด (`me_service`, `bookmark_service` ทั้ง `CASE` และ `_EXISTS_SQL`)
- ห้ามใช้ `status <> 'active'` — `closed` ยังเปิดดูได้ (over-fix)
- อย่ารวมแกน "สิทธิ์ผู้ดู" (403 จาก `_assert_can_view`) เข้ากับ "ถูกลบ"
- เทสต์คู่: ตัวบังคับแก้ (ใช้ `hideBoard()` จริง) + ตัวกันแก้เกิน (`closed` ต้องไม่ถูกธง)

### บอร์ดและรูป polymorphic — ความปลอดภัยอยู่ที่ policy และบริบท
`media_images(owner_type, owner_id)` ไม่มี FK ไปเจ้าของโดยเจตนา

- `get_policy(owner_type)` ต้อง raise เมื่อชนิดไม่ลงทะเบียน ไม่ใช่ `.get(default)`
- ตรวจสิทธิ์ทุกครั้งที่เสิร์ฟไฟล์; เจ้าของถูกลบหรือซ่อน → 404
- rate limit ต้องนับทุกแถวที่ `uploaded_by` สร้างในช่วงนั้น **ไม่กรอง `deleted_at`** — ไม่งั้น "เปลี่ยนปก" วนได้ไม่จำกัด
- `KEY_PATTERN` ต้องเป็นรายชื่อชนิดตายตัว ไม่ใช่ `[a-z_]+` (fail-open)
- ลายเซ็นต้องมี `scope` ใน HMAC context และ route ตรวจ scope ของตัวเอง
- route 2 segment ที่เฉพาะเจาะจงกว่าต้องประกาศก่อน (`/media/file/{id}` ก่อน `/media/{owner_type}/{owner_id}`)
- `purge_media` / `verify_media` วนตาม `(ตาราง, prefix)` ไม่งั้นไฟล์ใต้ `media/` ถูกนับเป็น orphan ของ `issue_images`
- เนื้อหา anonymous ต้องซ่อน `author_id` ด้วย ไม่ใช่แค่ชื่อ และไม่ส่ง `uploaded_by` ของเนื้อหา anonymous

### Moderation ต้องจัดการทั้ง subtree และ route literal มาก่อน path param
- hide คอมเมนต์ต้องซ่อนลูกหลานทั้งหมดด้วย recursive CTE แล้ว `comment_count = GREATEST(comment_count - n, 0)` ใน transaction เดียว
- unhide คืนเฉพาะตัวที่กด ไม่ใช่ subtree (กัน resurrection)
- `GET /boards/reports` ต้องประกาศก่อน `GET /boards/{board_id}` ไม่งั้น `reports` ถูก match เป็น int → 422
- คอลัมน์คือ `closed_by` (มี d) ไม่ใช่ `close_by`
- ทุก domain exception ที่ router ดักต้อง wrap จริง ไม่งั้น 500 แทน 403

### Signed URL ของรูปผูกกับผู้ดู
URL มี `viewer=<user_id>` ในลายเซ็น — URL ของผู้แจ้งใช้แทนผู้รับไม่ได้ (ได้ 200 แต่ไม่บันทึก view)

- ทุกครั้งที่แสดงหรือทดสอบ "ใครเปิดรูป" ให้ดึง URL จาก list ของผู้ใช้คนนั้น
- ห้ามเก็บ signed URL ข้ามหน้าหรือข้ามผู้ใช้; URL อายุ 10–15 นาที ใช้ `noCache`
- service ที่คืนรูปเป็น list ต้องรับ `viewer_id`; signature `viewer_id: Optional[int] = None` โดย `None` = **ไม่แนบรูป** (default ไปทางปลอดภัย)
- อย่าใช้ `$1` ซ้ำกับคอลัมน์ต่างชนิดในคำสั่งเดียว — asyncpg ตอบ `AmbiguousParameterError`

### ตัวนับงานเบื้องหลังต้องแยก "จะลองใหม่" กับ "ทิ้งแล้ว"
`stats["retry"]` ที่นับก่อนแยกว่าถึงเพดานแล้ว ทำให้แดชบอร์ดเขียวทั้งที่ push หายถาวร

- `_retry_later()` คืน `(rescheduled, exhausted)`
- `stats["retry"] = rescheduled`; `stats["dropped"] = exhausted`
- ตัวนับต้องตอบ "มีอะไรเสียหายถาวรไหม" ได้ในตัว

### รายชื่อและ endpoint ที่มีผู้บริโภคหลายหน้า
- ก่อนแก้ endpoint ให้ grep ที่ **path** (`grep -rn "public/announcements" frontend/src backend/`) ไม่ใช่ชื่อ type — หน้าที่ประกาศ interface ของตัวเองจะไม่โผล่
- แก้ที่ backend หรือคิวรีที่เดียวถ้าทำได้; checklist ทดสอบต้องระบุทุกหน้าและทุกจุดที่แสดงซ้ำในหน้าเดียวกัน
- endpoint รายชื่อที่ UI โหลดครั้งเดียวแล้วกรอง client-side ต้องคืนครบทั้งชุด — อย่า hardcode `LIMIT 500`; ถ้าต้อง cap ให้รับ `limit` อย่างชัดเจน

### Preview ของการกระทำอันตรายต้องรับ knob เดียวกับ apply
`apply_rollover` รับ `room_overrides` แต่ preview ไม่รับ → preview บอก `can_apply = false` ตลอด หรือปัญหาใหม่โผล่ครั้งแรกตอนกดปุ่มที่เขียนทั้งโรงเรียน

- preview กับ apply ใช้ request model เดียวกันและคำนวณจากอินพุตชุดเดียวกัน ต่างกันแค่เขียนหรือไม่เขียน
- ถ้าตัวตรวจ (`_check_duplicate_numbers`) ถูกเรียกเฉพาะใน apply และทำงานได้เฉพาะเมื่อมี override → preview ขาดอินพุตนั้น
- เทสต์ว่า override เปลี่ยนผลของ preview

### รายงานกระทบยอดนับจากรายชื่อ ไม่ใช่ status
`status = 'graduated'` เป็นผลของการกดปุ่ม ไม่ใช่ข้อเท็จจริงของข้อมูล — อัป Excel แทนการกดเลื่อนชั้นแล้วแถวที่หายยังเป็น `active`

- คำนวณจากมีหรือไม่มีแถวในปีนั้น (`from_year_id` เทียบ `to_year_id`)
- รายงานแค่ "หาย" กับ "เพิ่ม" ไม่เดาสาเหตุ
- UI ต้องมีเชิงอรรถว่า "หาย" รวม ม.6 ที่จบแล้ว

## ติดปัญหาตรงไหน? ดูวิธีแก้ตรงนี้เลย

**Q: เพิ่ม endpoint แล้วได้ 422 ทั้งที่ส่ง JSON ครบ?**

👉 **วิธีแก้:** ตรวจชื่อฟิลด์และชนิดข้อมูลใน Pydantic schema เพราะ FastAPI ตอบ 422 ก่อนถึง service ถ้าเป็นวันที่ ให้ส่งรูปแบบที่ schema กำหนด ไม่ใช่สตริงอิสระ

**Q: service ทำงานสำเร็จแล้วแต่ audit log ไม่มีแถว?**

👉 **วิธีแก้:** ตรวจว่าเรียก `AuditLogger.log` ด้วย `conn` ตัวเดียวกับ transaction หลัก และตรวจว่า `action` กับ `actor_identifier` ถูกส่งมา ไม่ใช่ปล่อยเป็นค่าว่าง

**Q: หน้าเว็บได้ 401 ทั้งที่ token ยังไม่หมดอายุ?**

👉 **วิธีแก้:** ตรวจว่า `JWT_SECRET` ตรงกันทุก replica และ token ออกโดย backend ชุดเดียวกัน ถ้าเพิ่งเปลี่ยนคีย์ ทุก token เดิมใช้ไม่ได้ทันที

**Q: ข้อมูลที่ลบแล้วยังแสดงในบางหน้า?**

👉 **วิธีแก้:** ค้นหา query ที่หน้านั้นใช้ แล้วเติม `deleted_at IS NULL` ถ้าเป็น query ใหม่ ให้คัดลอกเงื่อนไขจาก query เดิมใน service เดียวกัน

**Q: SSE ไม่ส่ง badge แต่ push ยังเข้า?**

👉 **วิธีแก้:** hub อาจเชื่อม LISTEN ไม่ได้ตอน start ซึ่งไม่ทำให้แอปล่ม ให้ตรวจ log ของ backend และตรวจว่า channel ตรงกับ migration 020 ระหว่างนั้น badge จะอัปเดตด้วยการ poll

**Q: งานนำเข้าค้างที่ QUEUED ไม่มีใครประมวลผล?**

👉 **วิธีแก้:** ตรวจว่า `worker` รันอยู่ และตั้ง `queue_name` เป็น `arq:queue:import` ถ้า worker อีกตัวกินงานนี้ งานจะถูกทิ้งโดยไม่มี error ที่ API

**Q: เพิ่มตารางใหม่แล้วเทสต์ล้างข้อมูลไม่ครบ?**

👉 **วิธีแก้:** เพิ่มชื่อตารางใน `_TABLES` ของ `backend/tests/conftest.py` ที่เดียวคุมทั้งการล้างและการตรวจว่า schema ครบ

**Q: ต้องแก้ `docs/system_prompt.md` ไหมเมื่อเพิ่มฟีเจอร์?**

👉 **วิธีแก้:** แก้เมื่อกฎของโปรเจกต์เปลี่ยน ไม่ใช่ทุกฟีเจอร์ คำอธิบายพฤติกรรมให้อยู่ในคู่มือชุดนี้ และกฎที่บังคับใช้ให้อยู่ใน `docs/rules/`

บทที่เกี่ยวข้อง: [การยืนยันตัวตนและสิทธิ์](auth-and-rbac.md) · [โครงสร้างฐานข้อมูล](database-schema.md) · [งานเบื้องหลัง การแจ้งเตือน และ push](background-jobs-and-push.md) · [มาตรฐานการเขียนโค้ด](coding-standards-rules.md)
