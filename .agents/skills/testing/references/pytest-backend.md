# Pytest integration tests (backend)

เทสต์ backend เป็น integration-style: Postgres จริงผ่าน `docker-compose.test.yml`, `TestClient`
ของ FastAPI, และตรวจ DB ตรงด้วย `db_pool` ไฟล์นี้เก็บกับดักที่เจอจริงในโปรเจกต์นี้

## Fixture และ DB isolation

- `test_db_url` (session-scoped): สร้าง DB ชื่อสุ่ม `test_db_<uuid>` ผ่าน sys DB → รัน `init_db`
  → yield URL → drop ตอนจบ อย่าใช้ `db_pool` แบบ session-scoped ที่ผูก event loop หนึ่งตัว
  แล้วถูกใช้จาก async fixture อีก loop (อาการ: `Task attached to a different loop`)
- `client` (function-scoped): เปลี่ยน `settings.DATABASE_URL = test_db_url` **ก่อน**
  `with TestClient(app)` แล้วคืนค่าเดิมหลังจบ — pydantic-settings v2 assign field ได้
- `clean_database` (function-scoped, autouse): `TRUNCATE ... CASCADE` ตาราง master
  **ต้องเพิ่มตารางใหม่ทุกครั้งที่สร้างตาราง** ไม่งั้นเทสต์ถัดไปเห็นข้อมูลค้าง
- test function เป็น `async def` + `@pytest.mark.asyncio` และใช้ `db_pool` fixture
  อย่าเอา `run_until_complete` มาปนกับ sync `TestClient`

## TestClient เปิด lifespan = `init_db` รันซ้ำ

- `client` fixture เปิด `TestClient(app)` ⇒ FastAPI lifespan วิ่ง `init_db` อีกครั้ง
- seed แบบ `if COUNT(*) == 0` (idempotent สำหรับ prod) จะเห็นตารางว่างหลัง `clean_database`
  แล้ว **insert seed ใหม่ทับลงไป** ⇒ เทสต์ที่คาดจำนวนแถวได้ seed ปนเข้ามา
- กฎ: เทสต์ที่อ่านตารางที่ `init_db` seed ไว้ ต้องเคลียร์ตารางนั้นใน fixture ของตัวเองก่อน insert
  เช่น `DELETE FROM announcements WHERE deleted_at IS NULL` — ห้ามเดา count จาก schema seed
- อย่าลืมใส่ตารางที่ seed ใหม่ลงใน TRUNCATE list ของ `clean_database` ด้วย

## Fixture สร้าง record จริง ไม่ใช่แค่สิทธิ์

- `admin_user` เรียก `register_user` ซึ่งสร้างทั้ง row ใน `users` และ `students`
  ⇒ เทสต์ที่ assert `count(*) == 1` หลัง import จะได้ 2
- assert แบบ scope เป้าหมายเสมอ:
  `SELECT count(*) FROM users WHERE username = '47001'` หรือ `WHERE student_id IN (...)`
  หรือ `JOIN rooms` เพื่อกรอง row ระดับโรงเรียน (`room_id IS NULL`) ออก
- ระวัง `students.student_id VARCHAR(10)` — `f"ID{username}"` ที่ยาวเกิน 10 ตัวจะได้
  `StringDataRightTruncationError` ไม่ใช่ assertion failure

## Deep DB verification

- ห้าม copy query ของ service มาตรวจซ้ำ — นั่นคือการตรวจ "ด้วยวิธีเดียวกัน" ไม่ใช่ตรวจอิสระ
- ใช้รูปแบบที่ต่างกัน: service ใช้ `EXISTS + MAX(id)` → เทสต์ใช้ correlated subquery
  `(SELECT deadline FROM issue_countdowns WHERE ... ORDER BY id DESC LIMIT 1) < NOW()`
- สร้าง scenario ที่ทำให้กฎ "มองเห็นได้": ให้เรื่องหนึ่งมี countdown 2 แถว —
  อันเก่าเลยกำหนด + อันใหม่ยังไม่เกิน (ยืดเวลา) ⇒ ต้อง NOT overdue;
  implementation ที่นับ "countdown ไหนเกินก็ได้" จะติดเป็น overdue และถูกจับ
