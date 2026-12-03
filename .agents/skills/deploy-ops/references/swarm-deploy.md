# swarm-deploy — Docker Swarm deploy ของ PIRIvoice

## ยืนยัน clone และ stack ก่อนแตะ

- ทุกคำสั่ง deploy ต้องรู้ก่อนว่ากำลังยืนอยู่ clone ไหน และ `ENV_NAME` คืออะไร
  ```bash
  grep '^ENV_NAME=' .env
  docker service ls | grep "^${ENV_NAME}_"
  ```
- บน production VPS มี clone วางข้างกันใต้ `/home/prscportal/prsc_portal/`:
  `prsc_test/` → `ENV_NAME=pirivoice_staging` และ `piri_voice/` → `ENV_NAME=pirivoice_production`
  (มี `bytebase/` ปนอยู่)
- `pull_all.sh` **ไม่มี argument** ให้ระบุ stack — มันอ่าน `.env` ใน cwd เท่านั้น
  ⇒ การ `cd` ผิดโฟลเดอร์แล้วรันคำสั่งเดียวกันทุกตัวอักษร = deploy ทับ production
- อย่าจำจากชื่อโฟลเดอร์หรือจากคำสั่งที่เคยได้ผลบน staging — อ่าน `.env` ทุกครั้ง

## branch คือตัวกำหนดโค้ดที่จะ deploy

- `pull_all.sh` ใช้ `git reset --hard origin/$CURRENT_BRANCH` ⇒ branch ที่ checkout อยู่คือโค้ดจริง
- ก่อน reset ต้อง `git status --porcelain` ว่าง ไม่งั้นงานที่ยังไม่ commit ใน clone นั้นหายเงียบ
- เทส branch ที่ยังไม่ merge:
  ```bash
  git fetch origin <branch>
  git checkout -B <branch> origin/<branch>
  ./pull_all.sh
  ```
- หลัง merge ต้องพา clone กลับ `main` แล้ว deploy ซ้ำ ไม่งั้น clone ค้างบน branch ที่ถูกลบ
  และ `pull_all.sh` รอบถัดไปจะ fail เพราะ `origin/<branch>` ไม่มีแล้ว
- staging กับ production แยก stack และ image tag กันโดยสมบูรณ์ ⇒ deploy staging ไม่แตะ
  production แต่ความผิดพลาดเดียวที่ทำลาย production ได้คืองานนี้: `cd` ผิดโฟลเดอร์

## `ENV_NAME` ใน compose: จุดที่ interpolate ได้และไม่ได้

- Key ของ top-level `volumes:` **ไม่ถูก interpolate** — เขียน `${ENV_NAME}_postgres_data`
  เป็น key จะได้ `volumes additional properties '...' not allowed`
- ใช้ key คงที่แล้วตั้ง `name:` ซึ่ง interpolate ได้:
  ```yaml
  volumes:
    postgres_data:
      name: ${ENV_NAME}_postgres_data
  ```
  service mount ด้วย key คงที่ (`postgres_data`) ไม่ใช่ชื่อจริง
- ห้ามพึ่ง `${...}` ในค่า `.env` เช่น `DATABASE_URL=...@${ENV_NAME}_infra_db:5432/...`
  แล้วหวังว่า compose จะแทนให้ — `docker stack deploy` และ `docker stack config`
  **ไม่อ่าน `.env` เพื่อ interpolate** (ต่างจาก `docker compose config`)
- ทางที่ถูก: override ใน compose `environment:` ซึ่ง compose interpolate ค่าของตัวเองได้
  ```yaml
  environment:
    DATABASE_URL: postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${ENV_NAME}_infra_db:5432/${POSTGRES_DB}
    REDIS_URL: redis://${ENV_NAME}_infra_redis:6379/0
  ```
- validate ด้วยตัวเดียวกับ deploy จริง:
  ```bash
  ENV_NAME=x docker stack config -c docker-compose.infra.yml
  ```

## export `.env` ก่อน `docker stack deploy`

- stack deploy ใช้ shell environment ของ process ที่เรียก ไม่ใช่ไฟล์ `.env` ในโฟลเดอร์
- ทุกสคริปต์ที่ deploy ต้องมี:
  ```bash
  set -a
  . ./.env
  set +a
  ```
- อย่าใช้ `export $(grep -v '^#' .env | xargs)` — พังเมื่อมี trailing comment เช่น `# 30 days`
  หรือค่าที่มีช่องว่าง
- `env_file:` ใน compose ก็ไม่ได้ช่วย interpolate ชื่อ service/volume — มันส่งค่าดิบเข้า container

## env เป็น snapshot ตอน deploy

- Docker อ่าน `env_file` ฝั่ง client **ตอน deploy** แล้วฝังค่าลง spec ของ service
  ⇒ ไฟล์บนดิสก์ไม่ถูกอ่านซ้ำเมื่อ container start (เป็น snapshot ไม่ใช่ reference)
