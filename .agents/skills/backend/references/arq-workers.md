# ARQ workers และงานพื้นหลัง — PIRIvoice

worker รันด้วย `python -m arq workers.<name>.WorkerSettings` แยก entrypoint จาก API
⇒ ไม่สืบทอด logging, lifespan หรือ request context ของ `main.py`
ไฟล์นี้รวมกฎที่ทำให้งานไม่หายเงียบ และวิธีตรวจสอบเมื่อสงสัยว่าคิวมีปัญหา

## Queue isolation — กฎที่สำคัญที่สุด

- **ARQ ใช้ `arq:queue` เป็นชื่อคิวเริ่มต้นเมื่อ `WorkerSettings` ไม่ตั้ง `queue_name`**
  และดึงงานจาก Redis list แบบ atomic ⇒ งาน 1 ชิ้นไปถึง worker เพียงตัวเดียว
- worker สองตัวที่ใช้ `REDIS_URL` เดียวกันและไม่ตั้งชื่อคิวจะแชร์คิวเดียวกัน
  ตัวที่ไม่รู้จักฟังก์ชันจะ log `function ... not found` แล้ว **ทิ้งงานถาวร**
- อาการที่ผู้ใช้เห็น: `POST /api/start-import-job` ตอบ **200**, DB ขึ้น `QUEUED`,
  ไม่มี error ที่ไหน แต่ครูรอแล้วงานไม่จบ — หรืองานสำเร็จแค่ครึ่งเดียวแบบสุ่ม
- **ตั้ง `queue_name` ที่ `WorkerSettings` ทุกตัว และผู้ส่งระบุ `_queue_name=`**

  ```python
  enqueue_job("process_student_import", job_id, _queue_name=IMPORT_QUEUE)
  ```

- ชื่อคิวเป็น "คู่ที่ต้องตรงกัน" ⇒ เก็บที่แหล่งเดียว `core/queues.py`
  แล้วให้ทั้งผู้ส่งและผู้รับ import (service ห้าม import worker ตาม layering
  จึงวางไว้ `core/` ไม่ใช่ในไฟล์ worker)
- cron ไม่ต้องระบุคิวเอง — ARQ ยัดเข้าคิวของ worker ตัวนั้นตาม `queue_name` อยู่แล้ว
- เพิ่ม worker ใหม่ = ตั้ง `queue_name` เสมอ ไม่ใช่ปล่อย default
- **เทสต์ต้องผูกสองฝั่ง ไม่ใช่เทสต์แค่ว่า "ค่าต่างกัน":** monkeypatch
  `create_arq_redis` เป็น fake ที่ดัก `_queue_name` แล้ว assert ว่าผู้ส่งยิงเข้าคิว
  เดียวกับที่ผู้รับฟัง
- ใช้ `getattr(WorkerSettings, "queue_name", default_queue_name)` ในเทสต์ —
  "ไม่มี attribute" กับ "มีแต่ค่าเป็น default" ให้ผลเหมือนกันเป๊ะในรันไทม์
- พิสูจน์ว่าเทสต์จับบั๊กได้จริง: stash เฉพาะไฟล์ที่ซ่อม (ไม่ stash เทสต์) แล้วรันซ้ำ
  ต้องเห็น fail — เทสต์ที่ผ่านทั้งโค้ดพังและโค้ดดีไม่มีค่า

## Health-check key ไม่ใช่หลักฐานการตั้งค่า

- `arq:queue:<ชื่อ>:health-check` หายหลัง deploy **ไม่ใช่**สัญญาณว่า worker พัง
  หรือตั้งคิวผิด
- ARQ เขียน key ครั้งเดียวตอนสตาร์ท เพราะ `record_health()` early-return ถ้า
  `now - _last_health_check < health_check_interval` (default 3600 วิ)
  และ `close()` ลบ key ตอนปิดอย่างสุภาพ
- ระหว่าง rolling update ถ้า `close()` ของ worker เก่ามาลบหลังการเขียนครั้งเดียว
  ของตัวใหม่ key จะหายไปนานถึง 1 ชั่วโมง โดย worker ทำงานปกติ 100%
- หลักฐานที่เชื่อได้ เรียงจากตรงที่สุด:
  1. อ่านจาก container ที่รันอยู่:
     `docker exec <ctr> python -c "from workers.push_worker import WorkerSettings as S; print(S.queue_name)"`
  2. ผู้ส่ง: `grep _queue_name /app/services/import_service.py`
  3. คิว default ต้องไม่มี: `redis-cli EXISTS arq:queue` → ต้องเป็น `0`
  4. พิสูจน์เชิงหน้าที่: ยิงงานจริงแล้วเห็นมันจบ
