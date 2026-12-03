# การเฝ้าระวังเซิร์ฟเวอร์ (Server Monitoring — Phase 1–2)

หน้า `/app/system` (admin-only) ที่ทำให้เห็นสุขภาพเครื่องและ **ทุก container บนเครื่อง**
โดยไม่ต้อง SSH — บทนี้คือ runbook ของ collector ที่ทำให้หน้านั้นมีข้อมูล

- 🐳 **Collector** — service `monitor` ใช้ image เดียวกับ backend อ่าน `/host/proc` + Docker API
- 🗄️ **ประวัติ** — ตาราง `monitor_*` ใน DB ของ env นั้น (retention 3 ชั้น)
- 🔌 **API** — `/api/monitor/*` (admin-only) + fallback จาก DB เมื่อ collector ตาย
- 🧰 **ปฏิบัติการ** — ตรวจสุขภาพ, ตั้ง secret, troubleshooting, rollback

## โครงสร้าง

```
Vue /app/system ──poll 5s──► backend /api/monitor/* ──► PostgreSQL (monitor_*)
                                  │ live paths                    ▲
                                  ▼                               │
                            monitor collector ─────sample──────────┘
                              │            │
                              │            └── probe backend /health
                              ▼
                    docker_socket_proxy (tecnativa, GET-only)
                              ▼
                     /var/run/docker.sock ──► Docker API (ทุก container)
        collector อ่าน /proc,/ /run ของ host ผ่าน bind mount ro
```

| service (ใน stack `${ENV_NAME}_app`) | หน้าที่ | network |
|---|---|---|
| `monitor` | collector (พอร์ต 9101 ภายใน) + เขียนประวัติ | `shared_network` เท่านั้น |
| `docker_socket_proxy` | proxy Docker API แบบอ่านอย่างเดียว | `shared_network` เท่านั้น |

ทั้งคู่มี `constraints: [node.role == manager]` และ `replicas: 1` — **ห้ามเพิ่ม replica**
(จะแย่งกันเขียน sample; retention ยังมี advisory lock แต่ไม่จำเป็นต้องเสี่ยง)

## Environment

| ตัวแปร | ใช้ที่ | ความหมาย |
|---|---|---|
| `MONITOR_SECRET` | backend + monitor | header `X-Monitor-Secret` · **ว่าง = ปิด** (backend fallback DB, collector ตอบ 503) |
| `MONITOR_COLLECTOR_URL` | backend | default `http://monitor:9101` (ตั้งใน compose แล้ว) |
| `MONITOR_LOGS_SCOPE` | monitor | `env` (default) = ดู log/inspect เฉพาะ stack ที่ namespace ขึ้นต้นด้วย `${ENV_NAME}` · `all` = ทุก container |
| `DOCKER_PROXY_URL` | monitor | default `http://docker_socket_proxy:2375` |

**สร้าง secret:** `python3 -c "import secrets; print(secrets.token_hex(32))"` แล้วใส่ใน `.env`
ของ clone นั้น · เปลี่ยน secret = ต้อง redeploy **ทั้งสอง service พร้อมกัน**
(`docker service update --force ${ENV_NAME}_app_monitor ${ENV_NAME}_app_backend`)

## สิ่งที่ collector เก็บ

- **host ทุก 10 วิ** — CPU รวม/แยกคอร์ (user/system/iowait/steal), load, RAM (แยก cache),
  swap + swap I/O, diskstats (bps/IOPS), net/dev (rx/tx/drops), TCP states,
  file-nr, OOM counter, mount usage/inode, uptime, NTP/reboot-required marker
- **container ทุก 30 วิ** — ทุก container บนเครื่อง (ไม่กรอง stack): state, health,
  exit code, OOMKilled, restart count, CPU%, RAM/limit, net, blkio, PIDs, image
- **docker system df ทุก 15 นาที** (คำนวณขนาดสด ใช้ 20–80 วิ ⇒ รันเป็น background task ไม่บล็อก tick) · **probe backend /health ทุก 10 วิ** (p95 ให้แถบ dashboard)
- **events** — state เปลี่ยน / restart / OOM (เข้า `monitor_events`)

**Retention** (collector ทำเอง ทุก 5 นาที ใต้ `pg_advisory_xact_lock`):
raw 10 วิ เก็บ 25 ชม. → rollup 1 นาที เก็บ 8 วัน → rollup 15 นาที เก็บ 31 วัน ·
container raw → rollup 5 นาที เก็บ 31 วัน · probe/df 31 วัน · events 90 วัน

## API (admin-only ทุกเส้น)

