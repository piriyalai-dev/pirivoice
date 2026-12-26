# PIRIvoice (`pirivoice`) — แพลตฟอร์มรับฟังความคิดเห็นและบริหารกิจกรรมสภานักเรียน

**PIRIvoice** (*เสียงจากชาวพิริยาลัย* — เดิมชื่อ PRSC Portal) คือแพลตฟอร์มกลางสำหรับรับเรื่องร้องเรียน ข้อเสนอแนะ ประกาศข่าวสาร และบริหารกิจกรรมของสภานักเรียน โรงเรียนพิริยาลัยจังหวัดแพร่ ออกแบบมาเพื่อให้เสียงของนักเรียนส่งถึงผู้รับผิดชอบได้จริง มีความโปร่งใส และติดตามความคืบหน้าได้ตลอดเส้นทาง

ดูเวอร์ชันปัจจุบันได้ที่ [`VERSION`](VERSION) และบันทึกการพัฒนาทุกเวอร์ชันใน [`CHANGELOG.md`](CHANGELOG.md)

---

## แนวคิดหลักของระบบ

PIRIvoice เชื่อมโยงนักเรียน ครู และสภานักเรียนเข้าด้วยกันบนโครงสร้างสายงานจริงของโรงเรียน ผ่านกลไกส่งต่อเรื่องตามลำดับขั้น (**Escalation Pyramid**) และผูกข้อมูลทั้งหมดเข้ากับแกน **ปีการศึกษาและภาคเรียน** เพื่อเก็บประวัติต่อเนื่องข้ามปีโดยไม่เขียนทับข้อมูลเดิม

```text
นักเรียน / ห้องเรียน ──▶ หัวหน้าห้อง + รอง 4 ฝ่าย ──▶ ประธานระดับชั้น ──▶ สภานักเรียน / ผู้ดูแลระบบ
```

---

## ความสามารถหลัก

- **แจ้งเรื่องและติดตามผล (Issues & Escalation):** ฟอร์มแจ้งปัญหาแบบขั้นตอนพร้อมแนบรูปหลักฐาน, ไทม์ไลน์อัปเดตสถานะ, ระบบคอมเมนต์, การรับเรื่องแทนตามระดับชั้น, การแก้ไข/ยกเลิก และแดชบอร์ดสรุปสถิติแยกตามหมวดหมู่และระดับชั้น
- **PIRI Boards & ข้อเสนอแนะสาธารณะ:** กระดานเปิดรับไอเดียและโหวตสาธารณะ รองรับการแสดงความรู้สึก (Reactions), มุมมองสาธารณะ, OG Share Preview และระบบแจ้งรายงานความไม่เหมาะสม
- **กิจกรรมและประกาศโรงเรียน:** จัดการประกาศทั่วไป/ประกาศเร่งด่วน, กิจกรรมโรงเรียนพร้อมระบบลงทะเบียนและสแกน QR เช็กอิน, และคลังคู่มือ P.R. Playbooks
- **การแจ้งเตือนแบบ Real-Time:** แจ้งเตือนในแอปและตัวนับ Badge แบบทันทีผ่าน PostgreSQL `LISTEN/NOTIFY` + SSE, Web Push ผ่าน transactional outbox, การตั้งค่า Quiet Hours และ Deep Link
- **บริหารข้อมูลนักเรียนและสิทธิ์ (RBAC):** นำเข้านักเรียนจาก Excel พร้อม Dry-Run Preview ผ่านคิว ARQ, ระบบย้ายห้องและเลื่อนชั้นข้ามปีการศึกษา, บัญชีพิเศษ และการจัดการสิทธิ์ 13 บทบาทตามขอบเขตข้อมูล
- **ระบบตรวจสอบสถานะเซิร์ฟเวอร์และ Live Logs:** หน้า `/app/system` สำหรับผู้ดูแลระบบ เพื่อติดตามสุขภาพเครื่อง (Host metrics), Docker containers, APM, ฐานข้อมูล, Backup heartbeat และ Terminal Live Logs แบบเรียลไทม์
- **เชื่อมต่อกับ Pixel Stand (`piripixel`):** รองรับ Seamless SSO เพื่อเปิดระบบแปรอักษร Pixel Stand แบบไร้รอยต่อภายในแอป พร้อมส่งรายชื่อนักเรียนตามระดับ/ห้องผ่าน Internal Roster API และรวม Log กิจกรรมข้ามระบบ

---

## สถาปัตยกรรมและเทคโนโลยี

| ส่วน | เทคโนโลยีหลัก | บทบาท |
|---|---|---|
| **Frontend** | Vue 3 · TypeScript · Vite · VitePress | เว็บแอปหลัก (UI v2) และศูนย์ช่วยเหลือ `/docs/` |
| **Backend** | FastAPI (Python 3.12+) · raw `asyncpg` | REST API, RBAC, SSE notification stream และ telemetry |
| **Workers & Monitor** | ARQ (Redis) · `monitor` collector | งานเบื้องหลัง (Excel import, Web Push outbox) และเก็บสถิติเครื่อง/Docker |
| **Data & Realtime** | PostgreSQL 16 · Redis 7 | ฐานข้อมูลหลักผูกปีการศึกษา, cache และ `LISTEN/NOTIFY` |
| **Deployment** | Docker Swarm · Traefik | แยก `staging` และ `production` บนโครงสร้างเดียวกันพร้อม zero-downtime deploy |

---

## โครงสร้างโปรเจกต์

```text
pirivoice/
├── backend/     FastAPI + raw asyncpg, migrations, ARQ workers และ monitor collector
├── frontend/    Vue 3 + TypeScript SPA (UI v2)
├── docs/        คู่มือผู้ใช้ สตาฟ ผู้ดูแลระบบ (VitePress /docs/) และ Developer Playbook
├── ops/         สคริปต์สำรองข้อมูล ตรวจสอบดิสก์ และดูแล media volume
├── reports/     เครื่องมือสร้างรายงานเอกสารราชการ (.odt) และแคปภาพคู่มือ
└── scripts/     เครื่องมือตรวจสอบ version manifest และซิงค์เอกสาร
```

---

## เอกสารที่เกี่ยวข้อง

- **ศูนย์ช่วยเหลือและคู่มือระบบ:** [`docs/index.md`](docs/index.md) (แสดงบนเว็บที่ `/docs/`) และขอบเขตระบบ [`docs/scope.md`](docs/scope.md)
- **สำหรับนักพัฒนาและผู้ดูแลระบบ:**
  - [`docs/4-developer-playbook/index.md`](docs/4-developer-playbook/index.md) — ดัชนีคู่มือนักพัฒนาและ [System Architecture Document (SAD)](docs/4-developer-playbook/SYSTEM_ARCHITECTURE.md)
  - [`docs/4-developer-playbook/setup-and-operations.md`](docs/4-developer-playbook/setup-and-operations.md) — วิธีติดตั้ง รันพัฒนา ทดสอบ และดูแลระบบเบื้องต้น
  - [`docs/4-developer-playbook/testing-and-deployment.md`](docs/4-developer-playbook/testing-and-deployment.md) — มาตรฐานการทดสอบและการนำขึ้น Docker Swarm
  - [`docs/4-developer-playbook/versioning-and-releases.md`](docs/4-developer-playbook/versioning-and-releases.md) — แนวทางนับเวอร์ชันและปล่อยรุ่น
