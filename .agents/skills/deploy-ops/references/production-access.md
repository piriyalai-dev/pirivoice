# production-access — เข้า production และใช้ credential อย่างปลอดภัย

## เข้าเครื่อง production

- ใช้ SSH alias `pirivoice-prod` (user `prscportal`) — อย่าพิมพ์ host/user ใหม่เดา ๆ
- ก่อนเชื่อมต่อ ตรวจว่าปลายทางคือ production จริง ไม่ใช่ staging:
  ```bash
  ssh pirivoice-prod 'ls /home/prscportal/prsc_portal && grep "^ENV_NAME=" /home/prscportal/prsc_portal/piri_voice/.env'
  ```
- บนเครื่องมี clone วางข้างกัน: `prsc_test/` (staging) และ `piri_voice/` (production)
  ⇒ คำสั่งที่เหมือนกันทุกตัวอักษรให้ผลต่างกันตาม cwd
- งานที่แตะ DB หรือ env ของ production ต้องอ่านค่าจาก **container ของ stack นั้น**
  ไม่ใช่จาก clone ข้าง ๆ

## remote shell เป็น fish

- login shell ของ production เป็น **fish** ไม่ใช่ bash — คำสั่งที่ทดสอบใน bash บนเครื่อง dev
  ไม่ใช่หลักประกันว่าจะผ่าน
- อาการที่ต้องสงสัย fish ทันที: ตัวแปรที่ควรมีค่ากลายเป็นว่าง, `command substitutions not allowed here`,
  `Unknown command`, glob ไม่ขยาย, `&&` error
- กรณีอันตรายที่สุดคือ `$VAR` ว่าง: คำสั่ง **รันสำเร็จ** แต่ทำงานผิด
  (`-U` ตามด้วย `-d` กลายเป็น username)
- ค่าเริ่มต้นสำหรับงานหลายบรรทัด: ส่งสคริปต์ bash ทั้งก้อนเข้า stdin ของ bash บนปลายทาง
  ```bash
  ssh <host> bash -s <<'EOF'
  set -euo pipefail
  ...
  EOF
  ```
  - fish เห็นแค่ `bash -s` (ไม่มี metacharacter)
  - โค้ดจริงรันใน bash ได้ syntax ครบ (`$(...)`, `((...))`, glob, `&&`)
  - heredoc แบบ `'EOF'` (quote) กันการขยายฝั่ง local
- ทางเลือกเมื่อต้องอยู่ใน fish: ห่อคำสั่งที่อยากให้ตัวแปรถูกขยาย **ใน container**
  ```bash
  docker exec <db> sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB -c "SELECT 1"'
  ```
  fish ไม่แตะเพราะอยู่ใน single quote และ `sh` ใน container เป็นคนขยาย
- ถ้าคำสั่งพังด้วย error ที่ชี้ผิดที่ ให้สลับไปใช้ `bash -s` ก่อนแล้วดูว่าหายไหม
  ถ้าหาย = ปัญหาอยู่ที่ shell ไม่ใช่คำสั่ง

## อ่าน client IP หลัง proxy หลายชั้น

- production อยู่หลัง Cloudflare → Swarm ingress → Traefik (backend 3 replica)
- `request.client.host` คือ IP ของ Traefik ไม่ใช่ผู้ใช้จริง เพราะ TCP connection จบที่ proxy
- อ่าน `X-Forwarded-For` ตรง ๆ ก็ยังไม่ได้ IP จริง เพราะ:
  - Docker Swarm publish port แบบ `PublishMode: ingress` → routing mesh SNAT source IP
    ทิ้งตั้งแต่ก่อนถึง Traefik
  - Traefik v3 ค่า default `forwardedHeaders.insecure=false` → เมิน XFF จาก Cloudflare
    แล้วเขียนทับด้วย peer IP ของตัวเอง
- ลำดับที่ถูกใน helper ตัวเดียว (`_client_ip(request)`):
  1. `CF-Connecting-IP` (Traefik ไม่แตะ header นี้ จึงรอดมาถึง backend)
  2. ซ้ายสุดของ `X-Forwarded-For`
  3. `X-Real-IP`
  4. `request.client.host`