- แก้ `.env` แล้ว `docker service update --force` หรือรอ restart ⇒ container ยังเห็นค่าเก่า
- ต้อง redeploy ด้วย `./pull_all.sh` (ซึ่ง export `.env` ให้เอง) ทุกครั้ง
- เวลาสงสัยว่าค่าไม่ถึง ให้ถามว่า "deploy รอบล่าสุดเทียบกับตอนแก้ไฟล์เมื่อไหร่" ก่อน
- ตรวจค่าที่ **container เห็น** ไม่ใช่ค่าที่ไฟล์:
  ```bash
  docker exec "$CID" printenv KEY
  ```

## ชื่อ container ของ Swarm และการหาให้ถูกตัว

- task ของ Swarm ตั้งชื่อ container เป็น `<stack>_<service>.<slot>.<taskid>`
  เช่น `pirivoice_production_infra_db.1.<taskid>` — ชื่อสวย ๆ แบบไม่มี suffix ไม่มีอยู่จริง
- `docker ps --filter name=X` เป็น substring/regex match ⇒ `X` เปล่า ๆ ไม่ match `X.1.<taskid>`
- หา container ตรง ๆ ด้วย regex ที่รับทั้ง container เดี่ยวและ Swarm:
  ```bash
  DB=$(docker ps -q -f "name=^${ENV_NAME}_infra_db([.]|$)" | head -n1)
  [ -n "$DB" ] || { echo "ไม่พบ container"; exit 1; }
  ```
- ก่อนใช้ prefix ต้องยืนยันว่าตรงกับ stack ที่ต้องการ — บน VPS มี staging วางข้าง production
  ⇒ grep พลาดแล้วได้ container ผิดตัว ซึ่งอันตรายกว่า error เพราะไม่มีอะไรฟ้อง
- ถ้า `docker exec` บอกว่าไม่พบ executable ให้สงสัยก่อนว่า exec เข้า container ผิดตัว
  อย่าเพิ่งสรุปว่า image ไม่มี binary นั้น

## `docker ps --filter` คีย์เดียวกันเป็น OR

- `docker ps --filter name=A --filter name=B` หมายถึง A **หรือ** B ไม่ใช่ A และ B
- ต่างจากสัญชาตญาณว่า "ใส่หลาย filter = แคบลง" — คีย์ต่างกันจึงเป็น AND
- ระบุชื่อ container ให้เต็มบรรทัดเดียว อย่าอาศัยการ AND filter:
  ```bash
  docker ps --filter name=pirivoice_staging_infra_db --format '{{.Names}}'
  ```

## `docker exec` กับ stdin — เลี่ยงทั้งสองทิศ

- `docker exec -i ... bash -s <<'EOF'` ⇒ `-i` ต่อ stdin ของ container เข้ากับ stdin ที่ `bash`
  กำลังอ่านสคริปต์ ⇒ docker แย่งไบต์ที่เหลือ ⇒ สคริปต์หยุดกลางคัน **โดย exit code 0**
- `docker exec` ที่ไม่มี `-i` ก็อ่าน stdin ไม่ได้ ⇒ `pg_restore < dump` เห็น 0 byte
  แล้วรายงานว่าไฟล์เสีย ทั้งที่ไฟล์สมบูรณ์
- กฎเดียวที่ครอบทั้งสองด้าน: **`docker exec` ที่พึ่ง stdin เป็นช่องทางส่งข้อมูล = เลือกผิดตั้งแต่ต้น**
- ใช้ไฟล์ + path เสมอ:
  ```bash
  docker cp dump.pgdump "$DB:/tmp/d.pgdump"
  docker exec "$DB" pg_restore --list /tmp/d.pgdump | grep -c 'TABLE DATA'
  docker exec "$DB" rm -f /tmp/d.pgdump
  ```
- สคริปต์หลายบรรทัดบน remote ให้อ่านจากไฟล์ ไม่ใช่ท่อ:
  ```bash
  ssh <host> 'cat > /tmp/check.sh && bash /tmp/check.sh' < local.sh
  ```
- อย่าด่วนสรุปว่าไฟล์ backup เสียจาก error ของเครื่องมือ — ตรวจ `stat -c '%s'` และ `gzip -t` ก่อน

## rollback กับ migration

- "image เก่ายังอยู่" ไม่ใช่หลักฐานว่า rollback ได้ — migration ที่รันแล้วเปลี่ยนสัญญาระหว่าง
  โค้ดกับ DB
- อาการของ image เก่าหลัง migration ที่เข้มขึ้น: ทุก mutation ที่เขียน `audit_logs` ตอบ 500
  เพราะโค้ดเก่าส่ง `NULL` ในคอลัมน์ที่เพิ่งเป็น `NOT NULL` และ `DEFAULT` ของ Postgres
  ไม่ช่วยเมื่อ "ระบุ NULL มา" (ช่วยเฉพาะเมื่อไม่ระบุคอลัมน์)