| Endpoint | ให้อะไร |
|---|---|
| `GET /api/monitor/health` | แถบ dashboard: สถานะ, counts, cpu/mem/disk %, api p95, sparkline, issues |
| `GET /api/monitor/snapshot` | host live + containers ทั้งหมด + docker df (+`stale` เมื่อ collector ล่ม) |
| `GET /api/monitor/host/series?window=15m\|1h\|24h\|7d\|30d&per_core=` | อนุกรมจาก raw/rollup ตามช่วง |
| `GET /api/monitor/host/info` | OS/kernel/CPU/Docker version |
| `GET /api/monitor/containers` | inventory ทุก container + restarts 24 ชม. |
| `GET /api/monitor/containers/{id}/inspect` | ข้อมูล container (ตัดค่า env) |
| `GET /api/monitor/containers/{id}/logs?tail=&since=` | log ล่าสุด (จำกัดตาม `MONITOR_LOGS_SCOPE`) |
| `GET /api/monitor/docker/storage` | docker system df |
| `GET /api/monitor/events?window=` | timeline เหตุการณ์ |

ด่านสิทธิ์: `get_current_user` → `assert_admin` (`core/rbac.py`) — `X-API-Key` ไม่ผ่าน
(ต้องเป็นมนุษย์ admin) · **ห้ามใส่ `audit_service.log_read` ใน endpoint ที่ poll 5 วิ**
(เฉพาะ log/inspect ที่บันทึก audit)

## ตรวจหลัง deploy

```bash
ssh pirivoice-prod                      # หรือ path ของ clone ที่กำลังตรวจ
docker service ls | grep -E 'monitor|docker_socket_proxy'
docker service ps ${ENV_NAME}_app_monitor --no-trunc
docker service logs --tail 200 ${ENV_NAME}_app_monitor
```
- log ขึ้น `host /proc ตรวจผ่าน — PID 1 = ...` และ `collector เริ่มทำงาน`
- DB: `SELECT count(*), max(ts) FROM monitor_host_samples;` ต้องโตต่อเนื่อง
- **เทียบจำนวน container:** `docker ps -a -q | wc -l` (host) = `total` จาก
  `GET /api/monitor/containers` (ต้องเท่ากัน — พิสูจน์ว่าเห็นทุกตัว)
- proxy อ่านอย่างเดียว: `POST /containers/{id}/restart` ผ่าน proxy ต้องได้ **403**
- UI: admin เห็นเมนู "ระบบ → สถานะเซิร์ฟเวอร์" + แถบ health บน dashboard ·
  user ปกติไม่เห็นเมนู และ `/app/system` ถูก guard ดีดกลับ · `/api/monitor/*` → 403

## หลักปฏิบัติเฉพาะโดเมนจากบทเรียนจริง

### Swarm ไม่รองรับ `pid: host` / `network_mode: host` — อ่าน host ผ่าน bind mount
`docker stack deploy` เมินสอง option นี้เงียบ ๆ → collector เห็น `/proc` ของตัวเองและ psutil อ่าน host ไม่ได้

- bind แยกสามจุด: `/proc:/host/proc:ro`, `/:/host/root:ro`, `/run:/host/run:ro`
- parse ไฟล์เองใน pure function (`backend/monitor/procs.py`) เพื่อ unit test ได้โดยไม่ต้องมี host
- ตรวจตอน start ว่า `/host/proc/1/comm` เป็น `systemd`/`init` ไม่ใช่ process ของ collector; ค่าแปลกให้ log error ชัด ๆ
- อัตราเร็ว (CPU%, IO, net) คำนวณจาก delta ของสอง snapshot กับ `elapsed` จริง ไม่ใช่ tick คงที่ (tick ยืดได้เมื่อ Docker API ตอบช้า)
- ตัวนับรีเซ็ต → คืน `None` ไม่ใช่ค่าติดลบ

### Docker socket: backend ห้ามถือ และต้องข้าม container ที่ exited
- backend ไม่ mount `/var/run/docker.sock` แม้แต่ replica เดียว; มีแต่ `monitor` ที่คุยผ่าน proxy
- proxy เปิดเฉพาะ `CONTAINERS/IMAGES/INFO/SYSTEM/LOGS/VERSION` และปิด `POST`/`EXEC`/`ALLOW_START/STOP/RESTARTS`
- container ที่ exited แล้ว `docker stats` ตอบ 404/409 — ต้อง skip ต่อตัว ไม่งั้น snapshot ล้มทั้งก้อน
- `MONITOR_SECRET` ว่าง = collector ตอบ 503 (fail-closed) และ backend ถอยไปอ่าน DB

