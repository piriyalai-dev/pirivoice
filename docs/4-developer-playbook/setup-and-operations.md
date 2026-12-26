# คู่มือติดตั้ง ตั้งค่า และดูแลระบบเบื้องต้น — PIRIvoice

เอกสารนี้รวบรวมขั้นตอนการติดตั้ง environment, การตั้งค่า Traefik proxy, การรันเพื่อพัฒนาบนเครื่อง, การจัดการบัญชีผู้ดูแลเริ่มต้น และการรีเซ็ตระบบ สำหรับนักพัฒนาและผู้ดูแลระบบ

> สำหรับคำสั่งทดสอบ backend/frontend และการ deploy อัตโนมัติด้วย `pull_all.sh` ดูที่ [การทดสอบและการนำขึ้นระบบ](testing-and-deployment.md) · ขั้นตอนตัดเวอร์ชันดูที่ [เวอร์ชันและการปล่อยงาน](versioning-and-releases.md)

---

## 1. โครงสร้างไฟล์ติดตั้งใน Root

- `setup.sh` — สคริปต์เริ่มต้นระบบอัตโนมัติ (Swarm + Networks + ตรวจ Traefik + Infrastructure + Deploy แอป)
- `setup_traefik.sh` — ติดตั้ง Traefik Proxy ตัวกลาง (ครั้งเดียวต่อเครื่อง — แชร์ร่วมทุก environment)
- `pull_all.sh` — ดึงโค้ดล่าสุด, build image และอัปเดต Swarm stack แบบ zero-downtime
- `rollback.sh` — สลับกลับไปใช้ image tag ก่อนหน้าโดยไม่แก้ไขประวัติ Git
- `docker-compose.{infra,proxy,app,test}.yml` — นิยาม services ของ Infrastructure, Proxy, App และ Test Harness

---

## 2. การติดตั้งด้วย Docker Swarm

### 2.1 โคลนและตั้งค่า `.env`

```bash
git clone git@github.com:piriyalai-dev/pirivoice.git pirivoice
cd pirivoice
cp .env.example .env
nano .env
```

ตัวแปรสำคัญที่ต้องกำหนดใน `.env`:

| ตัวแปร | ความหมาย | ตัวอย่าง |
|---|---|---|
| `ENV_NAME` | ชื่อ environment — ใช้ตั้งชื่อ network / stack / volume / image | `pirivoice_staging`, `pirivoice_production` |
| `API_DOMAIN` | domain ของ API (Traefik route ไป backend) | `api.pirivoice.com` |
| `WEB_DOMAIN` | domain ของเว็บ (Traefik route ไป frontend) | `www.pirivoice.com` |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | ข้อมูลเชื่อมต่อ PostgreSQL | `piri` / ... / `piri_db` |
| `VITE_API_BASE_URL` | URL ที่หน้าเว็บใช้เรียก API (ตรงกับ `API_DOMAIN` + โปรโตคอล) | `https://api.pirivoice.com` |

### 2.2 ติดตั้ง Traefik Proxy ตัวกลาง (ครั้งเดียวต่อเครื่อง)

```bash
chmod +x setup_traefik.sh
./setup_traefik.sh              # เปิด Swarm + สร้าง traefik-public + deploy stack global_proxy
# ./setup_traefik.sh --remove   # ถอด Traefik ออกจากเครื่อง
```

> หากเครื่องมี `global_proxy` รันอยู่แล้ว (หรือมีระบบอื่นใน Swarm เดียวกันติดตั้งไว้แล้ว) ให้ข้ามขั้นตอนนี้

- **Routing:** `Host(${API_DOMAIN})` → backend `:8000` · `Host(${WEB_DOMAIN})` → frontend `:80`
- **HTTPS:** หากต้องการเปิด Let's Encrypt ที่ Traefik ให้ตั้ง `ACME_EMAIL` ใน `.env`, เปิดบล็อก HTTPS ใน `docker-compose.proxy.yml`, รัน `./setup_traefik.sh` ใหม่ แล้วปรับ `VITE_API_BASE_URL` เป็น `https://...` ก่อน rebuild frontend (ถ้าอยู่หลัง Cloudflare proxy ให้ใช้ edge TLS หรือ DNS-01 challenge)

### 2.3 รันระบบด้วย `setup.sh`