- `docker exec` ไม่ส่ง stdin ถ้าไม่ใส่ `-i` ⇒ `docker exec X python - <<'PY'`
  จะเงียบไม่มี output ใช้ `docker cp` + `python /tmp/x.py` พร้อม `-e PYTHONPATH=/app`
- ARQ log สองบรรทัดต่อหนึ่งเหตุการณ์ (formatter ของตัวเอง + stdlib) ⇒
  `grep -c 'Starting worker'` ได้ 2 ทั้งที่สตาร์ทครั้งเดียว อย่าอ่านเป็นรีสตาร์ท

## Logging ใน worker

- **worker ไม่ได้เรียก `logging.basicConfig`** เพราะไม่ได้ import `main.py` หรือ
  `core/init_db.py` ⇒ root logger ไม่มี handler ⇒ Python ใช้ `logging.lastResort`
  ซึ่งปล่อยเฉพาะ WARNING ขึ้นไป และ **`logger.info` ถูกทิ้งเงียบ ๆ**
- ระดับ log ที่ตั้งในโค้ด (`level=INFO`) ไม่มีความหมายถ้าไม่มี handler
- worker ทุกตัวต้องประกาศเองที่หัวไฟล์ พร้อมคอมเมนต์กันคนรุ่นหลังลบ:

  ```python
  logging.basicConfig(level=logging.INFO,
      format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
  ```

- กระบวนการที่รันด้วย entrypoint คนละตัว (`main.py` / `arq` / cron script)
  ไม่สืบทอด logging config กัน — ตั้งใหม่ทุกตัว
- บรรทัด log ที่รวม `stale`/`dropped`/`skipped` ไว้ห้ามตัดออก แม้ดูรก —
  มันคือบรรทัดเดียวที่ตอบว่า "มีอะไรเสียหายถาวรไหม"
- วิธีตรวจว่าตาบอด: `docker service logs <svc> | grep -c '📤'` = 0 ทั้งที่มีของไหลผ่าน
  ⇒ ให้สงสัย logging ก่อนสงสัย logic

## Job state และ recovery

- `RESTARTABLE_STATUS = {PENDING, FAILED}` เท่านั้น — **อย่าใส่ `QUEUED`**
  ไม่งั้นกด "เริ่มงาน" ซ้ำบน job ที่ยังไม่ถูก claim จะ enqueue ซ้ำ (race กับ worker)
- กรณี Redis หายแล้ว job ค้าง `QUEUED` ให้ `recover_stuck_jobs` ที่ worker startup
  ครอบ `status IN ('PROCESSING', 'QUEUED')` + `updated_at < NOW() - INTERVAL '35 minutes'`
  → reset เป็น `QUEUED` + re-enqueue
- claim ต้อง idempotent ด้วย `FOR UPDATE` + ตรวจ status ⇒ re-enqueue ซ้ำปลอดภัย
- `recover_stuck_jobs` เป็นการกู้หลังเหตุเท่านั้น ไม่ใช่ทางแก้ปัญหา queue isolation

## ประตูของคิวต้องอยู่ตอนเข้าคิว

- **คิว FIFO ที่มีงาน "ทำไม่ได้" ปนอยู่จะท่วมจนของที่ทำได้หมดอายุ** — worker หยิบ
  ตาม `ORDER BY id` ทีละ batch งานที่ไม่มีปลายทางจึงกินหัวคิว และของจริงถูกทิ้ง
  เป็น `stale` ก่อนถึงคิว
- อาการคือทุกอย่าง "สำเร็จ" (claim ได้ → mark processed) สถิติดูปกติ แต่ไม่มี push
  ถึงผู้ใช้เลย — ไม่มี error แม้แต่บรรทัดเดียว
- **ย้ายประตูไปไว้ตอน insert** เช่น `push_outbox_enqueue()` ตรวจก่อนว่า
  ผู้รับมีอุปกรณ์จริง:

  ```sql
  SELECT EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = NEW.user_id)
    INTO has_device;
  IF NOT has_device THEN RETURN NEW; END IF;
  ```

- หลักทั่วไป: outbox/คิวงานที่ "หยิบแล้วไม่มีอะไรให้ทำ" ต้องกรองที่ทางเข้า
  การกรองที่ทางออกช้ากว่าเสมอ และในคิว FIFO มันทำให้ของจริงอดตาย
- **ห้าม backfill** ตอน migrate — คนที่เพิ่งเพิ่มอุปกรณ์ต้องไม่ได้ push ย้อนหลัง
  (จะกลายเป็น push storm)