### ค่าที่อ่านจาก DB และ collector — jsonb เป็น str, REAL ปัดเศษ, poll ต้อง `noCache`
- asyncpg คืน `json`/`jsonb` เป็น string → `json.loads` ก่อนส่งออก (helper `_jload()` ทุกจุดใน `services/monitor_service.py`)
- คอลัมน์ `REAL` (float4) ไม่เก็บทศนิยมตรง → assert ด้วย approx ไม่ใช่ `== 33.3`
- endpoint ที่ poll ทุก 5 วินาทีต้องส่ง `{ noCache: true }` ทุกครั้ง ไม่งั้นได้ค่าเก่าและ revalidate ซ้อน
- docker logs เป็น multiplexed stream 8-byte header (raw ถ้า TTY) + ANSI + partial frame → demux/strip ใน `monitor/logstream.py`
- collector เขียน JSON เป็น string + cast `$n::jsonb`; rollup ใช้ `date_bin` + `ON CONFLICT DO NOTHING` ใต้ `pg_advisory_xact_lock`

### APM query logger: `init` ต้องเป็น async และ callback ต้องไม่ raise
`asyncpg.create_pool(init=fn)` await `fn(conn)` — ถ้า `fn` เป็น sync จะได้ `TypeError: object NoneType can't be used in 'await' expression` ตอน acquire แรก และ API 500 ทั้งระบบ

- `async def init_connection(conn): conn.add_query_logger(on_query)` แล้วส่ง `init=` ให้ `create_pool`
- `record` มี `.query/.args/.timeout/.elapsed/.exception`; callback ต้องกลืน exception ไม่ให้หลุด
- contextvar ที่ตั้งใน middleware มองเห็นใน callback ของ event loop เดียวกัน → สะสม `db_ms` / `query_count` ต่อ request ได้
- normalize คิวรีเป็น `$n` + hash ก่อนเก็บ เพื่อ cardinality คงที่
- p50/p95/p99 ประมาณจาก histogram (`LATENCY_BUCKETS`) ไม่ใช่เก็บทุก sample

### Heartbeat จากสคริปต์ต้องไม่ทำให้ backup ล้ม
`ops/backup/backup.sh` ใช้ `set -euo pipefail` — curl ที่รายงานเข้า monitor ต้องปิดด้วย `|| true` ไม่งั้น endpoint ล่มจะฆ่า backup ทั้งรอบ

- งาน backup ใหม่ตั้ง `MONITOR_API_URL` และใช้ `API_KEY` เดิม; ไม่ตั้ง = ข้ามเงียบ ๆ
- ส่ง `status` ให้ชัดทั้ง `success` และ `failed` เพื่อให้แยก "ยังไม่วิ่ง" กับ "วิ่งแล้วล้ม" ได้

## Troubleshooting

| อาการ | สาเหตุที่พบบ่อย | ตรวจ/แก้ |
|---|---|---|
| หน้าโชว์ "เชื่อมต่อ collector ไม่ได้" + ข้อมูลจาก DB | `MONITOR_SECRET` ว่าง/ไม่ตรงกัน · monitor crashloop | `docker service logs ..._monitor` · เทียบ secret ใน `.env` |
| host values ว่าง แต่ container ปกติ | bind mount `/proc` ไม่ขึ้น (หรือรันนอก manager) | self-check log · `docker service inspect ... --format '{{json .Spec.TaskTemplate.ContainerSpec.Mounts}}'` |
| containers ว่าง | docker proxy หรือ network | `curl` จาก container ชั่วคราวบน shared_network ไปที่ `docker_socket_proxy:2375/version` |
| log 403 | `MONITOR_LOGS_SCOPE=env` + container ของ stack อื่น | ตั้ง `all` ถ้าเจ้าของเครื่องยืนยัน |
| ตารางโตเร็ว | collector ไม่ได้รัน retention (ปิดไปนาน) | เปิด monitor ให้รัน 5 นาที หรือรัน `monitor.rollups.run_retention(pool)` |
| Rollback แล้ว monitor crashloop | image เก่าไม่มีโมดูล `monitor` | `docker service rm ${ENV_NAME}_app_monitor ${ENV_NAME}_app_docker_socket_proxy` (หรือ checkout compose เก่า) — schema additive ไม่ต้องถอย |

## Phase 3–4 (ยังไม่ทำในรอบนี้)