```bash
chmod +x setup.sh
./setup.sh            # เปิด Swarm, สร้าง networks, deploy ${ENV_NAME}_infra และ ${ENV_NAME}_app
./setup.sh --no-build # ข้ามขั้นตอน build ใช้ image เดิม
```

หรือรันทีละขั้นด้วยมือ:

```bash
docker swarm init
docker network create --driver=overlay app-internal-${ENV_NAME}
docker network create --driver=overlay traefik-public
set -a; . ./.env; set +a
docker stack deploy -c docker-compose.infra.yml ${ENV_NAME}_infra
./pull_all.sh
```

---

## 3. การรันเพื่อพัฒนา (Local Dev)

```bash
# 1. เตรียม .env (กำหนด DATABASE_URL, JWT_SECRET, API_KEY, SUPER_ADMIN_ID)
cp .env.example .env

# 2. รัน PostgreSQL (Docker)
docker run -d --name piri_dev_db \
  -e POSTGRES_USER=piri -e POSTGRES_PASSWORD=piri_dev_pw -e POSTGRES_DB=piri_dev \
  -p 5434:5432 postgres:16-alpine

# 3. Backend (:8000)
cd backend
./venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload

# 4. Seed ข้อมูลตัวอย่าง (ถ้าต้องการ)
DATABASE_URL=postgresql://piri:piri_dev_pw@localhost:5434/piri_dev ./venv/bin/python -m scripts.seed_data

# 5. Frontend (:5173)
cd ../frontend
npm run dev
```

### บัญชีตัวอย่างจาก `seed_data` (รหัสผ่านเริ่มต้น: `1234` — บังคับเปลี่ยนเมื่อใช้งานจริง)

| บัญชี | ตำแหน่ง | ขอบเขตการเห็น |
|---|---|---|
| `41001` | หัวหน้าห้อง ม.4/1 | เรื่องระดับห้อง |
| `41002` | รองวิชาการ | เรื่องระดับห้อง |
| `99401` | ประธานระดับ ม.4 | เรื่องระดับ (ส่งต่อขึ้นมา) |
| `99001` | ประธานสภา (Admin) | ทุกเรื่อง + Dashboard |
| `41006` | นักเรียน ม.4/1 | เรื่องของตัวเอง |

---

## 4. บัญชีผู้ดูแลระบบอัตโนมัติ (First Boot)

เมื่อ backend สตาร์ทครั้งแรกและยังไม่มีบัญชีตำแหน่งระดับสูง ระบบจะสร้าง 3 บัญชีให้อัตโนมัติแบบ idempotent ได้แก่ `admin`, `teacher_council` และ `council_president` พร้อม username สุ่มและรหัสผ่านชั่วคราว 12 ตัว (บังคับเปลี่ยนรหัสเมื่อเข้าสู่ระบบครั้งแรก)

ตรวจสอบ credentials แรกเข้าจาก log ของ backend หรือไฟล์ที่กำหนดไว้ใน `SEED_CREDENTIALS_FILE` (ค่าเริ่มต้น `default_admin_credentials.txt`):

```bash
docker service logs ${ENV_NAME}_app_backend | grep "username"
```

> หลังเปลี่ยนรหัสผ่านครั้งแรกครบแล้ว ควรลบไฟล์ credentials ชั่วคราวทิ้งทันที

---

## 5. การเทส, Rollback และล้างฐานข้อมูลเริ่มต้นใหม่

### ทดสอบ Backend (Docker Test Harness)

```bash
docker compose -f docker-compose.test.yml run --rm test_runner \
  sh -c "export PYTHONDONTWRITEBYTECODE=1 && python -m pytest -p no:cacheprovider -v /app/tests/"
```

### Rollback

```bash
./rollback.sh --list
./rollback.sh <commit-sha>
```

### รีเซ็ตระบบ (ล้างข้อมูลเริ่มต้นใหม่ทั้งหมด)

```bash
set -a; . ./.env; set +a
docker stack rm ${ENV_NAME}_app
docker stack rm ${ENV_NAME}_infra
docker volume rm ${ENV_NAME}_postgres_data   # ⚠️ ข้อมูลในฐานข้อมูลจะหายถาวร
docker stack deploy -c docker-compose.infra.yml ${ENV_NAME}_infra
./pull_all.sh
```