- in-app notification ยังต้องได้ปกติ — ประตูนี้กันแค่ push ไม่ใช่การแจ้งเตือน
- helper สร้างอุปกรณ์ในเทสต์ (`_give_device()`) เป็นข้อกำหนดของทุกเทสต์ที่หวังผล
  จาก outbox — เทสต์ที่ลืมจะได้ `0 / 0` เพราะประตู ไม่ใช่เพราะ logic ที่กำลังตรวจ

## cron ของ ARQ ไม่ใช่ตัวจับจังหวะ

- `cron(fn, second={0, 20, 40})` จะ enqueue รอบหนึ่งก็ต่อเมื่อ heartbeat ตกลงใน
  หน้าต่าง 1 วินาทีก่อนถึง `next_run` และเมื่อยิงแล้วมันไล่ `next_run` ได้ทีละรอบ
  ไม่มี while-loop
- พอ heartbeat ห่างเกินหน้าต่าง (เกิดตอน worker ตื่นจาก sleep แล้วเจองาน)
  `next_run` จะตกหลังนาฬิกาจริง และแต่ละ heartbeat ไล่ได้ 20 วิ แต่นาฬิกาเดินไกลกว่า
  ⇒ **lag เสริมตัวเอง ไม่มีวันตามทัน** และไม่มี error
- **อย่าใช้ cron เป็นตัวกำหนดอัตราของงานที่ผู้ใช้รอผล** — เพิ่มลูปในโปรเซส worker:

  ```python
  async def _delivery_loop(ctx):
      while True:
          await asyncio.sleep(settings.PUSH_TICK_SECONDS)
          try:
              await drain(ctx)
          except asyncio.CancelledError:
              raise
          except Exception:
              logger.exception("delivery loop ล้มรอบหนึ่ง")
  ```

- `except Exception` ต้องกว้างแบบนี้ — ลูปห้ามตาย
- cron ยังเก็บไว้ แต่เปลี่ยนบทบาทเป็น "ตาข่ายกันลูปตาย" ไม่ใช่ตัวจับจังหวะ
- `shutdown()` ต้อง `task.cancel()` และกลืน `CancelledError` ของตัวเอง ไม่งั้น ARQ
  จะ log ว่า shutdown ล้มเหลวทั้งที่จบตามสั่ง
- ลูปที่รันทุก replica ปลอดภัยเมื่อ `_claim()` ใช้ `FOR UPDATE SKIP LOCKED`
  (ต่างจาก cron ที่ `unique=True` เป็น default ⇒ มีตัวเดียวทำงาน)
- อาการ "ช้า/กอง/หยุด" ที่ไม่มี error ให้ **วัดจังหวะจริงจาก log แล้วเทียบกับกริด
  ที่ออกแบบ** — กริด `:00/:20/:40` ที่หลุดคือหลักฐานชี้ไปที่ cron ทันที

## Task supervision

- task ที่ไม่ได้ถูก `await` จะกลืน exception ไว้เงียบ ๆ (เก็บที่ `task.exception()`
  แล้ว GC ทิ้ง ได้แค่ warning "Task exception was never retrieved" ตอนปิดโปรเซส)
  ⇒ `create_task()` เปล่า ๆ ไม่ใช่การเฝ้าที่ปลอดภัย
- supervisor ที่ทั้งโมดูลพึ่งพาต้องมี done-callback:

  ```python
  @staticmethod
  def _on_supervisor_done(task: "asyncio.Task[None]") -> None:
      if task.cancelled():
          return                       # ตายตามคำสั่งตอน shutdown
      exc = task.exception()
      if exc is not None:
          logger.error("supervisor ตายกลางทาง — badge จะกลับไปเป็น 30 วิ", exc_info=exc)
  ```

- ใช้ `logger.error` ไม่ใช่ `warning` — ระหว่างที่ supervisor ตาย ผู้ใช้จะเห็น
  พฤติกรรมถอยหลัง "ต้องรู้" ไม่ใช่ "ต้องสงสัย"
- `stop()` ต้องทน task ที่ตายไปก่อนแล้ว: `except asyncio.CancelledError: pass`
  ตามด้วย `except Exception: logger.debug(...)` — อย่าให้ขยะของ task ที่ตายแล้ว
  ทำให้ shutdown ของ lifespan ล้ม

## `asyncio.gather(return_exceptions=True)`

- `return_exceptions=True` **ไม่ใช่การจัดการข้อผิดพลาด** มันแค่ย้ายที่ที่ exception
  โผล่ — ถ้า task มี "กุญแจ" ที่ต้องใช้จับผล (`outbox_id`, request id, user id)
  การปล่อยให้ exception แทน tuple = **ทำกุญแจหาย**
