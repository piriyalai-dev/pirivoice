---
name: deploy-ops
description: PIRIvoice deploy and operations rules. Use when deploying to staging/production, rolling back, debugging Docker Swarm services, nginx/Cloudflare caching, production access, backups, or release tooling. Covers stack env timing, container naming, cache poisoning, SSH/DB access, backup verification, and release ordering.
---

# deploy-ops — deploy และปฏิบัติการ PIRIvoice

## เมื่อไหร่ควรใช้

- deploy ขึ้น staging หรือ production, rollback image หรือสคีมา
- debug Docker Swarm service ที่ไม่ขึ้น ไม่รับค่า env หรือหา container ไม่เจอ
- ไฟล์ static (โดยเฉพาะ `sw.js` / `manifest.json`) ไม่刷新 เพราะ nginx หรือ Cloudflare cache
- เข้า production ผ่าน SSH เพื่อตรวจ DB, สำรองข้อมูล หรือตรวจสถานะเชิงลึก
- แก้ `pull_all.sh`, `release.sh`, สคริปต์ backup หรือจะตัดสินว่า migration รอบนี้ rollback ได้ไหม
- ตรวจ UI บน staging ด้วยบัญชี e2e หรือรอ deploy ที่รันยาวบน VPS

## ภาพรวมของระบบที่ deploy

- สอง environment แยก stack กันโดยสมบูรณ์: `pirivoice_staging_*` (โดเมน `prsc-test.*`)
  และ `pirivoice_production_*` (โดเมน `www.*` / `api.*`)
- แต่ละ stack มี backend 3 replica + frontend 3 replica อยู่หลัง Traefik,
  พร้อม infra stack `${ENV_NAME}_infra` (Postgres + Redis)
- image tag คือ git commit hash ⇒ การเลือก image = การเลือกโค้ดที่จะรัน
- ทางเข้า deploy หลักคือ `./pull_all.sh` — มันอ่าน `.env` ใน cwd, reset branch ปัจจุบัน,
  build image ตาม commit แล้วอัปเดต stack
- compose file ที่ใช้ redeploy ต้องอยู่ path เดิมของ clone นั้น — ย้ายโฟลเดอร์แล้ว
  ต้องแก้ path/สร้าง container ใหม่ ไม่ใช่แค่ start ของเก่า

## คำสั่งที่ใช้บ่อย

```bash
# อยู่ clone/stack ไหน
grep '^ENV_NAME=' .env
docker service ls | grep "^${ENV_NAME}_"

# deploy (fetch/reset ก่อน ถ้าเพิ่งแก้ pull_all.sh หรือเทส branch)
git fetch && git reset --hard origin/main
./pull_all.sh

# ตรวจผลลัพธ์จริง
docker service ps "${ENV_NAME}_backend" --format '{{.CurrentState}} {{.Image}}'
docker inspect <image> --format '{{range .Config.Env}}{{println .}}{{end}}' | grep GIT_SHA
curl -s https://<host>/api/version

# หา container ของ Swarm
docker ps -q -f "name=^${ENV_NAME}_infra_db([.]|$)"

# dump โดยไม่ให้ credential ผ่าน transcript
docker exec "$DB" sh -c 'pg_dump -U $POSTGRES_USER -d $POSTGRES_DB' | gzip > backup.sql.gz
```

## กฎเหล็ก