- normalize ก่อนเก็บ: ตัด port, ตัด prefix `::ffff:`, จำกัด 45 ตัวอักษรตาม `VARCHAR(45)`
- พิสูจน์ทีละชั้นก่อนแก้โค้ด:
  ```bash
  curl -s -H 'X-Forwarded-For: 203.0.113.9' http://<backend-direct>/api/...
  ```
  ถ้าบันทึกได้ `203.0.113.9` = โค้ดแอปถูก ปัญหาอยู่ที่ infra ข้างหน้า
  แล้วยิงผ่าน Cloudflare จริง — ถ้าได้ IP วงใน (`10.0.0.x`) = Traefik ทับ XFF จริง
- อย่าแก้ `forwardedHeaders.trustedIPs` ที่ Traefik entrypoint ถ้า entrypoint นั้นใช้ร่วม
  กับทุกเว็บใน stack `global` — แก้แล้วกระทบ production ทั้งเครื่อง
- header เหล่านี้ **ปลอมได้** ถ้ามีใครยิงเข้า origin port 80 ตรง ๆ ข้าม Cloudflare
  ⇒ ยังใช้เป็นหลักฐานไม่ได้เต็มร้อยจนกว่าจะล็อก firewall ของ origin ให้รับเฉพาะ IP range
  ของ Cloudflare

## ใช้ credential ของ production โดยไม่ให้หลุด

- ห้ามดึง credential ออกมาที่ transcript ไม่ว่าทางไหน:
  `docker service inspect ... ContainerSpec.Env`, `docker exec <cid> env`, `cat .env`
- เปลี่ยนวิธีคิดจาก "ดึง credential ออกมาแล้วใช้" เป็น **"ให้คำสั่งไปรันในที่ที่ credential อยู่แล้ว"**
- ฝั่งแอป: รันสคริปต์ Python เข้าไปใน container ของ backend ผ่าน stdin แล้วอ่าน
  `settings` ของแอปเอง
  ```bash
  ssh <host> "docker exec -i <backend_cid> python -" < /tmp/check.py
  ```
  ```python
  from core.config import settings
  conn = await asyncpg.connect(settings.DATABASE_URL)
  ```
  connection string ไม่เคยผ่าน transcript และสคริปต์ยังตรวจ `information_schema`,
  `pg_constraint`, นับแถวได้เต็มที่
- ฝั่ง DB: ให้ container ขยายตัวแปรเอง
  ```bash
  docker exec <db_cid> sh -c 'pg_dump -U $POSTGRES_USER -d $POSTGRES_DB' | gzip > backup.sql.gz
  ```
  `$POSTGRES_USER` / `$POSTGRES_DB` มาจาก env ของ container ⇒ ไม่มีรหัสผ่านในคำสั่ง
- ตรวจไฟล์สำรองว่าใช้ได้จริง:
  ```bash
  gzip -t backup.sql.gz
  zcat backup.sql.gz | grep -c '^CREATE TABLE'
  ```
  ไฟล์ที่ gzip ผ่านแต่ตารางไม่ครบคือกับดักที่พบบ่อย
- `/health` ที่ 200 ไม่ได้แปลว่า DB ถูกแก้ถูก — ตรวจถึงระดับข้อมูลจริง:
  คอลัมน์มีจริงไหม, FK ถูกถอดจริงไหม, สิทธิ์ถูก backfill ให้ผู้ใช้จริงกี่คนจากกี่คน,
  จำนวนแถวของตารางสำคัญยังเท่าเดิมไหม

## `.env` และ private key

- หลังสร้างหรือแก้ `.env` ต้อง `chmod 600 .env` และตรวจด้วย `stat -c '%a'` ไม่ใช่ดูด้วยตา
- `cp .env.example .env` ได้ umask ของ shell ตอนนั้น (มัก 644/664) ⇒ ต้อง chmod ทุกครั้ง
- gitignore กันการ commit ไม่ได้กันการอ่านบนเครื่อง — สิทธิ์ไฟล์คือด่านจริง
- สคริปต์ที่ "รักษาสิทธิ์เดิม" ต้องตรวจก่อนว่าเดิมคืออะไร แล้ว **ปรับให้เข้มขึ้น**
  ไม่ใช่คัดลอกค่ามาเฉย ๆ
