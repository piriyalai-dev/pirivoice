import os
from typing import Literal, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    OPS_ACTIVITY_CAPTURE_ENABLED: bool = False
    PROJECT_NAME: str = "PIRIvoice API (ระบบรับฟังความคิดเห็นและปัญหาสภานักเรียน)"
    PROJECT_VERSION: str = "2.31.2"
    # commit ที่ build image นี้ — ส่งมาจาก build arg ใน pull_all.sh / setup.sh
    # ค่า default "unknown" คือกรณีรัน dev ในเครื่องโดยไม่ build ผ่าน Docker
    GIT_SHA: str = "unknown"

    DATABASE_URL: str
    API_KEY: str
    SECRET_KEY: str
    SUPER_ADMIN_ID: int = 0

    # Ops Live Logs require an explicit environment because each DB is one scope.
    LIVE_LOGS_ENABLED: bool = False
    LIVE_LOGS_ENVIRONMENT: Literal["production", "staging", "development"] | None = None

    LIVE_LOGS_PIXEL_ORIGIN: str = ""
    LIVE_LOGS_PIXEL_DELEGATION_SECRET: str = ""
    LIVE_LOGS_PIXEL_VIEWERS: set[int] = set()
    LIVE_LOGS_PIXEL_LINKED_AUDIT_VIEWERS: bool = False
    LIVE_LOGS_PLATFORM_VIEWERS: set[int] = set()

    # JWT Settings
    JWT_SECRET: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 43200  # 30 days

    # Redis (สำหรับ event/notification — อาจยังไม่ใช้ใน v1 แต่ config ให้พร้อม)
    REDIS_URL: str = ""

    # Queue Import นักเรียนจาก Excel (ARQ Worker)
    # - IMPORT_STORAGE_DIR: โฟลเดอร์เก็บไฟล์ .xlsx ที่อัปโหลด (shared volume ระหว่าง backend + worker)
    #   ใน Docker = /data/imports (mount จาก docker-compose.app.yml) ; dev ในเครื่อง = ตั้งเองใน .env
    IMPORT_STORAGE_DIR: str = "/data/imports"
    # จำกัดขนาดไฟล์ Excel ที่รับอัปโหลด (MB) — ป้องกันไฟล์ยักษ์ลาก worker
    IMPORT_FILE_SIZE_LIMIT_MB: int = 10
    # จำนวนแถวต่อ 1 batch เมื่อ worker ทยอย insert (คุมหน่วยความจำ + ความถี่ของการ update progress)
    IMPORT_BATCH_SIZE: int = 50
    # จำนวนแถวสูงสุดต่อไฟล์ (กันไฟล์ยักษ์ลาก worker นานเป็นชั่วโมง — DoS)
    IMPORT_MAX_ROWS: int = 5000
    # อายุงานค้าง (นาที) ที่ worker กู้คืนตอนเริ่มต้น — PROCESSING/QUEUED ค้างเกินนี้ → reset กลับ QUEUED
    IMPORT_RECOVERY_STALE_MINUTES: int = 35

    # ============================================================
    # 🖼️ รูปภาพของเรื่อง (issue images) — Phase 1
    # ------------------------------------------------------------
    # เก็บไฟล์บน named volume `${ENV_NAME}_media_data` (shared ระหว่าง backend 3 replica)
    # ⚠️ local driver ผูกกับ node เดียว — ถ้าวันหน้าขยาย multi-node ต้องย้ายไป S3/R2
    #    (service เรียกผ่าน `core/media` interface จึงเปลี่ยน backend ได้โดยไม่แตะ service)
    # ============================================================
    MEDIA_STORAGE_BACKEND: str = "local"
    MEDIA_STORAGE_DIR: str = "/data/media"
    # ขนาดไฟล์ต้นทางที่รับได้ (MB) — ตรวจก่อนย่อ/แปลง
    MEDIA_IMAGE_SIZE_LIMIT_MB: int = 10
    # จำนวนรูปสูงสุดต่อเรื่อง แยกตามชนิด (ผู้แจ้ง = report · ผู้รับงาน = progress)
    MEDIA_MAX_REPORT_IMAGES: int = 3
    MEDIA_MAX_PROGRESS_IMAGES: int = 3
    # จำนวนไฟล์ต่อ 1 request (ผู้ใช้เลือกพร้อมกันได้สูงสุดเท่านี้)
    MEDIA_MAX_UPLOAD_PER_REQUEST: int = 3
    # เพดานอัปโหลดต่อผู้ใช้ต่อชั่วโมง (กันสแปม/เผลออัปซ้ำ — รองรับโพสต์ละ 50 รูป)
    MEDIA_MAX_UPLOAD_PER_HOUR: int = 120
    # ขนาดผลลัพธ์: ย่อด้านยาวสุด 1600px, thumbnail 480px, WebP quality 80
    MEDIA_MAX_DIMENSION: int = 1600
    MEDIA_MIN_DIMENSION: int = 64
    MEDIA_THUMB_DIMENSION: int = 480
    MEDIA_WEBP_QUALITY: int = 88
    # Signed URL: อายุ 15 นาที และปัด exp เป็นรอบ 5 นาที เพื่อให้ URL เดิมซ้ำได้ในหน้าต่างสั้นๆ
    MEDIA_URL_SIGNING_TTL_SECONDS: int = 900
    MEDIA_URL_EXP_ROUND_SECONDS: int = 300
    # Read receipt: เปิดซ้ำภายในกี่นาทีไม่เพิ่ม view_count
    MEDIA_VIEW_DEDUPE_MINUTES: int = 10
    # soft-deleted image เก็บไฟล์บนดิสก์ไว้นานเท่าไรก่อน purge
    MEDIA_PURGE_AFTER_DAYS: int = 30
    # ------------------------------------------------------------
    # รูปภาพกลาง (media_images) — เพดานจำนวนรูปต่อเจ้าของ แยกตามชนิดรูป
    #   cover     = ภาพปกกิจกรรม (1 รูป) · board = รูปโพสต์บอร์ด PIRI (สูงสุด 50 รูป)
    #   attachment = รูปในคอมเมนต์บอร์ด / รูปประกาศ
    #   avatar    = รูปโปรไฟล์
    # ⚠️ ค่า = 1 ⇒ "เปลี่ยนรูป" แทนที่ของเดิมอัตโนมัติ (ดู services/media_policies.py)
    MEDIA_MAX_BOARD_IMAGES: int = 50
    MEDIA_MAX_COVER_IMAGES: int = 1
    MEDIA_MAX_ATTACHMENT_IMAGES: int = 1
    MEDIA_MAX_AVATAR_IMAGES: int = 1

    # Seed users (admin/ครูสภา/ประธานสภา) ตอนเปิดระบบครั้งแรก — ไฟล์เก็บ username+รหัสชั่วคราว
    SEED_CREDENTIALS_FILE: str = "default_admin_credentials.txt"

    # ============================================================
    # 🔔 Web Push (A3)
    # ============================================================
    # ⭐ **ทุกตัวมี default — dev/test รันได้โดยไม่ต้องมีคีย์** และ `.env` ที่ยังไม่ตั้ง
    #    จะไม่ทำให้ระบบล่ม (pydantic-settings จะ raise ถ้าไม่มี default)
    #
    # ⚠️ **`VAPID_PUBLIC_KEY` ว่าง = ปิด push ทั้งระบบ** (in-app ยังทำงานปกติ)
    #    นี่คือ **สวิตช์ปิดฉุกเฉินที่ไม่ต้อง deploy** — ถ้า push เริ่มสร้างปัญหา
    #    (สแปมนักเรียน / ปลายทางล่ม / ค่าใช้จ่าย) ให้ลบค่าสองตัวนี้ออกจาก `.env`
    #    แล้ว `docker service update --force` ⇒ worker จะ mark outbox เป็น
    #    `vapid-not-configured` แล้วหยุดยิง (ไม่ใช่ปล่อยให้คิวโตไม่หยุด)
    VAPID_PUBLIC_KEY: str = ""
    # ⚠️ **rotate private key = subscription เดิมทั้งหมดใช้ไม่ได้ทันที** (เบราว์เซอร์ผูก
    #    subscription กับ public key ตอน subscribe) ⇒ ต้อง
    #    `DELETE FROM push_subscriptions;` แล้วให้นักเรียนกดเปิด push ใหม่ทุกคน
    VAPID_PRIVATE_KEY: str = ""
    # `sub` claim ของ VAPID JWT — RFC 8292 บังคับให้เป็น `mailto:` หรือ URL
    # ⚠️ `py_vapid` **validate รูปแบบนี้** และจะ raise ถ้าไม่ใช่ (ไม่ใช่แค่เตือน)
    VAPID_SUBJECT: str = "mailto:admin@example.com"
    # จำนวน outbox แถวที่ claim ต่อ **รอบย่อย** — คุมหน่วยความจำและขนาด batch
    # (1 รอบของ worker ระบายได้หลายรอบย่อย — ดู `PUSH_DRAIN_SECONDS`)
    PUSH_BATCH_SIZE: int = 100
    # ⏱️ **จังหวะส่งของ worker (วินาที)** — ลูปในโปรเซสเอง ไม่พึ่ง ARQ cron
    #    🚨 อย่าไปเพิ่มค่านี้เพื่อ "ประหยัด" — คิวว่างคือคิวรีเดียวบน partial index
    #       ที่แทบไม่มีต้นทุน และค่านี้คือ **เวลาตอบสนองจริง** ที่ผู้ใช้รู้สึก
    #    ⚠️ **ทำไมไม่ใช้ ARQ cron เป็นตัวกำหนดจังหวะ** (วัดจากของจริง 28 ก.ย. 2026):
    #       ARQ ตัดสินใจยิง cron จาก "heartbeat ที่ตกลงในหน้าต่าง 1 วินาทีก่อนถึงกำหนด"
    #       และ `run_cron` **ไล่ตามได้ทีละรอบ** ⇒ พอ heartbeat ห่างเกิน 1 วิ (วัดได้
    #       141 วิ!) `next_run` จะตกหลังนาฬิกาจริงแล้ว **ตามไม่ทันตลอดไป**
    #       ผลคือรอบที่ออกแบบไว้ 20 วิ กลายเป็น ~150 วิ โดยไม่มี error ให้เห็น
    #       ⇒ ลูปนี้ทำให้ **อัตราส่งไม่ขึ้นกับความถี่ของ cron อีกต่อไป**
    PUSH_TICK_SECONDS: float = 5.0
    # ⏱️ งบเวลาต่อ 1 รอบ (cron tick หรือลูป) — ระบายซ้ำจนคิวว่างหรือหมดงบ
    #    🚨 **ต้องน้อยกว่า `job_timeout` (120 วิ) มาก** ไม่งั้นงานถูกตัดกลางคัน
    #       แล้วแถวที่ claim ไว้จะค้างจน `PUSH_RECOVER_MINUTES` มากู้ (ช้าไป 5 นาที)
    PUSH_DRAIN_SECONDS: float = 45.0
    # เพดานการลองใหม่ก่อนทิ้ง — 5 ครั้งด้วย exponential backoff (30, 60, 120, 240, 480 วิ)
    PUSH_MAX_ATTEMPTS: int = 5
    # ⏰ **ด่านกัน push storm**: ถ้า worker ล่มไป 3 ชม. แล้วกลับมา คิวจะสะสมแจ้งเตือน
    #    เก่าหลายพันรายการพร้อมกัน ⇒ ผู้ใช้ได้ push พรวดเดียวทั้งหน้าจอ
    #    เกินอายุนี้ = mark processed ทันทีโดยไม่ส่ง (`last_error = 'stale'`)
    PUSH_MAX_AGE_MINUTES: int = 15
    # ⏱️ **ด่านกู้แถวที่ worker ตายกลางคัน** — แถวที่ถูก claim แล้วค้าง (`processing_at`
    #    ไม่เป็น NULL) จะไม่มีวันถูกหยิบอีก ถ้าไม่มีตัวนี้มากู้
    #    🚨 **ต้องน้อยกว่า `PUSH_MAX_AGE_MINUTES` เสมอ** ไม่งั้นแถวที่กู้คืนมาจะถูก
    #       mark stale ทันทีในรอบเดียวกัน ⇒ ด่านนี้ไม่ได้ช่วยให้ push ถึงมือใครเลย
    #    ที่มา: worker `job_timeout = 120` วินาที ⇒ ค้างเกิน 5 นาที = ตายแน่นอน
    PUSH_RECOVER_MINUTES: int = 5
    # เก็บแถว outbox ที่ processed แล้วกี่วัน (คิวที่ยังไม่ processed **ไม่ถูกลบ**)
    PUSH_RETENTION_DAYS: int = 7
    # จำนวน HTTP request ที่ยิงพร้อมกัน — fanout 1,000 คนต้องมีเพดาน ไม่งั้นเปิด
    # connection ออกไป 1,000 เส้นพร้อมกัน (และ FCM จะตอบ 429 กลับมา)
    PUSH_SEND_CONCURRENCY: int = 20
    # TTL ของ push message (วินาที) — บอกปลายทางว่า "ถ้าไม่ออนไลน์ เก็บไว้กี่วิ"
    # 3600 = 1 ชม. ตรงกับ `PUSH_MAX_AGE_MINUTES` เชิงแนวคิด (ไม่ส่งของเก่าเกิน 1 ชม.)
    PUSH_TTL_SECONDS: int = 3600
    # 🚨 **`Urgency` header (RFC 8030 §5.3)** — ตัวตัดสินว่า "เด้งเดี๋ยวนี้" หรือ "เด้งตอนว่าง"
    #    ค่าที่ใช้ได้: `very-low` | `low` | `normal` | `high` (ไม่ส่ง = `normal`)
    #    ⚠️ **`normal` บน Android/FCM = ปลายทาง *เลื่อน* การส่งได้** จนกว่าเครื่องจะตื่น
    #       ⇒ อาการที่เห็นจริง: ปิดแอพอยู่ไม่เด้ง พอเปิดแอพทีเดียวเด้งมาทั้งกองเก่า
    #       (ไม่ใช่บั๊กของเรา — เป็นการประหยัดแบตของระบบปฏิบัติการ)
    #    ⇒ `high` = FCM ตื่นเครื่องทันที / APNs ส่งแบบ immediate
    #    · ลดเป็น `normal` ได้ถ้าโรงเรียนบ่นว่าเปลืองแบต (ยอมแลกกับความหน่วง)
    PUSH_URGENCY: str = "high"

    # ============================================================
    # 📡 Notification stream (SSE) — migration 020
    # ------------------------------------------------------------
    # คนละเรื่องกับ PUSH_* ทั้งหมด: PUSH_* = "ปิดแอพอยู่ก็ยังเด้ง" (ผ่าน FCM/APNs)
    # ส่วนนี้ = "เปิดแอพอยู่ badge ต้องขยับทันที" (ผ่าน Postgres LISTEN/NOTIFY)
    # ============================================================
    # ชื่อ channel ของ Postgres NOTIFY — ต้องตรงกับที่ trigger ใน migration 020 ยิง
    # ⚠️ เปลี่ยนค่านี้ **ต้องแก้ทั้งสองที่** (ที่นี่ + ไฟล์ migration) ไม่งั้นเงียบทั้งระบบ
    #    โดยไม่มี error: LISTEN ค้างอยู่บน channel ที่ไม่มีใครส่งมา
    NOTIFY_CHANNEL: str = "piri_notifications"
    # ⏱️ ส่ง comment `: ping` ทุกกี่วินาที
    #    **จำเป็น ไม่ใช่ของประดับ** — proxy (Traefik/Cloudflare) ตัด connection ที่เงียบ
    #    ทิ้งได้ตามใจ และ Cloudflare มีเพดานเวลารอ origin ด้วย ⇒ 20 วิ เผื่อไว้พอสมควร
    #    (สั้นเกินไป = เปลือง · ยาวเกินไป = ถูกตัดโดยที่ client ไม่รู้ตัว)
    STREAM_HEARTBEAT_SECONDS: float = 20.0
    # จำนวนผู้ใช้ที่เปิด stream พร้อมกันได้ต่อ 1 โปรเซส (กัน memory/queue บวม)
    # ⚠️ นี่คือเพดาน "ต่อ replica" และ backend รัน 3 replica ⇒ เพดานจริง = 3 เท่า
    STREAM_MAX_SUBSCRIBERS: int = 2000

    # ============================================================
    # 🔗 SSO (Single Sign-On) ไปยัง Pixel Stand (ระบบแปรอักษร)
    # ------------------------------------------------------------
    # PIRIvoice เป็น IdP — ออก ticket แบบใช้ครั้งเดียวให้ผู้ใช้ที่ล็อกอินแล้ว
    # แล้ว Pixel (RP) เอา ticket มาแลก identity ผ่าน /api/internal/sso/exchange
    # ⚠️ `SSO_INTERNAL_SECRET` ว่าง = ปิดฟีเจอร์ SSO ทั้งระบบ (endpoint ตอบ 404)
    SSO_INTERNAL_SECRET: str = ""
    # ปลายทางที่ client จะถูก redirect ไปหลังได้ ticket (Allowlist ฝั่ง server)
    SSO_PIXEL_ORIGIN: str = "https://pixel.pirivoice.com"
    # อายุของ ticket (วินาที) — สั้นพอที่คนดัก URL ไปใช้ต่อไม่ได้
    SSO_TICKET_TTL_SECONDS: int = 30

    # ============================================================
    # 🖥️ Server monitoring (collector) — Phase 1–2
    # ------------------------------------------------------------
    # backend **ไม่แตะ docker.sock** — คุยกับ service `monitor` ผ่าน internal
    # network เท่านั้น (collector อ่าน /proc ของ host + Docker API ผ่าน
    # socket proxy แบบ read-only)
    # ⚠️ ค่าใดค่าหนึ่งว่าง = ปิดการอ่านค่าสด (API ตอบข้อมูลย้อนหลังจาก DB พร้อม
    #    stale flag แทน — หน้าเว็บยังใช้งานได้)
    MONITOR_COLLECTOR_URL: str = ""
    MONITOR_SECRET: str = ""
    # ขอบเขตการดู log: 'env' = เฉพาะ stack ของ ENV_NAME นี้ (ค่าเริ่มต้น — กัน admin
    # โรงเรียนอ่าน log ของโปรเจกต์อื่นบนเครื่องเดียวกัน) · 'all' = ทุก container
    MONITOR_LOGS_SCOPE: str = "env"
    # Retention (collector ใช้จริง — ประกาศไว้ที่นี่เพื่อให้เห็นชัดเจน)
    MONITOR_RAW_RETENTION_HOURS: int = 25
    MONITOR_MINUTE_RETENTION_DAYS: int = 8
    MONITOR_QUARTER_RETENTION_DAYS: int = 31
    # 🆕 Phase 3–4
    # request ที่ช้ากว่าเกณฑ์นี้ (ms) จะถูกเก็บไว้ใน monitor_slow_requests พร้อมสัดส่วนเวลา
    MONITOR_SLOW_MS: int = 500
    # synthetic probes ภายนอก: "name=url,name2=url2" (collector ยิงทุก 60 วิ + เช็ก SSL)
    MONITOR_PROBE_TARGETS: str = ""
    # Discord/Slack-compatible webhook — ว่าง = ปิดการแจ้งเตือนอัตโนมัติ
    MONITOR_ALERT_WEBHOOK: str = ""

    # 🔗 Origin ของหน้าเว็บ (ใช้สร้างลิงก์ redirect จากหน้า share Open Graph)
    WEB_ORIGIN: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()
