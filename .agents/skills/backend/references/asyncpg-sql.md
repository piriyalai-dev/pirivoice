# asyncpg และ SQL — กฎที่โปรเจกต์นี้ใช้จริง

ทุก query ใน `backend/services/` เป็น raw SQL ผ่าน asyncpg ไม่มี ORM
กฎด้านล่างคือรูปแบบที่ผ่านการใช้งานจริงและมีเทสต์คุมพฤติกรรมไว้

## Parameter numbering

- **`$n` เริ่มที่ `$1` และเรียงต่อเนื่องเสมอ** แม้ค่าบางคอลัมน์จะมาจาก `SELECT`
  ไม่ใช่จาก Python ก็ตาม asyncpg นับ placeholder จากข้อความ SQL ไม่ใช่จากจำนวน
  ค่าที่ส่งเข้ามา

  ```sql
  INSERT INTO notifications (user_id, group_type, ...)
  SELECT user_id, $1, $2, ...          -- $1 = group_type (param แรก)
  FROM students
  WHERE ... AND ($8::int IS NULL OR user_id <> $8)
  ```

- **ห้ามใช้ `$1` ตัวเดียวกับสองคอลัมน์คนละชนิด** `VALUES ($1, $1)` ทำให้เกิด
  `AmbiguousParameterError: inconsistent types deduced for parameter $1`
  ใช้ `VALUES ($1, $2)` และนับจำนวนให้ตรงกับคอลัมน์

- **recursive CTE:** cast parameter ใน non-recursive term เพราะบริบทยังไม่รู้ชนิด
  คอลัมน์ ไม่งั้น join ปลายทางจะเจอ `operator does not exist: integer = text`

  ```sql
  WITH RECURSIVE chain(id, depth) AS (
      SELECT $1::integer, 0
    UNION ALL
      SELECT c.parent_id, chain.depth + 1 FROM comments c JOIN chain ON c.id = chain.id
  )
  ```

- **`SELECT DISTINCT`/`GROUP BY` ที่มี parameter ใน select-list:** cast ทุกตัว
  `$1::varchar`, `$6::int`, `$9::text` — DISTINCT ทำให้ asyncpg ต้อง resolve ชนิด
  เอง ไม่ได้พึ่ง target column ของ INSERT

- **`$1` ตัวเดียวใช้ซ้ำหลายสาขาโดยเจตนาได้** เช่น `UNION ALL` 4 สาขาที่ส่ง `user_id`
  เดียวกัน แต่ต้องใส่คอมเมนต์กำกับ ไม่งั้นคนถัดไปจะนึกว่าเป็นพิมพ์ผิดแล้ว "แก้" ให้พัง

## ตรวจจำนวน parameter

