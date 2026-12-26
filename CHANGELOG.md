# CHANGELOG — PIRIvoice

> เขียนไว้ให้คนที่ต้องมารับช่วงต่อ อ่านแล้วรู้ว่า "ตอนนั้นคิดอะไร"
> ไม่ใช่แค่รายการเพิ่ม/แก้ แต่เป็นบันทึกว่าปัญหาคืออะไร ทางเลือกมีอะไร และทำไมเลือกทางนี้

commit แรก `1557490` 8 ส.ค. 2026 — Initial commit 99 ไฟล์ 15,377 บรรทัด
31 ต.ค. 2026 — FastAPI + Vue 3 SPA + PostgreSQL 16 + Redis (ARQ queues) + Docker Swarm
329 commits · 111 PR ที่ merge · 36 เวอร์ชัน · 29 migration

**เรียงจากใหม่ไปเก่า** — v2.3.0 อยู่บนสุด ไล่ลงไปถึง v0.1.0
ถ้าจะอ่านตามลำดับที่มันเกิดขึ้นจริง ให้เริ่มจากล่างขึ้นบน

---

## วิธีอ่าน

ทุกเวอร์ชันใช้หัวข้อชุดเดียวกัน ถ้าเวอร์ชันไหนไม่มีเรื่องในหัวข้อนั้นก็ตัดหัวข้อนั้นทิ้ง ไม่ยัดให้ครบ:

| หัวข้อ | ตอบอะไร |
|---|---|
| **บริบท ณ ตอนนั้น** | ตอนนั้นมีอะไรแล้ว ขาดอะไร ระบบใหญ่แค่ไหน |
| **สิ่งที่ทำ** | รอบนี้ทำอะไร เล่าเป็นเรื่อง ไม่ใช่ลิสต์ commit |
| **ตัดสินใจเพราะ** | ทางเลือกที่มี และทำไมเลือกทางนี้ |
| **เทคโนโลยีที่เปลี่ยน/ลอง** | เพิ่ม ถอด หรือลองอะไร |
| **พังแล้วแก้อย่างไร** | bug หรือ incident ที่เจอ และแก้ยังไง |
| **บทเรียน** | รอบนั้นสอนอะไร — ทั้งที่ผ่านมาได้ และที่ยังเจ็บอยู่ |

ข้อความไหนที่บอกว่า "ตัดสินใจเพราะ…" จะมีที่มากำกับ:
- `> ที่มา: …` = มีหลักฐานตรง (PR, commit message, เอกสารหรือบทเรียน ณ ตอนนั้น)
- `> อนุมานจาก diff` = อ่านจากโค้ดและชื่อ commit ที่เปลี่ยนแล้วสรุปเอง ไม่มีใครพูดแบบนี้ตรง ๆ

> **ที่มาของทั้งไฟล์:** 36 เวอร์ชันนี้เขียนย้อนหลังเมื่อ 31 ต.ค. 2026 จาก
> `git log`, tag, PR ที่ merge แล้ว, `CHANGELOG.md` เดิม และ `docs/skills.md`
> วันที่ในหัวข้อคือวันที่งานนั้นเกิดขึ้นจริง ส่วน tag และ GitHub Release ถูกสร้างย้อนหลังในวันเดียวกัน
> — ไม่มีการ backdate tag

---

## ตัวเลขรวม (ณ 31 ต.ค. 2026)