- trend รายวัน: อย่า assert `trend[-1]['count'] == N` (ข้ามเที่ยงคืน `Asia/Bangkok` แล้ว flaky)
  ใช้ `sum(t['count'] for t in trend) == N`
- soft delete ต้อง assert `deleted_at IS NOT NULL` จาก DB จริง ไม่ใช่แค่ response

## Pagination และ search

- `COUNT(*) OVER()` ให้ total ถูกเฉพาะเมื่อมีแถว return; ถ้า `offset` เลยข้อมูล แถวว่าง
  ⇒ อ่าน total ไม่ได้และคืน 0 ผิด
  - ใส่ `COUNT(*) OVER() AS total_count` ใน query หลักเมื่อมีแถว
  - ถ้า `rows` ว่าง ให้ `SELECT COUNT(*) ... WHERE <where เดิม>` ด้วย `filter_params = list(params)`
    ก่อน append limit/offset
- เปลี่ยน response จาก `list[IssueOut]` เป็น envelope `{items,total,page,page_size,pages}`
  ต้องไล่แก้ **ทุกจุด** ที่ assert `res.json()` เป็น list → `res.json()["items"]`
- search ต้องหนี wildcard: `_escape_like(s)` แทน `\` → `\\`, `%` → `\%`, `_` → `\_`
  แล้ว `ILIKE $n ESCAPE '\'`; ไม่งั้น `q=%` จับทุกเรื่อง
- `q.split()` ทุกคำด้วย AND, OR ข้าม 6 ฟิลด์ (title/description/room/reporter_room/
  reporter_name/assignee_name) และวางหลัง visibility condition กันค้นข้ามระดับ
- sort: `ORDER BY i.created_at {ASC|DESC}, i.id {ASC|DESC}` — เติม `i.id` รองเสมอ
  เพราะ timestamp ซ้ำกันได้; router ใช้ `Query(pattern="^(asc|desc)$")` ให้ 422 เอง
- เทสต์ที่ต้องมี: wildcard escape (`q=%` เจอเฉพาะเรื่องที่มี `%` จริง), search ไม่รั่วข้ามระดับ,
  offset เกิน → `items == []` แต่ `total` เท่าเดิม

## Migration mutation tests และ schema ที่ใช้ร่วมกัน

- `conftest` สร้าง DB **ครั้งเดียวต่อ session** ⇒ เทสต์ที่ DROP ของที่ migration สร้างต้อง
  คืน schema เป็นเวอร์ชันล่าสุดก่อนจบ:
  `importlib.import_module("migrations.NNN_...")` แล้ว `await mod.upgrade(conn)`
- ไฟล์ที่ `DROP` ตารางจริงต้องอยู่ท้ายไฟล์ และ **ห้าม assert ผลข้ามไฟล์**
  (ไฟล์ที่ล้มทีหลังจะชี้ผิดที่ ไม่ใช่ไฟล์ที่ก่อ)
- ถ้า migration ใหม่ "ห่อ" พฤติกรรมของเก่า (เช่นเปลี่ยน trigger) เทสต์ของเก่าต้อง
  `upgrade()` ตัวใหม่ซ้ำก่อน assert และเตรียมข้อมูลให้ครบ (`_give_device()`)
- `conftest.py` กลืน exception ของ `init_db` แล้ว print เฉย ๆ ⇒ ความพังของการตั้ง schema
  ไม่โผล่เป็น error ที่จุดนั้น อย่าพึ่ง log ให้ตรวจ schema เองเมื่อสงสัย

## SSE และ stream ที่ไม่มีวันจบ

- `TestClient` (`starlette/testclient.py`) สะสม body ใน `io.BytesIO` และปล่อยหลัง
  `more_body=False` เท่านั้น; httpx `ASGITransport` ก็ทำแบบเดียวกัน
  ⇒ generator ที่วนไม่จบทำให้ `__enter__` ไม่มีวันคืนค่า = **ค้าง** ไม่ใช่ช้า
- แยก "ค้าง" จาก "ช้า": ดู `wchan` ของทุก thread ใน `/proc/<pid>/task/*/wchan` —
  ถ้าเป็น `futex_wait_queue` ทั้งหมดและ `cpu_ticks` ไม่ขยับ = ค้าง
