# Audit, security และ observability — PIRIvoice

ตาราง `audit_logs` เป็นบันทึกประวัติที่ต้องอยู่ครบตลอดไป และต้องตอบได้ว่า
**ใครทำอะไร ที่ไหน นานแค่ไหน** ไฟล์นี้รวมกฎการเก็บ audit, การเพิ่ม action ใหม่,
การฝ่าฝืนกฎอย่างเปิดเผย และกับดักด้าน security/push ที่เจอจริง

## Request context กลาง

- ข้อมูล network ของทุก audit (`ip_address`, `user_agent`, `trace_id`) เก็บผ่าน
  `ContextVar` ใน `core/request_context.py` ไม่ใช่แก้ signature ทุก service
- middleware ใน `main.py` (`@app.middleware("http")`) ตั้งค่าจาก
  `request.client.host`, `request.headers.get("user-agent")`, `uuid4()` ก่อน
  `call_next` แล้ว clear หลังจบ
- `AuditLogger.log` ดึงจาก context เมื่อ caller ไม่ได้ส่งค่ามาโดยตรง ⇒ service ทุกตัว
  ได้ ip/user-agent/trace อัตโนมัติ
- งานที่ไม่ผ่าน HTTP (ARQ worker/background) ไม่มี middleware ⇒ context ว่าง
  ต้องครอบ `with audit_scope(endpoint=...)` เอง ไม่งั้นได้ sentinel
- endpoint ใน context ให้เก็บเป็น `METHOD path` จาก middleware — context ชนะค่าที่
  caller พิมพ์เอง เพราะ path จริงถูกต้องกว่า (`"POST /auth/login"` ขาด prefix `/api`)

## ความครบถ้วนของ audit

- **`AuditLogger.log()` ต้องเติมทุกคอลัมน์เองด้วย fallback chain
  `param → request context → DB → sentinel`** อย่าฝากความครบถ้วนไว้กับการที่ caller
  "ต้องจำส่ง" — ค่าที่ไม่ส่งจะกลายเป็น NULL เงียบ ๆ
- ค่าที่ derive ได้จาก DB ให้ logger หาเองพร้อม cache ต่อ request เช่น `room_id` จาก
  `students.room_id`/`rooms.owner_id` ของผู้กระทำ (1 request = 1 query)
- `execution_time_ms` วัดจาก `time.monotonic() - ctx["started_at"]`
- sentinel ที่ใช้: `'-'` (ไม่ทราบ), `{}` (ไม่มี old/new), `-1` (ไม่ระบุห้อง/ตัวตน),
  `0` (วัดเวลาไม่ได้)
- **สคีมาบังคับ `NOT NULL + DEFAULT` ทุกคอลัมน์** ⇒ call site ใหม่ที่ลืมส่งค่า
  ไม่ทำให้เกิดช่องว่างอีก
- `old_values`/`new_values` เป็น JSONB — ก่อนเทียบต้อง `json.loads()` เพราะ asyncpg
  คืนเป็น string (ดู `asyncpg-sql.md`)
- audit ทุกชนิดมี `status` (`success`/`error`) — ตัวนับ "การเข้าใช้งาน" ต้อง
  filter `status = 'success'`

## Failed login และ read audit

- **login ที่ล้มเหลวต้องถูกบันทึก** ด้วย `status="error"`, `error_detail`,
  `actor_identifier=username` แล้ว re-raise — ถ้าเจอชื่อผู้ใช้ให้ใส่ `user_id`,
  ถ้าไม่เจอให้ `user_id=None`
- dashboard `_usage()`/traffic ต้อง filter `status='success'` ไม่งั้นยอดพองด้วย
  ความพยายามที่ล้มเหลว
- **read audit เป็น best-effort:** `services/audit_service.log_read(pool, user_id,
  action, entity_type, ...)` เรียกจาก router หลัง GET สำเร็จ และครอบ `try/except`
  เงียบ — ห้ามให้ audit ล้มแล้วทำให้ request หลักพัง
- การ "เก็บทุกอย่าง" ต้องมี index ที่ตรงกับ query ก่อน: `(action, created_at)`,
  `(user_id)`, `(entity_type, entity_id, created_at)` และ mirror ใน `init_db.py`

## Audit action ใหม่ = หลายที่

- ทุกครั้งที่เพิ่ม `action="..."` ให้ grep `ACTION_LABELS` ทั้ง repo
  (`grep -rn "ACTION_LABELS" backend/ frontend/`) แล้วเติมให้ครบทุก map
- ปัจจุบันมีสองชุดที่ไม่เกี่ยวข้องกัน:
  `backend/services/dashboard_service.py` (ใช้กับ `_action_label()`) และ
  `frontend/src/views/audit/AuditLogs.vue` (`actionLabel()`)
- ทั้งคู่มี fallback (`?? action` / `if action in ACTION_LABELS`) ⇒ ไม่ throw
  ไม่มี error แต่หน้าจอโชว์ `RETIRE_ANNOUNCEMENT` ดิบ ๆ — พังเงียบที่สุด
