# release-and-backup — release tooling, การตรวจงาน และ backup

## ทำงานคู่กับ suite ที่ bind-mount ทรีหลัก

- `docker-compose.test.yml` bind mount `./backend` เข้า container ⇒ ระหว่าง suite รัน
  **แก้ไฟล์ใต้ `backend/` หรือสลับ branch ในทรีหลัก = เทสต์พังยกชุด**
- `git stash` / `git checkout` ใช้ไม่ได้ระหว่างนี้ เพราะแก้ไฟล์ในทรีเดียวกับที่ container มองเห็น
- ใช้ `git worktree` แตก checkout อีกชุดที่ไม่แตะทรีหลัก:
  ```bash
  git worktree add /tmp/piri-rebrand -b chore/rebrand
  ln -sfn "$PWD/frontend/node_modules" /tmp/piri-rebrand/frontend/node_modules
  cd /tmp/piri-rebrand && <แก้ + รันด่านตรวจของงานนั้น>
  git worktree remove /tmp/piri-rebrand
  ```
- worktree แชร์ `.git` กับทรีหลัก ⇒ ได้ remote และ ref ที่อัปเดตล่าสุดไปด้วย;
  `git fetch` จาก worktree อัปเดต ref ที่ทรีหลักเห็นทันที
- `frontend/` ไม่ถูก bind mount เข้า test container (มีแต่ `./backend`)
  ⇒ รันด่านตรวจของ frontend ใน worktree พร้อมกับ suite ได้โดยไม่ชนกัน
- ก่อนตัดสินใจว่าต้อง worktree ไหม ถามคำถามเดียว: **งานนี้แตะ `backend/` หรือไม่**
  - แตะ `docs/`, `frontend/`, `~/reports/` ⇒ ทำในทรีหลักได้เลย
- อย่า `cd` เข้า worktree แล้วลืม — คำสั่งถัดไปจะไปรันผิดที่;
  ตรวจด้วย `git rev-parse --show-toplevel` เมื่อไม่แน่ใจ
- `git worktree remove` ลบ symlink ทิ้ง ไม่ลบ target (`node_modules` ตัวจริงยังอยู่)

## อ่าน migration ก่อน deploy

- อย่าตัดสินความปลอดภัยจาก **จำนวน** ที่ grep เจอ — ตัวเลขเป็นเพียงตัวชี้ไปดู ไม่ใช่คำตอบ
- คำสำคัญที่ใช้ตัดสินอันตรายเป็นคำเดียวกับที่โผล่ในประโยคปลอดภัย:
  - `ON DELETE SET NULL` เป็นนโยบาย FK ไม่ใช่คำสั่งลบ
  - คำว่า `ALTER` ใน docstring ไม่ใช่ DDL
  - `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ... DEFAULT <ค่าคงที่>` เป็น additive
    (PG 11+ metadata-only ไม่ rewrite ตาราง)
- เปิดดูทุกบรรทัดที่ match; ถ้าเป็น false positive ทั้งหมด ให้เขียนกำกับไว้ให้คนถัดไป
- ด่านที่เชื่อได้กว่า grep: ดูว่ามีไฟล์ไหน **ลบบรรทัด**
  ```bash
  git diff --numstat <base> <head> -- backend/core/init_db.py
  ```
  migration ที่ additive ล้วนจะมี `-0` ทุกไฟล์; การลบบรรทัดในโค้ดเดิมคือที่ที่ของพัง
- ดู diff ของ DDL โดยตรง:
  ```bash
  git diff <old>..<new> -- backend/core/init_db.py | grep -E '^[-+]' | grep -v '^[-+][-+]'
  ```
- จัดชั้น migration ให้ชัด:
  - **rollback ด้วยการสลับ image ได้**: `CREATE TABLE IF NOT EXISTS`,
    `CREATE INDEX IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS ... DEFAULT <constant>`
  - **rollback ไม่ได้ถ้าไม่ถอยสคีมา**: `DROP COLUMN`, `ALTER TYPE`, `DROP CONSTRAINT`
    ที่โค้ดเก่าพึ่งพา, backfill + `SET NOT NULL`, ถอด FK