- วิธีที่ถูก: ขับ ASGI app ตรง ๆ ด้วย `scope`/`send`/`receive` ที่สร้างเอง
  รัน `app(...)` เป็น task แล้วอ่าน message จาก `asyncio.Queue` ทีละก้อน
- จำลอง disconnect ด้วย `{"type": "http.disconnect"}` — เป็นเส้นทางจริงผ่าน
  `listen_for_disconnect` ของ Starlette ⇒ task group ถูก cancel ⇒ `finally` ของ
  async generator ทำงาน ใช้พิสูจน์ว่า `hub.unsubscribe()` ถูกเรียกจริง
- fixture ต้องยัด `db_pool` ของเทสต์เข้า `app.state.db_pool` (เท่ากับที่ lifespan ทำ)
  เพราะ `get_db_pool` คือ `return request.app.state.db_pool`
- เก็บเป็น `_SseSession` + context manager `open_stream()` ที่ `aclose()` แล้วรายงาน
  `closed_gracefully` ⇒ อ่าน frame ได้ทีละ frame อย่าง deterministic

## External effects: monkeypatch กับของจริง

- ทุกฟังก์ชันที่ถูก `monkeypatch` ในเทสต์ต้องมีเทสต์อย่างน้อย 1 ตัวที่รันของจริง:
  `grep -rn "_send_one" backend/tests/` — เจอแต่ `monkeypatch.setattr` = ยังไม่มีเทสต์จริง
- รันของจริงโดยไม่ออกอินเทอร์เน็ต: `ThreadingHTTPServer` ผูก `127.0.0.1:0` (ขอ port ว่างจาก OS)
  เก็บ `{path, headers, body}` แล้วปล่อยผ่านฟังก์ชันจริงทั้งเส้น
  ตั้ง `daemon_threads = True` ไม่งั้นเทสต์ค้างตอน teardown
- พิสูจน์การเข้ารหัสด้วย round-trip เท่านั้น: สร้างคู่กุญแจฝั่งเบราว์เซอร์
  (`ec.generate_private_key(SECP256R1())` + `os.urandom(16)`) แล้ว
  `http_ece.decrypt(body, private_key=..., auth_secret=raw_auth, version="aes128gcm")`
  — ไม่ต้องส่ง `dh` เพราะ decrypt อ่าน `keyid` จาก header เอง
- `auth_secret` ต้องเป็น bytes ดิบ ไม่ใช่ base64; เก็บ raw ไว้คู่กับ base64 ที่ส่ง
- ต้องมีเทสต์ว่า `keyid` เปลี่ยนทุกครั้ง กันบั๊ก reuse ephemeral key
- ตรวจสคริปต์ผลิตคีย์ด้วยของจริง: โหลด `generate_vapid_keys.py` ด้วย `importlib`
  แล้วใช้ `_b64url`/`_raw_public` ตัวเดียวกับที่มันเขียนลง `.env`

## Auth tests: 401 มาจากไหน

- `get_current_user` โยน 401 เองเมื่อไม่มี auth header เลย และคืน `{"user_id": None}`
  เงียบ ๆ เมื่อเรียกด้วย `X-API-Key` ⇒ เทสต์ "ไม่มี header → 401" ผ่านโดยไม่แตะ guard ของเรา
- เทสต์ที่รับน้ำหนักคือเทสต์ที่ยิงด้วย `X-API-Key` — พิสูจน์แล้วว่าถอด `_ensure_user`
  ออก เทสต์นี้ล้ม ส่วนเทสต์ "ไม่มี header" ยังผ่าน
- mutation เดียวกันให้ผลต่างกันในแต่ละ route: เขียน `user_id = NULL` → FK violation → 500;
  route ที่อ่านค่าอย่างเดียวอาจได้ 200 พร้อมค่า 0 ซึ่งแย่กว่า 500 เพราะดูเหมือนสำเร็จ
- ก่อนเขียนเทสต์ 401 ให้ถามก่อนว่า "401 นี้มาจากโค้ดเราหรือ framework" — ตอบไม่ได้เทสต์ไม่มีค่า

## Feature switches และ cache ระดับโมดูล

- ฟีเจอร์ที่มีสวิตช์ปิดฉุกเฉิน (คีย์ว่าง = ปิดทั้งระบบ) จะออกประตูแรกก่อนถึงโค้ดที่ทดสอบ
  ⇒ เทสต์ที่ assert ผลว่าง ๆ "ผ่าน" โดยไม่ได้ทดสอบอะไร