- สำหรับ SQL ที่ประกอบจาก fragment ของ service ตรวจชุดเลข placeholder ตาม
  [แนวทางที่ใช้ร่วมกัน](shared.md#dynamic-sql-and-asyncpg-types) การแปลงเป็น set
  รองรับการใช้ `$1` ซ้ำ และจับเลขที่ขาดหายระหว่างทาง

  ```python
  import re

  def _assert_placeholders(sql: str, params: list) -> None:
      indexes = {int(match) for match in re.findall(r"\$(\d+)", sql)}
      expected = set(range(1, len(params) + 1))
      assert indexes == expected, f"SQL uses {sorted(indexes)}, expected {sorted(expected)}"
  ```

- วาง assert ไว้ **ต่อคิวรี** ไม่ใช่ต่อการเรียก helper — helper ที่ถือทั้ง `count_sql`
  และ `rows_sql` ต้องตรวจแยกสองรอบ
- error `the server expects N arguments for this query, M were passed` ให้อ่านว่า
  "จำนวน args ไม่ตรงกับคิวรีใดคิวรีหนึ่ง" แล้วตรวจชุด `$n` ของแต่ละคิวรี
  ไม่ใช่ไปหาว่าลืมส่งตัวไหน

## Dynamic WHERE และ SET

- **สร้างเงื่อนไขกับ params พร้อมกันในสาขาที่ใช้** อย่าสร้าง `visible_cond` ไว้ล่วงหน้า
  แล้วทิ้งเมื่อ branch ไม่ได้ใช้ — parameter ที่ค้างจะทำให้
  `IndeterminateDatatypeError: could not determine data type of parameter $1`

- **PATCH:** ใช้ `req.model_dump(exclude_unset=True)` และจอง `$1` ไว้ `WHERE id`
  field แต่ละตัวเริ่มที่ `len(params) + 1` ก่อน append

  ```python
  params = [issue_id]
  sets = []
  for col, value in data.items():
      params.append(value)
      sets.append(f"{col} = ${len(params)}")
  sql = f"UPDATE issues SET {', '.join(sets)}, updated_at = NOW() WHERE id = $1"
  _assert_placeholders(sql, params)
  ```

- **helper ที่รับสองคิวรี (นับ + ดึงแถว) ต้องมีสองชุดพารามิเตอร์** — `$n` ของแต่ละ
  คิวรีเป็น namespace ของตัวเอง:

  ```python
  async def _envelope(conn, *, count_sql: str, count_params: list,
                      rows_sql: str, rows_params: list,
                      limit: int, offset: int) -> dict:
  ```

  รวมเป็น `params` ชุดเดียวเมื่อไหร่ จะได้ `InterfaceError` ที่ชี้ผิดที่ทันที

## ชนิดที่ asyncpg ไม่แปลงให้

- **`jsonb` คืนเป็น `str`** ไม่ใช่ dict/list (asyncpg ไม่ลง codec ให้) ต้องเช็คก่อนใช้:

  ```python
  if isinstance(raw, str):
      try:
          raw = json.loads(raw)
      except ValueError:
          raw = []
  items = list(raw or [])
  ```

  เขียนแบบนี้กันได้ทั้ง DB จริง (string) และ mock ในเทสต์ (list) — ถ้าลืม
  `list("[]")` จะได้ `['[', ']']` และ `audit["old_values"]["title"]` จะเป็น
  `TypeError: string indices`

- **คอลัมน์ชนิด `"char"` คืนเป็น `bytes`** (`pg_trigger.tgenabled`,
  `pg_class.relkind`) — cast ใน SQL ไม่ใช่ `.decode()` ใน Python:

  ```sql
  SELECT tgenabled::text FROM pg_trigger WHERE tgname = $1
  ```

- **`entity_id` ชื่อเดียวกันแต่คนละชนิด:** `audit_logs.entity_id` เป็น `VARCHAR(50)`
  ส่วน `notifications.entity_id`/`bookmarks.entity_id` เป็น `INTEGER` ⇒ เขียน audit
  ต้อง `entity_id=str(event_id)` และใส่คอมเมนต์กำกับ ไม่งั้นได้
  `DataError: expected str, got int` และเทสต์ที่เทียบจะล้มทั้งที่ค่าตรงกัน

- **`str(None)` ได้ `"None"` ซึ่ง truthy** — ตอนแปลงเซลล์ Excel/import ใช้
  `str(_get(...) or "").strip()` ทุกจุด และ error ต่อแถวต้องบอกชื่อคอลัมน์
  (เช่น "เลขที่ต้องเป็นตัวเลข (ได้ค่า: 'abc')") ไม่ใช่ข้อความกลาง ๆ

## Pool มี 10 connection

`backend/main.py` สร้าง pool ด้วย `min_size=1, max_size=10` ⇒ ทั้งระบบมี connection
10 ใบ และทุก request แย่งกันใช้

- **service ที่รับ `pool` = "เปิด connection เองได้"** จึงเรียกได้เฉพาะจากชั้น router
  หรือจากที่ยังไม่ถือ connection เมื่ออยู่ลึกกว่านั้นให้ใช้เวอร์ชันรับ `conn`
- **แยกสองเวอร์ชัน** ของฟังก์ชันที่ต้องถูกเรียกซ้อน เช่น
  `term_service.get_current_term(pool)` กับ `fetch_current_term(conn)`
  ตัวในเรียกเวอร์ชัน `conn` เสมอ
- **ห้าม `asyncio.gather` ข้ามการ acquire** — connection เดียวรัน query พร้อมกันไม่ได้
  และการ acquire หลายใบพร้อมกันจะยึด pool ตามจำนวน branch
- อาการของบั๊กคลาสนี้คือ **"บาง request ค้าง บางทีก็ผ่าน"** ไม่ error ไม่ timeout ทันที
  และ integration test ที่ยิงทีละเคสจับไม่ได้
- **service ที่ไม่เปิด transaction เอง** (`notify`, `notify_bulk`, `notify_fanout`)
  รับ `conn` จาก caller เพราะถูกเรียกใน transaction ของ service อื่น — helper ที่เพิ่ม
  ต้องรับ `conn` เป็น arg แรกด้วย เช่น `_pref_allows(conn, user_id, group_type)`
  และกรองด้วย query เดียว `WHERE user_id = ANY($2::int[])` ไม่ใช่ N query
- การเพิ่มเงื่อนไขใน `notify_fanout` ให้ทำใน SQL ไม่ใช่กรองหลัง query:

  ```sql
  AND NOT EXISTS (
      SELECT 1 FROM notification_preferences p
      WHERE p.user_id = s.user_id AND p.group_type = $1 AND p.enabled = FALSE
  )
  ```

  การเพิ่ม `$1` กลาง SQL ทำให้เลข placeholder ที่เหลือเลื่อนทั้งหมด ⇒ ตรวจด้วย
  `_assert_placeholders` ทุกครั้ง

## วันที่และเวลา

- **`date` แปลงเป็น `timestamp` ด้วย TimeZone ของ session** ไม่ใช่ของไทย
  container ตั้ง `TZ=UTC` ⇒ เที่ยงคืนของ `$2::date` กลายเป็น 07:00 น. เวลาไทย
  เรื่องที่แจ้ง 06:00 น. ของวันแรกจะหลุดจากสถิติ และของวันถัดจากวันสุดท้ายจะหลุดเข้ามา
  เทสต์ที่สร้างข้อมูลกลางวันจับไม่ได้

  ```sql
  AND i.created_at >= (($2::date)::timestamp AT TIME ZONE 'Asia/Bangkok')
  AND i.created_at <  ((($3::date + 1)::timestamp) AT TIME ZONE 'Asia/Bangkok')
  ```

- **`end_date` เป็น inclusive** ⇒ ต้อง `+ 1` วันเมื่อใช้ `<`
- ตรึงด้วยเทสต์ 3 เคสเวลาไทย: `start_date` 00:30 (นับ), `end_date` 23:30 (นับ),
  `end_date + 1` 00:30 (ไม่นับ)
- `dashboard_service.py` มี `BKK` นิยามไว้ต้นไฟล์ ใช้เป็นแบบอย่างได้
- ฝั่ง frontend อย่าใช้ `new Date('YYYY-MM-DD')` — ถูกตีเป็น UTC เที่ยงคืน แล้ว format
  ในไทยจะกลายเป็นวันที่ก่อนหน้า ให้แยก string เองหรือเติม `T00:00:00+07:00`

## Pagination และ keyset cursor

- **`ORDER BY created_at` เดี่ยวไม่กำหนดลำดับ** เพราะ `CURRENT_TIMESTAMP` ของ Postgres
  คือ **เวลาเริ่ม transaction** ⇒ แถวที่ insert ใน transaction เดียวกันมีค่าเท่ากันเป๊ะ
  ⇒ `LIMIT/OFFSET` สองหน้าจะได้แถวซ้ำหรือแถวหาย
- ใส่ tie-break ที่ไม่ซ้ำเสมอ:
  `ORDER BY created_at DESC, activity_type, src_id DESC`
  (`src_id` ซ้ำข้ามตารางได้ จึงต้องมี `activity_type` คั่น)
- ตารางที่โตตลอดเวลา (`audit_logs`) ใช้ keyset cursor ไม่ใช่ `OFFSET`:
  `ORDER BY created_at DESC, id DESC LIMIT limit + 1`
  หน้าถัดไป `WHERE (created_at, id) < ($1::timestamptz, $2::uuid)`
  `has_more = len(rows) > limit`, `next_cursor = base64(isoformat|id)` เฉพาะเมื่อมีต่อ
- **index ต้องเป็น composite ตามลำดับเดียวกับ ORDER BY**:
  `CREATE INDEX ... ON audit_logs (created_at DESC, id DESC)` และ mirror ใน `init_db.py`
- cursor ที่ถอดไม่สำเร็จต้องตอบ **400 ไม่ใช่ 500** — ค่าที่พิมพ์มือ/ถูกตัดขาดเป็นเรื่องปกติ
- เปลี่ยนตัวกรอง = ทิ้ง cursor แล้วเริ่มหน้าแรก
- `total`/`pages` ต้องมาจากคิวรีเดียวกับที่ใช้กรอง และคำนวณจาก `counts` ที่มีอยู่แล้ว
  ไม่ต้อง `COUNT(*)` ซ้ำ
- เทสต์ที่จำเป็น: แถว `created_at` เท่ากัน 5 แถว + `limit=2` ต้องไล่ครบ 3 หน้าโดยไม่ซ้ำ
  ไม่หลุด · แทรกแถวใหม่ระหว่างอ่านหน้าถัดไปต้องไม่เห็นซ้ำ · cursor เสีย → 400

## ความหมายของการเขียน

- **`POST` ที่แทน "สมาชิกของชุด" ต้อง idempotent (200)** ต่างจาก "หนึ่งเสียง หนึ่งครั้ง"
  (`piri_votes` ซ้ำ = 409) bookmark ซ้ำไม่เปลี่ยนอะไร จึงไม่ควรตอบ error:

  ```sql
  INSERT INTO bookmarks (user_id, entity_type, entity_id) VALUES ($1, $2, $3)
  ON CONFLICT (user_id, entity_type, entity_id) DO UPDATE
      SET entity_type = EXCLUDED.entity_type       -- no-op เพื่อให้ RETURNING คืนแถว
  RETURNING id, (xmax = 0) AS created
  ```

  `DO NOTHING` จะคืน 0 แถวเมื่อชน จึงต้องใช้ `DO UPDATE` แบบ set ค่าเดิมทับ
  unique index ต้องมีคอลัมน์ครบตาม `ON CONFLICT` และต้องมี `entity_type` อยู่ในคีย์
  ไม่งั้นเรื่อง #7 กับบอร์ด #7 จะถือเป็นอันเดียวกัน

- **`created` ต้องแปลว่า "INSERT แถวใหม่" ไม่ใช่ "คำสั่งสำเร็จ"** — ไม่งั้นทุกคำขอ
  ที่สำเร็จจะเป็น 201 และ client ที่ใช้ 201 แสดง "เพิ่งสร้าง" จะโกหก
  ใช้ `RETURNING (xmax = 0) AS inserted` หรือแยกสาขา `if existing: UPDATE` /
  `else: INSERT` ให้ชัด และเทสต์ต้องมีทั้งเส้นทาง 201 และ 200
- อย่า denormalize ด้วยการนับก่อน-นับหลัง (`count_before != count_after`) —
  เปราะกับ concurrent request

## ข้อความและ snapshot

- **ตัดข้อความตัวอย่างด้วย `LEFT(body, 160)` ใน SQL** — `LEFT()` นับตัวอักษร
  ตาม character semantics ปลอดภัยกับภาษาไทย และไม่ลากข้อความเต็มข้ามโปรเซส
  `LEFT()` คืน `NULL` เมื่อ input เป็น `NULL` ⇒ ครอบ `COALESCE` หรือประกาศ
  `Optional[str]` ให้ตรงกัน
- เทสต์ข้อความตัดต้องใช้ข้อความไทยจริง ไม่ใช่ `'a' * 200` (1 byte = 1 ตัวอักษร
  ทำให้ทางที่ผิดผ่านหมด)
- **ชื่อ snapshot จาก `students`:** `CONCAT_WS` กับชื่อที่ว่างได้ `' '` (space)
  ซึ่ง `NULLIF(..., '')` จับไม่ออก ⇒ ใช้
  `NULLIF(TRIM(CONCAT_WS(' ', s.prefix, s.first_name, s.last_name)), '')`
  แล้ว fallback `users.full_name` (register/self-signup เก็บชื่อไว้ที่นั่น)
- เวลาที่ API คืนกับ `.isoformat()` ต่างกันได้: pydantic v2 เขียน UTC เป็น `Z`
  ส่วน Python เขียน `+00:00` — เทียบเป็น `datetime` ไม่ใช่สตริง:

  ```python
  def _as_utc(iso: str) -> datetime:
      return datetime.fromisoformat(iso.replace("Z", "+00:00"))

  assert _as_utc(body["created_at"]) == row["created_at"]
  ```