| | |
|---|---|
| commit ที่ reachable จาก HEAD | **329** |
| first-parent (เส้นหลัก) | 183 |
| pull request ที่ merge | **111** (#1–#111 ครบ ไม่มีเลขข้าม) |
| เวอร์ชัน | **36** (6 ก่อน 1.0.0 + 25 ในสาย 1.x + 5 ในสาย 2.x) |
| migration | **29** ไฟล์ (`001`–`029`) |
| ช่วงเวลา | 8 ส.ค. 2026 → 31 ต.ค. 2026 (84 วัน) |
| production | `www.pirivoice.com` / `api.pirivoice.com` |
| staging | `prsc-test.pirivoice.com` / `prsc-api-test.pirivoice.com` |

### หกยุค (ไล่จากใหม่ไปเก่า)

| ยุค | ช่วง | เกิดอะไร |
|---|---|---|
| **6. แกนเวลา เอกสาร และเลขเวอร์ชัน** | 2.0.0–2.3.0 (ต.ค.) | ปีการศึกษา · เลื่อนชั้น · ย้ายห้อง · คู่มือ 4 เล่ม + `/docs/` · SemVer |
| **5. UX overhaul R0–R6** | 1.21.0–1.24.0 (ต.ค.) | design tokens · app shell · 44dp · ถอด daisyUI · หน้าแรก "งานของวันนี้" |
| **4. กิจกรรมและช่องทางแจ้งเตือน** | 1.13.0–1.20.0 (ก.ย.) | ประกาศ · PWA · Web Push · SSE · ระบบกิจกรรม · Deep Link |
| **3. ระบบสภาและหน้าสาธารณะ** | 1.7.0–1.12.0 (ส.ค.–ก.ย.) | Playbooks · Landing · iOS shell · design system · RBAC · audit |
| **2. วงจรชีวิตของเรื่อง** | 1.0.0–1.6.0 (ส.ค.) | Go-Live · rejected · คอมเมนต์ · รับแทน · PIRI Boards · แจ้งเตือน |
| **1. ตั้งไข่และขึ้นระบบ** | 0.1.0–0.6.0 (ส.ค.) | monorepo · 3 หมวด · Excel queue · rebrand · setup.sh + Traefik |

---

## เปลี่ยนเทคโนโลยีอะไรไปบ้าง

แต่ละแถวคือการเปลี่ยนที่ย้อนกลับยาก หรือไม่คุ้มจะย้อน

| จาก | ไป | เวอร์ชัน | เพราะอะไร |
|---|---|---|---|
| import Excel ใน request | ARQ worker + คิว | 0.4.0 | ไฟล์ใหญ่ทำให้ request ค้างและ timeout |
| deploy ทีละคำสั่ง | `setup.sh` + Traefik ตัวกลาง | 0.6.0 | ตั้ง environment ใหม่ต้องทำซ้ำและลืมง่าย |
| แจ้งเตือนในแอปเท่านั้น | transactional outbox + Web Push | 1.16.0 | ปิดแอปแล้วผู้ใช้ไม่รู้เรื่อง |
| poll badge เป็นระยะ | Postgres `LISTEN/NOTIFY` + SSE | 1.17.0 | poll สิ้นเปลืองและช้า — มีแหล่งความจริงเดียวอยู่แล้ว |
| สี/ระยะกระจายรายหน้า | design tokens + ด่าน lint | 1.21.0–1.23.0 | หน้าจอเริ่มพูดคนละภาษา |
| daisyUI + emerald | design system ของเรา + สเกล `ok-*` | 1.23.0 | ซ้อนกับระบบเดิมและความหมายสีกำกวม |
| นักเรียน = รหัสนักเรียน | นักเรียน = (รหัสนักเรียน, ปีการศึกษา) | 2.0.0 | ขึ้นปีใหม่แล้วต้องเก็บประวัติ ไม่ใช่เขียนทับ |
| ไม่มีเลขเวอร์ชัน | `VERSION` + `/api/version` + `release.sh` | 2.3.0 | ตอบไม่ได้ว่า production รันโค้ดชุดไหน |
| คู่มือเป็นไฟล์แยก | VitePress ที่ `/docs/` | 2.2.0 | ผู้ใช้ต้องหาอ่านเองและได้ไฟล์เก่า |

---

## สิ่งที่ลองแล้วถอย / ลองแล้วเก็บ

| สิ่งที่ลอง | ผล | เวอร์ชัน |
|---|---|---|
| ฟอร์มแจ้งเรื่องแบบ wizard 3 ขั้น | เก็บ — ลดภาระการกรอกบนมือถือ | 1.22.0 |
| popup modal ของระบบกิจกรรม | ถอยเป็นหน้าเต็ม + URL แชร์ได้ | 1.20.0 |
| daisyUI | ถอดออก เพราะซ้อนกับ design system | 1.23.0 |
| ชุดสี emerald สำหรับ "สำเร็จ" | เปลี่ยนเป็น `ok-*` + ด่านกันกลับมา | 1.23.0 |
| ชวนติดตั้ง PWA ทุกอุปกรณ์ | เหลือเฉพาะมือถือ | 1.15.0 |
| คิว ARQ คิวเดียวทั้ง import และ push | แยกคิวต่อ worker | 2.0.0 |
| แจ้งเตือนผ่าน ARQ cron | ลูปส่งของตัวเองใน worker | 1.16.0 |
| หน้า landing ปรับหลายรอบ | เก็บ — เป็นหน้าสาธารณะแรก | 1.8.0–1.10.0 |

---

## นับเวอร์ชันยังไง

1. **1 version = 1 ช่วงงานที่ coherent** ไม่ใช่ 1 commit หรือ 1 PR
2. **ตัดตามเหตุการณ์ ไม่ตัดตามปฏิทิน** — จุดที่งานก้อนหนึ่งจบและก้อนใหม่เริ่ม
3. **MAJOR = เปลี่ยน "วิธีคิดของระบบ"** — ไม่ใช่แค่ API breaking
   ถ้าเพิ่มแกนใหม่ เปลี่ยนความหมายของข้อมูล หรือย้ายเจ้าของความจริง
   จนของเดิมตีความด้วยกติกาใหม่ไม่ได้ **บวกเลขหน้าทันที** ไม่ต้องรอครบรอบ
4. **MINOR** = ผู้ใช้เห็นความสามารถใหม่ หรือ milestone เชิงโครงสร้างที่เปลี่ยนวิธีพัฒนา
5. **PATCH** = fix / UI / ข้อความ / docs / infra ล้วน
6. **1.0.0** = จุดที่ระบบเริ่มรับงานจริง (Go-Live) — เป็นข้อยกเว้นของ SemVer
   ที่ไม่ได้หมายถึง breaking change
7. **ไม่ backdate** — tag/Release ย้อนหลังสร้างวันที่ 31 ต.ค. 2026 แต่หัวข้อระบุวันที่เดิม
8. **เลขเวอร์ชันกับ image tag เป็นคนละแกน** — image tag ยังเป็น commit hash
   เพื่อให้ rollback ตรงกับโค้ดที่ build จริง

### MAJOR ทั้งหมดในประวัติ

| major | ตัดที่ | เปลี่ยนอะไร |
|---|---|---|
| 1.0.0 | 2026-08-23 | เริ่มรับงานจริง — ข้อยกเว้น SemVer ไม่ใช่ breaking change |
| 2.0.0 | 2026-10-21 | เพิ่มแกนปีการศึกษา: "นักเรียน" เปลี่ยนจากรหัสเดียวเป็น (รหัส, ปี) — unique index และทุกเส้นทางอ่านเปลี่ยนตาม |

---

# ยุคที่ 6 — แกนเวลา เอกสาร และเลขเวอร์ชัน (ต.ค. 2026)

> ตุลาคมเป็นเดือนที่ระบบเปลี่ยน "แกนเวลา" ของข้อมูล: นักเรียนหนึ่งคนไม่ใช่แถวเดียวอีกต่อไป
> แต่เป็นแถวต่อปีการศึกษา จากนั้นจึงเก็บงานเอกสารและใส่เลขเวอร์ชันให้ระบบ
> เพื่อให้ตอบได้ว่าอะไรขึ้น production ไปแล้ว

---

> **บันทึกการนับเวอร์ชันย้อนหลัง (26 ธ.ค. 2026):** ปรับปรุงเลขเวอร์ชันย้อนหลังทั้งหมด โดยนับทุก commit และ PR (รวม patch/fix/docs/perf/refactor) ตามลำดับจริงบน `main` เพื่อให้นับเลข `x.y.z` (ตัว `z`) ได้ละเอียดครบถ้วน พร้อมอัปเดตเลขของ Release เดิมและปล่อย Release รอบใหม่ถึงปัจจุบัน


## [Unreleased] — ยังไม่ตัดเวอร์ชัน

---

## [2.31.2] — 2026-12-26 — นับเวอร์ชันย้อนหลังละเอียดจาก Git commits ครบทั้งประวัติ + ไล่ Release รอบ ธ.ค. 2026

**สิ่งที่ทำ** — นับเวอร์ชันย้อนหลังละเอียดครบทุก commit/PR ตั้งแต่ `0.1.0` จนถึงปัจจุบัน และปรับ `scripts/version-manifest.tsv`, `CHANGELOG.md`, tags และ GitHub Releases ให้เป็นปัจจุบัน

**Migration:** ไม่มี

---

## [2.31.1] — 2026-12-26 — docs(skills): sync shared FastAPI, Vue, testing, and Swarm references

**สิ่งที่ทำ** — ซิงค์เอกสาร Agent Skills (`.agents/skills/*/references/shared.md`, `CLAUDE.md`, `scripts/sync-shared-skills.mjs`) ให้ตรงกัน

**Migration:** ไม่มี

---

## [2.31.0] — 2026-12-24 — feat(activity): terminal-style Live Logs and detailed Thai actions

**สิ่งที่ทำ** — เปลี่ยน Live Logs เป็นสไตล์ terminal พร้อมคำอธิบายกิจกรรมภาษาไทยอย่างละเอียด

**Migration:** `041_activity_detail`

---

## [2.30.0] — 2026-12-23 — feat(system): redesign Live Logs console and finish Server Status styling

**สิ่งที่ทำ** — ปรับดีไซน์ Live Logs Console ใหม่และเก็บงานหน้า Server Status

**Migration:** ไม่มี

---

## [2.29.0] — 2026-12-23 — Stream readable PIRIvoice and Pixel activity in Live Logs

**สิ่งที่ทำ** — สตรีมกิจกรรมของ PIRIvoice และ Pixel Stand แบบอ่านเข้าใจง่ายเข้า Live Logs

**Migration:** `040_activity_history`

---

## [2.28.0] — 2026-12-22 — Add Server Status and scoped Live Logs

**สิ่งที่ทำ** — เพิ่มหน้า Server Status เต็มรูปแบบและ Live Logs Console แบบ scoped พร้อมปรับแท็บมือถือให้เลื่อนแถวเดียว

**Migration:** `039_live_log_samples`

---

## [2.27.1] — 2026-12-21 — feat(ui): move logout button to bottom of profile sheet and use download icon for PWA install

**สิ่งที่ทำ** — ย้ายปุ่มออกจากระบบสีแดงไปด้านล่างของแผ่นโปรไฟล์ และเปลี่ยนไอคอนติดตั้ง PWA เป็นไอคอนดาวน์โหลด

**Migration:** ไม่มี

---

## [2.27.0] — 2026-12-21 — feat(ui): Full Frontend UI Rewrite v2 (Phases 00–08)

**สิ่งที่ทำ** — ยกเครื่องหน้าตา Frontend ใหม่ทั้งหมด (UI Rewrite v2 Phases 00–08): App Shell ใหม่, Today/Announcements, PIRI Boards, Issue Wizard, Work Queues, Pixel Stand Card และถอด Legacy UI เก่า (คงหน้า Landing เดิม)

**Migration:** ไม่มี (ปรับเฉพาะ Frontend และเอกสารสถาปัตยกรรม)

---

## [2.26.0] — 2026-12-20 — feat(boards): add Facebook-style reactions, public board view, OG share preview, and view counts

**สิ่งที่ทำ** — เพิ่มปฏิกิริยาแบบ Facebook บน PIRI Boards, มุมมองบอร์ดสาธารณะ, OG share preview และตัวนับยอดเข้าชม

**Migration:** ไม่มี

---

## [2.25.2] — 2026-12-04 — perf(monitor): bound container sample queries, add ts index, and auto-prune docker images

**สิ่งที่ทำ** — จำกัดช่วง query ของ container samples, เพิ่ม index `ts` และตั้ง auto-prune Docker image ที่ไม่ใช้งาน

**Migration:** `038_monitor_container_ts_index`

---

## [2.25.1] — 2026-12-03 — refactor(docs): แยก docs/skills.md เป็น Agent Skills 4 ชุด

**สิ่งที่ทำ** — refactor(docs): แยก docs/skills.md เป็น Agent Skills 4 ชุด (PR #182 · commit `c3b7014`)

**Migration:** ไม่มี

---

## [2.25.0] — 2026-12-03 — feat(internal): roster API สำหรับ Pixel (levels/grade)

**สิ่งที่ทำ** — เพิ่ม Internal Roster API (`/api/internal/roster/levels`, `/api/internal/roster/grade`) สำหรับ Pixel Stand ดึงรายชื่อนักเรียนตามระดับชั้นและห้อง พร้อมเทียบ internal key แบบ bytes กัน header non-ASCII

**Migration:** ไม่มี

---

## [2.24.0] — 2026-12-02 — feat(monitor): Phase 3–4 — APM, DB diagnostics, backup heartbeat, probes, alerts

**Phase 3 — APM & วินิจฉัยอัตโนมัติ**

- **Telemetry ในโปรเซส backend** — middleware วัดทุก `/api/*` + asyncpg query logger
  (hook ใหม่ของ asyncpg 0.29) สะสมเวลา DB ต่อ request ⇒ slow request มี breakdown
  App vs DB และ query count (จับ N+1); histogram latency ต่อนาทีรวมกันคำนวณ p50/p95/p99
  ได้โดยไม่ต้องพึ่ง `pg_stat_statements` (ไม่ต้องรีสตาร์ท Postgres)
- **สถิติคิวรีของตัวเอง** — normalize `$n` + hash เก็บเป็น `monitor_query_stats`
  ⇒ แท็บ DB มี Top slow queries, query count, errors
- **Event loop lag** — task วัด drift ทุก 0.5 วิ ต่อ replica ⇒ เห็น sync code บล็อก worker
- **แท็บประสิทธิภาพ API** — RPS/peak, error 4xx/5xx, p50/95/99 + ปริมาณ request,
  ตาราง slow requests พร้อมแถบสัดส่วนเวลา + ป้าย `⚠ N+1?`
- **แท็บฐานข้อมูล** — connections (active/idle/idle-in-transaction vs max), app pool,
  buffer cache hit, locks/query ค้าง >2 วิ, ตารางใหญ่ + สุขภาพ index (seq vs idx scan)
- **Diagnostic Rule Engine** — เทียบหลายชั้นแล้วสรุปภาษาไทย (DB-bound, event loop,
  CPU steal/iowait, OOM, swap storm, disk/build cache, CLOSE_WAIT, backup ค้าง/ล้ม,
  probe ล้ม) ⇒ Triage Hero + `/api/monitor/diagnostics`

**Phase 4 — งานเบื้องหลัง ความปลอดภัย และแจ้งเตือน**

- **Backup heartbeat** — `POST /api/monitor/backup-report` (X-API-Key) + การ์ด 30 วัน
  (เขียว/เหลือง/แดง) · `ops/backup/backup.sh` ส่งรายงานเองเมื่อตั้ง `MONITOR_API_URL`
- **Synthetic probes + SSL** — collector ยิง URL ภายนอกทุก 60 วิ (`MONITOR_PROBE_TARGETS`)
  วัด status/TTFB และนับวันหมดอายุใบรับรอง (เตือน < 14 วัน)
- **Traffic anomalies** — นับ 401/403/404 ต่อชั่วโมง + Top IP 15 นาที (เก็บเฉพาะ 4xx/5xx)
- **แจ้งเตือนอัตโนมัติ** — `MONITOR_ALERT_WEBHOOK` (Discord/Slack) ยิงเฉพาะ critical
  พร้อม dedupe 30 นาทีผ่าน `monitor_events`
- **UI** — ตัวเลือกช่วงเวลาเปลี่ยนจากชิป 5 ตัวเป็น **dropdown** (ลดความรกของหัวหน้า)
  · แท็บ APM/ฐานข้อมูล/งานเบื้องหลังใช้งานได้จริง (ไม่มี placeholder เหลือ)

**Migration:** 036_monitor_foundation + 037_monitor_apm_phase34 (additive ทั้งคู่) — 036:
ตาราง `monitor_host_samples`, `monitor_host_rollups`,
`monitor_container_samples`, `monitor_container_rollups`, `monitor_docker_df_samples`,
`monitor_probe_samples`, `monitor_events`, `monitor_host_info` · 037: `monitor_apm_minute`,
`monitor_slow_requests`, `monitor_query_stats`, `monitor_eventloop_samples`,
`monitor_backup_reports`, `monitor_traffic_ip` + `monitor_probe_samples.ssl_days_left`

---

## [2.23.4] — 2026-12-02 — fix(monitor): df อ่าน usage key เอกพจน์ของ Docker 29 (290GB → 47GB)

**สิ่งที่ทำ** — fix(monitor): df อ่าน usage key เอกพจน์ของ Docker 29 (290GB → 47GB) (PR #179 · commit `7592602`)

**Migration:** ไม่มี

---

## [2.23.3] — 2026-12-02 — fix(monitor): df ทุก 15 นาที + unhealthy-running = warn

**สิ่งที่ทำ** — fix(monitor): df ทุก 15 นาที + unhealthy-running = warn (PR #178 · commit `78a224a`)

**Migration:** ไม่มี

---

## [2.23.2] — 2026-12-02 — fix(monitor): docker system df เบื้องหลัง (ใช้ ~80 วิ/รอบบน host นี้)

**สิ่งที่ทำ** — fix(monitor): docker system df เบื้องหลัง (ใช้ ~80 วิ/รอบบน host นี้) (PR #177 · commit `00786ec`)

**Migration:** ไม่มี

---

## [2.23.1] — 2026-12-02 — fix(monitor): exited containers ไม่ถูกนับเป็น unhealthy + ลด log ท่วม

**สิ่งที่ทำ** — fix(monitor): exited containers ไม่ถูกนับเป็น unhealthy + ลด log ท่วม (PR #176 · commit `7a9526b`)

**Migration:** ไม่มี

---

## [2.23.0] — 2026-12-02 — feat(monitor): ระบบสถานะเซิร์ฟเวอร์ — collector + หน้า /app/system (Phase 1–2)

**บริบท ณ ตอนนั้น** — ดูสุขภาพเครื่องต้อง SSH เข้า `pirivoice-prod` แล้วรัน `btop`,
`docker stats`, `docker system df`, `df -h`, `ss` เอง ทุกครั้ง · เครื่องเดียวรันหลายระบบ
พร้อมกัน — PIRIvoice production/staging, pixelstand (card-stunt) production/staging,
traefik — และมี container `Exited (137)` ค้างเป็นจำนวนมากจาก redeploy ที่ผ่านมา
จนแยกไม่ออกว่าตัวไหนตายจริง · `docker system df` เผยว่า image (reclaimable ~29 GB)
กับ build cache (~33 GB) กินพื้นที่มหาศาลโดยไม่มีใครเห็น

**สิ่งที่ทำ**

- **collector service `monitor`** — ใช้ image เดียวกับ backend (`python -m monitor.main`)
  อ่าน `/host/proc` (bind ro) + Docker API ผ่าน `docker_socket_proxy` (tecnativa, read-only)
  แล้วเสิร์ฟ snapshot สดพอร์ต 9101 ภายใน `shared_network` เท่านั้น + เขียนประวัติลง DB
- **ตาราง `monitor_*` 8 ตาราง** (migration 036, additive) — host samples/rollup,
  container samples/rollup, docker df, probe, events, host info · retention 3 ชั้น
  (raw 10 วิ 25 ชม. → 1 นาที 8 วัน → 15 นาที 31 วัน)
- **API admin-only `/api/monitor/*` 9 endpoint** — snapshot, health (แถบ dashboard),
  host series ตามช่วงเวลา, containers (ทุก stack บนเครื่อง), inspect/logs, docker storage,
  events · fallback ข้อมูลล่าสุดจาก DB + `stale` เมื่อ collector ตาย
- **หน้า `/app/system`** (เมนูใหม่กลุ่ม "ระบบ") — Triage hero, แถบคุมช่วงเวลา/Live pill,
  แท็บภาพรวมเครื่อง (CPU/mem/swap/disk/net/FD/NTP + กราฟ crosshair), แท็บ Docker
  (ทุก container จัดกลุ่มตาม stack + docker system df + drawer 3 แท็บพร้อม log viewer),
  แท็บ APM/DB/งานเบื้องหลังเป็น placeholder ของ Phase 3–4
- **แถบ System Health บน dashboard** (admin) — CPU/RAM/ดิสก์/p95 ของ backend + sparkline
  คลิกไปหน้าเต็ม
- **เทสต์** — parser /proc + log demux (unit), retention/rollup SQL, admin gate ทุก endpoint,
  fallback เมื่อ collector ล่ม, series ตาม window, frontend polling/format/nav

**ตัดสินใจเพราะ** — เลือก collector ตัวเล็ก + PostgreSQL ที่มีอยู่ แทน VictoriaMetrics/Prometheus
เพราะแรมจำกัดและไม่ต้องติดตั้งสแต็กใหม่ · backend ไม่ถือ docker.sock แม้แต่ตัวเดียว
· แสดง **ทุก container บนเครื่อง** (ไม่กรองเฉพาะ env นี้) ตามความต้องการใช้งานจริง —
คนดูแลเครื่องเดียวกันอยากเห็น pixelstand/traefik/exited ไปพร้อมกัน · ใช้ polling 5 วิ
แทน SSE เพื่อความเรียบง่ายและทดสอบได้ (อัปเกรดได้ภายหลังโดยไม่แตะ schema)
· ดู log/inspect จำกัดเฉพาะ stack ของ env ตัวเองเป็นค่าเริ่มต้น กัน admin โรงเรียน
อ่าน log ของโปรเจกต์อื่น · ประวัติอยู่ใน DB หลักเพราะมี backup อยู่แล้ว

**เทคโนโลยีที่เปลี่ยน/ลอง** — `tecnativa/docker-socket-proxy` แบบ GET-only · bind mount
`/proc`, `/`, `/run` ของ host แบบ read-only (Swarm stack ไม่รองรับ `pid: host`) ·
parse /proc เอง (CPU/disk/net/TCP/OOM) · demux Docker log stream 8-byte frame ·
rollup SQL ด้วย `date_bin` + `pg_advisory_xact_lock` · chart.js plugin เส้น threshold
และ crosshair ตรงกันทุกกราฟ · token `terminal` (#18181B) ข้อยกเว้นเดียวของพื้นเข้ม

**บทเรียน** — ดู `docs/skills.md` หัวข้อ Server monitoring (Swarm/pid, socket proxy,
jsonb/REAL/polling); rollback ด้วย image เก่าต้องลบ service `monitor`/`docker_socket_proxy`
ก่อน เพราะโมดูลไม่มีในภาพเก่า (schema additive ถอยได้ ไม่ต้องแตะ DB)

**Migration:** `036_monitor_foundation` — ตาราง `monitor_host_samples`, `monitor_host_rollups`, `monitor_container_samples`, `monitor_container_rollups`, `monitor_docker_df_samples`, `monitor_probe_samples`, `monitor_events`, `monitor_host_info`

---

## [2.22.1] — 2026-12-01 — Dry Run ก่อนนำเข้านักเรียน + ตำแหน่งเดิม · ทุกบัญชีตั้งรหัสของตัวเอง

**บริบท ณ ตอนนั้น** — รหัสเริ่มต้นของบัญชีคือรหัสนักเรียน/รหัส seed ซึ่งเพื่อนหรือใครก็เดาได้
ระบบมี flag `must_change_password` และหน้าเปลี่ยนรหัสอยู่แล้ว แต่ใช้เฉพาะบัญชีที่สร้างใหม่บางเส้นทาง
บัญชีเดิมส่วนใหญ่จึงยังใช้รหัสเริ่มต้นต่อ · อีกด้านหนึ่ง เมื่อเด็กเปลี่ยนรหัสแล้วลืม
แอดมินไม่มีทางออกให้ — ต้อง import ทับหรือแก้ DB เอง

อีกเรื่องที่เจอจากการใช้งานจริง: หน้าอัปโหลดรายชื่อ Excel **เขียนทับของเดิมทันที** โดยไม่บอกว่า
จะแก้อะไร และช่อง "ตำแหน่งในห้องเรียน" ที่เว้นว่างถูกตีเป็นนักเรียนธรรมดา ⇒ หัวหน้าห้อง/สภา
หลุดตำแหน่งเงียบ ๆ ทุกครั้งที่ครูอัปไฟล์ใหม่ที่ไม่ได้กรอกตำแหน่ง

**สิ่งที่ทำ**

- **บังคับทุกบัญชีครั้งเดียว** — migration ตั้ง `must_change_password = TRUE` ให้ผู้ใช้ที่ยัง active
  ทั้งหมด (นักเรียน/ครู/บัญชีพิเศษ/แอดมิน) ⇒ รอบล็อกอินถัดไปทุกคนตั้งรหัสของตัวเอง
- **ทุกเส้นทางสร้างบัญชีบังคับเปลี่ยน** — เพิ่มผู้ใช้แบบพิมพ์รหัสเองก็ถือเป็นรหัสชั่วคราว,
  `register_user` ตั้ง flag ด้วย (เดิมพึ่ง default FALSE)
- **ปุ่ม "รีเซ็ตรหัส" ให้นักเรียน** — หน้า "สมาชิก" (รายชื่อนักเรียน) ทั้งมือถือ/เดสก์ท็อป ·
  backend สุ่มรหัส 12 ตัว, ตั้ง flag TRUE, บันทึก audit, ใช้สิทธิ์ `MANAGE_STUDENTS`
  + ขอบเขตระดับชั้นเดิม · บัญชีบุคลากร/SUPER_ADMIN รีเซ็ตผ่าน endpoint นี้ไม่ได้
- **ใช้ร่วมกับบัญชีพิเศษ** — ย้ายกล่องแสดงรหัสชั่วคราวไป `utils/temporaryPassword.ts`
- **Dry Run ก่อนนำเข้า Excel** — หลังอัปโหลด ระบบแสดง preview ว่าแถวไหนจะเพิ่ม / แก้ /
  ย้ายห้อง (ห้องเดิม→ใหม่) / ไม่เปลี่ยน / ผิด และแถวที่ช่องตำแหน่งว่างจะใช้ตำแหน่งเดิม
  โดย**ยังไม่เขียน DB** · ยืนยันนำเข้าได้ทั้งเลือกตามประเภทและติ๊กเป็นรายแถว
- **planner ตัวเดียว** (`services/import_planner.py`) ใช้ตัดสิน action ทั้ง preview และ worker
  ⇒ สิ่งที่ผู้ใช้เห็นตอน dry-run ตรงกับสิ่งที่ข้อมูลจะถูกเขียน · เก็บ row_no ที่เลือกจริง
  เป็น `student_import_jobs.selected_rows` (JSONB)

**ตัดสินใจเพราะ** — รหัสที่แอดมินตั้งให้ยังเป็นรหัสที่คนอื่นรู้ ⇒ ถ้าไม่บังคับเปลี่ยน
"บัญชีของนักเรียน" ก็ยังไม่ใช่ของนักเรียนจริง ๆ · endpoint รีเซ็ตผูกกับ `students.id`
เพื่อให้ UI ใช้ row ที่กำลังดูอยู่ได้ตรง ๆ และผ่านด่าน hierarchy/grade เดิมโดยไม่เพิ่มสิทธิ์ใหม่

ส่วน import: ถ้า preview กับ apply คำนวณ diff คนละชุด วันหนึ่งจะเพี้ยนโดยไม่มีใครรู้
⇒ แยก `import_planner` แบบ pure ใช้ร่วมสองทาง และ **simulate แถวตามลำดับ** (ไฟล์อาจมีรหัส
คนเดียวกัน 2 แถว) · เก็บ "row_no ที่เลือกจริง" ไม่ใช่ตัวกรอง เพื่อให้สิ่งที่เห็น = สิ่งที่รัน
· ตรรกะห้องว่าง (`room_id NULL`) ต่างจากย้ายเข้าห้อง — ไม่มี supersede guard และไม่เปิด
แถว `superseded` คืน

**เทคโนโลยีที่เปลี่ยน/ลอง** — เพิ่ม `student_import_jobs.selected_rows` (JSONB) และ index
`students(student_id, academic_year_id)` — เดิมไม่มี index ที่ขึ้นต้นด้วย `student_id`
⇒ การตรวจ diff ต่อแถวจะ seq scan ทั้งตาราง

**บทเรียน** — migration ที่ UPDATE ทั้งตารางต้องคิดถึงบัญชี e2e/seed ของ staging ด้วย —
ถ้าไม่เคลียร์ flag ให้บัญชีทดสอบ Playwright จะติดหน้าเปลี่ยนรหัส (บันทึกใน `docs/skills.md`)
· และ preview/apply ต้องใช้โค้ดตัดสินใจชุดเดียวกันเสมอ (บันทึกเพิ่มใน `docs/skills.md`)

**Migration:** `034_force_password_change` — data-only UPDATE บน `users` (ไม่มี schema change,
รันครั้งเดียวผ่าน `schema_migrations`, เฉพาะ `deleted_at IS NULL`) · `035_import_selected_rows`
— `student_import_jobs.selected_rows JSONB` + `idx_students_student_id_year` (idempotent)
· rollback = image tag เดิม (คอลัมน์/index ใหม่ไม่กระทบโค้ดเก่า; flag ของ 034 ไม่ย้อนกลับเอง)

---

## [2.22.0] — 2026-12-01 — feat(import): Dry Run ก่อนนำเข้านักเรียน + เก็บตำแหน่งเดิมเมื่อช่องว่าง

**สิ่งที่ทำ** — feat(import): Dry Run ก่อนนำเข้านักเรียน + เก็บตำแหน่งเดิมเมื่อช่องว่าง (PR #173 · commit `fd42084`)

**Migration:** `035_import_selected_rows`

---

## [2.21.6] — 2026-11-30 — fix(report): กำหนด tab stop ของรายการให้แน่นอน

**สิ่งที่ทำ** — fix(report): กำหนด tab stop ของรายการให้แน่นอน (PR #172 · commit `190b580`)

**Migration:** ไม่มี

---

## [2.21.5] — 2026-11-30 — docs(manual): แคป dashboard-activity-chart ครั้งสุดท้าย (ครบ 64/64)

**สิ่งที่ทำ** — docs(manual): แคป dashboard-activity-chart ครั้งสุดท้าย (ครบ 64/64) (PR #171 · commit `0ba637d`)

**Migration:** ไม่มี

---

## [2.21.4] — 2026-11-30 — docs(manual): แคปรอบ 2 อีก 20 ภาพ + ปรับบท 7.1/15.1

**สิ่งที่ทำ** — docs(manual): แคปรอบ 2 อีก 20 ภาพ + ปรับบท 7.1/15.1 (PR #170 · commit `318ac70`)

**Migration:** ไม่มี

---

## [2.21.3] — 2026-11-30 — fix(audit): เติมป้ายภาษาไทยให้ action ของบอร์ด

**สิ่งที่ทำ** — fix(audit): เติมป้ายภาษาไทยให้ action ของบอร์ด (PR #169 · commit `bd41e30`)

**Migration:** ไม่มี

---

## [2.21.2] — 2026-11-30 — fix(ui): ช่องทางติดต่อเป็น singto1597@gmail.com + ลิงก์เครดิตผู้พัฒนา

**สิ่งที่ทำ** — fix(ui): ช่องทางติดต่อเป็น singto1597@gmail.com + ลิงก์เครดิตผู้พัฒนา (PR #168 · commit `5482584`)

**Migration:** ไม่มี

---

## [2.21.1] — 2026-11-30 — feat(ui): เครดิตท้ายหน้าแบบมินิมอล + avatar อ่านป้าย/คำนำหน้าได้

**สิ่งที่ทำ** — feat(ui): เครดิตท้ายหน้าแบบมินิมอล + avatar อ่านป้าย/คำนำหน้าได้ (PR #167 · commit `02489f3`)

**Migration:** ไม่มี

---

## [2.21.0] — 2026-11-30 — feat(auth): บังคับตั้งรหัสของตัวเองครั้งแรก + แอดมินรีเซ็ตรหัสให้นักเรียน

**สิ่งที่ทำ** — feat(auth): บังคับตั้งรหัสของตัวเองครั้งแรก + แอดมินรีเซ็ตรหัสให้นักเรียน (PR #166 · commit `ec1e9c4`)

**Migration:** `034_force_password_change`

---

## [2.20.0] — 2026-11-30 — feat(ui): เครดิตท้ายหน้า "เพิ่มเติม" + footer Login ใช้ร่วมกัน

**สิ่งที่ทำ** — feat(ui): เครดิตท้ายหน้า "เพิ่มเติม" + footer Login ใช้ร่วมกัน (PR #165 · commit `2d711a6`)

**Migration:** ไม่มี

---

## [2.19.2] — 2026-11-29 — feat(home): กริดเมนูลัด 3 คอลัมน์เต็มความกว้างบนจอใหญ่

**สิ่งที่ทำ** — feat(home): กริดเมนูลัด 3 คอลัมน์เต็มความกว้างบนจอใหญ่ (PR #164 · commit `136545a`)

**Migration:** ไม่มี

---

## [2.19.1] — 2026-11-29 — fix(home): จัดกริดเมนูลัดชิดซ้าย + กัน FAB ทับการ์ดสุดท้าย

**สิ่งที่ทำ** — fix(home): จัดกริดเมนูลัดชิดซ้าย + กัน FAB ทับการ์ดสุดท้าย (PR #163 · commit `2cb7350`)

**Migration:** ไม่มี

---

## [2.19.0] — 2026-11-29 — feat(home): ดีไซน์ใหม่ "เมนูลัดของโรงเรียน"

**สิ่งที่ทำ** — feat(home): ดีไซน์ใหม่ "เมนูลัดของโรงเรียน" (PR #162 · commit `bee7662`)

**Migration:** ไม่มี

---

## [2.18.0] — 2026-11-29 — feat: บัญชีพิเศษ + Internal User Search + เมนูลัด/Fullscreen Pixel

**สิ่งที่ทำ** — feat: บัญชีพิเศษ + Internal User Search + เมนูลัด/Fullscreen Pixel (PR #161 · commit `bff509b`)

**Migration:** `033_special_accounts`

---

## [2.17.0] — 2026-11-29 — feat(sso): ฝัง Pixel ใน fullscreen iframe (PWA เนียนเป็นระบบเดียว)

**สิ่งที่ทำ** — feat(sso): ฝัง Pixel ใน fullscreen iframe (PWA เนียนเป็นระบบเดียว) (PR #160 · commit `eef185d`)

**Migration:** ไม่มี

---

## [2.16.0] — 2026-11-29 — feat(sso): Seamless SSO ไป Pixel Stand (IdP)

**สิ่งที่ทำ** — feat(sso): Seamless SSO ไป Pixel Stand (IdP) (PR #159 · commit `bdf3391`)

**Migration:** ไม่มี

---

## [2.15.26] — 2026-11-28 — fix(screenshots): ตรวจภาพทุกใบเทียบบท + แคปใหม่ชุดแรก 16 รูป

**สิ่งที่ทำ** — fix(screenshots): ตรวจภาพทุกใบเทียบบท + แคปใหม่ชุดแรก 16 รูป (PR #158 · commit `48070df`)

**Migration:** ไม่มี

---

## [2.15.25] — 2026-11-27 — fix(screenshots): แคป public 2 รูป (landing 4 จุด + login 4 จุด)

**สิ่งที่ทำ** — fix(screenshots): แคป public 2 รูป (landing 4 จุด + login 4 จุด) (PR #157 · commit `475acfa`)

**Migration:** ไม่มี

---

## [2.15.24] — 2026-11-27 — fix(screenshots): แก้หมวดเรื่องทดสอบ 38–40 แล้วแคปหน้าที่ได้รับผลกระทบใหม่

**สิ่งที่ทำ** — fix(screenshots): แก้หมวดเรื่องทดสอบ 38–40 แล้วแคปหน้าที่ได้รับผลกระทบใหม่ (PR #156 · commit `6b38a83`)

**Migration:** ไม่มี

---

## [2.15.23] — 2026-11-27 — fix(screenshots): แคป user 6 รูปให้วงตรงบท + เครื่องแคปกด div/กรอกฟอร์มได้

**สิ่งที่ทำ** — fix(screenshots): แคป user 6 รูปให้วงตรงบท + เครื่องแคปกด div/กรอกฟอร์มได้ (PR #155 · commit `c895a6a`)

**Migration:** ไม่มี

---

## [2.15.22] — 2026-11-27 — fix(screenshots): แคป admin 3 รูป + ปรับบท 23/25 ให้ตรง UI จริง

**สิ่งที่ทำ** — fix(screenshots): แคป admin 3 รูป + ปรับบท 23/25 ให้ตรง UI จริง (PR #154 · commit `a49feab`)

**Migration:** ไม่มี

---

## [2.15.21] — 2026-11-27 — fix(screenshots): แคป staff 5 รูปใหม่ให้วงกลมตรงเลขในบท

**สิ่งที่ทำ** — fix(screenshots): แคป staff 5 รูปใหม่ให้วงกลมตรงเลขในบท (PR #153 · commit `390b79f`)

**Migration:** ไม่มี

---

## [2.15.20] — 2026-11-27 — docs(screenshots): HANDOFF งานคู่มือและแคปหน้าจอ

**สิ่งที่ทำ** — docs(screenshots): HANDOFF งานคู่มือและแคปหน้าจอ (PR #152 · commit `c0bfabe`)

**Migration:** ไม่มี

---

## [2.15.19] — 2026-11-27 — fix(screenshots): moderation-board + event-checkin-code

**สิ่งที่ทำ** — fix(screenshots): moderation-board + event-checkin-code (PR #151 · commit `2e8ba93`)

**Migration:** ไม่มี

---

## [2.15.18] — 2026-11-27 — fix(screenshots): playbook-reader (vol1)

**สิ่งที่ทำ** — fix(screenshots): playbook-reader (vol1) (PR #150 · commit `31b85a9`)

**Migration:** ไม่มี

---

## [2.15.17] — 2026-11-27 — fix(screenshots): landing-stats + issue-detail + home

**สิ่งที่ทำ** — fix(screenshots): landing-stats + issue-detail + home (PR #149 · commit `f3d9af8`)

**Migration:** ไม่มี

---

## [2.15.16] — 2026-11-27 — fix(screenshots): แคปแดชบอร์ดผู้ดูแล 4 รูป

**สิ่งที่ทำ** — fix(screenshots): แคปแดชบอร์ดผู้ดูแล 4 รูป (PR #148 · commit `93476fa`)

**Migration:** ไม่มี

---

## [2.15.15] — 2026-11-27 — fix(screenshots): ปิด audit-filters + selN

**สิ่งที่ทำ** — fix(screenshots): ปิด audit-filters + selN (PR #147 · commit `67e7730`)

**Migration:** ไม่มี

---

## [2.15.14] — 2026-11-27 — fix(manual): 23.1 ป้ายช่องกรองตรงกับ UI (การกระทำ)

**สิ่งที่ทำ** — fix(manual): 23.1 ป้ายช่องกรองตรงกับ UI (การกระทำ) (PR #146 · commit `ef6f0c5`)

**Migration:** ไม่มี

---

## [2.15.13] — 2026-11-27 — feat(screenshots): js click + targets ที่เหลือ

**สิ่งที่ทำ** — feat(screenshots): js click + targets ที่เหลือ (PR #145 · commit `e28425a`)

**Migration:** ไม่มี

---

## [2.15.12] — 2026-11-27 — fix(screenshots): แคป event-menu

**สิ่งที่ทำ** — fix(screenshots): แคป event-menu (PR #144 · commit `ff87d56`)

**Migration:** ไม่มี

---

## [2.15.11] — 2026-11-27 — fix(screenshots): แคป student-role-menu + issue-close

**สิ่งที่ทำ** — fix(screenshots): แคป student-role-menu + issue-close (PR #143 · commit `dda1f0e`)

**Migration:** ไม่มี

---

## [2.15.10] — 2026-11-27 — fix(screenshots): ปิดงาน moderation (queue + processed)

**สิ่งที่ทำ** — fix(screenshots): ปิดงาน moderation (queue + processed) (PR #142 · commit `54c1b51`)

**Migration:** ไม่มี

---

## [2.15.9] — 2026-11-27 — fix(screenshots): ปรับ marks ให้จับ element เล็กสุด

**สิ่งที่ทำ** — fix(screenshots): ปรับ marks ให้จับ element เล็กสุด (PR #141 · commit `4ade0c9`)

**Migration:** ไม่มี

---

## [2.15.8] — 2026-11-27 — fix(screenshots): แคป student-import + click last()

**สิ่งที่ทำ** — fix(screenshots): แคป student-import + click last() (PR #140 · commit `903fd58`)

**Migration:** ไม่มี

---

## [2.15.7] — 2026-11-27 — fix(manual): code span เป็นตัวหนา + แคปสถานะเรื่อง 4 รูป

**สิ่งที่ทำ** — fix(manual): code span เป็นตัวหนา + แคปสถานะเรื่อง 4 รูป (PR #139 · commit `b6c07d7`)

**Migration:** ไม่มี

---

## [2.15.6] — 2026-11-27 — fix(screenshots): แคป events/events-list/event-detail

**สิ่งที่ทำ** — fix(screenshots): แคป events/events-list/event-detail (PR #138 · commit `0a6085e`)

**Migration:** ไม่มี

---

## [2.15.5] — 2026-11-27 — fix(screenshots): แคปชุดผู้ดูแลระบบเพิ่ม 4 รูป

**สิ่งที่ทำ** — fix(screenshots): แคปชุดผู้ดูแลระบบเพิ่ม 4 รูป (PR #137 · commit `d163b7c`)

**Migration:** ไม่มี

---

## [2.15.4] — 2026-11-27 — fix(screenshots): แคป event-create + fallback การจับข้อความ

**สิ่งที่ทำ** — fix(screenshots): แคป event-create + fallback การจับข้อความ (PR #136 · commit `9213734`)

**Migration:** ไม่มี

---

## [2.15.3] — 2026-11-27 — fix(screenshots): แคปสถานะเรื่องชุดเจ้าหน้าที่ 5 รูป

**สิ่งที่ทำ** — fix(screenshots): แคปสถานะเรื่องชุดเจ้าหน้าที่ 5 รูป (PR #135 · commit `77ea66e`)

**Migration:** ไม่มี

---

## [2.15.2] — 2026-11-27 — fix(screenshots): แคปชุดผู้ดูแลระบบใหม่ 5 รูป

**สิ่งที่ทำ** — fix(screenshots): แคปชุดผู้ดูแลระบบใหม่ 5 รูป (PR #134 · commit `ef6760a`)

**Migration:** ไม่มี

---

## [2.15.1] — 2026-11-27 — fix(screenshots): แคปชุดเจ้าหน้าที่ใหม่ 9 รูป + สิทธิ์บัญชี e2e

**สิ่งที่ทำ** — fix(screenshots): แคปชุดเจ้าหน้าที่ใหม่ 9 รูป + สิทธิ์บัญชี e2e (PR #133 · commit `fa9b331`)

**Migration:** ไม่มี

---

## [2.15.0] — 2026-11-27 — feat(screenshots): เครื่องมือแคปหน้าจอคู่มือ + แคปใหม่ชุดผู้ใช้

**สิ่งที่ทำ** — feat(screenshots): เครื่องมือแคปหน้าจอคู่มือ + แคปใหม่ชุดผู้ใช้ (PR #132 · commit `611140e`)

**Migration:** ไม่มี

---

## [2.14.2] — 2026-11-27 — fix(manual): ระยะขอบราชการไทย + แคปภาพหน้าเว็บใหม่ 8 รูป

**สิ่งที่ทำ** — fix(manual): ระยะขอบราชการไทย + แคปภาพหน้าเว็บใหม่ 8 รูป (PR #131 · commit `bd8e5a2`)

**Migration:** ไม่มี

---

## [2.14.1] — 2026-11-27 — fix(manual): สไตล์เอกสารราชการ + ล้างกลิ่น AI ในเนื้อหา 27 บท

**สิ่งที่ทำ** — fix(manual): สไตล์เอกสารราชการ + ล้างกลิ่น AI ในเนื้อหา 27 บท (PR #130 · commit `3ef833a`)

**Migration:** ไม่มี

---

## [2.14.0] — 2026-11-26 — feat(reports): สคริปต์สร้างคู่มือ PIRIvoice เป็น .odt มาตรฐานรายงานราชการ

**สิ่งที่ทำ** — feat(reports): สคริปต์สร้างคู่มือ PIRIvoice เป็น .odt มาตรฐานรายงานราชการ (PR #129 · commit `cb7845e`)

**Migration:** ไม่มี

---

## [2.13.3] — 2026-11-26 — docs(manual): คู่มือทางการ 27 บท ฉบับเกลาส่งมอบ + linter ตรวจคำ

**สิ่งที่ทำ** — docs(manual): คู่มือทางการ 27 บท ฉบับเกลาส่งมอบ + linter ตรวจคำ (PR #128 · commit `e04cfd5`)

**Migration:** ไม่มี

---

## [2.13.2] — 2026-11-26 — รูปภาพใช้ได้ทุกส่วน — เรื่อง · บอร์ด · ประกาศ · กิจกรรม และโปรไฟล์

**บริบท ณ ตอนนั้น** — v2.4.0 เก็บเลขเวอร์ชันและประวัติได้แล้ว แต่ระบบยัง **เก็บและแสดงรูปไม่ได้เลย** —
เรื่องมีแต่ข้อความ บอร์ด ประกาศ กิจกรรมเป็นตัวหนังสือล้วน รูปโปรไฟล์เป็นตัวอักษรย่อ
ครูจึงต้องส่งรูปกันในกลุ่มแชท แล้วอธิบายด้วยคำว่า "ของจริงพังแบบนี้"

**สิ่งที่ทำ** (รายละเอียดของแต่ละส่วนอยู่ใต้หัวข้อย่อย)

- **เรื่อง** — แนบรูปหลักฐาน 3 รูปต่อเรื่อง · ผู้รับเรื่องแนบรูปความคืบหน้าได้ 3 รูป ·
  signed URL ผูกผู้ดู · read receipt · แกลเลอรี + lightbox ฝั่งผู้แจ้ง
- **ระบบรูปภาพกลาง** — ตาราง `media_images` + policy registry แบบ fail-closed ใช้ร่วม 5 ชนิดเจ้าของ
- **เปิดใช้ในหน้าจอ** — รูปปกบอร์ด + รูปในคอมเมนต์ · รูปประกาศ (ผู้ล็อกอินเห็นเฉพาะ) ·
  รูปปกกิจกรรม · รูปโปรไฟล์ avatar
- **สำรอง/กู้คืน** — `ops/backup` ครอบ media volume (dump · purge · verify sha256 · ซ้อมกู้)
- **คู่มือ** — 27 บท: แก้ข้อความ 12 บท + แคปภาพใหม่ 15 ใบ + เพิ่มภาคผนวกตาราง `media_images`
- **อื่น ๆ ในรุ่นนี้** — หน้าบันทึกการใช้งานแบบมือถือ + keyset pagination (#116–#118) ·
  cache แบบ stale-while-revalidate ทุกหน้า (#115) · แก้ race ของ CI ตอนปล่อย v2.4.0 (#114)

**ตัดสินใจเพราะ** — เจ้าของรูป 5 ตารางใช้ FK ร่วมกันไม่ได้ ถ้าแยกตารางต่อเจ้าของจะต้องทำ
storage/signing/purge ซ้ำ 5 ชุด ⇒ ตาราง polymorphic ตารางเดียว แลก FK ทิ้งแล้วชดเชยด้วย
การตรวจสิทธิ์สดทุกครั้งที่เสิร์ฟไฟล์ · คอลัมน์ legacy (`issues.image_url`,
`piri_boards.cover_image_url`, `events.cover_image_url`, `board_comments.image_url`)
คงไว้เป็น fallback ไม่ backfill เพื่อให้ deploy ย้อนกลับได้โดยไม่ต้องเขียนข้อมูลเดิม

**บทเรียน** — URL ที่ไว้ใจได้ต้องผูกกับคนที่เปิด ไม่ใช่แค่ลายเซ็น · default ของข้อมูลที่ขึ้นกับ
ผู้ดูต้องเป็น "ไม่ให้" · เพดานอัปโหลดที่กรอง `deleted_at` จะรีเซ็ตได้ด้วยการแทนที่ของเดิม

**Migration:** `031_issue_images` + `032_media_images` — สร้างตาราง `issue_images`,
`issue_image_views`, `media_images` พร้อม index (idempotent รันตอนบูต · ไม่ backfill) ·
เพิ่ม named volume `${ENV_NAME}_media_data` → `/data/media` ใน `docker-compose.app.yml`
· ตัวแปร `MEDIA_*` มี default ครบใน `core/config.py` (ไม่ต้องแก้ `.env`) ·
rollback = `rollback.sh <image-tag>` (ตารางที่เพิ่มไม่มี FK เข้ามา · ของเดิมไม่ถูกแตะ)

### โปรไฟล์มีรูปของตัวเอง (avatar) — อัปแล้วเห็นในแถบเมนูทันที

**บริบท ณ ตอนนั้น** — ระบบมี avatar มาตลอด แต่เป็น **ตัวอักษรย่อ** ที่คำนวณจากชื่อ
(มี helper `avatarCharOf` กันบั๊กสระนำหน้า "แ" ลอย ๆ) · คอลัมน์ `users.avatar_url`
มีแต่ไม่เคยถูกใช้ และตาราง `media_images(owner_type='user', kind='avatar')` พร้อมอยู่แล้ว
จาก PR core

**สิ่งที่ทำ**

- backend — `UserOut.avatar` (ทั้ง `/auth/login` และ `/auth/me`) กับ `MyProfileOut.avatar`
  เป็น `MediaImageOut` แบบ signed URL **ผูกกับผู้ดู = เจ้าของเสมอ** (ทุกทางที่ตอบ `UserOut`
  คือคำขอของตัวผู้ใช้เอง) · เติมรูปใน `media_service.get_avatar_for_viewer()` /
  `get_avatar()` (คิวรีเดียวใน `get_my_profile`)
- frontend — `ProfileEdit.vue`: อัปรูป (พร้อมบีบอัด) หรือลบได้ **ทันที** ไม่ต้องรอกด
  "บันทึก" ของฟอร์มข้อความ · หลังสำเร็จเรียก `authStore.loadMe()` ให้แถบข้างอัปเดต
  · `Profile.vue`, `AppSidebar.vue`, `More.vue` แสดงรูปจริงและถอยไปใช้ตัวอักษรย่อ
  เมื่อ `<img>` โหลดไม่ขึ้น (ลายเซ็นอายุ 15 นาที)
- `useIdentity` — เพิ่ม `avatarUrl` (ใช้ `absoluteMediaUrl`) เป็นแหล่งเดียวของรูปผู้ล็อกอิน

**ตัดสินใจเพราะ** — รูปผูกกับ "บัญชีที่ล็อกอิน" จึงมี id ของเจ้าของอยู่แล้ว ⇒ ใช้ท่า
"อัปทันที" ไม่ใช่ "สร้างก่อน แล้วอัป" และไม่ต้องรอ submit ฟอร์ม (ถ้าอัปไม่สำเร็จ
ข้อความที่พิมพ์ในฟอร์มไม่หาย) · ไม่ขยายไปหน้า admin (`UserManagement`) ในรอบนี้
เพื่อลดขอบเขต

**บทเรียน** — signed URL ที่ฝังใน state ผู้ใช้โดยตรง (auth store ที่ persist ลง
localStorage) **ต้องมีทางถอยเมื่อหมดอายุ** — `<img@error>` → ตัวอักษรย่อ ไม่ใช่รูปแตก
และ **อย่าเชื่อว่า mutation ของ module หนึ่งจะล้าง cache ของอีก module** — ตัวล้าง cache
(`invalidateForMutation`) จัดกลุ่มตาม segment แรกของ path ⇒ อัปรูปที่ `/api/media/...`
ไม่ล้าง cache ของ `/api/students/me/profile` เอง

**Migration:** ไม่มี — ใช้ตาราง `media_images` จาก `032_media_images`

---

### กิจกรรมมีรูปปก — อัปขึ้นเซิร์ฟเวอร์ได้ ไม่ต้องฝากลิงก์ภายนอก

**บริบท ณ ตอนนั้น** — กิจกรรมมีช่อง "ลิงก์ภาพปก" มาตั้งแต่ D1 แต่เก็บได้แค่ **URL ภายนอก**
ที่ผู้ใช้อัปเองที่อื่น ⇒ สภาต้องเอาภาพไปฝากเว็บอื่นก่อน (ลิงก์ตายได้ทุกเมื่อ ไม่มีใครตรวจ)
ทั้งที่ `events.cover_image_url` กับ `media_images(owner_type='event')` มีพร้อมอยู่แล้ว

**สิ่งที่ทำ**

- `event_service` — helper `_attach_cover(conn, items, viewer_id)` ใช้ `signed_media_map`
  คิวรีเดียว · แนบใน **ทั้ง 4 ทางอ่าน**: `list_events` / `get_event` (ฝั่งจัดการ)
  + `list_public_events` / `get_public_event` (ฝั่งนักเรียน)
- schemas — `EventOut.cover_image` **และ** `EventPublicOut.cover_image`
  (`cover_image_url` แบบเดิมยังคืนทั้งคู่ — ข้อมูลเก่าไม่หาย)
- `EventForm.vue` — `ImagePicker` เป็นหลัก · สร้างใหม่ = อัปหลังสร้างสำเร็จ (ท่า "สร้างก่อน
  แล้วอัป") · แก้ไข = ลบรูปเดิมได้ทันที / เลือกรูปใหม่แล้วอัปตอนกดบันทึก (server แทนของเดิม)
  · ช่องลิงก์ภายนอกพับเก็บไว้เป็นทางถอย
- `EventList.vue` / `EventDetail.vue` — ใช้ `cover_image` ก่อน ไม่มีค่อยใช้ `cover_image_url`
- **`list_closing_soon_events` (บล็อกหน้าแรก) ไม่แนบรูป** — บล็อกเป็นแถวข้อความกะทัดรัด
  และ `/api/home/summary` ถูกเรียกมากที่สุด ⇒ ไม่จ่ายคิวรีเพิ่มเพื่อข้อมูลที่ไม่มีที่แสดง

**ตัดสินใจเพราะ** — แผนเดิมกำหนดให้แนบรูปเฉพาะ `EventOut` (ฝั่งจัดการ) โดยเข้าใจว่า
`/api/events/public*` ไม่ต้องล็อกอิน · **ตรวจแล้วไม่จริง** — ไฟล์ `event_router.py`
เขียนชัดว่า "แม้แต่ `/events/public` ที่ทุกคนเห็นเหมือนกันก็ต้องล็อกอิน" ⇒ ทุก endpoint
มี `user_id` ให้ผูกลายเซ็นทุกครั้ง และถ้าไม่แนบ **นักเรียนจะไม่เห็นปกที่สภาอัปเลย**
⇒ แนบทั้งคู่ · ความปลอดภัยของรูปฉบับร่างอยู่ที่ `EventPolicy.assert_can_view` อยู่แล้ว
(published ⇒ ทุกคน · ยังไม่เผยแพร่ ⇒ MANAGE_EVENTS เท่านั้น ⇒ คนอื่นได้ 404) ⇒ ไม่ได้ผ่อนอะไร

**บทเรียน** — "endpoint นี้ต้องล็อกอินไหม" เป็นข้อเท็จจริงที่ต้อง grep จากโค้ดจริง ไม่ใช่
อนุมานจากชื่อ `/public` · ชื่อสื่อถึง *ผู้ใช้กลุ่มไหน* ไม่ได้สื่อถึง *กลไกยืนยันตัวตน*

**Migration:** ไม่มี — ใช้ตาราง `media_images` จาก `032_media_images`

---

### ประกาศมีรูป — แต่เฉพาะคนที่ล็อกอินเห็น

**บริบท ณ ตอนนั้น** — บอร์ด PIRI มีรูปแล้ว (PR ก่อนหน้า) · ประกาศยังเป็นข้อความล้วน
ทั้งที่ประกาศคือของที่ผู้ดูแลอยากแนบภาพประกอบบ่อยที่สุด (ตารางเรียน · ป้ายประกาศ ·
ผลการแข่งขัน) และ `media_images` รองรับ `owner_type='announcement'` ไว้ตั้งแต่ต้น

**สิ่งที่ทำ**

- `public_service.get_announcements(pool, viewer_id=None)` — เพิ่มพารามิเตอร์ผู้ดู
  · มีค่า ⇒ แนบ `image` ที่เซ็น URL ให้ผู้ดูคนนั้น (คิวรีเดียวทั้งชุด)
  · `None` ⇒ **ไม่แนบเลย** (endpoint public ที่ไม่ได้ล็อกอินยังใช้ตัวเดียวกัน)
- `home_service` — ส่ง `user_id` เข้า `get_announcements` ⇒ ประกาศบนหน้าแรกมีรูป
- `announcement_service` — `_fetch_one(conn, id, viewer_id)` แนบรูปในทุกคำตอบของ
  create/update/delete/restore/retire/unretire · `list_announcements` แนบทั้งหน้า
  ด้วย `signed_media_map` (ไม่ N+1)
- schemas — `AnnouncementAdminOut.image` และ `AnnouncementOut.image` (public schema)
- `AnnouncementManagement.vue` — modal มี `ImagePicker` (1 รูป) · โหมดเพิ่ม = อัปหลัง
  สร้างสำเร็จ · โหมดแก้ไข = อัปแทนทันทีตอนบันทึก + ปุ่ม "ลบรูป" (ทำทันที) ·
  รายการมี thumbnail · `Home.vue` แสดง thumbnail ใต้ข้อความประกาศ
- **`Landing.vue` ไม่แก้เลย** — และไม่ต้องแก้ เพราะ backend ส่ง `image: null` เอง

**ตัดสินใจเพราะ** — endpoint `/api/v1/public/announcements` ถูกเรียกโดยทั้ง Landing
(ไม่ล็อกอิน) และ Home (ล็อกอิน) ⇒ "มีรูปหรือไม่" ต้องขึ้นกับ **ผู้เรียก** ไม่ใช่แค่ข้อมูล
ทางเลือกอื่นคือเปิด signed URL ให้ผู้ไม่ระบุตัวตน ซึ่งเท่ากับ URL ที่ใครได้ไปก็ใช้ได้จนหมดอายุ
⇒ เลือก "ไม่แนบ" ง่ายกว่า ปลอดภัยกว่า และตรงกับข้อตกลงเดิม (รูปเฉพาะผู้ที่ล็อกอิน)
· default `viewer_id=None` ทำให้ผู้เรียกเดิม (Landing) ไม่ต้องแก้และไม่พัง

**บทเรียน** — service ที่ถูกเรียกจากทั้งฝั่ง public และฝั่งล็อกอิน ต้องให้ "ข้อมูลที่ขึ้นกับ
ผู้ดู" เป็น argument ที่ optional และ default = *ไม่ให้ข้อมูลนั้น* — ไม่ใช่ default = ข้อมูลเต็ม
(ทิศทางของ default คือทิศทางของความปลอดภัย)

**Migration:** ไม่มี — ใช้ตาราง `media_images` จาก `032_media_images`

---

### บอร์ดมีรูปปก และคอมเมนต์แนบรูปได้

**บริบท ณ ตอนนั้น** — ท่อรูปภาพกลาง (`media_images` + policy registry) เพิ่งเสร็จแต่ยังไม่มี
หน้าจอไหนใช้เลย · `piri_boards.cover_image_url` กับ `piri_board_comments.image_url` มีคอลัมน์
มาตั้งแต่ migration 022 แต่ไม่มี endpoint ไหนเขียนลงไป และไม่มีหน้าไหนเรนเดอร์
⇒ บอร์ดทั้งระบบยังเป็นตัวหนังสือล้วน = ข้อเสนอ "อยากได้น้ำดื่มฟรี" กับ "ไฟโรงยิมเสีย"
อธิบายด้วยคำได้เท่ากันทั้งที่ของจริงต่างกันมาก

**สิ่งที่ทำ**

- `board_service` — `list_public_boards(pool, user_id, …)` รับ `user_id` เพิ่ม (ลายเซ็นรูปผูกผู้ดู)
  แล้วแนบ `cover_image` ด้วย `signed_media_map(conn, 'board', [ids], viewer)` **คิวรีเดียวทั้งหน้า**
  (ไม่ใช่ N+1) · `get_board_detail` แนบปกของโพสต์ + แนบ `image` ให้ทุกโหนดคอมเมนต์
  จาก map ของ `board_comment` ในคิวรีเดียว
- `board_schemas` — `BoardSummaryOut.cover_image` / `BoardCommentOut.image` (Optional)
  · `BoardDetailOut.cover_editable` — **server ตอบแทน frontend** ว่าผู้ดูคนนี้เปลี่ยน/ลบปกได้ไหม
  (เจ้าของโพสต์ หรือสภา/แอดมิน) เพราะบอร์ด anonymous ส่ง `author_id = null` มาแล้ว
  การให้ UI เทียบ `author_id === ฉัน` เองจะซ่อนปุ่มจากเจ้าของตัวจริง
  · `cover_image_url` (legacy) **ยังคืน** เพื่อให้ข้อมูลเก่าที่คัดลอกมาจากเรื่องแสดงได้
- Frontend — `components/media/ImagePicker.vue` (presentational: กล้อง/อัลบั้ม · preview + revoke
  object URL · ตรวจชนิด/ขนาด/จำนวน) + `MediaThumb.vue` (thumbnail + lightbox: มือถือ `AppSheet`
  เดสก์ท็อปขยายใต้รูป · รูปโหลดไม่ได้ = "โหลดไม่ได้" ไม่ล้มทั้งหน้า)
  · `services/media.ts` (`noCache: true` — URL มีลายเซ็น 15 นาที) · `types/media.ts`
- `NewSuggestion.vue` — เลือกปกได้ตอนเสนอไอเดีย แล้วอัป **หลัง** สร้างสำเร็จ (ท่าเดียวกับ `NewIssue`)
  · อัปไม่สำเร็จ = `Swal` เตือน แต่ข้อเสนอ **ยังอยู่** (ขึ้นบอร์ดไปแล้ว)
  · รูปนับอยู่ใน `dirty` ⇒ ออกจากหน้าโดยยังไม่เผยแพร่จะมีคำเตือน (ไฟล์อยู่ในหน่วยความจำแท็บเท่านั้น
    `sessionStorage` เก็บ `File` ไม่ได้ ⇒ ร่างกู้รูปคืนไม่ได้ ซึ่งบอกไว้ตรง ๆ แล้ว)
- `BoardDetail.vue` / `CommentThread.vue` — ช่องแนบรูป 1 รูปต่อคอมเมนต์ (ทั้งคอมเมนต์หลักและรีพลาย)
  · ปกแสดงเป็น 16:9 เหนือหัวข้อ · เจ้าของโพสต์/สภาเห็นปุ่ม "เพิ่ม/เปลี่ยน/ลบรูปปก"
  (อัปทันทีเพราะมี id แล้ว ⇒ เป็นทางกู้เมื่อตอนสร้างแล้วอัปไม่สำเร็จ)
  · `PiriBoards.vue` การ์ดแสดง thumbnail

**ตัดสินใจเพราะ** — รูปต้องมี id ของเจ้าของก่อนอัป ⇒ **"สร้างก่อน แล้วอัป"** เป็นทางเดียวที่ทำให้
ข้อความที่พิมพ์ไว้ไม่หายเมื่ออัปไม่สำเร็จ (ท่าเดียวกับ `NewIssue` ที่ผ่านการใช้งานจริงมาแล้ว)
· การ์ดในฟีดใช้ `<img>` ตรง ๆ ไม่ใช่ `MediaThumb` เพราะการ์ดทั้งใบเป็น `<a>` และ `MediaThumb`
มี `<button>` ข้างใน — ปุ่มซ้อนลิงก์ไม่ใช่ HTML ที่เบราว์เซอร์รองรับ
· `uploaded_by` ไม่ถูกส่งออกมา ⇒ บอร์ด anonymous ไม่รั่วตัวตนผ่านรูป

**บทเรียน** — `sessionStorage` แยก "ข้อความ" กับ "ไฟล์" ไม่ได้เท่ากัน: รูปที่เลือกไว้หายเงียบ ๆ
ถ้าไม่นับรวมใน `dirty` (เจอตอนเขียน guard) ⇒ ตัวนับ "ยังไม่ได้บันทึก" ต้องนับสิ่งที่กู้คืนไม่ได้ด้วย
ไม่ใช่แค่นับสิ่งที่บันทึกได้

**Migration:** ไม่มี — ใช้ตาราง `media_images` จาก `032_media_images` (ภาพที่ยังไม่ deploy
ต้อง deploy PR แกนกลางก่อน)

---

### แกนกลางรูปภาพ (`media_images`) — ใช้ร่วมทุกส่วนของระบบ

**บริบท ณ ตอนนั้น** — รุ่นก่อนหน้าเพิ่งวาง "ท่อ" รูปภาพไว้ แต่ใช้ได้กับ **เรื่องเท่านั้น**
(`issue_images` + signed URL + volume `media_data`) ทั้งที่ส่วนอื่นมีที่ทางรออยู่แล้ว:
`piri_boards.cover_image_url` กับ `piri_board_comments.image_url` มีคอลัมน์แต่ไม่มีใครเขียน
`events.cover_image_url` รับได้แต่ลิงก์ภายนอกที่ผู้ใช้อัปเองที่อื่น
ประกาศไม่มีคอลัมน์รูปเลย และ avatar ทั้งระบบเป็นตัวอักษรย่อจาก `users.avatar_url` ที่ว่างเปล่า
⇒ ครูที่ใช้ระบบจริงยังต้องฝากรูปผ่าน Facebook/LINE อยู่วันยังค่ำ

**สิ่งที่ทำ** (รอบนี้ = แกนกลาง ยังไม่เปิดในหน้าจอ — UI มาในรอบถัดไป)

- migration `032_media_images` — ตารางกลาง `media_images(owner_type, owner_id)` แบบ polymorphic
  ครอบ 5 ชนิดเจ้าของ (`board` · `board_comment` · `announcement` · `event` · `user`)
  พร้อม partial unique index `uq_media_single_cover` กันปก/avatar ซ้ำซ้อน
  และ `uq_media_storage_path` กัน key ชนกัน
- `core/media/base.py` — `KEY_PATTERN` รองรับ 2 ครอบครัว (`issues/...` เดิม และ `media/{owner_type}/...`)
  ด้วยรายชื่อ owner_type ที่เขียนตายตัว ไม่ใช่ `[a-z_]+` (fail-closed: ชนิดใหม่ที่ไม่ได้ลงทะเบียน = เขียนไฟล์ไม่ได้)
- `core/media_signing.py` — เพิ่ม **scope** ของลายเซ็น (`issue-image` คงเดิมทุกไบต์ / `media` → context `media:v1`)
  ⇒ ลายเซ็นของเรื่องเอาไปเปิดรูปกลางไม่ได้และกลับกัน
- `services/media_policies.py` — registry แบบ **fail-closed**: `get_policy()` โยน
  `ValidationError` ทันทีเมื่อเจอ `owner_type` ที่ไม่รู้จัก (ไม่มี default ให้ลืมลงทะเบียนแล้วหลุด)
  แต่ละ policy มี `assert_can_upload/assert_can_view/assert_can_delete` ของตัวเอง
  และ **เรียกตรรกะของโดเมนนั้นซ้ำ** ไม่ประดิษฐ์กติกาใหม่
- `services/media_service.py` — อัปโหลดยืมตัวประมวลผลรูปของ `image_service` (import ไม่ copy
  ⇒ EXIF/resize/HEIC/bomb มีชุดเดียว) · "เปลี่ยนปก" = soft-delete ของเดิม + INSERT ใหม่ในทรานแซกชันเดียว
  · ไฟล์เขียนก่อน INSERT (กำพร้าดีกว่าแถวชี้ไฟล์ที่ไม่มี) · rate limit ชั่วโมงละ 20 นับ **ทุกแถวที่สร้าง**
  ไม่กรอง `deleted_at` (ไม่งั้นสลับปกวนเพื่อข้ามเพดานได้)
- API — `POST/GET/DELETE /api/media/{owner_type}/{owner_id}` + `GET /api/media/file/{image_id}`
  · `backend/routers/media_router.py` แยกจาก `issue_router` โดยสิ้นเชิง
  (helper ที่ต้องใช้ร่วมก็อปไว้ใน `_media_http.py` — จงใจซ้ำดีกว่ามาแก้ router ที่ใช้งานอยู่)
- Maintenance — `purge_media.py`/`verify_media.py` วนตาม **(ตาราง, prefix)** ทั้งสองครอบครัว
  ⇒ ไฟล์ใต้ `media/` ไม่ถูกนับเป็น orphan ของ `issue_images`
- เทสต์ — 81 เทสต์ใหม่ (registry fail-closed, upload/delete matrix, เพดาน, rate limit,
  scope ข้ามโดเมน, serving หลังเจ้าของถูกลบ, path traversal ทั้งสองทาง)
- label ใหม่ในหน้าบันทึกการใช้งาน: `CREATE_MEDIA_IMAGE` / `DELETE_MEDIA_IMAGE`

**ตัดสินใจเพราะ** — เจ้าของ 5 ตารางใช้ FK ร่วมกันไม่ได้ ถ้าแยกตารางต่อเจ้าของจะต้องเขียน
storage/signing/purge ซ้ำ 5 ชุดและจะเพี้ยนจากกันใน 6 เดือน ⇒ ตารางเดียว polymorphic
**แลก FK ทิ้ง แต่ชดเชยด้วยการตรวจสิทธิ์สดทุกครั้งที่เสิร์ฟ** (FK บอกได้แค่ว่าแถวมีจริง
ไม่ได้บอกว่าผู้ดูมีสิทธิ์เห็น) · `uploaded_by` **ไม่ถูกส่งออกใน payload เลย** เพราะบอร์ด/คอมเมนต์
เป็น anonymous — รูปเป็นของเจ้าของเนื้อหา ⇒ เปิดเผยผู้อัป = เปิดเผยผู้เขียน

**เทคโนโลยีที่เปลี่ยน/ลอง** — scope ใน HMAC context (ครั้งแรกที่ลายเซ็นชุดเดียวให้บริการสองโดเมน),
partial unique index แทน application-level lock สำหรับ "มีได้ชิ้นเดียว"

**บทเรียน** — เพดานที่กรอง `deleted_at` จะกลายเป็น "เพดานที่รีเซ็ตได้ด้วยการแทนที่ของเดิม"
⇒ นับ "งานที่ทำ" ไม่ใช่ "สิ่งที่ยังเหลือ" · และการทำให้ pattern ของ key หลวมขึ้น
เป็นจุดที่ traversal กลับมาได้ง่ายที่สุด — ต้องมีเทสต์ทั้งทางรับและทางปฏิเสธ

**Migration:** `032_media_images` — สร้างตาราง `media_images` + index 4 ตัว (idempotent)
· ไม่มี backfill · ไม่แตะ `issue_images`/`issues.image_url`/`piri_boards.cover_image_url`
(คอลัมน์ legacy คงไว้เป็น fallback) · rollback = `DROP TABLE media_images`
(ไม่มี FK เข้ามา จึงไม่ต้อง CASCADE · ไฟล์ใต้ `media/` กลายเป็น orphan แล้ว purge เก็บให้)

---

### เก็บรูปหลักฐานของเรื่องไว้บนเซิร์ฟเวอร์

**บริบท ณ ตอนนั้น** — ระบบรับเรื่องได้ แต่ **เก็บหลักฐานรูปไม่ได้เลย** —
`issues.image_url` มีคอลัมน์อยู่แต่ไม่เคยถูกเขียน ไม่มี endpoint อัปโหลด
หน้าแจ้งเรื่องจึงจดเหตุผลไว้ตรง ๆ ว่า backend ยังไม่รองรับ
ผู้แจ้งต้องอธิบายปัญหาด้วยข้อความล้วน และคณะห้องต้องเดาว่าของจริงพังอย่างไร
ส่วนผู้แจ้งเองก็ไม่รู้เลยว่าผู้รับผิดชอบเปิดดูเรื่องหรือยัง

**สิ่งที่ทำ**

- migration `031_issue_images` — ตาราง `issue_images` (metadata + sha256 + soft delete)
  และ `issue_image_views` (read receipt หนึ่งแถวต่อ image × viewer) พร้อม index
  mirror ใน `init_db.py` และเพิ่ม advisory lock ให้ migration runner
  (backend 3 replica บูตพร้อมกันไม่แย่งกันสร้าง index)
- `core/media/` — `MediaStorage` Protocol + `LocalMediaStorage`
  เขียนแบบ atomic (`tmp/ → os.replace`) · key ผ่าน pattern + containment ก่อนแตะดิสก์ทุกครั้ง
  · interface เตรียมทางย้ายไป S3/R2 โดยไม่แก้ service
- `image_service` — ตรวจ magic bytes (JPEG/PNG/WebP/HEIC ผ่าน pillow-heif),
  ย่อด้านยาวสุด 1600px, แปลง WebP q80, ล้าง EXIF, ทำ thumbnail 480px,
  เก็บ sha256, จำกัด 3 รูป/ผู้แจ้ง + 3 รูป/ผู้รับ, 20 รูป/ชั่วโมง/คน, soft delete
- API — `POST/GET/DELETE /api/issues/{id}/images` และ `GET /api/images/{id}`
  ที่ใช้ **signed URL** (HMAC-SHA256, ผูกกับ viewer, exp ปัดเป็นรอบ 5 นาที,
  ตรวจสิทธิ์ซ้ำทุกครั้งที่ GET) + audit `CREATE_ISSUE_IMAGE`/`DELETE_ISSUE_IMAGE`
- Read receipt — คำนวณจาก `issues.current_assignee_id` ตอนอ่าน
  (เปลี่ยนผู้รับแล้วสถานะสะท้อนคนใหม่ทันที) · dedupe 10 นาที · แยก
  "ผู้รับผิดชอบเปิดแล้ว" ออกจาก "เพื่อนร่วมห้องเปิด"
- Frontend — ย่อรูปในเบราว์เซอร์ (canvas → WebP, ถอด HEIC ไม่ได้ส่งต้นฉบับ),
  อัปโหลดหลังสร้างเรื่องสำเร็จ (แจ้งชัดถ้าเรื่องถูกสร้างแล้วแต่แนบรูปไม่สำเร็จ),
  แกลเลอรี + lightbox, ป้าย receipt, ข้อความเตือนว่าเพื่อนร่วมห้อง/คณะห้องเห็นรูป,
  label ใหม่ในหน้าบันทึกการใช้งาน
- เทสต์ — backend 64 เทสต์ใหม่ (permission matrix, validation, signed URL,
  receipt/dedupe, path traversal, ไฟล์หาย) + unit test ฝั่ง frontend
- `ops/backup/` — `backup.sh` (pg_dump → media tar → retention 30 วัน → rclone copy),
  `check_disk.sh` (80/90%), `restore.sh` (ซ้อมกู้บน scratch DB),
  `purge_media.sh` + `verify_media.py` (sha256 ต่อแถว/orphan) พร้อม README และ cron

**ตัดสินใจเพราะ** — `<img>` ส่ง Bearer token ไม่ได้ จึงใช้ signed URL อายุสั้น
แต่ลายเซ็นอย่างเดียวไม่พอ: URL ที่แชร์ต่อต้องเปิดในนามคนอื่นไม่ได้ ⇒ ผูก signature
กับ `viewer` และ **ตรวจสิทธิ์ซ้ำตอน GET** · ไฟล์อยู่บน named volume เดียว
เพื่อให้ backend 3 replica เห็นรูปชุดเดียวกัน · receipt คำนวณสดแทนการเก็บ flag
เพื่อไม่ให้สถานะค้างที่ผู้รับคนเก่า · storage แยก interface ตั้งแต่แรกเพราะจุดที่แพง
ของการย้ายไป S3/R2 คือทุก service ที่เรียกมัน ไม่ใช่ตัว `write()` เอง

**เทคโนโลยีที่เปลี่ยน/ลอง** — Pillow 13 + pillow-heif, HMAC signed URL
(ตัวแรกในระบบที่ไม่ได้ผ่าน JWT), canvas compression ฝั่งเบราว์เซอร์,
Docker named volume ที่แชร์ข้าม replica, `pg_dump -Fc` + tar ผ่าน container,
rclone ใน one-off container

**พังแล้วแก้อย่างไร** — fixture เทสต์ห้องชน `AmbiguousParameterError`
เพราะ reuse `$1` ทั้ง `VARCHAR(10)` และ `TEXT` → แยกเป็น `$1,$2` ·
เทสต์ receipt อ่าน URL จาก response ของผู้แจ้งแล้ว GET ในนามผู้รับ
จึงไม่ถูกบันทึก view (URL ผูกกับผู้ดู) → เปลี่ยนไปเอา URL จาก `list_images`
ในนามผู้รับ · ESLint `vue/no-dupe-keys` เพราะ prop `canDelete` ชนชื่อฟังก์ชัน
→ เปลี่ยนฟังก์ชันเป็น `isDeletable`

**บทเรียน** — URL ที่ "ไว้ใจได้" ต้องผูกกับ **คนที่เปิด** ไม่ใช่แค่ลายเซ็น
และสิทธิ์ต้องถูกตรวจซ้ำทุกครั้ง ไม่ใช่ครั้งเดียวตอนออก URL
ส่วนฝั่งเทสต์: signed URL ทุกใบมีเจ้าของ — ใช้ใบของคนอื่นแล้วผลลัพธ์จะเงียบ ๆ ผิด

**Migration:** `031_issue_images` — สร้าง `issue_images` และ `issue_image_views`
พร้อม index (idempotent, มี advisory lock ในตัวรัน migration) · ไม่มี backfill
· ไม่แตะ `issues.image_url` (คงเป็น legacy fallback) · rollback = `DROP TABLE ... CASCADE`
(ไฟล์บนดิสก์ยังอยู่แต่ไม่มีแถวอ้าง → ถือเป็น orphan แล้วถูกเก็บโดย purge)

#### ของแถมในรุ่นนี้ — แก้ race ของ CI ตอนปล่อย v2.4.0

**บริบท ณ ตอนนั้น** — ตอนปล่อย v2.4.0 สคริปต์ push `main` แล้ว push tag แยกกันสองคำสั่ง
CI เริ่มวิ่งบน `main` ในช่องว่างนั้น — checkout เสร็จก่อน tag `v2.4.0` ขึ้น จึงฟ้อง
"ไม่พบ tag v2.4.0" ทั้งที่ validator ในเครื่องผ่านทุกด่าน

**สิ่งที่ทำ**

- `release.sh` push `main` + tag พร้อมกันในคำสั่งเดียว
- workflow ดึง tag ซ้ำ (`git fetch --tags --force`) ก่อนรัน validator
- validator ไม่รายงาน "ความต่อเนื่อง" ซ้ำเมื่อ cut ของแถวนั้น resolve ไม่ได้
  (สาเหตุจริงถูกฟ้องเป็นรายแถวอยู่แล้ว)

**ตัดสินใจเพราะ** — ด่านที่แดงเพราะจังหวะ push ไม่ได้บอกว่าประวัติผิด
แต่ทำให้คนเลิกเชื่อ CI ⇒ ต้องแยก "ข้อมูลยังไม่มา" ออกจาก "ข้อมูลผิด"

**Migration:** ไม่มี

---

## [2.13.1] — 2026-11-26 — docs(manual): ปรับคู่มือ 12 บท + ภาพประกอบ 15 ใบให้ตรงกับระบบรูปภาพ

**สิ่งที่ทำ** — docs(manual): ปรับคู่มือ 12 บท + ภาพประกอบ 15 ใบให้ตรงกับระบบรูปภาพ (PR #126 · commit `518872b`)

**Migration:** ไม่มี

---

## [2.13.0] — 2026-11-26 — feat(media): รูปโปรไฟล์ (avatar) — PR5/5 ปิดรอบรูปภาพ

**สิ่งที่ทำ** — feat(media): รูปโปรไฟล์ (avatar) — PR5/5 ปิดรอบรูปภาพ (PR #125 · commit `6165fab`)

**Migration:** ไม่มี

---

## [2.12.0] — 2026-11-26 — feat(media): ปกกิจกรรม — อัปเข้าเซิร์ฟเวอร์ (PR4/5)

**สิ่งที่ทำ** — feat(media): ปกกิจกรรม — อัปเข้าเซิร์ฟเวอร์ (PR4/5) (PR #124 · commit `290be1c`)

**Migration:** ไม่มี

---

## [2.11.0] — 2026-11-26 — feat(media): รูปประกาศ — เห็นเฉพาะผู้ที่ล็อกอิน

**สิ่งที่ทำ** — feat(media): รูปประกาศ — เห็นเฉพาะผู้ที่ล็อกอิน (PR #123 · commit `354b003`)

**Migration:** ไม่มี

---

## [2.10.0] — 2026-11-25 — feat(media): รูปปกบอร์ด PIRI และรูปในคอมเมนต์

**สิ่งที่ทำ** — feat(media): รูปปกบอร์ด PIRI และรูปในคอมเมนต์ (PR #122 · commit `88c30b4`)

**Migration:** ไม่มี

---

## [2.9.0] — 2026-11-25 — feat(media): แกนกลางรูปภาพกลาง (media_images) — PR1/5

**สิ่งที่ทำ** — feat(media): แกนกลางรูปภาพกลาง (media_images) — PR1/5 (PR #121 · commit `85db694`)

**Migration:** `032_media_images`

---

## [2.8.0] — 2026-11-25 — feat(media): เก็บรูปหลักฐานของเรื่องบนเซิร์ฟเวอร์ + backup/DR

**สิ่งที่ทำ** — feat(media): เก็บรูปหลักฐานของเรื่องบนเซิร์ฟเวอร์ + backup/DR (PR #120 · commit `487412d`)

**Migration:** `031_issue_images`

---

## [2.7.3] — 2026-11-19 — chore(repo): ชี้ remote/links ไป org piriyalai-dev/pirivoice

**สิ่งที่ทำ** — chore(repo): ชี้ remote/links ไป org piriyalai-dev/pirivoice (PR #119 · commit `d7b2776`)

**Migration:** ไม่มี

---

## [2.7.2] — 2026-11-04 — polish(audit): รวมบรรทัด meta ของการ์ดเป็นบรรทัดเดียว

**สิ่งที่ทำ** — polish(audit): รวมบรรทัด meta ของการ์ดเป็นบรรทัดเดียว (PR #118 · commit `ff70869`)

**Migration:** ไม่มี

---

## [2.7.1] — 2026-11-04 — fix(audit): ไม่โชว์ user_id ดิบเป็นบรรทัดรองในการ์ด

**สิ่งที่ทำ** — fix(audit): ไม่โชว์ user_id ดิบเป็นบรรทัดรองในการ์ด (PR #117 · commit `386337b`)

**Migration:** ไม่มี

---

## [2.7.0] — 2026-11-04 — feat(audit): หน้าบันทึกการใช้งานแบบมือถือ + เลื่อนหน้า keyset

**สิ่งที่ทำ** — feat(audit): หน้าบันทึกการใช้งานแบบมือถือ + เลื่อนหน้า keyset (PR #116 · commit `fb2147b`)

**Migration:** `030_audit_logs_keyset_index`

---

## [2.6.0] — 2026-11-04 — feat(frontend): จำค่าเก่า + รีเฟรชเงียบ (stale-while-revalidate ทุกหน้า)

**สิ่งที่ทำ** — feat(frontend): จำค่าเก่า + รีเฟรชเงียบ (stale-while-revalidate ทุกหน้า) (PR #115 · commit `339293f`)

**Migration:** ไม่มี

---

## [2.5.5] — 2026-10-31 — docs(changelog): บันทึกการแก้ race ของ CI ใต้ [Unreleased]

**สิ่งที่ทำ** — docs(changelog): บันทึกการแก้ race ของ CI ใต้ [Unreleased] (PR #114 · commit `1b06865`)

**Migration:** ไม่มี

---

## [2.5.4] — 2026-10-31 — ci(version): กัน race ตอน push tag กับ main

**สิ่งที่ทำ** — ci(version): กัน race ตอน push tag กับ main (PR #113 · commit `20ccd57`)

**Migration:** ไม่มี

---

## [2.5.3] — 2026-10-31 — ทำให้ประวัติเชื่อถือได้: SAD, dry-run, rollback, CI

**บริบท ณ ตอนนั้น** — หลัง v2.3.0 ระบบมีเลขเวอร์ชันแล้ว แต่ประวัติ 35 เวอร์ชันก่อนหน้า
ยังเป็นรายการ Added/Changed/Fixed ที่อ่านแล้วไม่รู้ว่า "ทำไม" กับ "เจออะไร"
และกระบวนการปล่อยงานยังไม่มีด่านตรวจก่อน tag

**สิ่งที่ทำ**

- เขียน [System Architecture Document](docs/4-developer-playbook/SYSTEM_ARCHITECTURE.md)
  เป็นแผนที่รวมของทั้งระบบ
- เขียน CHANGELOG ใหม่ทั้ง 36 เวอร์ชันในรูปแบบบันทึกการเดินทาง พร้อมที่มากำกับ
- เพิ่ม `release.sh --dry-run` — ตรวจทุกด่านโดยไม่เขียน ไม่ commit ไม่ tag ไม่ push
- เพิ่ม `rollback.sh <image-tag>` — สลับ image ของ stack โดยไม่แตะ git
- เพิ่ม `.github/workflows/ci-version.yml` — ด่านตรวจเลขเวอร์ชันและ CHANGELOG
- เพิ่ม `scripts/version-manifest.tsv` + validator — ตารางเวอร์ชันที่ตรวจย้อนกลับได้

**ตัดสินใจเพราะ** — การปล่อยงานที่ตรวจย้อนหลังไม่ได้ (tag ไม่ตรง CHANGELOG,
เลขเวอร์ชันไม่ตรงกัน, rollback ต้องแก้ git) ทำให้คนเชื่อเลขเวอร์ชันไม่ได้
จึงย้ายการตรวจจาก "ความจำของคนทำ" ไปเป็นสคริปต์และ CI

> ที่มา: งานรอบนี้เกิดจากบทเรียนของ v2.3.0 ที่เลขเวอร์ชันถูกใส่เข้าไป
> แต่ยังไม่มีด่านใดบังคับให้มันตรงกัน

**บทเรียน** — เอกสารประวัติที่ไม่มีบริบท จะกลายเป็นรายการ commit ที่อ่านแล้วตัดสินใจอะไรไม่ได้

**Migration:** ไม่มี

---

---

## [2.5.2] — 2026-10-31 — docs(skills): บันทึกกับดัก \`pull_all.sh\` อ่านสคริปต์เดิมระหว่างรัน

**สิ่งที่ทำ** — docs(skills): บันทึกกับดัก \`pull_all.sh\` อ่านสคริปต์เดิมระหว่างรัน (PR #111 · commit `4e40f68`)

**Migration:** ไม่มี

---

## [2.5.1] — 2026-10-31 — ใส่เลขเวอร์ชันให้ระบบ แล้วเริ่มนับจากตรงนี้

**บริบท ณ ตอนนั้น** — ระบบรันจริงมาตั้งแต่ 1.0.0 (23 ส.ค.) แต่ตอบไม่ได้ว่าบน production
รันโค้ดชุดไหน `backend/core/config.py` มี `PROJECT_VERSION = "2.3.0"` ที่ไม่มีใครอ่าน
`frontend/package.json` ไม่ได้ผูกกับเลขเดียวกัน ไม่มี git tag และไม่มี GitHub Release
การ deploy ใช้ image tag เป็น commit hash ซึ่งบอกได้แค่ "โค้ดชุดไหน" ไม่ได้บอกว่า "เวอร์ชันอะไร"

**สิ่งที่ทำ**

- เพิ่ม `GET /api/version` คืน `{"version": "...", "commit": "..."}`
  โดยอ่าน commit จาก build arg `GIT_SHA` ไม่ใช่จาก `.git` ที่ไม่มีใน image
- แสดงเลขเวอร์ชันของแอปและ backend ไว้ท้ายหน้าตั้งค่า
- สร้างไฟล์ `VERSION` ที่ root เป็นแหล่งความจริงเดียว แล้วให้ `release.sh` sync ไปที่
  `backend/core/config.py`, `frontend/package.json` และ `frontend/package-lock.json`
- สร้าง `release.sh <X.Y.Z>` — ตัด `[Unreleased]` เป็นเวอร์ชันใหม่, sync เลขเวอร์ชัน,
  commit, สร้าง annotated tag, push และสร้าง GitHub Release
- `pull_all.sh` และ `setup.sh` ส่ง `GIT_SHA=${IMAGE_TAG}` เป็น build arg ตอน build backend
  (ชื่อ image ยังเป็น commit hash เหมือนเดิม)
- เริ่มใช้ SemVer + tag + GitHub Release เป็นมาตรฐานการปล่อยงาน

**ตัดสินใจเพราะ** — เลขเวอร์ชันต้องมีเจ้าของคนเดียว ไม่ใช่พิมพ์ซ้ำ 5 ที่
จึงเลือก `VERSION` ที่ root แล้วให้สคริปต์เป็นคน sync
ส่วน image tag ยังเป็น commit hash เพราะ rollback ต้องตรงกับโค้ดที่ build จริง
และ commit hash บอกได้ละเอียดกว่าเลขเวอร์ชัน

> ที่มา: commit `af0088b` (`feat(version): เพิ่ม /api/version + แสดงเลขเวอร์ชัน + เริ่มใช้ SemVer`)
> และ PR #110

**เทคโนโลยีที่เปลี่ยน/ลอง** — SemVer, annotated tag, GitHub Release ผ่าน `gh release create`
และการส่ง commit ผ่าน Docker build arg แทนการอ่าน `.git`

**พังแล้วแก้อย่างไร** — compare link ใน `CHANGELOG.md` เติม `v` ซ้ำ เพราะ `prev` เป็น tag เต็มอยู่แล้ว
แก้ที่ commit `e38f8cd` ก่อนตัด v2.3.0

**บทเรียน** — เลขเวอร์ชันที่ไม่มีใครอ่านก็คือศูนย์ และ provenance ของโค้ดที่รันอยู่
ต้องมาจากสิ่งที่ฝังเข้าไปใน image ตอน build ไม่ใช่สิ่งที่หาเจอตอนรัน

**Migration:** ไม่มี

---

---

## [2.5.0] — 2026-10-31 — feat(version): /api/version + แสดงเลขเวอร์ชัน + เริ่มใช้ SemVer

**สิ่งที่ทำ** — feat(version): /api/version + แสดงเลขเวอร์ชัน + เริ่มใช้ SemVer (PR #110 · commit `5f0c529`)

**Migration:** ไม่มี

---

## [2.4.4] — 2026-10-28 — คู่มือ 4 เล่มขึ้นเว็บ `/docs/`

**บริบท ณ ตอนนั้น** — ระบบมีฟีเจอร์ครบพอสมควร แต่ความรู้วิธีใช้อยู่ในหัวคนและในไฟล์ Word
ผู้ใช้ใหม่ต้องถามสภา ผู้ดูแลต้องจำวิธีเอง และ `docs/` ยังเป็นคู่มือนักพัฒนาแบบ VitePress
ที่คนทั่วไปไม่กล้าเปิด

**สิ่งที่ทำ**

- เขียนชุดคู่มือระบบ 4 เล่มแยกตามบทบาท: ผู้ใช้ · เจ้าหน้าที่ · ผู้ดูแล · นักพัฒนา
- ฝังคู่มือบนเว็บที่ `/docs/` ด้วย VitePress และลบเลขนำหน้าชื่อภาพ
- ทำศูนย์ช่วยเหลือ PIRIvoice และทางเข้า "คู่มือการใช้งาน" ในเมนูกลุ่มทั่วไป
- เขียนเล่ม 1 ใหม่ 10 บท พร้อมภาพประกอบและวงปุ่ม
- เกลาสำนวนทั้งชุดให้เป็นภาษารุ่นพี่, ย่อภาพให้เห็นทั้งจอ, ใส่ภาพทุกขั้นตอน
- แก้ nginx ให้เสิร์ฟ directory index ใต้ `/docs/`, กัน service worker ไม่ให้ทับ app shell,
  ทำหน้า 404 ภาษาไทย และแก้ภาพแตกจาก cache

**ตัดสินใจเพราะ** — คู่มือต้องอยู่ที่เดียวกับแอป ไม่ต้องดูแลโฮสต์ที่สอง
และต้องแยกตามบทบาท เพราะนักเรียนกับผู้ดูแลอ่านคนละเรื่อง
การฝัง VitePress ใต้ path เดียวกันทำให้ URL แชร์ได้และค้นหาเจอ

> ที่มา: PR #93–#109 และ commit `23e4570`

**พังแล้วแก้อย่างไร**

- nginx `try_files` ทำให้ `/docs/` ตกไปที่ SPA → เพิ่ม location เฉพาะ (#95)
- service worker แคชหน้า `/docs/` ทับ app shell → ยกเว้น path (#96)
- หน้า 404 ของ VitePress ถูกแทนด้วย SPA → ให้ nginx เสิร์ฟ 404 ของ VitePress (#99)
- เปลี่ยนชื่อไฟล์ภาพทางลัดหน้าแรกแล้วภาพแตกเพราะ cache → เปลี่ยนชื่อพร้อม cache-busting (#105)
- ภาพที่ติดป้าย "เปลี่ยนผู้รับ" เดิม ต้องแคปใหม่หลังเปลี่ยนคำเป็น "เปลี่ยนปลายทางเรื่อง" (#108–#109)

**บทเรียน** — path static ใหม่ต้องประกาศให้ครบสามที่พร้อมกัน: nginx, service worker และ cache
ถ้าแก้ที่ใดที่หนึ่ง หน้าเว็บจะดูเหมือนพังโดยไม่มี error

**Migration:** ไม่มี

---

---

## [2.4.3] — 2026-10-28 — docs(คู่มือ): ถอดศัพท์เทคนิคออกจากเล่ม 2 + ภาคผนวกทางเทคนิค + ป้าย เปลี่ยนปลายทางเรื่อง

**สิ่งที่ทำ** — docs(คู่มือ): ถอดศัพท์เทคนิคออกจากเล่ม 2 + ภาคผนวกทางเทคนิค + ป้าย เปลี่ยนปลายทางเรื่อง (PR #108 · commit `ac47462`)

**Migration:** ไม่มี

---

## [2.4.2] — 2026-10-28 — docs(คู่มือ): ย่อภาพหน้าจอให้เห็นทั้งภาพในจอเดียว

**สิ่งที่ทำ** — docs(คู่มือ): ย่อภาพหน้าจอให้เห็นทั้งภาพในจอเดียว (PR #107 · commit `59dc967`)

**Migration:** ไม่มี

---

## [2.4.1] — 2026-10-28 — docs(ภาพ): แคปเมนู "เพิ่มเติม" ใหม่ให้ครบ 6 รายการ

**สิ่งที่ทำ** — docs(ภาพ): แคปเมนู "เพิ่มเติม" ใหม่ให้ครบ 6 รายการ (main · commit `fc4bfdf`)

**Migration:** ไม่มี

---

## [2.4.0] — 2026-10-28 — feat(เมนู): ทางเข้า "คู่มือการใช้งาน" ไปเว็บ /docs/ จากกลุ่มทั่วไป

**สิ่งที่ทำ** — feat(เมนู): ทางเข้า "คู่มือการใช้งาน" ไปเว็บ /docs/ จากกลุ่มทั่วไป (PR #106 · commit `ecb1b39`)

**Migration:** ไม่มี

---

## [2.3.8] — 2026-10-28 — docs(คู่มือ): เปลี่ยนชื่อไฟล์ภาพทางลัดหน้าแรก (แก้ภาพแตกจาก cache)

**สิ่งที่ทำ** — docs(คู่มือ): เปลี่ยนชื่อไฟล์ภาพทางลัดหน้าแรก (แก้ภาพแตกจาก cache) (PR #105 · commit `5fdd960`)

**Migration:** ไม่มี

---

## [2.3.7] — 2026-10-28 — docs(คู่มือ): ใส่ภาพประกอบทุกขั้นตอนในทั้ง 3 เล่ม

**สิ่งที่ทำ** — docs(คู่มือ): ใส่ภาพประกอบทุกขั้นตอนในทั้ง 3 เล่ม (PR #104 · commit `3924aa3`)

**Migration:** ไม่มี

---

## [2.3.6] — 2026-10-28 — docs(คู่มือ): ปรับเล่ม 2–4 ให้เป็นมาตรฐานเดียวกับเล่ม 1

**สิ่งที่ทำ** — docs(คู่มือ): ปรับเล่ม 2–4 ให้เป็นมาตรฐานเดียวกับเล่ม 1 (PR #103 · commit `6ffd97d`)

**Migration:** ไม่มี

---

## [2.3.5] — 2026-10-28 — docs(คู่มือผู้ใช้): เกลาคำ "ระบบจะ" ที่ใช้ซ้ำให้อ่านลื่นขึ้น

**สิ่งที่ทำ** — docs(คู่มือผู้ใช้): เกลาคำ "ระบบจะ" ที่ใช้ซ้ำให้อ่านลื่นขึ้น (PR #102 · commit `69aff73`)

**Migration:** ไม่มี

---

## [2.3.4] — 2026-10-28 — docs(คู่มือผู้ใช้): จัดหน้าใหม่ให้สแกนง่ายใน 3 วิ + เกลาสำนวนเป็นภาษารุ่นพี่

**สิ่งที่ทำ** — docs(คู่มือผู้ใช้): จัดหน้าใหม่ให้สแกนง่ายใน 3 วิ + เกลาสำนวนเป็นภาษารุ่นพี่ (PR #101 · commit `9b978cd`)

**Migration:** ไม่มี

---

## [2.3.3] — 2026-10-28 — docs(คู่มือผู้ใช้): เขียนเล่ม 1 ใหม่ 10 บท พร้อมภาพประกอบและวงปุ่ม

**สิ่งที่ทำ** — docs(คู่มือผู้ใช้): เขียนเล่ม 1 ใหม่ 10 บท พร้อมภาพประกอบและวงปุ่ม (PR #100 · commit `e69545d`)

**Migration:** ไม่มี

---

## [2.3.2] — 2026-10-28 — fix(docs): หน้า 404 ภาษาไทยบน staging

**สิ่งที่ทำ** — fix(docs): หน้า 404 ภาษาไทยบน staging (PR #99 · commit `160f6f1`)

**Migration:** ไม่มี

---

## [2.3.1] — 2026-10-28 — docs(help-center): ปรับหน้าตาคู่มือให้ตรงภาษาภาพ PIRIvoice

**สิ่งที่ทำ** — docs(help-center): ปรับหน้าตาคู่มือให้ตรงภาษาภาพ PIRIvoice (PR #98 · commit `fafc650`)

**Migration:** ไม่มี

---

## [2.3.0] — 2026-10-27 — feat(docs): ทำศูนย์ช่วยเหลือ PIRIvoice และแยกคู่มือตามบทบาท

**สิ่งที่ทำ** — feat(docs): ทำศูนย์ช่วยเหลือ PIRIvoice และแยกคู่มือตามบทบาท (PR #97 · commit `8708670`)

**Migration:** ไม่มี

---

## [2.2.2] — 2026-10-27 — fix(sw): ไม่ให้หน้า /docs/ ทับ app shell

**สิ่งที่ทำ** — fix(sw): ไม่ให้หน้า /docs/ ทับ app shell (PR #96 · commit `62def09`)

**Migration:** ไม่มี

---

## [2.2.1] — 2026-10-27 — fix(nginx): เสิร์ฟคู่มือ /docs/ ไม่ให้ตกไป SPA

**สิ่งที่ทำ** — fix(nginx): เสิร์ฟคู่มือ /docs/ ไม่ให้ตกไป SPA (PR #95 · commit `3773154`)

**Migration:** ไม่มี

---

## [2.2.0] — 2026-10-27 — docs(vitepress): ฝังคู่มือที่ /docs/ และลบเลขนำหน้าชื่อภาพ

**สิ่งที่ทำ** — docs(vitepress): ฝังคู่มือที่ /docs/ และลบเลขนำหน้าชื่อภาพ (PR #94 · commit `23e4570`)

**Migration:** ไม่มี

---

## [2.1.2] — 2026-10-27 — docs: ชุดคู่มือระบบ PIRIvoice 4 เล่ม (ผู้ใช้ · เจ้าหน้าที่ · ผู้ดูแล · นักพัฒนา)

**สิ่งที่ทำ** — docs: ชุดคู่มือระบบ PIRIvoice 4 เล่ม (ผู้ใช้ · เจ้าหน้าที่ · ผู้ดูแล · นักพัฒนา) (PR #93 · commit `8993bc0`)

**Migration:** ไม่มี

---

## [2.1.1] — 2026-10-24 — ย้ายกลับห้องเดิมแล้วเหลือศูนย์แถว active

**บริบท ณ ตอนนั้น** — v2.1.0 เพิ่งเปิดให้ย้ายทั้งห้องและถอดนักเรียนออกจากห้อง
การย้ายห้องเก็บประวัติทุกครั้งใน `student_moves` โดยแถวที่ยัง active คือแถวที่ `moved_out_at IS NULL`

**สิ่งที่ทำ** — แก้ `moved[].id` ให้ชี้แถวที่ยัง active หลังย้ายกลับห้องเดิม ไม่ใช่แถวประวัติ

**ตัดสินใจเพราะ** — API ต้องคืน id ของแถวที่ผู้ใช้จะแก้ต่อได้ ถ้าคืนแถวประวัติ
หน้าจอจะแสดง "ย้ายสำเร็จ" แต่ผลลัพธ์บอกว่าไม่มีนักเรียนอยู่ในห้อง

> ที่มา: PR #92 และ commit `2f73c42`

**พังแล้วแก้อย่างไร** — การย้ายกลับห้องเดิมทำให้เกิดแถวใหม่ที่ active พร้อมกับปิดแถวเดิม
โค้ดเดิมหยิบแถวแรกที่เจอซึ่งเป็นแถวที่เพิ่งปิดไปแล้ว ผลลัพธ์จึงเหลือศูนย์แถว active

**บทเรียน** — state machine ที่วนกลับไปสถานะเดิม (A → B → A) ต้องมีเทสต์ของรอบที่สอง
ไม่ใช่แค่รอบแรก เพราะ unique constraint และ query ที่หยิบ "แถวล่าสุด" มักพังตรงจุดนี้

**Migration:** ไม่มี

---

---

## [2.1.0] — 2026-10-24 — ย้ายห้องทั้งห้อง และถอดออกจากห้อง

**บริบท ณ ตอนนั้น** — หน้า "ย้ายห้องนักเรียน" จาก v2.0.0 ทำทีละคนผ่านกล่องฟอร์มกลางจอ
แต่งานจริงของฝ่ายทะเบียนคือย้ายทั้งห้องตอนขึ้นปีใหม่ และบางครั้งต้องถอดนักเรียนออก
โดยไม่ย้ายไปห้องอื่น (ลาออก/ย้ายโรงเรียน)

**สิ่งที่ทำ**

- ย้ายนักเรียนทั้งห้องพร้อมกันได้ในครั้งเดียว
- ปุ่มถอดนักเรียนออกจากห้อง โดยไม่ย้ายไปห้องอื่น
- เปลี่ยนแถบปฏิบัติการย้ายห้องให้ติดด้านล่าง ใช้แทนกล่องฟอร์มกลางจอ

**ตัดสินใจเพราะ** — งานจริงเป็น batch ไม่ใช่รายคน และบนมือถือแถบติดล่างอยู่ใกล้นิ้วมากกว่า
กล่องกลางจอที่ต้องเลื่อนหา

> อนุมานจาก diff: ชื่อ commit และโครงหน้าจอที่เปลี่ยนจากการเลือกทีละคนเป็นแถบปฏิบัติการ

**พังแล้วแก้อย่างไร** — การย้ายกลับห้องเดิมทำให้เหลือศูนย์แถว active
แก้ใน v2.1.1 (#92) หลังพบตอนทดสอบบน staging

**บทเรียน** — ฟีเจอร์ batch ต้องคืนผลลัพธ์ต่อแถว ไม่ใช่แค่ HTTP 200
เพราะผู้ใช้ต้องรู้ว่าแถวไหนสำเร็จและแถวไหนถูกข้าม

**Migration:** ไม่มี

---

---

## [2.0.0] — 2026-10-21 — แกนปีการศึกษา: นักเรียนหนึ่งคนไม่ใช่แถวเดียวอีกต่อไป

**บริบท ณ ตอนนั้น** — ระบบเก็บนักเรียนผูกกับห้องและระดับชั้นโดยไม่มีมิติเวลา
เมื่อขึ้นปีใหม่ ทางเดียวคือ import ทับหรือแก้แถวเดิม ซึ่งลบประวัติว่าเคยอยู่ห้องไหน
และทำให้เรื่องที่ค้างอยู่ผูกกับคนที่อาจย้ายไปแล้ว

**สิ่งที่ทำ**

- **P1** — เพิ่มตาราง `academic_years` + หน้าจอจัดการ + migration 027
- **P2** — แก้เส้นทาง "อ่าน" 7 จุดที่พังเงียบหลังขึ้นปีใหม่ และล็อกด้วยเทสต์
- **P3** — Excel นำเข้ามีคอลัมน์ "ปีการศึกษา" และสลับ unique index ของนักเรียนให้มีมิติปี
- **P4** — เอนจินเลื่อนชั้นทั้งโรงเรียน + หน้า "เลื่อนชั้นนักเรียน"
- **P5** — ย้ายห้อง + ประวัติการย้าย + มอบหมายเรื่องค้างอัตโนมัติ
- **P6** — ผูกภาคเรียนกับปีการศึกษา + รายงานกระทบยอด + ค้นข้ามปี
- แยกคิว ARQ ของ import กับ push ออกจากกัน
- เอกสาร health-check ของ worker หลัง deploy — อธิบายว่าเป็น race ไม่ใช่ worker พัง

**ตัดสินใจเพราะ** — "นักเรียน" ในระบบโรงเรียนมีความหมายสองชั้น: ตัวบุคคล (รหัสนักเรียน)
และสถานะในปีนั้น (ห้อง/ระดับชั้น) ถ้าเก็บชั้นเดียว ประวัติจะหายทุกครั้งที่ขึ้นปี
จึงต้องเพิ่มแกนเวลาให้ข้อมูล และให้ unique index เป็น `(student_code, academic_year_id)`
ไม่ใช่ `student_code` เดี่ยว

> ที่มา: PR #83–#90 และ migration 027–029
> การเปลี่ยนนี้ทำให้ของเดิมตีความด้วยกติกาใหม่ไม่ได้ทั้งหมด จึงเป็น MAJOR

**พังแล้วแก้อย่างไร**

- เส้นทางอ่าน 7 จุดยัง query ด้วยรหัสนักเรียนเดี่ยวหลังมีหลายปี → คืนข้อมูลของปีผิดหรือว่างเปล่า
  โดยไม่มี error แก้ใน P2 พร้อมเทสต์ล็อกทุกจุด (#84)
- คิว ARQ คิวเดียวทำให้ import กับ push แย่งกัน งานหายครึ่งโดย API ยังตอบ 200
  แก้โดยแยก `arq:queue:import` กับ `arq:queue:push` (#86)
- health-check ของ worker หายหลัง deploy เพราะ race ในการเริ่ม container ไม่ใช่ worker ตาย (#87)

**บทเรียน**

- การเพิ่มมิติเวลาให้ข้อมูลคือ MAJOR เสมอ เพราะทุก query ที่เคยถูกต้องจะเงียบ ๆ ผิด
- ต้อง grep ทุกเส้นทางอ่าน ไม่ใช่แค่เส้นทางที่คิดว่าเกี่ยว
- worker ใหม่ต้องตั้ง `queue_name` เสมอ ไม่งั้นจะแชร์คิวกับตัวอื่น
- log ที่เห็นตอน deploy อาจเป็นของรอบก่อน — ต้องดู timestamp ก่อนสรุป

**Migration:** 027–029

---

# ยุคที่ 5 — UX overhaul R0–R6 (ต.ค. 2026)

> งานทั้งยุคคือทำความสะอาดหน้าจอที่โตแบบไม่ได้วางระบบ: ตั้ง token, ทำ shell ใหม่,
> จัด IA, แล้วเก็บรายละเอียด 44dp และคำศัพท์ให้เป็นชุดเดียว

---

---

## [1.39.0] — 2026-10-20 — feat(นักเรียน): P5 — ย้ายห้อง + ประวัติการย้าย + มอบหมายเรื่องค้าง

**สิ่งที่ทำ** — feat(นักเรียน): P5 — ย้ายห้อง + ประวัติการย้าย + มอบหมายเรื่องค้าง (PR #89 · commit `9d63f02`)

**Migration:** `029_student_moves`

---

## [1.38.0] — 2026-10-20 — feat(ปีการศึกษา): เอนจินเลื่อนชั้นทั้งโรงเรียน + หน้า «เลื่อนชั้นนักเรียน» (P4)

**สิ่งที่ทำ** — feat(ปีการศึกษา): เอนจินเลื่อนชั้นทั้งโรงเรียน + หน้า «เลื่อนชั้นนักเรียน» (P4) (PR #88 · commit `cc85066`)

**Migration:** ไม่มี

---

## [1.37.2] — 2026-10-07 — docs(คิว ARQ): health-check หายหลัง deploy ไม่ได้แปลว่า worker พัง — เป็น race

**สิ่งที่ทำ** — docs(คิว ARQ): health-check หายหลัง deploy ไม่ได้แปลว่า worker พัง — เป็น race (PR #87 · commit `c199922`)

**Migration:** ไม่มี

---

## [1.37.1] — 2026-10-07 — fix(คิว ARQ): แยกคิว import/push — งานเคยหายครึ่งโดย API ยังตอบ 200

**สิ่งที่ทำ** — fix(คิว ARQ): แยกคิว import/push — งานเคยหายครึ่งโดย API ยังตอบ 200 (PR #86 · commit `5a5c3bb`)

**Migration:** ไม่มี

---

## [1.37.0] — 2026-10-07 — feat(ปีการศึกษา): Excel มีคอลัมน์ "ปีการศึกษา" + สลับ unique index ให้มีมิติปี (P3)

**สิ่งที่ทำ** — feat(ปีการศึกษา): Excel มีคอลัมน์ "ปีการศึกษา" + สลับ unique index ให้มีมิติปี (P3) (PR #85 · commit `bfa4d16`)

**Migration:** `028_students_room_year_index`

---

## [1.36.0] — 2026-10-07 — fix(ปีการศึกษา): เส้นทาง "อ่าน" 7 จุดที่พังเงียบหลังขึ้นปีใหม่ + เทสต์ล็อกไว้ (P2)

**สิ่งที่ทำ** — fix(ปีการศึกษา): เส้นทาง "อ่าน" 7 จุดที่พังเงียบหลังขึ้นปีใหม่ + เทสต์ล็อกไว้ (P2) (PR #84 · commit `088dfd4`)

**Migration:** ไม่มี

---

## [1.35.0] — 2026-10-07 — feat(ปีการศึกษา): เพิ่มแกน "ปีการศึกษา" + หน้าจัดการ + migration 027 (P1)

**สิ่งที่ทำ** — feat(ปีการศึกษา): เพิ่มแกน "ปีการศึกษา" + หน้าจัดการ + migration 027 (P1) (PR #83 · commit `8d3b5d2`)

**Migration:** `027_academic_years`

---

## [1.34.1] — 2026-10-03 — หน้าแรกบอกทางต่อ และเลิกปล่อยที่ว่าง

**บริบท ณ ตอนนั้น** — UX overhaul R0–R5 จบแล้ว หน้าแรกเหลือสองปัญหา:
ไม่มีทางไประบบอื่นของโรงเรียน และบล็อกที่ไม่มีข้อมูลยังกินพื้นที่เต็มจอ
(วัดได้ 1,125dp บนจอจริง)

**สิ่งที่ทำ**

- เพิ่มเมนูลัดไประบบอื่นของโรงเรียน 2 ปลายทางบนหน้าแรก พร้อมเทสต์ล็อกลำดับ URL และการเปิดแท็บเดิม
- ยุบบล็อกที่ว่างเหลือแถวเดียว จาก 1,125dp เหลือ 260dp
- บันทึกหลักฐานจาก staging จริงครบ 3 สภาพข้อมูล (ว่าง / พัง / กำลังโหลด)

**ตัดสินใจเพราะ** — "ว่าง" กับ "พัง" กับ "โหลดไม่เสร็จ" ต้องหน้าตาต่างกัน
ถ้าใช้ empty state เดียวทั้งสามกรณี ผู้ใช้จะไม่รู้ว่าควรกดอะไร

> ที่มา: commit `20f5421` และ `1951680`

**บทเรียน** — empty state เป็นส่วนของ UX ไม่ใช่ที่พักของ spinner
และขนาดที่วัดบนมือถือจริงคือหลักฐานเดียวที่เชื่อได้

**Migration:** ไม่มี

---

---

## [1.34.0] — 2026-10-03 — feat(หน้าแรก): ยุบบล็อกที่ว่างเหลือแถวเดียว — 1,125dp → 260dp

**สิ่งที่ทำ** — feat(หน้าแรก): ยุบบล็อกที่ว่างเหลือแถวเดียว — 1,125dp → 260dp (PR #81 · commit `8c60b5d`)

**Migration:** ไม่มี

---

## [1.33.0] — 2026-10-02 — feat(หน้าแรก): เมนูลัดไประบบอื่นของโรงเรียน 2 ปลายทาง

**สิ่งที่ทำ** — feat(หน้าแรก): เมนูลัดไประบบอื่นของโรงเรียน 2 ปลายทาง (PR #80 · commit `0e0ff61`)

**Migration:** ไม่มี

---

## [1.32.25] — 2026-10-01 — UX R4–R6: เก็บกวาดทั้งแอปให้เป็นภาษาเดียว

**บริบท ณ ตอนนั้น** — หลัง R0–R3 หน้าจอใหม่เริ่มเข้าที่ แต่หน้ารุ่นเก่ายังมีหัวซ้ำ
ปุ่มย้อนซ้ำ คำศัพท์หลายชุด และสีที่ไม่ได้มาจาก token ปุ่มหลายจุดเล็กกว่า 44dp

**สิ่งที่ทำ**

- จัดหน้า PIRI Boards ใหม่ — ตัดหัวซ้ำ + ชิปกรอง + การ์ดบรรทัดเดียว
- รวมหน้า "ทั้งหมด/จัดการ" ของกิจกรรมเป็นหน้าเดียว + แถวละ 1 ปุ่ม + เมนู ⋯
- หน้ารายชื่อผู้สมัครกิจกรรม — สรุปตัวเลขรวมกับชิปกรอง + ปุ่มย้อนถูกปลายทาง
- ฟอร์มเสนอไอเดียเป็นหน้าเต็ม + FAB หลอดไฟ
- หน้าสแกนเช็คอินกิจกรรมเป็นกล้องเต็มจอ + แถบผลลัพธ์ที่จองที่ไว้
- การ์ดสถิติแดชบอร์ดแตะเพื่อกรองได้ + สีกราฟจาก token
- คำศัพท์ชุดเดียวทั้งแอป + รวมแผนที่ตำแหน่ง 4 ชุดเป็น 1
- ตัดหัวซ้ำ/ปุ่มย้อนซ้ำ 17 ไฟล์ + eyebrow อังกฤษตัวสุดท้าย
- รวมวันที่/เวลา 11 ก็อปใน 9 ไฟล์เข้าที่เดียว
- ย้ายสี "สำเร็จ" จาก emerald 7 เฉด → สเกล `ok-*` + ด่านกันกลับมา
- ถอดเส้นประออกจาก empty/error state 15 ไฟล์ → `AppEmptyState`
- ถอด daisyUI ออก + เพิ่มด่านกันสีแบรนด์ฮาร์ดโค้ด
- โฟกัสริงกลาง + `ink-3` ผ่าน AA + พื้นที่กด 44dp ทั้งแอป
- รัน e2e ครั้งแรกของการ refactor + แก้ selector ที่เน่าไป 2 จุด

**ตัดสินใจเพราะ** — ปัญหาหน้าจอไม่สม่ำเสมอแก้ทีละหน้าไม่จบ ต้องแก้สามชั้นพร้อมกัน:
token (สี/ระยะ) → component (`AppEmptyState`, ปุ่ม) → หน้า (ลำดับข้อมูล)
และต้องมีด่าน lint เพื่อกันสีแบรนด์ที่ฮาร์ดโค้ดกลับมา

> ที่มา: commit `6aa2c5b`, `09e0cdc`, `da364c6` และ PR #64

**พังแล้วแก้อย่างไร**

- อักษรจีนหลุดในคอมเมนต์ของ `NewIssue.vue` → ลบทิ้ง
- แถบผล "เช็คอินสำเร็จ" ไม่ล้างตัวเอง → ตั้ง timer 8 วินาที
- ปุ่ม action ในการ์ดคอมเมนต์และปุ่มล้าง datepicker เล็กกว่า 44dp → ขยาย
- ของล้นจอนอก 2 จุดที่ความกว้าง 360dp → แก้ layout
- selector ที่เน่าไป 2 จุดจากการรัน e2e ครั้งแรก → ใช้ role/ชื่อที่เสถียร

**บทเรียน** — 44dp ไม่ใช่ guideline แต่เป็นเงื่อนไขที่ทดสอบได้ และ e2e รอบแรก
จะเปิดโชว์ selector ที่พึ่งพาโครง DOM มากเกินไป

**Migration:** ไม่มี

---

---

## [1.32.24] — 2026-10-01 — docs(รอบ 5): แก้เอกสารที่ตรงข้ามกับความจริง + 2 คำที่หลุดจาก glossary (รอบ 5 · คอมมิต 5d)

**สิ่งที่ทำ** — docs(รอบ 5): แก้เอกสารที่ตรงข้ามกับความจริง + 2 คำที่หลุดจาก glossary (รอบ 5 · คอมมิต 5d) (main · commit `81ae7a0`)

**Migration:** ไม่มี

---

## [1.32.23] — 2026-10-01 — refactor(สถานะว่าง): ถอดเส้นประออกจาก empty/error state 15 ไฟล์ → AppEmptyState (รอบ 5 · คอมมิต 5c)

**สิ่งที่ทำ** — refactor(สถานะว่าง): ถอดเส้นประออกจาก empty/error state 15 ไฟล์ → AppEmptyState (รอบ 5 · คอมมิต 5c) (main · commit `da364c6`)

**Migration:** ไม่มี

---

## [1.32.22] — 2026-10-01 — refactor(สี): ย้าย "สำเร็จ" จาก emerald 7 เฉด → สเกล ok-* + ด่านกันกลับมา (รอบ 5 · คอมมิต 5b)

**สิ่งที่ทำ** — refactor(สี): ย้าย "สำเร็จ" จาก emerald 7 เฉด → สเกล ok-* + ด่านกันกลับมา (รอบ 5 · คอมมิต 5b) (main · commit `09e0cdc`)

**Migration:** ไม่มี

---

## [1.32.21] — 2026-10-01 — refactor(เวลา): รวมวันที่/เวลา 11 ก็อปใน 9 ไฟล์เข้าที่เดียว (รอบ 5 · คอมมิต 5a)

**สิ่งที่ทำ** — refactor(เวลา): รวมวันที่/เวลา 11 ก็อปใน 9 ไฟล์เข้าที่เดียว (รอบ 5 · คอมมิต 5a) (main · commit `9e2028d`)

**Migration:** ไม่มี

---

## [1.32.20] — 2026-10-01 — build: ถอด daisyUI ออก + เพิ่มด่านกันสีแบรนด์ฮาร์ดโค้ดกลับมา (รอบ 5 · คอมมิต 4)

**สิ่งที่ทำ** — build: ถอด daisyUI ออก + เพิ่มด่านกันสีแบรนด์ฮาร์ดโค้ดกลับมา (รอบ 5 · คอมมิต 4) (main · commit `6aa2c5b`)

**Migration:** ไม่มี

---

## [1.32.19] — 2026-10-01 — a11y(คีย์บอร์ด): สวิตช์ไม่ทำโฟกัสหลุด + ชื่อaccessibleไม่ผูกสถานะ (รอบ 5 · คอมมิต 3f)

**สิ่งที่ทำ** — a11y(คีย์บอร์ด): สวิตช์ไม่ทำโฟกัสหลุด + ชื่อaccessibleไม่ผูกสถานะ (รอบ 5 · คอมมิต 3f) (main · commit `b012ac1`)

**Migration:** ไม่มี

---

## [1.32.18] — 2026-10-01 — a11y(44dp): ปุ่มคอมเมนต์ให้กว้าง 44 ด้วย + ปุ่มล้างของ datepicker (รอบ 5 · คอมมิต 3e)

**สิ่งที่ทำ** — a11y(44dp): ปุ่มคอมเมนต์ให้กว้าง 44 ด้วย + ปุ่มล้างของ datepicker (รอบ 5 · คอมมิต 3e) (main · commit `241a414`)

**Migration:** ไม่มี

---

## [1.32.17] — 2026-10-01 — a11y(44dp): ปุ่ม action ในการ์ดคอมเมนต์ 16dp → 44dp (รอบ 5 · คอมมิต 3d)

**สิ่งที่ทำ** — a11y(44dp): ปุ่ม action ในการ์ดคอมเมนต์ 16dp → 44dp (รอบ 5 · คอมมิต 3d) (main · commit `7f2f3bb`)

**Migration:** ไม่มี

---

## [1.32.16] — 2026-10-01 — fix(layout): ซ่อมของล้นจอนอก 2 จุดที่เจอตอนตรวจตา 360dp (รอบ 5 · คอมมิต 3c)

**สิ่งที่ทำ** — fix(layout): ซ่อมของล้นจอนอก 2 จุดที่เจอตอนตรวจตา 360dp (รอบ 5 · คอมมิต 3c) (main · commit `a157948`)

**Migration:** ไม่มี

---

## [1.32.15] — 2026-10-01 — a11y(44dp): ปิดจุดกดที่ยังเล็กกว่า 44dp ชุดสุดท้าย (รอบ 5 · คอมมิต 3b)

**สิ่งที่ทำ** — a11y(44dp): ปิดจุดกดที่ยังเล็กกว่า 44dp ชุดสุดท้าย (รอบ 5 · คอมมิต 3b) (main · commit `2284735`)

**Migration:** ไม่มี

---

## [1.32.14] — 2026-10-01 — refactor(a11y): โฟกัสริงกลาง + ink-3 ผ่าน AA + พื้นที่กด 44dp ทั้งแอป (รอบ 5 · คอมมิต 3)

**สิ่งที่ทำ** — refactor(a11y): โฟกัสริงกลาง + ink-3 ผ่าน AA + พื้นที่กด 44dp ทั้งแอป (รอบ 5 · คอมมิต 3) (main · commit `0fea15f`)

**Migration:** ไม่มี

---

## [1.32.13] — 2026-10-01 — refactor(ui): ตัดหัวซ้ำ/ปุ่มย้อนซ้ำ 17 ไฟล์ + eyebrow อังกฤษตัวสุดท้าย (รอบ 5 · คอมมิต 2)

**สิ่งที่ทำ** — refactor(ui): ตัดหัวซ้ำ/ปุ่มย้อนซ้ำ 17 ไฟล์ + eyebrow อังกฤษตัวสุดท้าย (รอบ 5 · คอมมิต 2) (main · commit `d55fbde`)

**Migration:** ไม่มี

---

## [1.32.12] — 2026-10-01 — refactor(copy): คำศัพท์ชุดเดียวทั้งแอป + รวมแผนที่ตำแหน่ง 4 ชุดเป็น 1 (รอบ 5 · คอมมิต 1)

**สิ่งที่ทำ** — refactor(copy): คำศัพท์ชุดเดียวทั้งแอป + รวมแผนที่ตำแหน่ง 4 ชุดเป็น 1 (รอบ 5 · คอมมิต 1) (main · commit `e7be2ff`)

**Migration:** ไม่มี

---

## [1.32.11] — 2026-10-01 — docs(skills): 3 บทเรียนจาก R4.5 (สัญญาตัวเลข · สาขาที่เข้าไม่ถึง · แผนคลาดความจริง)

**สิ่งที่ทำ** — docs(skills): 3 บทเรียนจาก R4.5 (สัญญาตัวเลข · สาขาที่เข้าไม่ถึง · แผนคลาดความจริง) (main · commit `8b7642e`)

**Migration:** ไม่มี

---

## [1.32.10] — 2026-10-01 — refactor(dashboard): การ์ดสถิติแตะกรองได้ + สีกราฟจาก token + ตัดหัวซ้ำ (รอบ 4 · คอมมิต 7)

**สิ่งที่ทำ** — refactor(dashboard): การ์ดสถิติแตะกรองได้ + สีกราฟจาก token + ตัดหัวซ้ำ (รอบ 4 · คอมมิต 7) (main · commit `c893333`)

**Migration:** ไม่มี

---

## [1.32.9] — 2026-10-01 — docs(skills): 2 บทเรียนจาก R4.4 (ref() กับ Proxy · API คนละโดเมน)

**สิ่งที่ทำ** — docs(skills): 2 บทเรียนจาก R4.4 (ref() กับ Proxy · API คนละโดเมน) (main · commit `f265fa6`)

**Migration:** ไม่มี

---

## [1.32.8] — 2026-10-01 — fix(events): แถบผล "เช็คอินสำเร็จ" ล้างตัวเองจริงใน 8 วินาที (รอบ 4 · คอมมิต 6)

**สิ่งที่ทำ** — fix(events): แถบผล "เช็คอินสำเร็จ" ล้างตัวเองจริงใน 8 วินาที (รอบ 4 · คอมมิต 6) (main · commit `5a84507`)

**Migration:** ไม่มี

---

## [1.32.7] — 2026-10-01 — refactor(events): หน้าสแกนเช็คอินเป็นกล้องเต็มจอ + แถบผลลัพธ์ที่จองที่ไว้ (รอบ 4 · คอมมิต 6/6)

**สิ่งที่ทำ** — refactor(events): หน้าสแกนเช็คอินเป็นกล้องเต็มจอ + แถบผลลัพธ์ที่จองที่ไว้ (รอบ 4 · คอมมิต 6/6) (main · commit `37b7f1e`)

**Migration:** ไม่มี

---

## [1.32.6] — 2026-10-01 — refactor(events): ตัดเลข id ที่นำหน้าแถวรายชื่อออก (รอบ 4 · คอมมิต 3b/5)

**สิ่งที่ทำ** — refactor(events): ตัดเลข id ที่นำหน้าแถวรายชื่อออก (รอบ 4 · คอมมิต 3b/5) (main · commit `31a2b68`)

**Migration:** ไม่มี

---

## [1.32.5] — 2026-10-01 — refactor(events): หน้ารายชื่อผู้สมัคร — สรุปตัวเลขรวมกับ chip กรอง + ปุ่มย้อนถูกปลายทาง (รอบ 4 · คอมมิต 3/5)

**สิ่งที่ทำ** — refactor(events): หน้ารายชื่อผู้สมัคร — สรุปตัวเลขรวมกับ chip กรอง + ปุ่มย้อนถูกปลายทาง (รอบ 4 · คอมมิต 3/5) (main · commit `b1e0f00`)

**Migration:** ไม่มี

---

## [1.32.4] — 2026-10-01 — docs(skills): 4 บทเรียนรอบ 4.2 (รอบ 4 · คอมมิต 2/2)

**สิ่งที่ทำ** — docs(skills): 4 บทเรียนรอบ 4.2 (รอบ 4 · คอมมิต 2/2) (main · commit `d984703`)

**Migration:** ไม่มี

---

## [1.32.3] — 2026-10-01 — fix(comments): อักษรจีนหลุดในคอมเมนต์ NewIssue.vue

**สิ่งที่ทำ** — fix(comments): อักษรจีนหลุดในคอมเมนต์ NewIssue.vue (main · commit `aae2a06`)

**Migration:** ไม่มี

---

## [1.32.2] — 2026-10-01 — refactor(events): รวม "ทั้งหมด/จัดการ" เป็นหน้าเดียว + แถวละ 1 ปุ่ม + ⋯ (รอบ 4 · คอมมิต 1/2)

**สิ่งที่ทำ** — refactor(events): รวม "ทั้งหมด/จัดการ" เป็นหน้าเดียว + แถวละ 1 ปุ่ม + ⋯ (รอบ 4 · คอมมิต 1/2) (main · commit `3778a5f`)

**Migration:** ไม่มี

---

## [1.32.1] — 2026-10-01 — docs(skills): 2 บทเรียนรอบ 4.1 — selector ที่ match ของที่ซ่อน + แดงโฟกัสชนแดง error

**สิ่งที่ทำ** — docs(skills): 2 บทเรียนรอบ 4.1 — selector ที่ match ของที่ซ่อน + แดงโฟกัสชนแดง error (main · commit `b634810`)

**Migration:** ไม่มี

---

## [1.32.0] — 2026-10-01 — feat(boards): ฟอร์มเสนอไอเดียเป็นหน้าเต็ม + FAB หลอดไฟ (รอบ 4 · คอมมิต 2/2)

**สิ่งที่ทำ** — feat(boards): ฟอร์มเสนอไอเดียเป็นหน้าเต็ม + FAB หลอดไฟ (รอบ 4 · คอมมิต 2/2) (main · commit `d2be3a9`)

**Migration:** ไม่มี

---

## [1.31.17] — 2026-10-01 — refactor(boards): จัดหน้า PIRI Boards ใหม่ — ตัดหัวซ้ำ + ชิปกรอง + การ์ดบรรทัดเดียว (รอบ 4 · คอมมิต 1/2)

**สิ่งที่ทำ** — refactor(boards): จัดหน้า PIRI Boards ใหม่ — ตัดหัวซ้ำ + ชิปกรอง + การ์ดบรรทัดเดียว (รอบ 4 · คอมมิต 1/2) (main · commit `ad54287`)

**Migration:** ไม่มี

---

## [1.31.16] — 2026-10-01 — UX R2–R3: หน้าแรกคือ "งานของวันนี้"

**บริบท ณ ตอนนั้น** — หน้าแรกยังเป็นหน้าต้อนรับที่บอกว่าคุณเป็นใคร
ฟอร์มแจ้งเรื่องยาวเป็นหน้าเดียว และหน้าแจ้งเตือนมีชิปกรอง 7 ตัวจนอ่านไม่ไหว

**สิ่งที่ทำ**

- R2 — หน้าแรก · หน้ารวมเรื่อง · รายละเอียดเรื่อง เปลี่ยนจากหน้าต้อนรับเป็น "งานของวันนี้"
- R3 — ฟอร์มแจ้งเรื่องเป็นตัวช่วยกรอก 3 ขั้น
- หน้าแจ้งเตือน 7 ชิป → 2 ชิป + จัดกลุ่มตามวัน
- แยกโปรไฟล์ออกจากหน้าตั้งค่า
- แก้ 2 ข้อที่เจอจากการตรวจตาและวัดจริงบน staging
- แก้ชื่อขั้นใน stepper ที่ถูกตัดเป็น "รายละ..." บนจอ 360dp
- แถวไม่ย้ำวันที่ที่หัวกลุ่มบอกไปแล้ว และเลิกย้ำคำเดียวกับหัวกลุ่ม
- ชื่อในหน้าโปรไฟล์ว่างเปล่าเมื่อไม่มี `first_name`/`last_name`

**ตัดสินใจเพราะ** — คนเปิดแอปมาทำงาน ไม่ได้มาเยี่ยมตัวเอง
หน้าแรกจึงควรตอบว่า "มีอะไรรอฉัน" ก่อนข้อมูลระบุตัวตน
ส่วนฟอร์มยาวแบ่งเป็นขั้นเพื่อลดภาระการตัดสินใจบนมือถือ

> อนุมานจาก diff และชื่อ PR #70–#78

**พังแล้วแก้อย่างไร**

- stepper ถูกตัดเพราะ flex ไม่ยอมให้ข้อความตัดบรรทัด → ปรับ `min-width` และการตัดคำ
- แถวซ้ำวันที่เพราะหัวกลุ่มกับแถวต่างคนต่าง format → รวมที่ `datetime.ts`

**บทเรียน** — การวัดที่โกหกมีสองแบบที่เจอบ่อย: ปุ่มผีของ SweetAlert2
และ hover ที่ปลอมเป็นคลาสพื้นฐาน — ต้องวัดจาก DOM จริง ไม่ใช่จากสไตล์ที่เขียน

**Migration:** ไม่มี

---

---

## [1.31.15] — 2026-10-01 — fix(profile): ชื่อในหน้าโปรไฟล์ว่างเปล่าเมื่อไม่มี first_name/last_name

**สิ่งที่ทำ** — fix(profile): ชื่อในหน้าโปรไฟล์ว่างเปล่าเมื่อไม่มี first_name/last_name (PR #78 · commit `0a2d35c`)

**Migration:** ไม่มี

---

## [1.31.14] — 2026-10-01 — refactor(profile): แยกโปรไฟล์ออกจากตั้งค่า (รอบ 3 · คอมมิต 3/3)

**สิ่งที่ทำ** — refactor(profile): แยกโปรไฟล์ออกจากตั้งค่า (รอบ 3 · คอมมิต 3/3) (PR #77 · commit `06a4f95`)

**Migration:** ไม่มี

---

## [1.31.13] — 2026-10-01 — fix(notifications): แถวในกลุ่ม "เมื่อวาน" เลิกย้ำคำเดียวกับหัวกลุ่ม

**สิ่งที่ทำ** — fix(notifications): แถวในกลุ่ม "เมื่อวาน" เลิกย้ำคำเดียวกับหัวกลุ่ม (PR #76 · commit `7b5defc`)

**Migration:** ไม่มี

---

## [1.31.12] — 2026-10-01 — fix(notifications): แถวไม่ย้ำวันที่ที่หัวกลุ่มบอกไปแล้ว (R3.2b)

**สิ่งที่ทำ** — fix(notifications): แถวไม่ย้ำวันที่ที่หัวกลุ่มบอกไปแล้ว (R3.2b) (PR #75 · commit `2e25976`)

**Migration:** ไม่มี

---

## [1.31.11] — 2026-10-01 — refactor(notifications): หน้าแจ้งเตือน 7 ชิป → 2 ชิป + จัดกลุ่มตามวัน (R3.2)

**สิ่งที่ทำ** — refactor(notifications): หน้าแจ้งเตือน 7 ชิป → 2 ชิป + จัดกลุ่มตามวัน (R3.2) (PR #74 · commit `63b1aa1`)

**Migration:** ไม่มี

---

## [1.31.10] — 2026-10-01 — fix(issues): ชื่อขั้นใน stepper ถูกตัดเป็น "รายละ..." บนจอ 360dp

**สิ่งที่ทำ** — fix(issues): ชื่อขั้นใน stepper ถูกตัดเป็น "รายละ..." บนจอ 360dp (PR #73 · commit `fb75bf5`)

**Migration:** ไม่มี

---

## [1.31.9] — 2026-10-01 — refactor(issues): ฟอร์มแจ้งเรื่องเป็นตัวช่วยกรอก 3 ขั้น (R3.1)

**สิ่งที่ทำ** — refactor(issues): ฟอร์มแจ้งเรื่องเป็นตัวช่วยกรอก 3 ขั้น (R3.1) (PR #72 · commit `9450976`)

**Migration:** ไม่มี

---

## [1.31.8] — 2026-10-01 — docs(skills): 2 บทเรียนรอบ 2 — CSS ซ่อนไม่เอาโหนดออกจาก DOM · วัด sticky ผิดตำแหน่ง

**สิ่งที่ทำ** — docs(skills): 2 บทเรียนรอบ 2 — CSS ซ่อนไม่เอาโหนดออกจาก DOM · วัด sticky ผิดตำแหน่ง (main · commit `cc025ac`)

**Migration:** ไม่มี

---

## [1.31.7] — 2026-10-01 — fix(issues): 2 ข้อที่เจอจากการตรวจตา + วัดจริงบน staging (รอบ 2 · คอมมิต 4/4)

**สิ่งที่ทำ** — fix(issues): 2 ข้อที่เจอจากการตรวจตา + วัดจริงบน staging (รอบ 2 · คอมมิต 4/4) (PR #71 · commit `db06db4`)

**Migration:** ไม่มี

---

## [1.31.6] — 2026-10-01 — refactor(r2): หน้าแรก · หน้ารวมเรื่อง · รายละเอียดเรื่อง — "งานของวันนี้" ไม่ใช่หน้าต้อนรับ

**สิ่งที่ทำ** — refactor(r2): หน้าแรก · หน้ารวมเรื่อง · รายละเอียดเรื่อง — "งานของวันนี้" ไม่ใช่หน้าต้อนรับ (PR #70 · commit `2f0e9b0`)

**Migration:** ไม่มี

---

## [1.31.5] — 2026-10-01 — UX R0–R1: token, shell และเมนู

**บริบท ณ ตอนนั้น** — สี ระยะ และตัวอักษรกระจายอยู่ทุกไฟล์
เมนูมีทางเข้า "สมาชิก" ซ้ำ 3 ทาง และ avatar ถูกวางไว้ในหัวแถบจนกดยาก

**สิ่งที่ทำ**

- R0 — design token สีแบรนด์ + codemod 610 จุด
- ถอด `uppercase`/`tracking-*` จากข้อความไทย
- design system + app shell ใหม่
- R1 — ปรับ IA และเมนู รวมทางเข้าซ้ำ 3 → 1 + เทสต์กัน deep link ตก catch-all
- แก้หัวกลุ่ม sticky ตาย + avatar เล็กกว่า 44dp ที่เจอตอนตรวจ staging
- บันทึกว่าทำไมคู่ segment ใช้ชื่อหัวแถบคนละชื่อ (แก้ความเข้าใจผิดจากคอมมิตก่อน)

**ตัดสินใจเพราะ** — ต้องมีชั้นกลาง (token + shell + nav registry) ก่อนแก้ทีละหน้า
ไม่งั้นทุกหน้า sẽ tự định nghĩaสีและเมนูของตัวเองอีก
และ `uppercase`/`tracking` ที่ออกแบบสำหรับอังกฤษทำให้ไทยอ่านยาก

> ที่มา: commit `c756949` (codemod 610 จุด) และ `c97f82e` (nav registry)

**พังแล้วแก้อย่างไร** — หัวกลุ่ม sticky ตายเพราะ ancestor มี `overflow-hidden`
และ avatar เล็กกว่า 44dp เพราะไม่ได้นับขนาดรวม padding

**บทเรียน** — `position: sticky` พังเงียบเมื่อ ancestor มี overflow
และ design token ต้องเปลี่ยนด้วย codemod ไม่ใช่แก้มือ เพราะ 610 จุดไม่มีใครไล่ครบ

**Migration:** ไม่มี

---

# ยุคที่ 4 — กิจกรรมและช่องทางแจ้งเตือน (ก.ย. 2026)

> กันยายนคือเดือนที่ระบบเริ่ม "ส่งสาร" เอง: ประกาศ, PWA, push, SSE และระบบกิจกรรม
> ทำให้ผู้ใช้ไม่ต้องเปิดแอปมาดูเองตลอดเวลา

---

---

## [1.31.4] — 2026-10-01 — docs(ux): แก้ความเข้าใจผิดเรื่องชื่อหัวแถบของคู่ segment (ต่อจาก #67)

**สิ่งที่ทำ** — docs(ux): แก้ความเข้าใจผิดเรื่องชื่อหัวแถบของคู่ segment (ต่อจาก #67) (PR #68 · commit `92fae33`)

**Migration:** ไม่มี

---

## [1.31.3] — 2026-10-01 — refactor(ux): รอบ 1 — IA + เมนู (รวมทางเข้าซ้ำ 3→1 + เทสต์กัน deep link ตก catch-all)

**สิ่งที่ทำ** — refactor(ux): รอบ 1 — IA + เมนู (รวมทางเข้าซ้ำ 3→1 + เทสต์กัน deep link ตก catch-all) (PR #67 · commit `7456d62`)

**Migration:** ไม่มี

---

## [1.31.2] — 2026-09-30 — fix(ux): R0 — หัวกลุ่ม sticky ตาย + avatar เล็กกว่า 44dp (จากตรวจ staging)

**สิ่งที่ทำ** — fix(ux): R0 — หัวกลุ่ม sticky ตาย + avatar เล็กกว่า 44dp (จากตรวจ staging) (PR #66 · commit `dca9d9e`)

**Migration:** ไม่มี

---

## [1.31.1] — 2026-09-30 — refactor(ux): R0 — design system + app shell ใหม่

**สิ่งที่ทำ** — refactor(ux): R0 — design system + app shell ใหม่ (PR #65 · commit `83d68ac`)

**Migration:** ไม่มี

---

## [1.31.0] — 2026-09-30 — ระบบกิจกรรม และเลิกใช้ popup เป็นหน้า

**บริบท ณ ตอนนั้น** — ระบบมีเรื่อง บอร์ด และแจ้งเตือน แต่ยังไม่มีที่สำหรับกิจกรรม
ของสภา (รับสมัคร/เช็คอิน/คิวสำรอง) และหน้าจัดการกิจกรรมใช้ popup สองใบซึ่งเก็บ state ยาก

**สิ่งที่ทำ**

- ระบบกิจกรรม D1 — สร้าง/เผยแพร่ · รับสมัคร + คิวสำรอง · แจ้งเตือนกลุ่ม event
- D2 — บัตรเช็คอิน QR + หน้าสแกนของสภา
- D3/D4/4.4/4.5/A7 — หมวดกิจกรรม · ลิงก์แชร์/QR · "กิจกรรมใกล้ปิดรับ" บนหน้าแรก
- จำปลายทางไว้แล้วพาไปหลังล็อกอิน
- popup ทั้งสองใบของระบบกิจกรรม → หน้าเต็มหน้า + date picker
- เก็บหนี้เอกสาร 3 รายการ — conftest กลืน exception · §8 ไม่ตรงสคีมา · ghost rules

**ตัดสินใจเพราะ** — กิจกรรมเป็นงานหลักของสภาและมีข้อมูลมากกว่าที่ popup จะรับไหว
หน้าเต็มหน้าให้ URL ที่แชร์ได้ กดย้อนกลับได้ และ refresh แล้วไม่หาย
ส่วน A7 (offline cache เต็มรูปแบบ) ถูกปิดเป็น non-goal อย่างรู้ตัว เพราะขอบเขตใหญ่เกินรอบ

> ที่มา: commit `0120d7e` (ปิด A7 เป็น non-goal) และ PR #59–#64

**พังแล้วแก้อย่างไร**

- conftest กลืน exception ทำให้เทสต์เขียวทั้งที่ setup ล้ม → ให้ fixture raise
- เอกสาร §8 ไม่ตรงสคีมา → แก้ตามโค้ดจริง
- ghost rules ในเอกสาร → ลบ

**บทเรียน** — fixture ที่กลืน exception คือเทสต์ที่โกหกที่แย่ที่สุด
และ popup ที่ไม่มี URL ทำให้ทั้งแชร์และย้อนกลับทำไม่ได้

**Migration:** 025–026

---

---

## [1.30.2] — 2026-09-30 — fix(tests,docs): เก็บหนี้เอกสาร 3 รายการ — conftest กลืน exception · §8 ไม่ตรงสคีมา · ghost rules

**สิ่งที่ทำ** — fix(tests,docs): เก็บหนี้เอกสาร 3 รายการ — conftest กลืน exception · §8 ไม่ตรงสคีมา · ghost rules (PR #63 · commit `6a2f050`)

**Migration:** ไม่มี

---

## [1.30.1] — 2026-09-30 — docs(skills): 8 บทเรียนปิดรอบ 4 (กลุ่ม D — ระบบกิจกรรม)

**สิ่งที่ทำ** — docs(skills): 8 บทเรียนปิดรอบ 4 (กลุ่ม D — ระบบกิจกรรม) (PR #62 · commit `518fad8`)

**Migration:** ไม่มี

---

## [1.30.0] — 2026-09-30 — feat(events): รอบ 4 กลุ่ม D — ระบบกิจกรรม (D2 · D3 · D4 · 4.4 · 4.5 · A7)

**สิ่งที่ทำ** — feat(events): รอบ 4 กลุ่ม D — ระบบกิจกรรม (D2 · D3 · D4 · 4.4 · 4.5 · A7) (PR #61 · commit `af4797c`)

**Migration:** `026_event_category`

---

## [1.29.1] — 2026-09-30 — feat(auth): จำปลายทางไว้ แล้วพาไปหลังล็อกอิน (§30)

**สิ่งที่ทำ** — feat(auth): จำปลายทางไว้ แล้วพาไปหลังล็อกอิน (§30) (PR #60 · commit `a6ba0ca`)

**Migration:** ไม่มี

---

## [1.29.0] — 2026-09-30 — feat(events): ระบบกิจกรรม (D1) — สร้าง/เผยแพร่ · รับสมัคร + คิวสำรอง · แจ้งเตือนกลุ่ม event

**สิ่งที่ทำ** — feat(events): ระบบกิจกรรม (D1) — สร้าง/เผยแพร่ · รับสมัคร + คิวสำรอง · แจ้งเตือนกลุ่ม event (PR #59 · commit `e6b48c9`)

**Migration:** `025_events`

---

## [1.28.2] — 2026-09-30 — docs(skills): 4 บทเรียนปิดรอบ #57 — churn · routing · migration grep · fake timers

**สิ่งที่ทำ** — docs(skills): 4 บทเรียนปิดรอบ #57 — churn · routing · migration grep · fake timers (PR #58 · commit `1f4dbf2`)

**Migration:** ไม่มี

---

## [1.28.1] — 2026-09-29 — Deep Link, Quiet Hours, Badge API และประกาศฉุกเฉิน

**บริบท ณ ตอนนั้น** — push ทำงานแล้ว แต่กดแจ้งเตือนแล้วไปหน้าแรก
ยังไม่มีทางตั้งเวลาไม่ให้กวน และยังไม่มีประกาศที่ต้องถึงทุกคนทันที

**สิ่งที่ทำ**

- Deep Link (A4) — กดแจ้งเตือนแล้วไปถึงเรื่อง/บอร์ดจริง
- Badge API (A5) · Quiet Hours (A8) · ประกาศฉุกเฉิน (E2)
- ผูก subscription ใหม่หลังผู้ใช้เปลี่ยนเครื่อง
- แก้ "เปิดใหม่บนเครื่องนี้" ที่ล้มด้วย push service error เพราะปลายทางปฏิเสธหลังเพิ่ง unsubscribe

**ตัดสินใจเพราะ** — แจ้งเตือนที่กดแล้วไม่พาไปที่เนื้อหาคือแจ้งเตือนที่ไร้ค่า
ส่วน Quiet Hours ต้องเคารพเวลาของผู้ใช้ ยกเว้นประกาศฉุกเฉินที่ต้องทะลุได้

> ที่มา: PR #55–#57

**พังแล้วแก้อย่างไร** — endpoint ของ push เปลี่ยนได้ตลอด (โดยเฉพาะหลัง unsubscribe)
จึงต้องมีเส้นทางผูก subscription ใหม่ และต้องถือว่า 404/410 จากปลายทางเป็นเรื่องปกติ
ไม่ใช่ error ที่ต้อง retry ตลอด

**บทเรียน** — subscription ผูกกับเครื่องและเบราว์เซอร์ ไม่ใช่บัญชี
ดังนั้นทุกหน้าจอที่เกี่ยวกับ push ต้องมีทาง "ผูกใหม่" ไม่ใช่แค่ "เปิด"

**Migration:** 023–024

---

---

## [1.28.0] — 2026-09-29 — feat(push): A5 Badge API · A8 Quiet Hours · E2 ประกาศฉุกเฉิน · #44 ผูก subscription ใหม่

**สิ่งที่ทำ** — feat(push): A5 Badge API · A8 Quiet Hours · E2 ประกาศฉุกเฉิน · #44 ผูก subscription ใหม่ (PR #56 · commit `29129ac`)

**Migration:** `023_app_settings`, `024_announcement_bypass`

---

## [1.27.0] — 2026-09-29 — feat(notifications): Deep Link (A4) — กดแล้วไปถึงเรื่อง/บอร์ดจริง + ปิดบั๊ก #32

**สิ่งที่ทำ** — feat(notifications): Deep Link (A4) — กดแล้วไปถึงเรื่อง/บอร์ดจริง + ปิดบั๊ก #32 (PR #55 · commit `13e7880`)

**Migration:** ไม่มี

---

## [1.26.0] — 2026-09-29 — กิจกรรมของฉัน, บันทึกไว้ และข้อเสนอแนะ

**บริบท ณ ตอนนั้น** — ผู้ใช้มีเรื่องและบอร์ดให้ติดตาม แต่ไม่มีที่รวมสิ่งที่ตัวเองสนใจ
และไม่มีช่องทางเบา ๆ สำหรับเสนอไอเดียที่ไม่ใช่ปัญหา

**สิ่งที่ทำ**

- กิจกรรมของฉัน (C1) + บันทึกไว้ (C2)
- ข้อเสนอแนะ (E1) — `board_type` `suggestion` + ฟอร์มสั้นจากผู้ใช้ทั่วไป
- แก้บอร์ดที่ถูกซ่อนยังแสดงในรายการ
- เปลี่ยนชื่อ repository เป็น `pirivoice` และเก็บชื่อ PRSC เดิมไว้เป็นประวัติ

**ตัดสินใจเพราะ** — suggestion ไม่ควรผ่านวงจรเรื่อง (รับเรื่อง/นับถอยหลัง/ส่งต่อ)
จึงแยกเป็น board type ใหม่ที่เบากว่า แต่ยังใช้กลไกบอร์ดเดิม
ส่วนชื่อ repo เปลี่ยนตามผลิตภัณฑ์ แต่ identifier และประวัติเดิมไม่ต้องเปลี่ยนตาม

> ที่มา: PR #52–#54 และบทเรียนใน `docs/skills.md` เรื่องแยกชื่อที่โชว์กับ identifier

**พังแล้วแก้อย่างไร** — บอร์ดที่ถูกซ่อนยังหลุดในรายการ เพราะ query ไม่ได้กรอง `hidden_at`
ทุกเส้นทาง แก้ที่ service เดียวที่ใช้ร่วมกัน

**บทเรียน** — ของที่ถูกซ่อนต้องถูกกรองที่แหล่งข้อมูล ไม่ใช่ที่หน้าจอ
และชื่อที่ผู้ใช้เห็นกับชื่อที่ผูกกับข้อมูลเป็นคนละเรื่อง

**Migration:** 021–022

---

---

## [1.25.0] — 2026-09-29 — feat(me): กิจกรรมของฉัน (C1) + บันทึกไว้ (C2) + แก้บั๊กบอร์ดที่ถูกซ่อน

**สิ่งที่ทำ** — feat(me): กิจกรรมของฉัน (C1) + บันทึกไว้ (C2) + แก้บั๊กบอร์ดที่ถูกซ่อน (PR #53 · commit `f3e6aae`)

**Migration:** `021_bookmarks`

---

## [1.24.2] — 2026-09-29 — chore: เปลี่ยนชื่อ repo เป็น pirivoice + เก็บชื่อเก่า PRSC ตัวสุดท้าย

**สิ่งที่ทำ** — chore: เปลี่ยนชื่อ repo เป็น pirivoice + เก็บชื่อเก่า PRSC ตัวสุดท้าย (PR #52 · commit `fc83af6`)

**Migration:** ไม่มี

---

## [1.24.1] — 2026-09-29 — Badge ขยับทันทีด้วย Postgres LISTEN/NOTIFY + SSE

**บริบท ณ ตอนนั้น** — push ถึงมือถือแล้ว แต่ตอนเปิดแอปอยู่ badge ยังต้องรอ refresh
หรือ poll เป็นระยะ ซึ่งสิ้นเปลืองและช้ากว่าที่ผู้ใช้คาด

**สิ่งที่ทำ**

- Badge ในแอปขยับทันทีด้วย Postgres `LISTEN/NOTIFY` + SSE
- แก้ sender exception ที่ทำให้แถว outbox ค้างถาวร — จับที่ตัวห่อ task ไม่ใช่ตัวส่ง

**ตัดสินใจเพราะ** — Postgres เป็นแหล่งความจริงของ notification อยู่แล้ว
การใช้ trigger + `NOTIFY` จึงไม่ต้องเพิ่มระบบ pub/sub ใหม่ (Redis ยังทำหน้าที่แค่คิว ARQ)
และ SSE เบากว่า WebSocket สำหรับทางเดียว

> ที่มา: PR #50–#51, migration 020

**พังแล้วแก้อย่างไร** — exception ที่เกิดใน task ย่อยไม่ถูกจับ ทำให้แถว outbox
ถูก mark เป็น processing แล้วค้างตลอดไป แก้โดยจับ exception ที่ตัวห่อ task
ไม่ใช่ที่ฟังก์ชันส่ง

**บทเรียน** — exception ใน background task ต้องจับที่ขอบนอกสุดเสมอ
ไม่งั้นแถวจะค้างโดยไม่มี error ให้เห็น และ SSE ต้องมี heartbeat กัน proxy ตัด connection

**Migration:** 020

---

---

## [1.24.0] — 2026-09-29 — feat(notifications): badge ในแอพขยับทันทีด้วย Postgres LISTEN/NOTIFY + SSE

**สิ่งที่ทำ** — feat(notifications): badge ในแอพขยับทันทีด้วย Postgres LISTEN/NOTIFY + SSE (PR #50 · commit `023a09b`)

**Migration:** `020_notifications_pg_notify`

---

## [1.23.2] — 2026-09-29 — Web Push ผ่าน transactional outbox

**บริบท ณ ตอนนั้น** — ระบบมีแจ้งเตือนในแอปแล้ว แต่ถ้าผู้ใช้ปิดแอปก็ไม่รู้อะไรเลย
การยิง push ตรงจาก request จะทำให้แจ้งเตือนหายถ้า worker ล่มหรือเน็ตสะดุด

**สิ่งที่ทำ**

- Web Push (A3) — แจ้งเตือนเด้งถึงมือถือแม้ปิดแอป ด้วย transactional outbox
- เพิ่ม `Urgency` header แก้ push มาช้า/กองทีเดียว
- เพิ่มประตูที่ trigger และลูปส่งของตัวเอง แทนการพึ่ง ARQ cron

**ตัดสินใจเพราะ** — outbox เขียนใน transaction เดียวกับ notification
จึงไม่มีแจ้งเตือนที่ "เกิดแล้วแต่ไม่ถูกส่ง" และการส่งเป็นงานที่ลองใหม่ได้แยกจาก request
ส่วน `Urgency: high` จำเป็นเพราะ Android/FCM เลื่อน push ปกติจนกว่าเครื่องจะตื่น

> ที่มา: PR #47–#49 และคอมเมนต์ใน `backend/core/config.py`

**พังแล้วแก้อย่างไร**

- push มาช้าและกองทีเดียวเพราะ `Urgency` เป็น `normal` → เปลี่ยนเป็น `high`
- คิวท่วมด้วยงานที่ทำไม่ได้ (ปลายทางตาย) ทำให้ของจริงถูก mark เป็น stale
  → เพิ่มประตูตอนเข้าคิว (ต้องมีอุปกรณ์จริง) และลูปส่งของตัวเอง
- ARQ cron มี lag ที่เสริมตัวเองเมื่อ heartbeat ห่างเกินหน้าต่าง → ใช้ลูปในโปรเซสแทน

**บทเรียน** — คิว FIFO ที่มีงานทำไม่ได้ปนอยู่จะท่วมจนของที่ทำได้หมดอายุ
ประตูต้องอยู่ตอน "เข้าคิว" ไม่ใช่ตอน "ออกคิว"

**Migration:** 018–019

---

---

## [1.23.1] — 2026-09-29 — fix(push): เพิ่ม Urgency header — แก้ push มาช้า/กองทีเดียว

**สิ่งที่ทำ** — fix(push): เพิ่ม Urgency header — แก้ push มาช้า/กองทีเดียว (PR #48 · commit `f80dc09`)

**Migration:** ไม่มี

---

## [1.23.0] — 2026-09-28 — feat(push): A3 Web Push — แจ้งเตือนเด้งถึงมือถือแม้ปิดแอพ (transactional outbox)

**สิ่งที่ทำ** — feat(push): A3 Web Push — แจ้งเตือนเด้งถึงมือถือแม้ปิดแอพ (transactional outbox) (PR #47 · commit `afae788`)

**Migration:** `018_push_notifications`

---

## [1.22.4] — 2026-09-28 — ภาคเรียน สถิติ หน้าแรกก้อนเดียว และ PWA

**บริบท ณ ตอนนั้น** — ระบบยังไม่มีแนวคิด "ภาคเรียน" สถิติส่วนตัวยังไม่ถูกกรองตามเวลา
หน้าแรกยังแยกเป็นหลายหน้า และยังไม่มีทางติดตั้งลงหน้าจอเหมือนแอป

**สิ่งที่ทำ**

- ภาคเรียน (`academic_terms`) + หน้าจัดการ
- สถิติส่วนตัว 6 ตัวเลข กรองตามภาคเรียน (C3)
- หน้าแรกก้อนเดียวจบ + "รอฉันตอบ" + "โหวตที่ยังไม่โหวต" (B1)
- PWA ติดตั้งลงหน้าจอได้ + cache เฉพาะ app shell (A1)
- ตัววินิจฉัย "ทำไมติดตั้งไม่ได้"
- แก้ modal ถูกแถบเมนูล่างบัง · PWA ติดตั้งไม่ได้เพราะ CDN แคช HTML · ติดตั้งอัตโนมัติเมื่อแตะแรก
- เดสก์ท็อปไม่ต้องชวนติดตั้งแอป — เหลือชวนเฉพาะมือถือ
- รวมงานที่ตกค้างจาก stack branch (#37–#40) กลับเข้า `main`

**ตัดสินใจเพราะ** — PWA ให้ประสบการณ์ใกล้แอปได้โดยไม่ต้องมี store
และ cache เฉพาะ app shell (ไม่ใช่ทั้งแอป) เพื่อไม่ให้ข้อมูลเก่าค้าง
ส่วนการชวนติดตั้งควรเกิดบนมือถือเท่านั้น เพราะบนเดสก์ท็อปมันกวน

> ที่มา: PR #37–#46 และ commit `6b4b212`

**พังแล้วแก้อย่างไร**

- modal ถูก bottom bar บัง เพราะ `z-index` ไม่ชนะข้าม stacking context → ย้าย modal ออกนอกบริบท
- PWA ติดตั้งไม่ได้เพราะ Cloudflare แคช HTML → ตั้ง `Cache-Control` และเปลี่ยนวิธีตรวจ asset
- `beforeinstallprompt` ยิงครั้งเดียวและกู้คืนไม่ได้ → ผูก listener ตอน import
- "ติดตั้งแล้ว" ไม่เท่ากับ "ติดตั้งอยู่" — ถอนแอปไม่ล้าง site data → ต้องอ่านสถานะจริง

**บทเรียน** — `z-index` ที่สูงกว่าไม่ชนะถ้าอยู่ใน stacking context ของคนอื่น
และ service worker ที่ cache HTML จะพา HTML ผิดไปทับทุกเส้นทาง

**Migration:** 017

---

---

## [1.22.3] — 2026-09-28 — feat(pwa): ตัววินิจฉัย "ทำไมติดตั้งไม่ได้" + บทเรียนรอบ deploy ลง skills.md

**สิ่งที่ทำ** — feat(pwa): ตัววินิจฉัย "ทำไมติดตั้งไม่ได้" + บทเรียนรอบ deploy ลง skills.md (PR #45 · commit `4c10423`)

**Migration:** ไม่มี

---

## [1.22.2] — 2026-09-28 — fix: modal ถูกแถบเมนูล่างบัง · PWA ติดตั้งไม่ได้ (CDN แคช HTML) · ติดตั้งอัตโนมัติเมื่อแตะแรก · บั๊กที่พบเพิ่ม

**สิ่งที่ทำ** — fix: modal ถูกแถบเมนูล่างบัง · PWA ติดตั้งไม่ได้ (CDN แคช HTML) · ติดตั้งอัตโนมัติเมื่อแตะแรก · บั๊กที่พบเพิ่ม (PR #44 · commit `baf162a`)

**Migration:** ไม่มี

---

## [1.22.1] — 2026-09-28 — docs(skills): 2 บทเรียนจาก deploy staging — CDN cache + วิธีตรวจ static asset

**สิ่งที่ทำ** — docs(skills): 2 บทเรียนจาก deploy staging — CDN cache + วิธีตรวจ static asset (PR #43 · commit `d9c277a`)

**Migration:** ไม่มี

---

## [1.22.0] — 2026-09-28 — chore: รวมงานที่ตกค้างจาก stack (#37–#40) กลับเข้า main

**สิ่งที่ทำ** — chore: รวมงานที่ตกค้างจาก stack (#37–#40) กลับเข้า main (PR #37-#40, PR #42 · commit `0e172bd`)

**Migration:** `017_academic_terms`

---

## [1.21.1] — 2026-09-28 — docs(skills): บทเรียนจากรอบที่ 1 (pool · เขตเวลา · nginx cache · SW precache · gate)

**สิ่งที่ทำ** — docs(skills): บทเรียนจากรอบที่ 1 (pool · เขตเวลา · nginx cache · SW precache · gate) (PR #41 · commit `3fbd578`)

**Migration:** ไม่มี

---

## [1.21.0] — 2026-09-28 — ตั้งค่าการแจ้งเตือนรายกลุ่ม

**บริบท ณ ตอนนั้น** — การแจ้งเตือนเปิด/ปิดทั้งระบบเท่านั้น ผู้ใช้ที่สนใจแค่เรื่อง
ของห้องตัวเองต้องทนรับทุกอย่างหรือปิดทั้งหมด

**สิ่งที่ทำ**

- ตั้งค่าการแจ้งเตือนรายกลุ่ม ปิด/เปิดได้ 4 กลุ่ม
- บันทึกบทเรียน `flex-1` (basis 0) + `shrink-0` กับข้อความบรรทัดละตัวบนจอแคบ
- ขยายขอบเขตงานเพิ่ม PWA · ตั้งค่าการแจ้งเตือน · สถิติ · ภาคเรียน
  และแยก "Mobile App" ออกจาก "PWA"

**ตัดสินใจเพราะ** — 4 กลุ่มตรงกับงานจริง (เรื่องของฉัน/ห้อง/ระดับ/โรงเรียน)
และ granularity ละเอียดกว่านี้จะทำให้หน้าตั้งค่ายาวจนไม่มีใครตั้ง

> ที่มา: PR #34–#36

**บทเรียน** — `flex-1` ที่มีพี่น้องเป็น `shrink-0` จะบีบข้อความเหลือบรรทัดละตัว
บนจอ 360dp — ต้องกำหนด `min-width: 0` และทดสอบกับข้อความไทยจริง

**Migration:** 016

---

---

## [1.20.3] — 2026-09-28 — docs(scope): เพิ่ม PWA / ตั้งค่าการแจ้งเตือน / สถิติ / ภาคเรียน + แยก "Mobile App" ออกจาก "PWA"

**สิ่งที่ทำ** — docs(scope): เพิ่ม PWA / ตั้งค่าการแจ้งเตือน / สถิติ / ภาคเรียน + แยก "Mobile App" ออกจาก "PWA" (PR #35 · commit `27635ef`)

**Migration:** ไม่มี

---

## [1.20.2] — 2026-09-28 — docs(skills): บทเรียน flex-1 (basis 0) + shrink-0 = ข้อความบรรทัดละตัวบนจอแคบ

**สิ่งที่ทำ** — docs(skills): บทเรียน flex-1 (basis 0) + shrink-0 = ข้อความบรรทัดละตัวบนจอแคบ (PR #34 · commit `a7be372`)

**Migration:** ไม่มี

---

## [1.20.1] — 2026-09-28 — ประกาศโรงเรียน และบทเรียนการ deploy

**บริบท ณ ตอนนั้น** — ข้อมูลโรงเรียนส่วนกลาง (ประกาศ/แจ้งเตือน) ยังไม่มีที่อยู่
ต้องใช้บอร์ดหรือเรื่องซึ่งปนกับงานของสภา

**สิ่งที่ทำ**

- จัดการประกาศ (CRUD) + สิทธิ์ `MANAGE_ANNOUNCEMENTS`
- สถานะ "ปลดระวาง" ของประกาศ + หน้าแรกโชว์ประกาศทั้งหมด
- ย้ายประกาศโรงเรียนขึ้นบนสุด + เมนูลัดก่อนสรุปเรื่องของฉัน
- แก้มือถือตัวหนังสือขึ้นบรรทัดละตัวเพราะการ์ดประกาศถูกปุ่มบีบ
- บันทึกบทเรียนจากการ deploy staging — 405 จาก endpoint ที่ถอด ·
  rollback ที่ใช้ไม่ได้ · migration รันยกชุด

**ตัดสินใจเพราะ** — ประกาศต้องเป็นช่องทางเดียวที่ถึงทุกคน และการลบประกาศ
ทำให้ประวัติหาย จึงใช้สถานะ "ปลดระวาง" แทนการลบ

> ที่มา: PR #29–#33

**พังแล้วแก้อย่างไร**

- ตัวหนังสือบรรทัดละตัวบนมือถือ → ลด `shrink` ของข้อความและย้ายปุ่ม
- deploy backend ฝ่ายเดียวทำให้ frontend เก่าเรียก endpoint ที่ถูกถอด → 405
- rollback ด้วย image เก่าใช้ไม่ได้เมื่อ migration ถูกแก้แบบไม่ additive
- image ที่ค้างเก่านานไม่มี `backend/migrations/` → migration รันย้อนหลังยกชุด

**บทเรียน** — `roles.json` ไม่พอ ต้อง sync `students.permissions` ที่เป็น snapshot ด้วย
และ IP จริงต้องอ่าน `CF-Connecting-IP` เพราะ `X-Forwarded-For` ใช้ไม่ได้หลัง Traefik + Cloudflare

**Migration:** 014–015

---

# ยุคที่ 3 — ระบบสภาและหน้าสาธารณะ (ส.ค.–ก.ย. 2026)

> ยุคที่ระบบโตจาก "กล่องรับเรื่อง" เป็นเครื่องมือของสภา: dashboard, audit, สิทธิ์ตามพีระมิด
> และหน้าสาธารณะที่คนนอกเห็นได้โดยไม่ต้องล็อกอิน

---

---

## [1.20.0] — 2026-09-28 — feat(announcements): สถานะ "ปลดระวาง" + Home โชว์ประกาศทั้งหมด

**สิ่งที่ทำ** — feat(announcements): สถานะ "ปลดระวาง" + Home โชว์ประกาศทั้งหมด (PR #32 · commit `16f5474`)

**Migration:** `015_announcement_retire`

---

## [1.19.0] — 2026-09-27 — feat(home): ย้ายประกาศโรงเรียนขึ้นบนสุด + เมนูลัดก่อนสรุปเรื่องของฉัน

**สิ่งที่ทำ** — feat(home): ย้ายประกาศโรงเรียนขึ้นบนสุด + เมนูลัดก่อนสรุปเรื่องของฉัน (PR #31 · commit `c83cc26`)

**Migration:** ไม่มี

---

## [1.18.1] — 2026-09-27 — docs(skills): บทเรียนจากการ deploy staging (405 จาก endpoint ที่ถอด · rollback ที่ใช้ไม่ได้ · migration รันยกชุด)

**สิ่งที่ทำ** — docs(skills): บทเรียนจากการ deploy staging (405 จาก endpoint ที่ถอด · rollback ที่ใช้ไม่ได้ · migration รันยกชุด) (PR #30 · commit `cf9534d`)

**Migration:** ไม่มี

---

## [1.18.0] — 2026-09-27 — feat(announcements): จัดการประกาศ (CRUD) + สิทธิ์ MANAGE_ANNOUNCEMENTS

**สิ่งที่ทำ** — feat(announcements): จัดการประกาศ (CRUD) + สิทธิ์ MANAGE_ANNOUNCEMENTS (PR #29 · commit `dddad14`)

**Migration:** `014_announcement_management`

---

## [1.17.2] — 2026-09-26 — docs(skills): แก้บทเรียนเรื่อง IP ให้ตรงความจริง — XFF ใช้ไม่ได้ ต้องอ่าน CF-Connecting-IP

**สิ่งที่ทำ** — docs(skills): แก้บทเรียนเรื่อง IP ให้ตรงความจริง — XFF ใช้ไม่ได้ ต้องอ่าน CF-Connecting-IP (main · commit `3578963`)

**Migration:** ไม่มี

---

## [1.17.1] — 2026-09-26 — Audit ครบทุกช่อง และ IP จริง

**บริบท ณ ตอนนั้น** — `audit_logs` ถูกใช้ตัดสินใจเรื่องการรับผิดชอบแล้ว
แต่หลายคอลัมน์ว่างและ IP ที่บันทึกได้คือ `10.0.0.2` ทุกแถว ซึ่งเป็น IP ของ Traefik ไม่ใช่ผู้ใช้

**สิ่งที่ทำ**

- หน้าบันทึกการใช้งานโชว์ห้อง ด้วย `LEFT JOIN rooms`
- `audit_logs` บันทึกครบทุกคอลัมน์ ไม่เว้นว่าง
- อ่าน `CF-Connecting-IP` ก่อน `X-Forwarded-For` — เดิมได้ `10.0.0.2` ทุกแถว

**ตัดสินใจเพราะ** — audit ที่ขาดคอลัมน์ตรวจย้อนหลังไม่ได้ และเมื่อมี Cloudflare อยู่ข้างหน้า
เฉพาะ `CF-Connecting-IP` ที่ Cloudflare เขียนเองเท่านั้นที่เชื่อได้
ส่วน `LEFT JOIN` จำเป็นเพราะตำแหน่งระดับโรงเรียนมี `room_id` เป็น NULL

> ที่มา: commits `adbeb2f`, `12cf9dd`, `d621f5a` และบทเรียนใน `docs/skills.md`

**พังแล้วแก้อย่างไร** — อ่าน IP ผิดชั้น: `request.client.host` คือ Traefik,
`X-Forwarded-For` ถูก Cloudflare เขียนทับบางส่วน จึงต้องอ่าน header ที่ Cloudflare ใส่ให้

**บทเรียน** — audit ต้องเป็น best-effort: ถ้าเขียน audit ล้ม ไม่ควรทำให้คำขอหลักล้ม
และต้องบันทึก `status='error'` สำหรับคำขอที่ล้มเหลวด้วย ไม่ใช่เฉพาะที่สำเร็จ

**Migration:** 013

---

---

## [1.17.0] — 2026-09-26 — Merge branch 'feat/audit-logs-completeness'

**สิ่งที่ทำ** — Merge branch 'feat/audit-logs-completeness' (main · commit `3bb8a10`)

**Migration:** `013_audit_logs_completeness`

---

## [1.16.1] — 2026-09-08 — ผู้ช่วยหัวหน้าระดับ และ User Management

**บริบท ณ ตอนนั้น** — พีระมิดมีหัวหน้าระดับแต่ไม่มีรอง ซึ่งในโรงเรียนจริงมีรองหลายฝ่าย
และหน้าจัดการสมาชิกเห็นได้ไม่ครบ เพราะตำแหน่งระดับโรงเรียนไม่ได้สังกัดห้อง

**สิ่งที่ทำ**

- ผู้ช่วยหัวหน้าระดับ + responsibilities + หน้า User Management
- เรื่องที่รับเลือกติ๊กระดับตามพีระมิด + avatar ใช้ตัวแรกของชื่อ
- แสดงสมาชิกตำแหน่งพิเศษที่ไม่ได้สังกัดห้อง (`room_id` เป็น NULL)
- ปลดล็อก `LIMIT 500` — ผู้จัดการ school-wide เห็นสมาชิกครบทั้งโรงเรียน

**ตัดสินใจเพราะ** — "มองลง" ของพีระมิดไม่ใช่แค่ระดับตัวเอง แต่ต้องเห็นระดับล่างทั้งหมด
และรายชื่อที่ผูกกับห้องต้องใช้ `LEFT JOIN` ไม่ใช่ `JOIN` เพื่อไม่ให้ตำแหน่งพิเศษหายเงียบ

> ที่มา: PR #25–#28

**พังแล้วแก้อย่างไร**

- ตำแหน่งพิเศษถูกตัดทิ้งเพราะ `JOIN rooms` → เปลี่ยนเป็น `LEFT JOIN`
- `LIMIT 500` ที่เดาว่าเพียงพอ ทำให้เห็นแค่ "นักเรียน ม.1" → ปลดล็อกตาม scope
- avatar ใช้ตัวแรกของ `full_name` ซึ่งเป็นคำนำหน้า (ด.ช./นาย) → ใช้ `first_name`

**บทเรียน** — `LIMIT` ที่ฮาร์ดโค้ดคือการตัดสินใจเชิงธุรกิจที่ซ่อนใน SQL
และ `JOIN` ที่ไม่ระวังจะลบแถวที่ไม่ควรหายออกจากรายงาน

**Migration:** 011–012

---

---

## [1.16.0] — 2026-09-06 — feat(roles): เรื่องที่รับเลือกติ๊กระดับตามพีระมิด + avatar ใช้ตัวแรกของชื่อ

**สิ่งที่ทำ** — feat(roles): เรื่องที่รับเลือกติ๊กระดับตามพีระมิด + avatar ใช้ตัวแรกของชื่อ (PR #28 · commit `1e4ad35`)

**Migration:** `012_commenter_first_name`

---

## [1.15.2] — 2026-09-06 — fix(students): ปลดล็อก LIMIT 500 — ผู้จัดการ school-wide เห็นสมาชิกคร…

**สิ่งที่ทำ** — fix(students): ปลดล็อก LIMIT 500 — ผู้จัดการ school-wide เห็นสมาชิกคร… (PR #27 · commit `dce80eb`)

**Migration:** ไม่มี

---

## [1.15.1] — 2026-09-06 — fix(students): แสดงสมาชิกตำแหน่งพิเศษที่ไม่ได้สังกัดห้อง (room_id NULL)

**สิ่งที่ทำ** — fix(students): แสดงสมาชิกตำแหน่งพิเศษที่ไม่ได้สังกัดห้อง (room_id NULL) (PR #26 · commit `c728ce1`)

**Migration:** ไม่มี

---

## [1.15.0] — 2026-09-06 — feat(role-access): ผู้ช่วยหัวหน้าระดับ + responsibilities + หน้า User Management

**สิ่งที่ทำ** — feat(role-access): ผู้ช่วยหัวหน้าระดับ + responsibilities + หน้า User Management (PR #25 · commit `5b3141b`)

**Migration:** `011_student_responsibilities`

---

## [1.14.3] — 2026-09-05 — Editorial & Civic design system

**บริบท ณ ตอนนั้น** — หน้า landing ถูกปรับหลายรอบจนเริ่มเข้าที่ แต่หน้าภายในยังมีโทน
และระยะต่างกัน คนละหน้าดูเหมือนคนละผลิตภัณฑ์

**สิ่งที่ทำ**

- รวมทุกหน้าอยู่ใต้ Editorial & Civic design system
- ปรับ logo และ main layout ให้ตรงกัน
- ปรับ landing ต่อเนื่องหลายรอบจนได้ภาษาภาพที่ต้องการ

**ตัดสินใจเพราะ** — ต้องมีภาษาภาพเดียวทั้งระบบก่อนจะขยายฟีเจอร์
ไม่งั้นทุกฟีเจอร์ใหม่จะเพิ่มความไม่สม่ำเสมออีกชั้น

> ที่มา: PR #24 และ commits `0ab3687`, `b8343da`

**บทเรียน** — design system ที่ไม่ลงทุกหน้าจะกลายเป็น "ธีมของบางหน้า"
ซึ่งสร้างความสับสนมากกว่าไม่มีระบบเลย

**Migration:** ไม่มี

---

---

## [1.14.2] — 2026-09-05 — Adjust Main Layout

**สิ่งที่ทำ** — Adjust Main Layout (main · commit `9694e54`)

**Migration:** ไม่มี

---

## [1.14.1] — 2026-09-05 — Adjust Logo

**สิ่งที่ทำ** — Adjust Logo (main · commit `b8343da`)

**Migration:** ไม่มี

---

## [1.14.0] — 2026-09-05 — refactor(frontend): unify all pages behind Editorial & Civic design system

**สิ่งที่ทำ** — refactor(frontend): unify all pages behind Editorial & Civic design system (PR #24 · commit `90f6858`)

**Migration:** ไม่มี

---

## [1.13.9] — 2026-09-05 — Adjust Landing Page 9

**สิ่งที่ทำ** — Adjust Landing Page 9 (main · commit `b3ece8e`)

**Migration:** ไม่มี

---

## [1.13.8] — 2026-09-05 — Adjust Landing Page ค

**สิ่งที่ทำ** — Adjust Landing Page ค (main · commit `c16553d`)

**Migration:** ไม่มี

---

## [1.13.7] — 2026-09-05 — Adjust Landing Page 7

**สิ่งที่ทำ** — Adjust Landing Page 7 (main · commit `d8df28e`)

**Migration:** ไม่มี

---

## [1.13.6] — 2026-09-05 — Adjust Landing Page 6

**สิ่งที่ทำ** — Adjust Landing Page 6 (main · commit `b023602`)

**Migration:** ไม่มี

---

## [1.13.5] — 2026-09-05 — Adjust Landing Page 4

**สิ่งที่ทำ** — Adjust Landing Page 4 (main · commit `3894cd0`)

**Migration:** ไม่มี

---

## [1.13.4] — 2026-09-05 — Adjust Landing Page 4

**สิ่งที่ทำ** — Adjust Landing Page 4 (main · commit `21b8e7e`)

**Migration:** ไม่มี

---

## [1.13.3] — 2026-09-05 — Adjust Landing Page /

**สิ่งที่ทำ** — Adjust Landing Page / (main · commit `64013e9`)

**Migration:** ไม่มี

---

## [1.13.2] — 2026-09-05 — Adjust Landing Page

**สิ่งที่ทำ** — Adjust Landing Page (main · commit `9126200`)

**Migration:** ไม่มี

---

## [1.13.1] — 2026-09-04 — Update playbook.ts

**สิ่งที่ทำ** — Update playbook.ts (main · commit `7636123`)

**Migration:** ไม่มี

---

## [1.13.0] — 2026-09-02 — iOS-style app shell และหน้า Home กลาง

**บริบท ณ ตอนนั้น** — หลังล็อกอินแต่ละบทบาทไปคนละหน้า และไม่มีหน้าแรกที่รวมสิ่งที่ต้องทำ
การเรียกข้อมูลสรุปต้องยิงหลาย endpoint

**สิ่งที่ทำ**

- `GET /api/issues/summary` — สรุปเรื่องที่ฉันแจ้ง (total + `by_status` 6 สถานะ + recent 5)
  สำหรับหน้า Home
- iOS-style app shell + หน้า Welcome/Home ที่ทุกบทบาทเข้าหน้าแรกกลาง
- ปรับโทนทุกหน้าสู่แบรนด์เดียว + แก้ responsive + เคลียร์ lint debt
- bottom bar ไม่ทับเนื้อหา + FAB เล็กลง + โทน iOS กลมกลืนทุกหน้า
- เปลี่ยน neutral จาก gray → slate

**ตัดสินใจเพราะ** — ทุกบทบาทควรมีจุดเริ่มต้นเดียวกัน และการสรุปฝั่งเซิร์ฟเวอร์
ลดจำนวนคำขอจากหน้าจอลงเหลือหนึ่งครั้ง

> ที่มา: PR #22–#23, commit `92577d0`

**บทเรียน** — bottom bar ต้องเว้น safe area และ content ต้องมี padding ล่าง
ไม่งั้นแถวสุดท้ายจะลอยอยู่ใต้แถบโดยผู้ใช้ไม่รู้ตัว

**Migration:** ไม่มี

---

---

## [1.12.0] — 2026-09-02 — Fix: ปรับโทนทุกหน้าสู่แบรนด์เดียว + แก้ responsive + เคลียร์ lint debt

**สิ่งที่ทำ** — Fix: ปรับโทนทุกหน้าสู่แบรนด์เดียว + แก้ responsive + เคลียร์ lint debt (PR #22 · commit `c01b0cc`)

**Migration:** ไม่มี

---

## [1.11.2] — 2026-09-02 — Landing Page และ Public stats

**บริบท ณ ตอนนั้น** — ระบบเป็น login-only ทั้งหมด คนที่ยังไม่มีบัญชีไม่รู้ว่าระบบทำอะไร
และไม่เห็นความคืบหน้าของสภา

**สิ่งที่ทำ**

- Landing Page พร้อม Public API stats
- Landing Page v2 — redesign ตาม UX/UI feedback: navbar login · pyramid tier ·
  mockup z-index · login-only page
- ปรับปุ่ม login บนมือถือเป็นไอคอนกล่องเล็ก และแสดงข้อความตั้งแต่ `sm` ขึ้นไป

**ตัดสินใจเพราะ** — หน้าสาธารณะต้องอธิบายคุณค่าได้ก่อนขอให้ล็อกอิน
และสถิติสาธารณะทำให้เห็นความโปร่งใสโดยไม่ต้องเปิดข้อมูลส่วนบุคคล

> ที่มา: commits `5cede70`, `a57484a`, `18acfc4`, `7d4a4fd`

**บทเรียน** — endpoint สาธารณะต้องคุม field ที่ส่งออกอย่างเข้มงวด
เพราะไม่มี authentication เป็นชั้นป้องกัน และ `z-index` ของ mockup ต้องนับ stacking context

**Migration:** ไม่มี

---

---

## [1.11.1] — 2026-09-02 — Fix: 4 refinements — navbar login, pyramid tier, mockup z-index, login-only page

**สิ่งที่ทำ** — Fix: 4 refinements — navbar login, pyramid tier, mockup z-index, login-only page (main · commit `18acfc4`)

**Migration:** ไม่มี

---

## [1.11.0] — 2026-09-02 — Feat: Landing Page v2 — redesign ตาม UX/UI feedback + Public API stats

**สิ่งที่ทำ** — Feat: Landing Page v2 — redesign ตาม UX/UI feedback + Public API stats (main · commit `a57484a`)

**Migration:** ไม่มี

---

## [1.10.0] — 2026-09-01 — Feat: Landing Page

**สิ่งที่ทำ** — Feat: Landing Page (main · commit `5cede70`)

**Migration:** ไม่มี

---

## [1.9.5] — 2026-08-31 — P.R. Playbooks และ Git LFS

**บริบท ณ ตอนนั้น** — เมนูมี playbook เป็น mock data แต่ยังไม่มีไฟล์จริง
และไฟล์ภาพ/เอกสารมีขนาดใหญ่เกินกว่าจะเก็บใน git ปกติ

**สิ่งที่ทำ**

- P.R. Playbook — คู่มือสภานักเรียน E-book 6 เล่มแบบ Vertical Reader
- ตั้งค่า Git LFS และเพิ่ม static assets ของ playbook
- แก้ `/playbooks` ขึ้น 403 จาก nginx และ pull LFS ก่อน build
- `pull_all.sh` ใช้ absolute path ของ git-lfs + ตรวจไฟล์จริงก่อน build
- ตรวจ LFS ครบทุกไฟล์ + ลอง pull 3 รอบ

**ตัดสินใจเพราะ** — ไฟล์ใหญ่ต้องอยู่ใน LFS เพื่อไม่ให้ repo บวม
และ deploy ต้อง fail closed ถ้า LFS ไม่ครบ เพราะ image ที่มี pointer file
จะ build ผ่านแต่แสดงภาพไม่ได้

> ที่มา: PR #21 และ commits `63912a4`, `46246f3`, `a636526`

**พังแล้วแก้อย่างไร** — LFS pull ล้มเพราะ path ของ `git-lfs` ไม่ตรงในบริบท deploy
และ nginx ตอบ 403 เพราะ permission ของโฟลเดอร์ static แก้ทั้งสองชั้น

**บทเรียน** — ไฟล์ LFS ที่ยังเป็น pointer ต้องทำให้ deploy ล้ม ไม่ใช่ปล่อยผ่าน
เพราะความพังจะไปโผล่ที่หน้าจอผู้ใช้แทน

**Migration:** ไม่มี

---

# ยุคที่ 2 — วงจรชีวิตของเรื่อง (ส.ค. 2026)

> ยุคที่ระบบรับเรื่องได้จริง: สถานะครบ, คอมเมนต์ได้, รับแทนได้, เปิดบอร์ดสาธารณะ
> และเริ่มแจ้งเตือนผู้ใช้

---

---

## [1.9.4] — 2026-08-31 — Fix: pull_all.sh ใช้ absolute path git-lfs + ตรวจไฟล์จริงก่อน build

**สิ่งที่ทำ** — Fix: pull_all.sh ใช้ absolute path git-lfs + ตรวจไฟล์จริงก่อน build (main · commit `46246f3`)

**Migration:** ไม่มี

---

## [1.9.3] — 2026-08-31 — Fix: Refresh /playbooks ขึ้น 403 (nginx) + LFS pull ก่อน build

**สิ่งที่ทำ** — Fix: Refresh /playbooks ขึ้น 403 (nginx) + LFS pull ก่อน build (main · commit `ba528e6`)

**Migration:** ไม่มี

---

## [1.9.2] — 2026-08-31 — Chore: Config Git LFS and add playbook static assets

**สิ่งที่ทำ** — Chore: Config Git LFS and add playbook static assets (main · commit `63912a4`)

**Migration:** ไม่มี

---

## [1.9.1] — 2026-08-31 — Feat: เปลี่ยนเมนูเป็น P.R. Playbooks + ปรับ mock data 6 เล่ม

**สิ่งที่ทำ** — Feat: เปลี่ยนเมนูเป็น P.R. Playbooks + ปรับ mock data 6 เล่ม (main · commit `8771bce`)

**Migration:** ไม่มี

---

## [1.9.0] — 2026-08-31 — Feat: P.R. Playbook — คู่มือสภานักเรียน E-book 6 เล่ม (Vertical Reader)

**สิ่งที่ทำ** — Feat: P.R. Playbook — คู่มือสภานักเรียน E-book 6 เล่ม (Vertical Reader) (PR #21 · commit `a5508f5`)

**Migration:** ไม่มี

---

## [1.8.0] — 2026-08-31 — แจ้งเตือนในแอป + Badge + Read-Receipts

**บริบท ณ ตอนนั้น** — เรื่องเดินครบวงจรแล้ว แต่ผู้ใช้ไม่มีทางรู้ว่ามีอะไรใหม่
ต้องเปิดหน้ารายการเองและจำสถานะเดิม

**สิ่งที่ทำ**

- ระบบแจ้งเตือน + Unread Badge + Read-Receipts (Phase 7)

**ตัดสินใจเพราะ** — ต้องมี "สัญญาณว่ามีของใหม่" ก่อนจะลงทุนกับ push
การทำ in-app notification ก่อนทำให้ทดสอบเนื้อความและลำดับได้ง่าย
ส่วน push เป็นช่องทางเพิ่มทีหลัง

> อนุมานจาก diff และลำดับ Phase 7 ต่อจาก PIRI Boards

**บทเรียน** — การนับ unread ต้องนับจากแหล่งเดียว และ read-receipt ต้อง idempotent
เพราะผู้ใช้อาจเปิดพร้อมกันหลายแท็บ

**Migration:** 010

---

---

## [1.7.0] — 2026-08-29 — PIRI Boards: โหวตและพูดคุยสาธารณะ

**บริบท ณ ตอนนั้น** — ทุกเรื่องต้องผ่านการรับเรื่องของสภา แม้บางเรื่องควรเป็น
เสียงสาธารณะที่ทุกคนโหวต/แสดงความคิดเห็นได้

**สิ่งที่ทำ**

- PIRI Boards 6 Phase — schema, create issue ที่รองรับ `requested_destination`,
  Board Service/API, frontend, moderation, E2E + view-count rate limit
- แก้ไขปลายทางของเรื่อง (`change_destination`) — หัวหน้าห้อง/สภาปรับ normal/vote/talk
- Migration rehearsal สำหรับตารางใหม่

**ตัดสินใจเพราะ** — บอร์ดสาธารณะมีวงจรชีวิตต่างจากเรื่อง (ไม่มีผู้รับผิดชอบ/นับถอยหลัง)
จึงแยกตารางและ service แต่ผูกกับเรื่องด้วย `published_board_id`
และการทำโหวตต้องมี moderation ตั้งแต่แรก ไม่ใช่เพิ่มทีหลัง

> ที่มา: PR #18–#19 และ commits `59130fe`–`c56581b`

**พังแล้วแก้อย่างไร**

- counter โหวต/คอมเมนต์เป็น denormalized และเกิด drift → ยอมรับเป็น known limitation
  พร้อม reconcile
- การซ่อนคอมเมนต์ต้องลด counter ทั้ง subtree พร้อมกัน
- view-count ถูก F5 ปั่น → เพิ่ม rate limit/dedup
- migration rehearsal พบ correlated subquery ช้ากว่า 100 เท่าและ lock ค้าง 2.4 นาที
  → เปลี่ยนเป็น aggregate + JOIN

**บทเรียน** — บอร์ดแบบไม่ระบุตัวตนต้องซ่อน `author_id` ด้วย ไม่ใช่แค่ชื่อ
และ counter ที่ denormalize ต้องมีเส้นทาง reconcile ที่รันได้จริง

**Migration:** 007–009

---

---

## [1.6.0] — 2026-08-29 — Feat: PIRI Boards — ระบบโหวต + พูดคุยสาธารณะ (6 Phase + E2E + Moderation)

**สิ่งที่ทำ** — Feat: PIRI Boards — ระบบโหวต + พูดคุยสาธารณะ (6 Phase + E2E + Moderation) (PR #18 · commit `126a6ba`)

**Migration:** `007_piri_boards`, `008_piri_board_reports`, `009_piri_board_views`

---

## [1.5.0] — 2026-08-27 — Dashboard สภา, Traffic และ Audit Log

**บริบท ณ ตอนนั้น** — Dashboard มีมุมของครู/ระดับชั้น แต่สภายังไม่มีภาพรวม
และไม่มีการบันทึกว่าใครทำอะไร

**สิ่งที่ทำ**

- Dashboard สภานักเรียน + กราฟ Traffic 30 วัน + Audit Log เก็บทุก action (Phase 3)

**ตัดสินใจเพราะ** — สภาต้องตัดสินใจจากข้อมูล ไม่ใช่ความรู้สึก
และ audit เป็นเงื่อนไขของความโปร่งใสในระบบที่ตัดสินเรื่องของนักเรียน

> ที่มา: PR #17

**บทเรียน** — ตัวเลขระดับบนต้องคำนวณจาก key set เดียวกับหมวดย่อย
ไม่งั้นยอดรวมกับรายละเอียดจะไม่ตรงกันและไม่มีใครรู้ว่าอันไหนถูก

**Migration:** 006

---

---

## [1.4.0] — 2026-08-27 — ระดับสูงกดรับเรื่องแทนหัวหน้าห้อง

**บริบท ณ ตอนนั้น** — มีเพียงหัวหน้าห้องที่กดรับเรื่องได้ ถ้าหัวหน้าห้องไม่ว่าง
เรื่องจะค้างแม้ประธานระดับหรือสภาอยู่พร้อม

**สิ่งที่ทำ**

- ระดับสูงกว่า (ประธานระดับ/สภา/แอดมิน) กดรับเรื่องแทนหัวหน้าห้องได้เลย

**ตัดสินใจเพราะ** — พีระมิดต้องไหลขึ้นได้ ไม่ใช่รอเจ้าของชั้นล่างเท่านั้น
แต่ต้องกันสองร่อง: รับเรื่องข้ามห้อง และครูที่ก้าวข้าม scope

> ที่มา: PR #16 และบทเรียนใน `docs/skills.md`

**พังแล้วแก้อย่างไร** — การเปิดให้ระดับสูงรับแทนทำให้เกิดคำถามว่า "แทนได้แค่ไหน"
ต้องตรวจทั้ง permission (ตำแหน่ง) และ scope (ห้อง/ระดับ) ไม่ใช่แค่ role

**บทเรียน** — permission กับ scope เป็นคนละชั้น: มีสิทธิ์ไม่ได้แปลว่าเห็นข้อมูลนั้น

**Migration:** ไม่มี

---

---

## [1.3.0] — 2026-08-26 — แก้ไขเรื่อง, คอมเมนต์ และหน้ารายการที่ค้นหาได้

**บริบท ณ ตอนนั้น** — เรื่องที่แจ้งแล้วแก้ไม่ได้เลย พิมพ์ผิดก็ต้องแจ้งใหม่
และหน้ารายการแสดงทั้งหมดโดยไม่มีแบ่งหน้า

**สิ่งที่ทำ**

- ผู้แจ้งแก้ไขเรื่องได้ + คอมเมนต์แบบ YouTube
- หน้ารายการเรื่อง — pagination + ค้นหาแบบคำต่อคำ + ปุ่มกรอง/เรียงลำดับ (Phase 2)

**ตัดสินใจเพราะ** — เรื่องหนึ่งควรมีบทสนทนาและแก้ไขรายละเอียดได้ โดยไม่ต้องสร้างใหม่
ส่วน pagination จำเป็นเพราะจำนวนเรื่องจะโตเกินหนึ่งหน้าจอแน่นอน

> ที่มา: PR #14–#15

**พังแล้วแก้อย่างไร**

- `COUNT(*) OVER()` อ่าน total จากแถวที่ return ทำให้หน้าว่างได้ total = 0 → นับแยก
- ค้นหา `ILIKE` ไม่ escape `%`/`_` ทำให้ค้นแล้วได้ทุกแถว
- dynamic SET ของ PATCH ต้องจอง `$1` ไว้ WHERE และ snapshot ชื่อต้อง fallback

**บทเรียน** — window function ไม่ได้แก้ปัญหา total เมื่อ offset เกินจำนวนแถว
และค่าที่ผู้ใช้พิมพ์ต้องถูก escape ก่อนใช้เป็น pattern

**Migration:** 005

---

---

## [1.2.0] — 2026-08-26 — Feat: ผู้แจ้งแก้ไขเรื่อง (Edit Issue) + คอมเมนต์แบบ YouTube

**สิ่งที่ทำ** — Feat: ผู้แจ้งแก้ไขเรื่อง (Edit Issue) + คอมเมนต์แบบ YouTube (PR #14 · commit `704b605`)

**Migration:** `005_issue_comments`

---

## [1.1.0] — 2026-08-23 — สถานะ "ถูกปัดตก"

**บริบท ณ ตอนนั้น** — มีเพียง `cancelled` ซึ่งแปลว่าผู้แจ้งยกเลิก
แต่เมื่อผู้ดูแลพิจารณาแล้วไม่รับ ก็ไม่รู้จะบันทึกอย่างไร

**สิ่งที่ทำ**

- เพิ่มสถานะ "ถูกปัดตก" (`rejected`) — ผู้ดูแลปัดตกแยกจากผู้แจ้งยกเลิก

**ตัดสินใจเพราะ** — ผู้กระทำต่างกัน (`cancelled` = ผู้แจ้ง, `rejected` = ผู้ดูแล)
การรวมเป็นสถานะเดียวทำให้สถิติและความรับผิดชอบผิด

> ที่มา: PR #13 และบทเรียนใน `docs/skills.md`

**บทเรียน** — การเพิ่มสถานะที่สามต้องแก้ `_STATUS_CONDITIONS` ที่เป็นจุดเดียว
นิยามว่าอะไรคือ "สถานะ" และต้องอัปเดตทุก query ที่ใช้เงื่อนไขนั้น

**Migration:** ไม่มี

---

---

## [1.0.0] — 2026-08-23 — Go-Live production

**บริบท ณ ตอนนั้น** — ระบบผ่านการใช้งานบน staging และพร้อมรับเรื่องจริง
แต่หน้า login ยังไม่นิ่งและยังไม่มี favicon/ไอคอน

**สิ่งที่ทำ**

- favicon และไอคอนแอป
- ปรับหน้า login หลายรอบจนเข้าที่
- ปรับฟอนต์ให้อ่านง่ายขึ้น

**ตัดสินใจเพราะ** — Go-Live คือจุดที่ระบบเริ่มมีผู้ใช้จริง จึงต้องเก็บรายละเอียด
ที่ผู้ใช้เห็นก่อน (หน้าแรก/ฟอนต์/ไอคอน) ไม่ใช่เพิ่มฟีเจอร์

> อนุมานจาก diff: งานในช่วงนี้เป็น UI polish ล้วน ไม่มี migration

**บทเรียน** — 1.0.0 ในที่นี้หมายถึง "พร้อมรับงานจริง" ตาม SemVer
ไม่ใช่ breaking change — เป็นข้อยกเว้นที่ต้องจำเมื่ออ่านประวัติย้อนหลัง

**Migration:** ไม่มี

---

# ยุคที่ 1 — ตั้งไข่และขึ้นระบบ (ส.ค. 2026)

> สองสัปดาห์แรกของระบบ: ตั้งโครง monorepo, จัดหมวดหมู่, ทำ import, เปลี่ยนชื่อ
> และวางระบบ deploy ที่ยังใช้อยู่จนถึงทุกวันนี้

---

---

## [0.7.7] — 2026-08-23 — Fix: Adjust login page

**สิ่งที่ทำ** — Fix: Adjust login page (main · commit `4d36fa9`)

**Migration:** ไม่มี

---

## [0.7.6] — 2026-08-23 — Add: favicon.png

**สิ่งที่ทำ** — Add: favicon.png (main · commit `016da14`)

**Migration:** ไม่มี

---

## [0.7.5] — 2026-08-23 — Fix: Adjust Font

**สิ่งที่ทำ** — Fix: Adjust Font (main · commit `e52cfee`)

**Migration:** ไม่มี

---

## [0.7.4] — 2026-08-23 — adjust login page

**สิ่งที่ทำ** — adjust login page (main · commit `a96c9f0`)

**Migration:** ไม่มี

---

## [0.7.3] — 2026-08-23 — adjust login page

**สิ่งที่ทำ** — adjust login page (main · commit `928fa8a`)

**Migration:** ไม่มี

---

## [0.7.2] — 2026-08-21 — Add: favicon.png

**สิ่งที่ทำ** — Add: favicon.png (main · commit `8c99525`)

**Migration:** ไม่มี

---

## [0.7.1] — 2026-08-18 — setup.sh, Traefik และ seed ผู้ดูแล

**บริบท ณ ตอนนั้น** — การ deploy ทำมือทีละคำสั่งและลืมง่าย
ยังไม่มีบัญชีผู้ดูแลระบบ และหน้าโปรไฟล์ยังใช้การ์ดเดิมที่ avatar ถูกไล่เงาทับ

**สิ่งที่ทำ**

- สคริปต์เริ่มระบบปุ่มเดียวจบ (`setup.sh`) + Traefik ตัวกลาง 1 เครื่อง 1 อัน
- seed users admin/ครูสภาอัตโนมัติ พร้อมบังคับเปลี่ยนรหัสครั้งแรก
- `sitemap.xml` สำหรับ Google Search
- รีดีไซน์โปรไฟล์แบบ Facebook + ปรับ UX มือถือ
- หน้าโปรไฟล์ — ชื่ออยู่บนพื้นขาวอ่านง่ายเสมอ + การ์ดเดียว cover/ตัวตน
- เพิ่ม footer ชื่อโรงเรียนทุกหน้า
- เอกสาร admin credentials และวิธีรีเซ็ตระบบใน readme

**ตัดสินใจเพราะ** — setup ที่ทำมือซ้ำ ๆ คือแหล่งของความผิดพลาด
จึงรวมเป็นสคริปต์เดียวที่อ่าน `.env` และสร้าง network/stack ให้ครบ
ส่วน Traefik เลือกเป็นตัวกลางหนึ่งตัวต่อเครื่อง เพราะหลาย environment
ต้องแชร์ port 80 เดียวกันผ่าน `traefik-public`
การ seed ผู้ดูแลจำเป็นเพราะระบบปิดรับสมัครเอง

> ที่มา: PR #9–#12 และ commit `5a2cb64`

**พังแล้วแก้อย่างไร**

- username ของ seed ยาวเกิน `student_id VARCHAR(10)` → แยกคอลัมน์/ตรวจความยาว
- `must_change_password` ค้างฝั่ง local ทำให้ redirect วน → เคลียร์หลังเปลี่ยนรหัสสำเร็จ
- avatar ถูก gradient cover ทับเพราะ `z-index` ใน stacking context เดียวกัน → จัดชั้น

**บทเรียน** — `docker stack deploy` ไม่อ่าน `.env` เอง และ top-level volume key
ใส่ตัวแปร `${ENV_NAME}` ไม่ได้ — ต้อง export ก่อนเรียก
และ seed ใน `init_db` ที่ใช้ `COUNT() == 0` จะ re-insert ตอน TestClient เปิด app

**Migration:** 004

---

---

## [0.7.0] — 2026-08-18 — feat: เพิ่ม footer ชื่อโรงเรียนทุกหน้าในระบบ (สภานักเรียน · พิริยาลัยจังหวัดแพร่ + ที่อยู่)

**สิ่งที่ทำ** — feat: เพิ่ม footer ชื่อโรงเรียนทุกหน้าในระบบ (สภานักเรียน · พิริยาลัยจังหวัดแพร่ + ที่อยู่) (main · commit `c8aa9ee`)

**Migration:** ไม่มี

---

## [0.6.5] — 2026-08-18 — Add: sitemap.xml for google search

**สิ่งที่ทำ** — Add: sitemap.xml for google search (PR #12 · commit `54faf45`)

**Migration:** ไม่มี

---

## [0.6.4] — 2026-08-18 — feat: สคริปต์เริ่มระบบปุ่มเดียวจบ (setup.sh) + Traefik ตัวกลาง 1 เครื่อง 1 อัน

**สิ่งที่ทำ** — feat: สคริปต์เริ่มระบบปุ่มเดียวจบ (setup.sh) + Traefik ตัวกลาง 1 เครื่อง 1 อัน (PR #11 · commit `2118127`)

**Migration:** ไม่มี

---

## [0.6.3] — 2026-08-18 — fix: หน้าโปรไฟล์ — ชื่ออยู่บนพื้นขาวอ่านง่ายเสมอ (เฉพาะ avatar ทับ cover) + การ์ดเดียว cover/ตัวตน + เอกสาร admin credentials & รีเซ็ตระบบใน readme

**สิ่งที่ทำ** — fix: หน้าโปรไฟล์ — ชื่ออยู่บนพื้นขาวอ่านง่ายเสมอ (เฉพาะ avatar ทับ cover) + การ์ดเดียว cover/ตัวตน + เอกสาร admin credentials & รีเซ็ตระบบใน readme (PR #10 · commit `04a5b42`)

**Migration:** ไม่มี

---

## [0.6.2] — 2026-08-18 — feat: ปรับ UX/UI มือถือ + รีดีไซน์โปรไฟล์แบบ FB + seed users admin/ครูสภาอัตโนมัติ

**สิ่งที่ทำ** — feat: ปรับ UX/UI มือถือ + รีดีไซน์โปรไฟล์แบบ FB + seed users admin/ครูสภาอัตโนมัติ (PR #9 · commit `1962e68`)

**Migration:** `004_must_change_password`

---

## [0.6.1] — 2026-08-18 — Update docker-compose.infra.yml

**สิ่งที่ทำ** — Update docker-compose.infra.yml (main · commit `0914ae5`)

**Migration:** ไม่มี

---

## [0.6.0] — 2026-08-17 — Rebrand PRSC Portal → PIRIvoice

**บริบท ณ ตอนนั้น** — ชื่อ PRSC Portal เป็นชื่อหน่วยงาน ไม่ใช่ชื่อผลิตภัณฑ์
และไม่สื่อว่าผู้ใช้คือนักเรียน

**สิ่งที่ทำ**

- Rebrand เป็น PIRIvoice (เสียงจากชาวพิริยาลัย) + SEO keywords

**ตัดสินใจเพราะ** — ชื่อต้องบอกว่าฟังเสียงใคร และต้องแยก "ชื่อที่โชว์"
ออกจาก "identifier ที่ผูกกับข้อมูล" เพื่อไม่ให้เปลี่ยนชื่อแล้วข้อมูลหลุด

> ที่มา: PR #8 และบทเรียนใน `docs/skills.md` เรื่อง rebrand

**บทเรียน** — การเปลี่ยนชื่อผลิตภัณฑ์ไม่ควรเปลี่ยน identifier ของข้อมูล
ถ้าจำเป็นต้องเปลี่ยน ให้ทำเป็น migration แยกพร้อม mapping

**Migration:** ไม่มี

---

---

## [0.5.2] — 2026-08-17 — นำเข้านักเรียนจาก Excel ผ่านคิว ARQ

**บริบท ณ ตอนนั้น** — การเพิ่มนักเรียนทำทีละคน และเริ่มมีไฟล์ Excel จากฝ่ายทะเบียน
การประมวลผลใน request ทำให้ timeout เมื่อไฟล์ใหญ่

**สิ่งที่ทำ**

- นำเข้านักเรียนจาก Excel แบบ queue ผ่าน ARQ Worker + ปิดช่องโหว่จาก review
- หน้าเว็บนำเข้านักเรียน — template + queue list + progress bar
- `init_db` รัน migrations ก่อนสร้าง index แก้ backend crash-loop บน staging
- import Excel ตัด `.0` ของรหัสนักเรียนที่เก็บเป็น float (`40000.0` → `40000`)

**ตัดสินใจเพราะ** — งานนานต้องออกจาก request และต้องกู้งานที่ค้างได้
จึงแยก upload (รับไฟล์) กับ start (เข้าคิว) เป็นสองขั้น เพื่อให้ผู้ใช้ตรวจไฟล์ก่อน
ส่วน worker มี recovery สำหรับงานที่ค้างเกินเวลา

> ที่มา: PR #4–#7 และ `backend/services/import_service.py`

**พังแล้วแก้อย่างไร**

- `init_db` สร้าง index ก่อน migration ทำให้ DB เก่า crash-loop → สลับลำดับ
- รหัสนักเรียนที่ Excel เก็บเป็น float กลายเป็น `40000.0` → normalize ก่อนใช้เป็น identifier
- ไฟล์ `.xls` รุ่นเก่า openpyxl อ่านไม่ได้ → จำกัด `.xlsx` ทั้ง frontend และ backend
- template ที่มีแถวตัวอย่างกลายเป็นช่องสร้าง account จริง → guard ที่ชั้น import

**บทเรียน** — `str(None)` ใน Python ได้ `"None"` ซึ่ง truthy
จึงต้องใช้ `or ""` ทุกครั้งเมื่อแปลงเซลล์ว่าง และงานที่ทำนานต้องมี progress ที่ไม่โกหก

**Migration:** 003

---

---

## [0.5.1] — 2026-08-17 — fix: init_db รัน migrations ก่อนสร้าง index (แก้ backend crash-loop บน staging) + UX หน้า import

**สิ่งที่ทำ** — fix: init_db รัน migrations ก่อนสร้าง index (แก้ backend crash-loop บน staging) + UX หน้า import (PR #6 · commit `ef8e66a`)

**Migration:** ไม่มี

---

## [0.5.0] — 2026-08-17 — feat: หน้าเว็บนำเข้านักเรียนจาก Excel (Template + Queue List + Progress bar)

**สิ่งที่ทำ** — feat: หน้าเว็บนำเข้านักเรียนจาก Excel (Template + Queue List + Progress bar) (PR #5 · commit `9dae214`)

**Migration:** ไม่มี

---

## [0.4.0] — 2026-08-17 — feat: นำเข้านักเรียนจาก Excel แบบ Queue (ARQ Worker) + ปิดช่องโหว่ review

**สิ่งที่ทำ** — feat: นำเข้านักเรียนจาก Excel แบบ Queue (ARQ Worker) + ปิดช่องโหว่ review (PR #4 · commit `649f0e0`)

**Migration:** `003_student_import_jobs`

---

## [0.3.1] — 2026-08-17 — Dashboard 3 หมวดหลัก

**บริบท ณ ตอนนั้น** — Dashboard เพิ่งเริ่มมี แต่ตัวกรองยังหยาบและ scope ของครู
ยังกว้างเกินไป จนครูเห็นภาพรวมทั้งโรงเรียนทั้งที่ควรเห็นแค่ระดับชั้น

**สิ่งที่ทำ**

- Dashboard 3 หมวดหลักแบบละเอียด + ตัวกรองหมวดย่อย
- แก้ security scope ของครู + ปิด review findings
- Fail-closed dashboard scope + กัน trend นับหมวดนอก config
- ทดสอบ 20/20

**ตัดสินใจเพราะ** — ครูที่ยังไม่มี `staff_level` ต้องได้ scope `none` ไม่ใช่ `pyramid`
เพราะการเดาสิทธิ์ให้กว้างขึ้นคือช่องโหว่ที่อันตราย
และ trend ต้องนับเฉพาะหมวดที่อยู่ใน config เพื่อให้ยอดรวมตรงกับรายละเอียด

> ที่มา: commits `c4fc7d0`, `f936df3` และ PR #2–#3

**บทเรียน** — ค่า default ของ scope ต้องเป็น "น้อยที่สุด" (fail closed)
ไม่ใช่ "มากที่สุดที่ยังไม่พัง" และตัวเลขระดับบนต้องมาจาก key set เดียวกับหมวดย่อย

**Migration:** ไม่มี

---

---

## [0.3.0] — 2026-08-16 — feat: Dashboard 3 หมวดหลัก + แก้ scope ครู (security) + ทดสอบ 20/20

**สิ่งที่ทำ** — feat: Dashboard 3 หมวดหลัก + แก้ scope ครู (security) + ทดสอบ 20/20 (PR #2 · commit `8f621e9`)

**Migration:** ไม่มี

---

## [0.2.0] — 2026-08-16 — รื้อหมวดหมู่เป็น 3 หมวด และ RBAC ตามระดับชั้น

**บริบท ณ ตอนนั้น** — โครงแรกมีหมวดหมู่หลายแบบปนกัน และสิทธิ์เป็นแบบ role กว้าง ๆ
ทำให้ dashboard และสถิติจับกลุ่มยาก

**สิ่งที่ทำ**

- รื้อหมวดหมู่เป็น 3 หมวดหลัก + RBAC ครูสภา/แอดมิน/ครูทั่วไปแบบ level-scoped
- แก้บั๊ก add students
- แก้ domain, env frontend และ volumes ของ Docker

**ตัดสินใจเพราะ** — 3 หมวดทำให้ dashboard มีแกนที่เสถียรและสถิติเทียบกันได้
ส่วน RBAC ตามระดับชั้นตรงกับโครงโรงเรียนจริง (ครูดูแลเฉพาะชั้นที่รับผิดชอบ)

> ที่มา: PR #1 และชื่อ commit `d8c3635`

**บทเรียน** — role → permissions ต้องมาจาก `config/roles.json` ไม่ใช่ hardcode ใน DB
และ visibility ของพีระมิดคือ "มองลง" ไม่ใช่เห็นแค่ระดับตัวเอง

**Migration:** 001–002

---

---

## [0.1.6] — 2026-08-16 — Fix: add students bug

**สิ่งที่ทำ** — Fix: add students bug (main · commit `15c664c`)

**Migration:** ไม่มี

---

## [0.1.5] — 2026-08-16 — edit excel

**สิ่งที่ทำ** — edit excel (main · commit `251df81`)

**Migration:** ไม่มี

---

## [0.1.4] — 2026-08-15 — edit domain

**สิ่งที่ทำ** — edit domain (main · commit `cb46a15`)

**Migration:** ไม่มี

---

## [0.1.3] — 2026-08-09 — Fix: domain

**สิ่งที่ทำ** — Fix: domain (main · commit `c219c3c`)

**Migration:** ไม่มี

---

## [0.1.2] — 2026-08-09 — edit env frontend

**สิ่งที่ทำ** — edit env frontend (main · commit `d5224af`)

**Migration:** ไม่มี

---

## [0.1.1] — 2026-08-09 — edit volumes

**สิ่งที่ทำ** — edit volumes (main · commit `1785290`)

**Migration:** ไม่มี

---

## [0.1.0] — 2026-08-08 — ตั้งโครง monorepo

**บริบท ณ ตอนนั้น** — เริ่มจากศูนย์ ยังไม่มีโค้ด ไม่มีโดเมน และไม่มีฐานข้อมูล

**สิ่งที่ทำ**

- ตั้งโครง monorepo — backend FastAPI + frontend Vue 3 + Docker Compose
- ตั้งค่า `.env` และ build context ของ frontend/backend
- ตั้งโดเมนและ reverse proxy
- เตรียมนำเข้านักเรียนจาก Excel
- แก้บั๊ก add students

**ตัดสินใจเพราะ** — เลือก monorepo เพราะ backend และ frontend เปลี่ยนพร้อมกันบ่อย
และการแยก repo จะทำให้ PR ข้ามชั้นทำไม่ได้
backend เป็นเจ้าของฐานข้อมูลแต่เพียงผู้เดียว ส่วน frontend คุยผ่าน API เท่านั้น

> อนุมานจากโครงสร้างที่ commit แรกวางไว้ (99 ไฟล์ 15,377 บรรทัด)

**บทเรียน** — commit แรกที่รวมทุกอย่างไว้ก้อนเดียวทำให้ย้อนอ่านประวัติแทบไม่ได้
ภายหลังจึงต้องแยกชั้นและเขียนเอกสารกำกับทุกครั้งที่เปลี่ยนโครงสร้าง

**Migration:** ไม่มี

---

[Unreleased]: https://github.com/piriyalai-dev/pirivoice/compare/v2.31.2...HEAD
[2.31.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.31.1...v2.31.2
[2.31.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.31.0...v2.31.1
[2.31.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.30.0...v2.31.0
[2.30.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.29.0...v2.30.0
[2.29.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.28.0...v2.29.0
[2.28.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.27.1...v2.28.0
[2.27.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.27.0...v2.27.1
[2.27.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.26.0...v2.27.0
[2.26.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.25.2...v2.26.0
[2.25.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.25.1...v2.25.2
[2.25.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.25.0...v2.25.1
[2.25.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.24.0...v2.25.0
[2.24.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.23.4...v2.24.0
[2.23.4]: https://github.com/piriyalai-dev/pirivoice/compare/v2.23.3...v2.23.4
[2.23.3]: https://github.com/piriyalai-dev/pirivoice/compare/v2.23.2...v2.23.3
[2.23.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.23.1...v2.23.2
[2.23.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.23.0...v2.23.1
[2.23.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.22.1...v2.23.0
[2.22.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.22.0...v2.22.1
[2.22.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.21.6...v2.22.0
[2.21.6]: https://github.com/piriyalai-dev/pirivoice/compare/v2.21.5...v2.21.6
[2.21.5]: https://github.com/piriyalai-dev/pirivoice/compare/v2.21.4...v2.21.5
[2.21.4]: https://github.com/piriyalai-dev/pirivoice/compare/v2.21.3...v2.21.4
[2.21.3]: https://github.com/piriyalai-dev/pirivoice/compare/v2.21.2...v2.21.3
[2.21.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.21.1...v2.21.2
[2.21.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.21.0...v2.21.1
[2.21.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.20.0...v2.21.0
[2.20.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.19.2...v2.20.0
[2.19.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.19.1...v2.19.2
[2.19.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.19.0...v2.19.1
[2.19.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.18.0...v2.19.0
[2.18.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.17.0...v2.18.0
[2.17.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.16.0...v2.17.0
[2.16.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.26...v2.16.0
[2.15.26]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.25...v2.15.26
[2.15.25]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.24...v2.15.25
[2.15.24]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.23...v2.15.24
[2.15.23]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.22...v2.15.23
[2.15.22]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.21...v2.15.22
[2.15.21]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.20...v2.15.21
[2.15.20]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.19...v2.15.20
[2.15.19]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.18...v2.15.19
[2.15.18]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.17...v2.15.18
[2.15.17]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.16...v2.15.17
[2.15.16]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.15...v2.15.16
[2.15.15]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.14...v2.15.15
[2.15.14]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.13...v2.15.14
[2.15.13]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.12...v2.15.13
[2.15.12]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.11...v2.15.12
[2.15.11]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.10...v2.15.11
[2.15.10]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.9...v2.15.10
[2.15.9]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.8...v2.15.9
[2.15.8]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.7...v2.15.8
[2.15.7]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.6...v2.15.7
[2.15.6]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.5...v2.15.6
[2.15.5]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.4...v2.15.5
[2.15.4]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.3...v2.15.4
[2.15.3]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.2...v2.15.3
[2.15.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.1...v2.15.2
[2.15.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.15.0...v2.15.1
[2.15.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.14.2...v2.15.0
[2.14.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.14.1...v2.14.2
[2.14.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.14.0...v2.14.1
[2.14.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.13.3...v2.14.0
[2.13.3]: https://github.com/piriyalai-dev/pirivoice/compare/v2.13.2...v2.13.3
[2.13.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.13.1...v2.13.2
[2.13.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.13.0...v2.13.1
[2.13.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.12.0...v2.13.0
[2.12.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.11.0...v2.12.0
[2.11.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.10.0...v2.11.0
[2.10.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.9.0...v2.10.0
[2.9.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.8.0...v2.9.0
[2.8.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.7.3...v2.8.0
[2.7.3]: https://github.com/piriyalai-dev/pirivoice/compare/v2.7.2...v2.7.3
[2.7.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.7.1...v2.7.2
[2.7.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.7.0...v2.7.1
[2.7.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.6.0...v2.7.0
[2.6.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.5.5...v2.6.0
[2.5.5]: https://github.com/piriyalai-dev/pirivoice/compare/v2.5.4...v2.5.5
[2.5.4]: https://github.com/piriyalai-dev/pirivoice/compare/v2.5.3...v2.5.4
[2.5.3]: https://github.com/piriyalai-dev/pirivoice/compare/v2.5.2...v2.5.3
[2.5.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.5.1...v2.5.2
[2.5.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.5.0...v2.5.1
[2.5.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.4.4...v2.5.0
[2.4.4]: https://github.com/piriyalai-dev/pirivoice/compare/v2.4.3...v2.4.4
[2.4.3]: https://github.com/piriyalai-dev/pirivoice/compare/v2.4.2...v2.4.3
[2.4.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.4.1...v2.4.2
[2.4.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.4.0...v2.4.1
[2.4.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.8...v2.4.0
[2.3.8]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.7...v2.3.8
[2.3.7]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.6...v2.3.7
[2.3.6]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.5...v2.3.6
[2.3.5]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.4...v2.3.5
[2.3.4]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.3...v2.3.4
[2.3.3]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.2...v2.3.3
[2.3.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.1...v2.3.2
[2.3.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.3.0...v2.3.1
[2.3.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.2.2...v2.3.0
[2.2.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.2.1...v2.2.2
[2.2.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.1.2...v2.2.0
[2.1.2]: https://github.com/piriyalai-dev/pirivoice/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/piriyalai-dev/pirivoice/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/piriyalai-dev/pirivoice/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.39.0...v2.0.0
[1.39.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.38.0...v1.39.0
[1.38.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.37.2...v1.38.0
[1.37.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.37.1...v1.37.2
[1.37.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.37.0...v1.37.1
[1.37.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.36.0...v1.37.0
[1.36.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.35.0...v1.36.0
[1.35.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.34.1...v1.35.0
[1.34.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.34.0...v1.34.1
[1.34.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.33.0...v1.34.0
[1.33.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.25...v1.33.0
[1.32.25]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.24...v1.32.25
[1.32.24]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.23...v1.32.24
[1.32.23]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.22...v1.32.23
[1.32.22]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.21...v1.32.22
[1.32.21]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.20...v1.32.21
[1.32.20]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.19...v1.32.20
[1.32.19]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.18...v1.32.19
[1.32.18]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.17...v1.32.18
[1.32.17]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.16...v1.32.17
[1.32.16]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.15...v1.32.16
[1.32.15]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.14...v1.32.15
[1.32.14]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.13...v1.32.14
[1.32.13]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.12...v1.32.13
[1.32.12]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.11...v1.32.12
[1.32.11]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.10...v1.32.11
[1.32.10]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.9...v1.32.10
[1.32.9]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.8...v1.32.9
[1.32.8]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.7...v1.32.8
[1.32.7]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.6...v1.32.7
[1.32.6]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.5...v1.32.6
[1.32.5]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.4...v1.32.5
[1.32.4]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.3...v1.32.4
[1.32.3]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.2...v1.32.3
[1.32.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.1...v1.32.2
[1.32.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.32.0...v1.32.1
[1.32.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.17...v1.32.0
[1.31.17]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.16...v1.31.17
[1.31.16]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.15...v1.31.16
[1.31.15]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.14...v1.31.15
[1.31.14]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.13...v1.31.14
[1.31.13]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.12...v1.31.13
[1.31.12]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.11...v1.31.12
[1.31.11]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.10...v1.31.11
[1.31.10]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.9...v1.31.10
[1.31.9]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.8...v1.31.9
[1.31.8]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.7...v1.31.8
[1.31.7]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.6...v1.31.7
[1.31.6]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.5...v1.31.6
[1.31.5]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.4...v1.31.5
[1.31.4]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.3...v1.31.4
[1.31.3]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.2...v1.31.3
[1.31.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.1...v1.31.2
[1.31.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.31.0...v1.31.1
[1.31.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.30.2...v1.31.0
[1.30.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.30.1...v1.30.2
[1.30.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.30.0...v1.30.1
[1.30.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.29.1...v1.30.0
[1.29.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.29.0...v1.29.1
[1.29.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.28.2...v1.29.0
[1.28.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.28.1...v1.28.2
[1.28.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.28.0...v1.28.1
[1.28.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.27.0...v1.28.0
[1.27.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.26.0...v1.27.0
[1.26.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.25.0...v1.26.0
[1.25.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.24.2...v1.25.0
[1.24.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.24.1...v1.24.2
[1.24.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.24.0...v1.24.1
[1.24.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.23.2...v1.24.0
[1.23.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.23.1...v1.23.2
[1.23.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.23.0...v1.23.1
[1.23.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.22.4...v1.23.0
[1.22.4]: https://github.com/piriyalai-dev/pirivoice/compare/v1.22.3...v1.22.4
[1.22.3]: https://github.com/piriyalai-dev/pirivoice/compare/v1.22.2...v1.22.3
[1.22.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.22.1...v1.22.2
[1.22.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.22.0...v1.22.1
[1.22.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.21.1...v1.22.0
[1.21.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.21.0...v1.21.1
[1.21.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.20.3...v1.21.0
[1.20.3]: https://github.com/piriyalai-dev/pirivoice/compare/v1.20.2...v1.20.3
[1.20.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.20.1...v1.20.2
[1.20.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.20.0...v1.20.1
[1.20.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.19.0...v1.20.0
[1.19.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.18.1...v1.19.0
[1.18.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.18.0...v1.18.1
[1.18.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.17.2...v1.18.0
[1.17.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.17.1...v1.17.2
[1.17.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.17.0...v1.17.1
[1.17.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.16.1...v1.17.0
[1.16.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.16.0...v1.16.1
[1.16.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.15.2...v1.16.0
[1.15.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.15.1...v1.15.2
[1.15.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.15.0...v1.15.1
[1.15.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.14.3...v1.15.0
[1.14.3]: https://github.com/piriyalai-dev/pirivoice/compare/v1.14.2...v1.14.3
[1.14.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.14.1...v1.14.2
[1.14.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.14.0...v1.14.1
[1.14.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.9...v1.14.0
[1.13.9]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.8...v1.13.9
[1.13.8]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.7...v1.13.8
[1.13.7]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.6...v1.13.7
[1.13.6]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.5...v1.13.6
[1.13.5]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.4...v1.13.5
[1.13.4]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.3...v1.13.4
[1.13.3]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.2...v1.13.3
[1.13.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.1...v1.13.2
[1.13.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.13.0...v1.13.1
[1.13.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.11.2...v1.12.0
[1.11.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.11.1...v1.11.2
[1.11.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.11.0...v1.11.1
[1.11.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.9.5...v1.10.0
[1.9.5]: https://github.com/piriyalai-dev/pirivoice/compare/v1.9.4...v1.9.5
[1.9.4]: https://github.com/piriyalai-dev/pirivoice/compare/v1.9.3...v1.9.4
[1.9.3]: https://github.com/piriyalai-dev/pirivoice/compare/v1.9.2...v1.9.3
[1.9.2]: https://github.com/piriyalai-dev/pirivoice/compare/v1.9.1...v1.9.2
[1.9.1]: https://github.com/piriyalai-dev/pirivoice/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/piriyalai-dev/pirivoice/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/piriyalai-dev/pirivoice/compare/v0.7.7...v1.0.0
[0.7.7]: https://github.com/piriyalai-dev/pirivoice/compare/v0.7.6...v0.7.7
[0.7.6]: https://github.com/piriyalai-dev/pirivoice/compare/v0.7.5...v0.7.6
[0.7.5]: https://github.com/piriyalai-dev/pirivoice/compare/v0.7.4...v0.7.5
[0.7.4]: https://github.com/piriyalai-dev/pirivoice/compare/v0.7.3...v0.7.4
[0.7.3]: https://github.com/piriyalai-dev/pirivoice/compare/v0.7.2...v0.7.3
[0.7.2]: https://github.com/piriyalai-dev/pirivoice/compare/v0.7.1...v0.7.2
[0.7.1]: https://github.com/piriyalai-dev/pirivoice/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/piriyalai-dev/pirivoice/compare/v0.6.5...v0.7.0
[0.6.5]: https://github.com/piriyalai-dev/pirivoice/compare/v0.6.4...v0.6.5
[0.6.4]: https://github.com/piriyalai-dev/pirivoice/compare/v0.6.3...v0.6.4
[0.6.3]: https://github.com/piriyalai-dev/pirivoice/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/piriyalai-dev/pirivoice/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/piriyalai-dev/pirivoice/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/piriyalai-dev/pirivoice/compare/v0.5.2...v0.6.0
[0.5.2]: https://github.com/piriyalai-dev/pirivoice/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/piriyalai-dev/pirivoice/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/piriyalai-dev/pirivoice/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/piriyalai-dev/pirivoice/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/piriyalai-dev/pirivoice/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/piriyalai-dev/pirivoice/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/piriyalai-dev/pirivoice/compare/v0.1.6...v0.2.0
[0.1.6]: https://github.com/piriyalai-dev/pirivoice/compare/v0.1.5...v0.1.6
[0.1.5]: https://github.com/piriyalai-dev/pirivoice/compare/v0.1.4...v0.1.5
[0.1.4]: https://github.com/piriyalai-dev/pirivoice/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/piriyalai-dev/pirivoice/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/piriyalai-dev/pirivoice/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/piriyalai-dev/pirivoice/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/piriyalai-dev/pirivoice/releases/tag/v0.1.0