1. **ยืนยัน clone และ stack ก่อนทุกคำสั่ง** — `grep '^ENV_NAME=' .env` ใน cwd แล้วเทียบกับ `docker service ls`; บน VPS มี `prsc_test/` (staging) กับ `piri_voice/` (production) วางข้างกัน และ `pull_all.sh` เลือก stack จาก `.env` ใน cwd เท่านั้น — อย่าจำจากชื่อโฟลเดอร์.
2. **branch ที่ checkout อยู่คือโค้ดที่จะขึ้น** — `pull_all.sh` ทำ `git reset --hard origin/$CURRENT_BRANCH`; เทส branch ที่ยังไม่ merge = `git fetch` + `git checkout -B <branch> origin/<branch>` + deploy แล้ว **กลับ `main` และ deploy ซ้ำ** หลัง merge; `git status --porcelain` ต้องว่างก่อน reset.
3. **`docker stack deploy` ไม่อ่าน `.env` เอง** — export ก่อนด้วย `set -a; . ./.env; set +a`; ชื่อที่ dynamic ต้อง interpolate ที่ compose (`name: ${ENV_NAME}_...`) ไม่ใช่ key ของ top-level `volumes:` และไม่ใช่ `${}` ในค่า `.env`; validate ด้วย `ENV_NAME=x docker stack config -c <file>`.
4. **env เป็น snapshot ตอน deploy** — แก้ `.env` แล้วต้อง redeploy (`./pull_all.sh`); `docker service update --force` ไม่ทำให้ค่าที่ฝังไว้เปลี่ยน; ตรวจค่าที่ container เห็นด้วย `docker exec <cid> printenv KEY` ไม่ใช่ดูไฟล์.
5. **image เก่ายังอยู่ ≠ rollback ได้** — migration ที่แก้สัญญา (`NOT NULL`, `ALTER`, `DROP`, ถอด FK) ทำให้ image เก่าตอบ 500; rollback ต้องถอยสคีมาด้วย; เฉพาะ migration additive (`CREATE ... IF NOT EXISTS`) ที่สลับ image กลับได้; ตัดสินจาก diff จริง ไม่ใช่คำเตือนกว้าง ๆ หรือจำนวน grep.
6. **หา container ของ Swarm ด้วยชื่อเต็ม** — ชื่อจริงคือ `<stack>_<service>.<slot>.<taskid>`; `docker ps --filter` คีย์เดียวกันเป็น OR ไม่ใช่ AND และ `name=` เป็น regex; ใช้ `docker ps -q -f "name=^${ENV_NAME}_infra_db([.]|$)"`.
7. **อย่าส่งข้อมูลผ่าน stdin ของ `docker exec`** — `-i` แย่ง stdin ของสคริปต์ที่ห่ออยู่ ส่วนไม่ใส่ `-i` ก็อ่าน stdin ไม่ได้; ใช้ `docker cp` + path และใช้ `ssh <host> bash -s <<'EOF'` สำหรับสคริปต์หลายบรรทัด.
8. **ห้ามดึง credential ของ production ออกมา** — ไม่ `docker service inspect ... Env`, ไม่ `docker exec env`, ไม่ `cat .env`; รันในที่ที่ credential อยู่แล้ว (`python -` + `settings`, `sh -c 'pg_dump -U $POSTGRES_USER ...'`, `printenv` ใส่ตัวแปรโดยไม่ echo); `.env` ต้องสิทธิ์ `600`.
9. **remote shell ของ production เป็น fish** — คำสั่งยาวให้ส่งเป็น `ssh <host> bash -s <<'EOF'`; ตัวแปรของ container ให้ขยายใน container ด้วย `sh -c '...'` ไม่ใช่บน host.
10. **client IP หลัง proxy หลายชั้นต้องอ่าน `CF-Connecting-IP` ก่อน** — `request.client.host` คือ IP ของ Traefik และ XFF ถูก Traefik ทับ; fallback ซ้ายสุดของ XFF → `X-Real-IP` → `request.client.host`; แก้ที่ helper ฝั่งแอป ไม่แตะ Traefik entrypoint ที่ใช้ร่วมทุกเว็บ.
11. **cache ของไฟล์ที่ต้องสดต้องสั่งชัดทุกชั้น** — `sw.js` / `manifest.json` ต้องมี `Cache-Control` + `try_files $uri =404` ที่ nginx และต้อง bypass หรือ Origin Cache Control ที่ Cloudflare หรือเปลี่ยนชื่อไฟล์ตาม hash; ตรวจ static asset ด้วย `content_type` + `size_download` ไม่ใช่ `200`; ห้าม probe path ที่ยังไม่ deploy ผ่าน CDN.
12. **พิสูจน์ผลลัพธ์หลัง deploy และหลัง backup** — ดู `GIT_SHA` ใน image, `/api/version` ที่ `commit` ไม่ใช่ `unknown`, `docker service ps`; backup ต้องผ่าน `pg_restore --list` / `tar -tzf` และนับตาราง; rebuild image ด้วย tag เดิมต้อง `docker service update --force`.

## เช็กลิสต์ก่อนปิดงาน

- [ ] `ENV_NAME` ใน `.env` ตรงกับ stack ที่ตั้งใจ และ `git status --porcelain` ว่าง
- [ ] `.env` สิทธิ์ `600` และไม่มี secret ใหม่ถูกส่งผ่าน command line
- [ ] `docker stack config` ผ่าน และไม่มี `${}` ใน key ของ `volumes:` หรือในค่า `.env`
- [ ] migration รอบนี้จัดชั้นแล้ว (additive / destructive) และมี backup ที่พิสูจน์กู้ได้ถ้า destructive
- [ ] deploy เสร็จตรวจ `docker service ps`, `GIT_SHA` และ `/api/version`
- [ ] ถ้าแตะ `sw.js` / `manifest.json`: ตรวจ header หลัง deploy และ purge/bypass CF ตามจำเป็น
- [ ] backup ล่าสุดผ่าน `pg_restore --list` หรือ `tar -tzf` และจำนวนตารางครบ
- [ ] clone กลับอยู่ `main` (ถ้าเทส branch) และไม่มี worktree ค้าง

## References

- [swarm-deploy.md](references/swarm-deploy.md) — `ENV_NAME` กับ compose, env snapshot, ชื่อ container, `docker exec` กับ stdin, rollback กับ migration, `pull_all.sh`
- [production-access.md](references/production-access.md) — SSH/fish, อ่าน client IP หลัง proxy, ใช้ credential โดยไม่หลุด, `.env` 600, อย่าเดา role/DB
- [cache-and-cdn.md](references/cache-and-cdn.md) — nginx `Cache-Control`, Cloudflare ทับ header, cache poisoning, วิธีตรวจ static asset และ cache-busting
- [release-and-backup.md](references/release-and-backup.md) — worktree ระหว่าง suite, อ่าน migration, ตรวจ UI staging, `release.sh`, backup บน Swarm และการพิสูจน์ว่ากู้ได้