- ใส่คอมเมนต์ไขว้กันในโค้ดทั้งสองฝั่งว่า map นี้มีคู่อีกชุด ต้องเติมทั้งคู่
- อย่าตัดสินว่า "ครบแล้ว" จากความรู้สึก ให้ grep

## การฝ่าฝืนกฎอย่างเปิดเผย

บางครั้ง requirement ของเจ้าของระบบขัดกับกฎที่เขียนไว้ (เช่น list ของ public ที่
สั่งให้คืนทั้งหมดโดยไม่ใส่ LIMIT) การทำตาม requirement ไม่ใช่ความสะเพร่า แต่ต้อง
ทำให้เห็นร่องรอย:

- ใส่ docstring ที่คิวรีนั้นอธิบายว่าไม่ใส่ LIMIT เพราะอะไร อ้างคำสั่งเจ้าของระบบ
  และระบุเงื่อนไขที่ต้องกลับมาทบทวน ("ถ้าโตถึงหลักพันต้องกลับมาคุยเรื่อง pagination")
- เขียนเทสต์ที่ตรึงเจตนา เช่นสร้าง 7 แถวแล้ว assert ว่าคืน 7 — ใครใส่ LIMIT กลับมา
  เทสต์ฟ้องทันที
- จำกัดขอบเขตให้แคบ: endpoint เดียว ข้อมูลน้อย และฝั่ง admin ยังมี pagination ครบ
  (`limit` 20/หน้า สูงสุด 200)
- เทสต์บอกว่า "พฤติกรรมคืออะไร" แต่บอก "ทำไม" ไม่ได้ — ถ้าไม่มีคำอธิบาย คนที่เจอ
  ทีหลังจะลบทั้งเทสต์และ LIMIT พร้อมกัน

## VAPID และ Web Push

- **`Vapid02.sign()` validate `sub`/`aud` เอง** — `VAPID_SUBJECT` ต้องเป็น
  `mailto:` หรือ URL และ `aud` ต้องเป็น origin ไม่มี path
- สร้าง `aud` จาก endpoint เสมอ ห้ามใช้ค่าคงที่:

  ```python
  u = urlparse(sub["endpoint"])
  headers = _vapid.sign({
      "sub": settings.VAPID_SUBJECT,
      "aud": f"{u.scheme}://{u.netloc}",
      "exp": int(time.time()) + 12 * 3600,
  })
  ```

- พิมพ์ `VAPID_SUBJECT` ผิดจะทำให้ push ทุกอันล้ม **ตอนเซ็น** ก่อนถึงขั้น HTTP
  อาการคือ "push ไม่ขึ้นเลย" ซึ่งชวนไปหาที่ FCM/เครือข่าย
- เทสต์ใช้ `jose.jwt.decode(token, pem, algorithms=["ES256"],
  audience=f"http://127.0.0.1:{port}")` — ให้ไลบรารีเป็นคน assert audience
- เทสต์ `sub` ที่ผิดต้อง assert ว่า `push_server.captured == []` ⇒ พิสูจน์ว่า
  "ล้มตอนเซ็น" ไม่มีการยิง HTTP ออกไปเลย
- ห้าม log `sub["endpoint"]` — มี token ของอุปกรณ์ ใช้ `urlparse(...).netloc`
  พอบอกผู้ให้บริการโดยไม่รั่วความลับ

## Urgency ของ push

- ใส่ `headers["Urgency"] = "high"` (RFC 8030 §5.3) ทุกครั้งที่ส่ง push ของการแจ้งเตือน
  ไม่ใช่งาน batch — ถ้าไม่ใส่จะถูกจัดเป็น `normal` และ Android Doze จะรวมไว้ส่ง
  ตอนเครื่องตื่น ดีเลย์ได้เป็นนาที
- `high` ไม่ได้ bypass Doze — Android ยังคุมด้วย FCM ของตัวเอง ต้องบอกผู้ใช้ว่า
  ช่วยได้มากแต่ไม่รับประกัน "ทันที"
- การวัด latency ฝั่งเซิร์ฟเวอร์อย่างเดียวสรุปผิด — ต้องแยก "ส่งออกแล้ว" ออกจาก
  "ถึงมือแล้ว"

## คีย์ที่อุปกรณ์ผูกอยู่

- fingerprint ของ public key ที่ใช้ตอน subscribe เก็บที่ **เครื่อง**
  (`localStorage` คีย์ `piri_push_key`) ไม่ใช่ที่บัญชี — เครื่องโรงเรียนเครื่องเดียว
  ใช้หลายคน
- `resetPushStatus()` ตอน login/logout ล้างคำเตือนได้ แต่ **ห้ามล้างคีย์**
  และเทสต์ต้อง `localStorage.clear()` เองใน `beforeEach`
- `null` (ไม่เคยบันทึก) ต้องนับเป็น "เก่า" โดยเจตนา — เครื่องที่เปิด push ก่อนมี
  ฟีเจอร์นี้คือกลุ่มที่ key rotation ทำพัง