- private key ห้ามผ่าน command line (`docker service update --env-add` จะโผล่ใน `ps`
  และ history) — ให้แก้ `.env` แล้ว redeploy ผ่าน `./pull_all.sh`
- ค่า secret ใหม่ต้องไม่ถูก echo ใน log หรือรายงาน — อ้างชื่อ env var เท่านั้น

## อย่าเดา `POSTGRES_USER` / `POSTGRES_DB` ข้าม clone

- staging กับ production ถูกสร้างต่างรุ่น/ต่าง `.env` ⇒ ชื่อ role และชื่อ DB ไม่รับประกันว่าเหมือนกัน
- คำสั่งที่ได้ผลบน staging (`psql -U prsc_admin ...`) อาจล้มบน production ด้วย
  `FATAL: role "..." does not exist` — ไม่ได้แปลว่า production ตั้งค่าผิด
- อ่านจาก container แล้วใช้ตัวแปร โดยไม่ echo ค่า:
  ```bash
  PGU=$(docker exec "$DB" printenv POSTGRES_USER)
  PGD=$(docker exec "$DB" printenv POSTGRES_DB)
  docker exec "$DB" psql -U "$PGU" -d "$PGD" -c \
    "SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 3;"
  ```
- อย่าแก้ด้วยการลองผิดลองถูก (`-U postgres` ฯลฯ) — ถ้า role นั้นมีอยู่จริงและมีสิทธิ์
  จะกลายเป็นการเดารหัสผ่านที่ทั้งช้าและเสี่ยง lock

## `docker exec` กับ stdin บน production

- กฎเดียว: `docker exec` ที่พึ่ง stdin เป็นช่องทางส่งข้อมูล = เลือกผิดตั้งแต่ต้น
  - `-i` แย่ง stdin ของสคริปต์ที่ห่ออยู่ (สคริปต์หยุดกลางคัน exit 0)
  - ไม่ใส่ `-i` ก็อ่าน stdin ไม่ได้ (ได้ 0 byte)
- ใช้ `docker cp` + path สำหรับไฟล์:
  ```bash
  docker cp dump.pgdump "$DB:/tmp/d.pgdump"
  docker exec "$DB" pg_restore --list /tmp/d.pgdump
  docker exec "$DB" rm -f /tmp/d.pgdump
  ```
- `pg_restore --list -` ไม่ได้อ่าน stdin — `-` ถูกตีความเป็นชื่อไฟล์
- ข้อยกเว้นที่ยอมรับได้: `docker exec -i <cid> python -` ที่ stdin เป็นตัวสคริปต์เอง
  (`... < /tmp/check.py`) เพราะไม่มีอะไรแย่งอ่านสคริปต์; ถ้ากังวลให้ `docker cp`
  แล้วรัน `python /tmp/check.py` แทน
- สคริปต์ตรวจสอบหลายบรรทัดให้วางไฟล์บน host แล้ว `bash /path` หรือ `docker cp` เข้า container

## ตรวจสถานะเชิงลึกก่อนสรุปว่าผ่าน

- ตรวจ container ว่าตรง stack: `docker service ps <stack>_<service>`
- ตรวจ image/commit: `docker service ps ... --format '{{.Image}}'` เทียบกับ tag ที่ต้องการ
- ตรวจ migration ที่รันแล้ว: query `schema_migrations` ไม่ใช่ดูจาก log
- ตรวจ DB ด้วย transaction ที่ rollback ถ้าต้องทดลองเขียน — ห้ามทิ้งแถวขยะใน production
- ก่อน宣告ว่างานเสร็จ ต้องมีหลักฐานจาก container/DB จริง ไม่ใช่แค่ HTTP 200