- ใส่ autouse fixture ที่ตั้งค่าให้เปิด และ reset cache ทั้งสองทาง:
  ```python
  @pytest.fixture(autouse=True)
  def vapid_configured(monkeypatch):
      monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY", "test-public-key")
      monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", "test-private-key")
      push_service._reset_vapid_cache()
      yield
      push_service._reset_vapid_cache()
  ```
- cache ระดับโมดูลต้องมีทาง reset สำหรับเทสต์เสมอ ไม่งั้น fixture ที่ตั้งค่าใหม่ไม่มีผล
- ต้องมีเทสต์ที่จงใจปิดสวิตช์แยก (`enabled=false`, `public_key=""`) เพื่อยืนยันว่าสวิตช์ยังทำงาน

## Mutation discipline (backend)

- พิสูจน์ความมีฟันด้วยการย้อนโค้ดจริง:
  ```bash
  git stash push <ไฟล์ที่แก้> -m "mutation: pre-fix"
  docker compose -f docker-compose.test.yml run --rm test_runner \
      sh -c "python -m pytest -q /app/tests/<ไฟล์> -k 'T20'"
  git stash pop
  ```
  ต้องเห็น FAILED ก่อน และ PASS หลัง — ถ้าไม่มีตัวไหน FAIL แปลว่ายังไม่มีเทสต์สำหรับบั๊กนั้น
- mutation ต้อง faithful: ถ้าถอดเงื่อนไข `AND user_id = $1` ต้องถอด argument ที่ไม่ใช้ออกด้วย
  ไม่งั้นเทสต์ล้มเพราะจำนวน `$` ไม่ตรงกับ params ไม่ใช่เพราะช่องโหว่
- อ่านข้อความ assert จริง: ต้องล้มเฉพาะเทสต์ที่ควรรับ และข้อความตรงกับกลไกที่ตั้งใจ
  ถ้าเข้าเงื่อนไขไม่ครบ ให้ถือว่า mutation ยังไม่ถูก ไม่ใช่ "เทสต์จับได้แล้ว"
- เขียนข้อความ assert ให้บอกกลไก เช่น `"B ลบของ A ได้ ⇒ ช่องโหว่"` ไม่ใช่แค่ `assert 1 == 0`
- ถ้า mutant "ไม่ระเบิด" ให้สงสัย mutant ก่อน: การเปิด connection ต้องดึง DSN จาก
  `conn.get_settings()` (`postgresql://{st.user}:{st.password}@{st.host}:{st.port}/{st.database}`)
  ไม่ใช่ `settings.DATABASE_URL` — `conftest` คืนค่าเดิมก่อน `yield` และ Postgres NOTIFY
  แยกตามฐานข้อมูล ⇒ สัญญาณของ mutant ไปลงที่ที่ไม่มีใครฟัง
- เคสที่ "หายไปทั้งก้อน" คือเคสที่มีฟัน: บั๊กตระกูลกุญแจหายจะเห็นผลเมื่อ **ไม่มีใบที่ถูกต้อง
  เหลืออยู่ในกลุ่มเลย** ไม่ใช่เมื่อมีใบหนึ่งผิด

## Error branches

- ถ้าเทสต์ทุกตัวของโมดูลต้อง "เตรียมของให้สำเร็จ" ก่อนเสมอ ⇒ สาขา error ยังไม่ถูกทดสอบ
- เขียนเทสต์ที่บังคับให้สาขา error ทำงาน: DSN ชี้พอร์ตปิด (`127.0.0.1:1`) + `await asyncio.sleep(0.5)`
- ฟังก์ชันที่รับ event/state ควรรับเป็น argument (`lost: asyncio.Event`) ไม่ใช่อ่าน attribute
  ซ้ำเอง — ตัวแปรที่ assert ผ่านมาแล้วเท่านั้นที่ type checker รับประกันให้
- ระวัง task ที่ตายแล้วถูก `await` ตอน shutdown (`stop()` ทำ `await self._supervisor`)
  ⇒ ขยะของ task re-raise ออกมาทำให้ lifespan ล้ม ซึ่งเป็นอาการที่ห่างจากสาเหตุเดิม