- เขียน fingerprint **หลัง** ได้ subscription ที่เชื่อถือได้เท่านั้น ถ้า
  `unsubscribe()` + `subscribe()` แล้ว endpoint ยังเป็นตัวเดิม (เคสจริงของ Chrome)
  ให้โยน error ห้ามเขียนทับ — การเขียนทับทำลายทางกลับทางเดียวของผู้ใช้
- แยก "ไม่ตรง" ออกจาก "ไม่รู้": ถ้าโหลดสถานะไม่สำเร็จ (ออฟไลน์) ห้ามเตือน
  ไม่งั้นคำเตือนจะเด้งทุกครั้งที่เน็ตสะดุด
- ลำดับสถานะการ์ด: `ios-needs-install` → `blocked` → `stale` → `on`/`off`
  `stale` ต้องมีปุ่ม "เปิดใหม่บนเครื่องนี้" ที่มาจากการกดของผู้ใช้เท่านั้น
  (iOS ต้องการ gesture ห้ามเรียกอัตโนมัติตอน `onMounted`)

## "พังเฉพาะเครื่องที่เคยทำสำเร็จ"

- อาการที่ **เลือกเครื่อง** (เครื่องใหม่ผ่าน เครื่องเดิมล้ม) คือ churn/timing
  ไม่ใช่ค่าที่ผิด — ถ้าคีย์ decode ผิดหรือ public/private ไม่เข้าคู่ ทุกเครื่องจะล้มเท่ากัน
- `unsubscribe()` ตามด้วย `subscribe()` ติดกันทำให้ปลายทางยังประมวลผลคำสั่งลบไม่เสร็จ
  แล้วปฏิเสธคำขอที่สอง (`AbortError: Registration failed - push service error`)
- retry ต้องมีประตูแคบ: จับเฉพาะ `AbortError` + ข้อความ
  `/push service|Registration failed/i` และมีงบ ~4 ครั้ง/~5 วินาที
  ประตูกว้างจะทำให้ `NotAllowedError` (ถูกบล็อก) รอนานขึ้นเพื่อคำตอบเดิม
- ข้อความ error ต้องบอก "ทำอะไรต่อ" ไม่ใช่ "อะไรพัง" และ error ที่เราเขียนเอง
  ต้องผ่านออกไปตามเดิม ไม่ถูกแทนที่ด้วยข้อความกลาง ๆ

## ASGI: status มาก่อน body

- โปรโตคอล ASGI ส่ง `http.response.start` (มี `status`) **แล้ว** จึงส่ง
  `http.response.body` (มี payload)
- ตัวรอในเทสต์ห้ามใช้ `status is not None` เป็นเงื่อนไข "อ่าน body ได้" —
  ต้องมีธง `body_complete` จาก `not message.get("more_body", False)` และ
  `read_body(timeout)` ที่รอธงนั้น
- อาการหลอกคือ status ถูกต้องแต่ `json.loads` ได้ `JSONDecodeError` เพราะอ่านเร็วเกินไป

## สมมติฐานเรื่อง authentication

- **ชื่อ endpoint บอก "ใครเห็น" ไม่ได้บอก "ต้องล็อกอินไหม"** — `/api/events/public*`
  ยังต้องล็อกอิน (คำว่า public สื่อถึงกลุ่มผู้ใช้ ไม่ใช่กลไกยืนยันตัวตน)
- ก่อนออกแบบว่า "แนบข้อมูลที่ผูกผู้ดูได้ไหม" ให้ grep `Depends(get_current_user)`
  และ docstring หัวไฟล์ router จริง ๆ ก่อนตัดสิน
- ถ้า endpoint ล็อกอิน จะมี `user_id` ให้ `signed_media_map` ทุกครั้ง — ความปลอดภัย
  ของเนื้อหาที่ยังไม่เผยแพร่ขึ้นกับ policy ของเจ้าของรูป (`EventPolicy.assert_can_view`)
  ไม่ใช่การซ่อนฟิลด์ใน schema
- endpoint ที่ไม่แสดงรูป (เช่น `list_closing_soon_events`) ไม่ต้องแนบ แม้แนบได้ —
  ต้นทุนคิวรีบน `/api/home/summary` จ่ายทุกครั้งที่เปิดหน้าแรก

## ตัวนับและ stats

- เพิ่มคีย์ใน `stats` ต้องแก้ **3 ที่ที่ไม่มีอะไรผูกกัน**: ที่สร้าง dict, ที่รวม
  `total` ใน `drain()`, และ `_log_stats` ที่ระบุชื่อคีย์ทีละตัว
- grep ชื่อคีย์เก่าทุกตัว ไม่ใช่ grep ชื่อฟังก์ชัน แล้วแก้ให้ครบ
- assert ตัวนับในเทสต์ (`assert stats["quiet"] == 2`) — ตัวนับที่ไม่ถูก assert
  จะเงียบไปตลอด เพราะค่าปกติของมันคือ 0 ซึ่งดูเหมือน "ไม่มีของเสีย"
- ลำดับการ partition มีผลต่อความหมาย: `no_device` → `stale` → `quiet`
  ⇒ `quiet` นับเฉพาะแถวที่ถ้าไม่ติด quiet hours จะถูกส่งจริง