APM (p50/p95/p99, slow-request breakdown, event loop lag), pg diagnostics/locks/slow queries,
Diagnostic Rule Engine (Triage อัตโนมัติ), Backup heartbeat, SSL/probe ภายนอก
— seam: `/api/monitor/*`, `monitor_events.detail`, `monitor_probe_samples`,
rollup schema · polling เปลี่ยนเป็น SSE ได้โดยไม่แตะตาราง

## Phase 3–4 — APM, diagnostics, backup, probes, alerts

### ข้อมูลที่ backend เก็บเอง (ไม่ต้องพึ่ง Prometheus/pg_stat_statements)

| กลไก | ที่อยู่ | เก็บอะไร |
|---|---|---|
| HTTP middleware | `backend/main.py` `apm_telemetry_middleware` | ทุก `/api/*` (ยกเว้น `/api/monitor/*`): total ms, status, IP, path ที่ normalize id |
| asyncpg query logger | `backend/core/telemetry.py` `init_connection` | เวลา DB + จำนวนคิวรีต่อ request (ต้องคำนวณ App vs DB) + สถิติคิวรี |
| Aggregator + flusher | `core/telemetry.py` | สรุปต่อนาทีต่อ replica → `monitor_apm_minute` (histogram), `monitor_query_stats`, `monitor_traffic_ip`, `monitor_eventloop_samples` |
| Event-loop lag | task ทุก 0.5 วิ | drift ของ `asyncio.sleep` ⇒ ตัวชี้ sync code บล็อก worker |

⚠️ **กติกาการจับข้อมูล:** เก็บเฉพาะ "นาทีที่ปิดแล้ว" และใส่ `replica` ใน PK
⇒ ไม่มี upsert-add ที่ต้องรวม histogram; retry ได้โดยไม่นับซ้ำ
· slow requests (≥ `MONITOR_SLOW_MS` หรือ 5xx) ถูก enqueue แล้ว flush ทุก 15 วิ
· retention: APM/query 31 วัน · slow requests 30 วัน · traffic ราย IP **24 ชม.**

### API เพิ่ม

| Endpoint | ให้อะไร |
|---|---|
| `GET /api/monitor/apm?window=` | RPS/peak, error 4xx/5xx, p50/p95/p99 (+series), volume, top endpoints, event loop lag |
| `GET /api/monitor/apm/slow?window=` | slow requests + `db_ms`/`app_ms`/`query_count` (N+1) |
| `GET /api/monitor/db?window=` | connections/pool, cache hit, locks + query ค้าง, top queries, ตาราง/index |
| `GET /api/monitor/diagnostics` | rule engine ภาษาไทย (severity critical/warn) + `action_tab` |
| `GET /api/monitor/backups?days=` | backup heartbeat |
| `POST /api/monitor/backup-report` | รับรายงานจากสคริปต์ (**X-API-Key**, ไม่ใช่ admin) |
| `GET /api/monitor/probes` | probe ล่าสุดต่อ target + SSL days |
| `GET /api/monitor/traffic?window=` | 401/403/404 รายชั่วโมง + Top IP 15 นาที |

### ต่อ backup เข้าแดชบอร์ด

1. ตั้งใน `.env` ของ clone ที่รัน backup: `MONITOR_API_URL=https://api.pirivoice.com`
   (ใช้ `API_KEY` เดิมที่มีอยู่แล้ว) · staging ใช้ `https://prsc-api-test.pirivoice.com`
2. `ops/backup/backup.sh` จะ POST `{"job":"backup-<ENV_NAME>","status":"success|failed",...}`
   อัตโนมัติ (ไม่ตั้ง = ข้ามเงียบ ๆ) — `die()` รายงาน `failed` ให้ด้วย
3. แท็บ "งานเบื้องหลัง" จะโชว์แท่ง 30 วัน + diagnostics เตือนเมื่อไม่มีรายงาน >26 ชม.
   หรือขนาดไฟล์ 0

### Probes / alerts

```bash
# .env ของ env ที่ต้องการ (collector อ่าน)
MONITOR_PROBE_TARGETS="web=https://www.pirivoice.com,api=https://api.pirivoice.com"
MONITOR_ALERT_WEBHOOK=https://discord.com/api/webhooks/...   # ว่าง = ปิด
```
- probe ยิงทุก 60 วิ (status + TTFB + SSL days) — SSL < 14 วันขึ้นเหลือง, < 7 วันแดง
- alert loop เช็ก diagnostics ทุก 5 นาที ยิง webhook เฉพาะ `critical` และ dedupe 30 นาที
  (บันทึก `monitor_events.kind='alert_sent'` — กัน 3 replica ยิงซ้ำ)