- `IF NOT EXISTS` / `IF EXISTS` ทำให้ idempotent ⇒ รันซ้ำได้และรันพร้อมหลาย replica
  ไม่พัง แต่ยังไม่ atomic — อย่าถือว่าเป็น transactional guarantee
- ถ้า destructive ต้องมี backup ที่พิสูจน์กู้ได้ + แผน rollback สคีมาแยก ก่อนแตะ production

## ตรวจ UI บน staging ด้วยบัญชีจริง

- บัญชี seed สำหรับ e2e อยู่ใน `backend/scripts/e2e_seed.py` และใช้กับ staging จริงได้
  (ไม่ใช่แค่ DB ท้องถิ่น); credential อยู่ใน `/tmp/e2e_credentials.json`
- อ่านรหัสจากไฟล์ตอนรัน **ห้ามพิมพ์ลง log หรือรายงาน**
- ล็อกอินผ่าน API แล้วฉีด token ลง localStorage แบบเดียวกับ
  `frontend/e2e/piri-boards-flow.spec.ts`:
  ```ts
  const res = await request.post('/api/auth/login', { data: { username, password } });
  await page.addInitScript(([token, uid]) => {
    localStorage.setItem('access_token', token);
    localStorage.setItem('user_id_str', uid);
  }, [token, userId]);
  ```
- สคริปต์ Playwright ต้องวางใน `frontend/` เพื่อให้ ESM resolve จากที่อยู่สคริปต์
- หน้าแอปเปิด SSE ค้างไว้ ⇒ **ไม่มี `networkidle` ตลอดกาล**; ใช้
  `waitUntil: 'domcontentloaded'` + `waitForTimeout` แทนเสมอ
- `fullPage: true` จับได้แค่จอแรกเมื่อหน้าเลื่อนใน container ข้างใน ไม่ใช่ `window`
  ⇒ วน element ที่ `scrollHeight > clientHeight + 20` แล้วตั้ง `scrollTop = scrollHeight`
  ก่อน screenshot
- อย่ารอ deploy ด้วย background task ที่ poll ผ่าน `ssh` — บริบท background อาจคืนค่าว่าง
  เงียบ ๆ และการถูก kill ฝั่ง local ไม่ได้ฆ่า deploy บน VPS
  ⇒ เขียน log ลงไฟล์บน VPS แล้ว `ssh ... tail` สั้น ๆ เป็นระยะ + `pgrep -af pull_all`
- ยืนยันผลด้วย `docker service ps <name> --format '{{.CurrentState}} {{.Image}}'`
- เกณฑ์ปิดงาน: พิสูจน์ครบทุกสภาพข้อมูล — ยุบหมด / ผสม / ไม่ยุบเลย
  (ใช้ `e2eadm` / `e2ecou` / `e2estu` ให้ครบตามลักษณะงาน)

## `release.sh` — ต้องล้มก่อนสร้าง tag

- ลำดับที่ถูก: ตรวจด่าน → แก้ไฟล์เวอร์ชัน → CHANGELOG → commit → tag → push → GitHub Release
  ⇒ ความล้มเหลวทุกอย่างต้องเกิด **ก่อน** tag
- อ่านหัวข้อ CHANGELOG แบบบรรทัดเดียว อย่าให้กลุ่มชื่อรุ่นกินข้ามบรรทัดด้วย `re.S`:
  ```text
  ^## \[Unreleased\](?:[ \t]*—[ \t]*([^\n]*))?[ \t]*\n(.*?)(?=^## \[)
  ```
  regex เก่าที่ใช้ `(.*)` กับ `re.S` ทำให้เนื้อหาที่จับได้กลายเป็นค่าว่าง
- validator ต้องมีโหมด `--preflight` ที่ถือว่าแถว `RELEASE` ชี้ `HEAD`
  และข้ามการเทียบ tag เฉพาะแถวนั้น ⇒ `release.sh` เรียกโหมดนี้ **ก่อน commit**
- ทุกครั้งที่สคริปต์แตะไฟล์เวอร์ชัน ให้สำรองก่อนแตะบรรทัดแรก และคืนไฟล์ใน `trap EXIT`
  เมื่อยังไม่ถึง commit — ไม่งั้น rerun จะเจอ `VERSION` ไม่ตรง tag แล้วไปต่อไม่ได้