- migration ที่ทำให้ rollback ไม่ได้: `ALTER ... SET NOT NULL` + backfill, rename,
  `DROP COLUMN`, `ALTER TYPE`, `DROP CONSTRAINT` ที่โค้ดเก่าพึ่งพา, ถอด FK
- migration ที่ rollback ด้วยการสลับ image ได้: `CREATE TABLE IF NOT EXISTS`,
  `CREATE INDEX IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ... DEFAULT <ค่าคงที่>`
  (PG 11+ เป็น metadata-only) — image เก่าแค่ไม่รู้จักและไม่สนใจของใหม่
- ก่อน deploy ให้วัดจาก diff จริง:
  ```bash
  git diff <old>..<new> -- backend/core/init_db.py | grep -E '^[-+]' | grep -v '^[-+][-+]'
  git diff --numstat <old>..<new> -- backend/core/init_db.py
  ```
  ถ้าไฟล์ migration ทุกไฟล์มี `-0` = ไม่มีการลบบรรทัด = additive ล้วน
- อย่าตัดสินจากจำนวนที่ grep เจอ — `ON DELETE SET NULL` เป็นนโยบาย FK ไม่ใช่คำสั่งลบ
  และ `ALTER ... ADD COLUMN ... DEFAULT` ที่เป็น additive ก็ match คำว่า `ALTER`
  ⇒ เปิดดูทุกบรรทัดที่ match; ถ้าเป็น false positive ทั้งหมด ให้บันทึกไว้ให้คนถัดไป
- พิสูจน์ว่า image เก่าเขียนสคีมาใหม่ไหวไหมโดยไม่ทำลายข้อมูล: จำลอง INSERT ของโค้ดเก่า
  ใน transaction แล้ว `rollback` เสมอ (ไม่ commit) — ถ้าได้ `NotNullViolationError`
  แปลว่า rollback ด้วยการสลับ image ไม่ได้
- ถ้าต้อง rollback จริงหลัง destructive migration ต้องถอยสคีมาด้วย (migration `downgrade`
  หรือ restore backup) ไม่ใช่แค่ `docker service update --image <เก่า>`
- ก่อนแตะ production ต้องมี backup ที่ **พิสูจน์ว่ากู้คืนได้** แล้ว ไม่ใช่แค่ไฟล์มีอยู่

## `pull_all.sh` ที่อัปเดตตัวเองระหว่างรัน

- `pull_all.sh` เรียก `git reset --hard origin/main` อยู่ข้างในตัวเอง และ bash อ่านไฟล์สคริปต์
  แบบ incremental ⇒ ไฟล์ถูกเขียนทับใต้มือ แต่ process ที่รันอยู่อ่านเวอร์ชันเก่าต่อ
- อาการ: log ขึ้นว่าสำเร็จ, image tag ถูก, แต่ค่าที่เพิ่งแก้ (เช่น `--build-arg GIT_SHA`)
  ไม่มีผล — `GET /api/version` ตอบ `"commit":"unknown"`
- ทางที่ถูก: ดึงโค้ดก่อนแล้วค่อยเรียกสคริปต์
  ```bash
  git fetch && git reset --hard origin/main
  ./pull_all.sh
  ```
  หรือรัน `./pull_all.sh` ซ้ำอีกครั้งหลัง deploy แรก
- ตรวจ "ผลลัพธ์" ไม่ใช่ "exit code" หรือเครื่องหมายสำเร็จของสคริปต์:
  ```bash
  docker inspect <image> --format '{{range .Config.Env}}{{println .}}{{end}}' | grep GIT_SHA
  curl -s https://<host>/api/version
  ```
- ถ้า rebuild image ด้วย tag เดิม `docker stack deploy` จะไม่สร้าง task ใหม่ เพราะ spec
  ยังชี้ชื่อ image เดิม ⇒ ต้อง force service ที่ใช้ image นั้น (backend/worker/push_worker):
  ```bash
  docker service update --force <stack>_backend
  ```
- หลักเดียวกับ "อย่าแก้สคริปต์ขณะ job รันอยู่": สคริปต์ที่เปลี่ยนไฟล์ตัวเองระหว่างรัน
  จะรันเวอร์ชันเก่าเสมอ

## ตรวจสถานะหลัง deploy

- `docker service ps <stack>_<service> --format '{{.CurrentState}} {{.Image}}'`
  ต้องเห็น task ใหม่ running และ image tag ตรงกับ commit ที่ต้องการ
- `docker service ls` ดู replica ครบ; `docker service logs --tail 100 <service>` ดู error
- `/health` ที่ 200 เป็นเพียงการมีชีวิต ไม่ได้แปลว่า migration/สคีมาถูก
- ถ้า task วน restart ให้ดู `docker service ps` ว่า error มาจาก image, env หรือ mount
  ก่อนแก้โค้ด