- รูปที่พัง:

  ```python
  async def one(g, sub, payload):
      async with sem:
          status = await send(client, sub, payload)
      return g, sub, status              # send() โยน → บรรทัดนี้ไม่ทำงาน
  ```

  ฝั่งจับผลได้ `BaseException` ไม่รู้ว่าเป็นแถวไหน จึงเขียน `outbox_id: None`
  แล้วมี `if r["outbox_id"] is None: continue` ทิ้งมันเงียบ ๆ ⇒ แถวค้าง `processing_at`
  ตลอดไป

- จับ **ที่ตัวห่อ task** และคืนสถานะล้มเหลวที่มีเจ้าของ:

  ```python
  async def one(g, sub, payload):
      try:
          async with sem:
              status = await send(client, sub, payload)
          return g, sub, status
      except Exception:
          logger.exception("sender โยน exception (outbox=%s sub=%s host=%s)",
                           g["meta"]["outbox_id"], sub["id"],
                           urlparse(sub["endpoint"]).netloc)
          return g, sub, None            # _classify(None) == "retry"
  ```

- `return g, sub, None` คือหัวใจ — ล้มเหลวแบบมีตัวนับและมีเจ้าของ ไม่ใช่ไม่มีสถานะ
- ลบสาขา `outbox_id is None` ที่ทิ้งผลทิ้ง; สิ่งที่เหลือใน `BaseException` คือ
  `CancelledError` ซึ่งต้อง `raise` ทะลุผ่าน ไม่ใช่กลืน (กลืนแล้ว lifespan รอค้าง)
- exception ที่ไม่รู้ว่าเป็นของแถวไหนให้ล้มเสียงดัง อย่าเดาเป็น `None`
- ถ้า `_send_one` catch แค่ `httpx.HTTPError` อย่าลืมว่า error จาก crypto
  (`binascii.Error` จาก `_decode_key()`) ไม่ได้อยู่ในตระกูลนั้น — ต้องครอบที่ตัวห่อ

## การจำแนกผลลัพธ์

- **ห้ามเข้ารหัสแบบ negative เมื่อแต่ละคลาสมี side effect:**
  `elif cls != "gone": failed.add(...)` ทำให้สาขา `gone` หายไปทั้งสาขา ⇒
  subscription ที่ได้ 404/410 ไม่เคยถูกลบ ⇒ ระบบยิงไปหาปลายทางที่ตายแล้วทุกครั้ง
  ตลอดไป
- เขียนครบทุกสาขาและคอมเมนต์ว่าทำไมต้องมี:

  ```python
  if cls == "ok":
      ok_sub_ids.add(sub["id"])
  elif cls == "gone":
      dead_sub_ids.add(sub["id"])       # ต้องเก็บไว้ลบ ไม่ใช่ปล่อยผ่าน
  else:
      failed_sub_ids.add(sub["id"])
  ```

- negative encoding เหมาะกับ "ค่าตั้งต้นที่ไม่ต้องทำอะไร" เท่านั้น
- ตัวนับที่เป็น 0 ไม่ต่างจาก "ไม่มีของเสีย" ในสายตาคนอ่าน — ต้องมีเทสต์ assert
  (`assert stats["gone"] == 1`) ไม่งั้นมันจะเป็น 0 ต่อไปโดยไม่มีใครรู้

## การอ่าน log ของ Docker service

- `docker service logs <svc>` คืน log ของ **ทุก task ที่เคยรัน** ไม่ใช่แค่ตัวปัจจุบัน
  ⇒ grep เจอ `not found` แล้วอ่านว่า "เพิ่งเกิด" ทั้งที่เป็นของคนละวัน
- ดึง task id ปัจจุบันก่อนแล้วกรอง:

  ```bash
  T=$(docker service ps <svc> --format '{{.ID}}' | head -1 | cut -c1-10)
  docker service logs <svc> --since 15m 2>&1 | grep "$T" | grep -c 'not found'
  ```

  ใช้ `{{.ID}}` ไม่ใช่ `{{.Name}}` (ได้ `svc.1` ไม่ใช่ id)
- นาฬิกาใน container เป็น UTC แต่โฮสต์อาจเป็น timezone อื่น — อย่าเทียบเวลาตรง ๆ
- `docker service logs --tail N` บนบริการที่มีประวัติยาวช้ามาก ให้ใช้ `--since`
  จำกัดช่วงแทน
- ตัวเลขสรุปจากบรรทัดปิด container (`X jobs complete ◆ Y failed`) ชัดที่สุด
  ไม่ต้องเดาจาก log ยาว