- refs ของ release ที่เดาจาก `git log PREV..HEAD` เห็นแค่ PR ที่ merge เข้า `main`
  (squash `(#N)` หรือ `Merge pull request #N`) — **PR ที่ merge ซ้อนเข้า branch อื่นไม่โผล่**
  ⇒ ต้องมีทาง `--refs` ให้คนระบุ และห้ามถือว่า history ครบ
- `--dry-run` ต้องตรวจด่านครบและแสดง diff โดยไม่เขียนอะไร; ใช้ก่อน release จริงทุกครั้ง
- ไฟล์เวอร์ชันที่ต้องสอดคล้องกัน (ดู `scripts/version-manifest.tsv` และ validator)
  ต้องถูกตรวจด้วยสคริปต์ ไม่ใช่แก้มือทีละไฟล์

## backup บน Swarm

- หา container ด้วย regex ที่รับทั้ง container เดี่ยวและ Swarm:
  ```bash
  DB=$(docker ps -q -f "name=^${ENV_NAME}_infra_db([.]|$)" | head -n1)
  ```
  `name=` เป็น regex ไม่ใช่ substring; แบบ anchor ด้วยจุดท้ายใช้ได้เฉพาะ Swarm
  และจะพังเงียบเมื่อทดสอบกับ compose ปกติ
- `pg_restore --list -` ไม่ได้อ่าน stdin — `-` ถูกตีความเป็นชื่อไฟล์
  ให้ส่ง path ของไฟล์จริง
- เขียน dump เป็น `.part` → ตรวจด้วย `pg_restore --list` → `mv` เป็นชื่อจริง
  ⇒ ไม่มีไฟล์ครึ่งทางที่ดูเหมือนสมบูรณ์
- ตรวจ tarball ด้วย `tar -tzf` หนึ่งรอบก่อนถือว่าสำเร็จ — ไฟล์ที่เขียนผ่าน pipe
  อาจ "สร้างสำเร็จ" แต่ขาดกลาง
- backup ต้อง **pg_dump ก่อน tar media** เพราะแถว DB ถูก INSERT หลังไฟล์อยู่ครบ
  (atomic rename) ⇒ dump ก่อนจึงไม่มีทางอ้างรูปที่ tar ยังไม่เห็น
- exit code ให้แยกสาเหตุ:
  - offsite ไม่มี config = `WARN` + exit 0
  - local ล้ม = exit 1
  - offsite ล้ม = exit 3
  ⇒ cron แยกได้ว่าอะไรพัง โดยไม่ต้องอ่าน log ทั้งไฟล์
- อย่าให้ความสำเร็จของ offsite กลบความล้มเหลวของ local — local คือ backup หลัก

## พิสูจน์ว่า backup กู้ได้จริง

- ไฟล์มีอยู่ / gzip ผ่าน ไม่พอ — ต้องเปิดอ่านโครงสร้าง:
  ```bash
  gzip -t backup.sql.gz
  zcat backup.sql.gz | grep -c '^CREATE TABLE'
  docker cp backup.pgdump "$DB:/tmp/d.pgdump"
  docker exec "$DB" pg_restore --list /tmp/d.pgdump | grep -c 'TABLE DATA'
  docker exec "$DB" rm -f /tmp/d.pgdump
  ```
- จำนวนตารางต้องตรงกับที่คาด (เทียบกับ schema ปัจจุบัน) — นับได้น้อยกว่านี้คือกับดัก
- ซ้อมกู้ต้องรันบน scratch DB หรือโฟลเดอร์ชั่วคราวเท่านั้น ห้าม restore ทับ production
- ตรวจ sha256 ต่อแถวก่อน宣告สำเร็จเมื่อ backup มีไฟล์ media
- เก็บทั้งหลักฐานว่า "กู้ได้" และคำสั่งที่ใช้ตรวจไว้ในบันทึกงาน
- ถ้า backup ล้มหรือพิสูจน์ไม่ได้ ให้ถือว่ายังไม่มี backup และห้าม deploy migration
  ที่ destructive
