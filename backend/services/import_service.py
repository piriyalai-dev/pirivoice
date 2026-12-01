"""
Service ชั้นธุรกิจสำหรับระบบ Import นักเรียนจาก Excel แบบ Queue (ARQ Worker)
=============================================================================
แทนที่ `import_students_from_excel` แบบซิงโครนัส (รันยาวๆ ค้าง request) ด้วย
สถาปัตยกรรมคิว:

  POST /upload-student-excel   → เช็คคอลัมน์แบบเป๊ะ + บันทึกไฟล์ + สร้าง job (PENDING)
  POST /start-import-job/{id}  → ยิง job_id เข้า Redis (ARQ) → worker เริ่มทำงาน
  GET  /import-jobs            → ดูสถานะ / ความคืบหน้า (progress bar)

Status flow: PENDING → QUEUED → PROCESSING → COMPLETED / FAILED
"""
import json
import logging
import os
import uuid
import io
from typing import Optional, Tuple, List

import asyncpg
import openpyxl
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from core.config import settings
from core.exceptions import (
    NotFoundError, ForbiddenError, ValidationError, ConflictError, ServiceUnavailableError,
)
from core.logger import AuditLogger
from core.queues import IMPORT_QUEUE
from models.import_schemas import (
    IMPORT_STATUS_PENDING,
    IMPORT_STATUS_QUEUED,
    IMPORT_STATUS_PROCESSING,
    IMPORT_STATUS_COMPLETED,
    IMPORT_STATUS_FAILED,
    RESTARTABLE_STATUS,
    CLAIMABLE_STATUS,
)
from services import auth_service, year_service
from services.student_service import SCHOOL_WIDE_ROLES
from services.import_planner import (
    cell_to_str,
    parse_row,
    classify_row,
    apply_plan_to_state,
    target_row_for,
    ExistingStudentRow,
    ACTION_CREATE,
    ACTION_UPDATE,
    ACTION_MOVE,
    ACTION_REACTIVATE,
    ACTION_ERROR,
    ACTION_UNCHANGED,
)

logger = logging.getLogger("IMPORT_SERVICE")

# ============================================================
# 📋 คอลัมน์ของไฟล์ Excel (Format — ตรวจแบบเป๊ะ)
# ============================================================
KNOWN_COLUMNS = [
    "รหัสนักเรียน", "ห้องเรียน", "เลขที่",
    "คำนำหน้า", "ชื่อ", "นามสกุล", "ชื่อเล่น", "ตำแหน่งในห้องเรียน",
    # 🌟 "ปีการศึกษา" ( migration 028) — ต่อท้ายโดยเจตนา ⇒ ไฟล์เก่า 8 คอลัมน์ยังผ่าน
    #    (validate_columns ปฏิเสธแค่คอลัมน์ **แปลกปลอม** ไม่ได้บังคับว่าครบ)
    #    ช่องว่างในเซลล์ = ใช้ปีของ job · และ build_template_xlsx_bytes สร้างหัวตาราง
    #    จากลิสต์นี้ ⇒ template อัปเดตเองอัตโนมัติโดยไม่ต้องแก้โค้ด
    "ปีการศึกษา",
]
KNOWN_COLUMNS_SET = set(KNOWN_COLUMNS)
REQUIRED_COLUMNS = {"รหัสนักเรียน", "ห้องเรียน", "เลขที่"}

# จำนวน error รายแถวที่เก็บใน DB (กัน JSONB โตไม่มีขอบเขต)
MAX_ERROR_LOGS = 500

# 🛡️ Role ระดับโรงเรียน (ทำงานทั้งโรงเรียน ไม่ผูกห้อง/ระดับ) — สร้างได้เฉพาะผู้ดูแลทั้งโรงเรียน
# (allowed_level is None) เท่านั้น ครูระดับชั้น (allowed_level set) นำเข้า role เหล่านี้ไม่ได้
# 🌟 นิยามย้ายไป `services/student_service.py` — ที่เดียว (unassign ใช้ด้วย) ⇒ import ด้านบน


# ============================================================
# 🧾 การอ่าน / ตรวจสอบไฟล์ Excel (Column validation แบบเป๊ะ)
# ============================================================
def validate_columns(header: list) -> dict:
    """
    ตรวจสอบหัวคอลัมน์แบบเคร่งครัด (ต้องเป๊ะ):
      1. ต้องมีคอลัมน์ที่จำเป็นครบ: รหัสนักเรียน, ห้องเรียน, เลขที่
      2. ห้ามมีคอลัมน์ซ้ำ
      3. ห้ามมีคอลัมน์ที่ไม่อยู่ใน KNOWN_COLUMNS (คอลัมน์เกิน/แปลกปลอม)

    คืน: {ชื่อคอลัมน์: index} (ข้ามคอลัมน์ว่าง)
    Raise: ValidationError พร้อมข้อความไทยที่ชี้ปัญหา
    """
    normalized = [str(c).strip() if c is not None else "" for c in header]

    if not normalized or all(c == "" for c in normalized):
        raise ValidationError("ไฟล์ว่างเปล่า — ไม่พบหัวคอลัมน์")

    seen: dict = {}
    for name in normalized:
        if name == "":
            continue
        if name in seen:
            raise ValidationError(f"พบคอลัมน์ซ้ำในไฟล์: '{name}'")
        seen[name] = True

    missing = [c for c in sorted(REQUIRED_COLUMNS) if c not in seen]
    if missing:
        raise ValidationError(
            f"ไม่พบคอลัมน์: {', '.join(missing)} — ไฟล์ต้องมีคอลัมน์ {', '.join(sorted(REQUIRED_COLUMNS))}"
        )

    unknown = [c for c in normalized if c and c not in KNOWN_COLUMNS_SET]
    if unknown:
        raise ValidationError(
            f"พบคอลัมน์ที่ไม่อยู่ในรูปแบบ: {', '.join(sorted(set(unknown)))} — รองรับเฉพาะ {', '.join(KNOWN_COLUMNS)}"
        )

    return {name: idx for idx, name in enumerate(normalized) if name}


def load_workbook_rows(file_bytes: bytes) -> Tuple[List, dict]:
    """
    อ่านไฟล์ .xlsx → (data_rows, col_index)
    - ตัดแถวว่างทิ้ง (คำนวณ total_rows = len(data_rows))
    - ตรวจคอลัมน์แบบเป๊ะ (validate_columns)
    Raise: ValidationError ถ้าอ่านไม่ได้ / คอลัมน์ผิด
    """
    try:
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
    except Exception as e:
        raise ValidationError(f"อ่านไฟล์ Excel ไม่สำเร็จ — ตรวจสอบว่าเป็นไฟล์ .xlsx ที่ถูกต้อง ({e})")

    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        raise ValidationError("ไฟล์ว่างเปล่า")

    col_index = validate_columns(list(rows[0]))

    data_rows = []
    for r in rows[1:]:
        # ข้ามแถวที่ว่างทั้งแถว (ไม่มีข้อมูลอะไรเลย)
        if all(c is None or str(c).strip() == "" for c in r):
            continue
        data_rows.append(r)

    return data_rows, col_index


# ============================================================
# 📥 Template — ไฟล์ตัวอย่างสำหรับให้ผู้ใช้ดาวน์โหลด/ดูรูปแบบ
# ============================================================
def build_template_xlsx_bytes() -> bytes:
    """
    สร้างไฟล์ตัวอย่าง .xlsx ให้ครู/แอดมินดาวน์โหลดดูรูปแบบที่ระบบรองรับ

    - หัวคอลัมน์มาจาก KNOWN_COLUMNS — แหล่งเดียวกับ `validate_columns` (กัน format drift)
    - มีแถวตัวอย่าง 2 แถว (รหัสขึ้นต้น 000 — เห็นชัดว่าไม่ใช่รหัสนักเรียนจริง)
      เพื่อให้เห็น "ข้อมูลควรเป็นยังไง"; และถึงแม้ user อัปโหลดตัวอย่างเข้าโดยไม่ลบแถว
      `_process_single_row` จะข้ามแถวที่รหัสขึ้นต้น 000 (กันสร้าง account ปลอม) เสมอ
    - Sheet 'คำแนะนำ' อธิบายกฎรูปแบบเป็นภาษาไทย
    """
    wb = Workbook()
    ws = wb.active
    ws.title = "ข้อมูล"

    # หัวตาราง — ต้องตรง KNOWN_COLUMNS เป๊ะ (ระบบตรวจแบบเคร่งครัด)
    ws.append(KNOWN_COLUMNS)

    # แถวตัวอย่าง (000xx — ไม่ใช่รหัสนักเรียนจริง)
    ws.append(["00001", "ม.4/1", 1, "นาย", "สมชาย", "ใจดี", "ชาย", ""])
    ws.append(["00002", "ม.4/2", 1, "นางสาว", "สมหญิง", "รักเรียน", "หญิง", "หัวหน้าห้อง"])

    # ✨ ตกแต่งหัวตารางให้เด่น (แดงแบรนด์ + ตัวขาว) — ผู้ใช้เห็นได้ทันทีว่าคอลัมน์ไหนต้องมี
    header_fill = PatternFill(start_color="DC2626", end_color="DC2626", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center")

    # กำหนดความกว้างคอลัมน์ให้พอดีกับชื่อหัวตาราง
    for idx in range(1, len(KNOWN_COLUMNS) + 1):
        ws.column_dimensions[get_column_letter(idx)].width = max(16, len(KNOWN_COLUMNS[idx - 1]) * 2 + 4)

    # 📖 Sheet คำแนะนำ (ภาษาไทย)
    ws2 = wb.create_sheet("คำแนะนำ")
    tips = [
        "📌 รูปแบบไฟล์ที่ระบบอ่านได้ — หัวคอลัมน์ต้องตรงเป๊ะกับ Sheet 'ข้อมูล' เท่านั้น",
        "",
        "1. คอลัมน์ที่ต้องมี (จำเป็น): รหัสนักเรียน | ห้องเรียน | เลขที่",
        "   • ห้ามลบ / เปลี่ยนชื่อ / เพิ่มคอลัมน์ที่ไม่ใช่รูปแบบ — ระบบจะปฏิเสธไฟล์ (คอลัมน์ต้องเป๊ะ)",
        "   • คอลัมน์เสริม (เว้นได้): คำนำหน้า | ชื่อเล่น | ตำแหน่งในห้องเรียน — ชื่อ/นามสกุล เว้นได้อย่างละหนึ่ง แต่ห้ามเว้นทั้งสองคอลัมน์",
        "",
        "2. ตัวอย่างข้อมูลที่ถูกต้อง:",
        "   • รหัสนักเรียน: เลขประจำตัวนักเรียน เช่น 47001 (ใช้เป็น username + รหัสผ่านเริ่มต้น)",
        "   • ห้องเรียน: เช่น ม.4/1 (ระบบสร้างห้องอัตโนมัติถ้ายังไม่มี)",
        "   • เลขที่: ตัวเลข เช่น 1, 2, 3 ...",
        "   • ตำแหน่งในห้องเรียน: เว้นว่าง = นักเรียนธรรมดา; ระบุได้ เช่น หัวหน้าห้อง, รองวิชาการ,",
        "     รองวินัย, รองกิจกรรม, รองปฏิคม, ประธานระดับ, สภานักเรียน, ประธานสภา, ครู, ครูสภา, แอดมิน",
        "",
        "3. รหัสผ่านเริ่มต้นของนักเรียนที่นำเข้า = เลขรหัสนักเรียน (เช่น รหัส 47001 → เข้าสู่ระบบด้วย 47001/47001)",
        "",
        "4. ⚠️ แถวตัวอย่าง (00001, 00002) ใน Sheet 'ข้อมูล' เป็นเพียงตัวอย่าง — ลบออกก่อนอัปโหลด",
        "   (หรือก๊อปเฉพาะหัวตารางไปสร้างไฟล์ใหม่)",
        "",
        "5. ไฟล์ต้องเป็น .xlsx เท่านั้น",
    ]
    for t in tips:
        ws2.append([t])
    ws2.column_dimensions["A"].width = 110

    bio = io.BytesIO()
    wb.save(bio)
    return bio.getvalue()


# ============================================================
# 💾 Storage — บันทึกไฟล์ลง Server/Storage
# ============================================================
def ensure_storage_dir() -> str:
    """สร้างโฟลเดอร์เก็บไฟล์ถ้ายังไม่มี (เรียกทุกครั้งที่บันทึก — กัน deploy ลบ folder)"""
    d = settings.IMPORT_STORAGE_DIR
    os.makedirs(d, exist_ok=True)
    return d


def save_upload_file(content: bytes, original_filename: str) -> str:
    """
    บันทึกไฟล์ลง storage ด้วยชื่อสุ่ม (uuid) — กัน path traversal / ชื่อชนกัน
    คืน: absolute file_path (เก็บใน DB ใช้ worker อ่านต่อ)
    """
    ensure_storage_dir()
    stored_name = f"{uuid.uuid4().hex}.xlsx"
    file_path = os.path.join(settings.IMPORT_STORAGE_DIR, stored_name)
    with open(file_path, "wb") as f:
        f.write(content)
    return file_path


# ============================================================
# 🔁 ARQ Redis — Enqueue Job เข้าคิว
# ============================================================
async def create_arq_redis():
    """สร้าง ArqRedis (pool) จาก settings.REDIS_URL"""
    from arq.connections import RedisSettings, create_pool as arq_create_pool

    return await arq_create_pool(RedisSettings.from_dsn(settings.REDIS_URL))


async def enqueue_import_job(job_id: int) -> None:
    """ยิง job_id เข้า Redis queue เพื่อให้ ARQ Worker รับไปทำงาน"""
    redis = await create_arq_redis()
    try:
        # ⚠️ ต้องตรงกับ WorkerSettings ของ import_worker **สองอย่าง**:
        #    1. ชื่อฟังก์ชัน = __qualname__ ของ task ('process_student_import')
        #    2. ชื่อคิว     = IMPORT_QUEUE
        #    พลาดข้อ 2 = งานลงคิว `arq:queue` ที่ทั้งสอง worker ไม่ฟัง ⇒ หายเงียบ
        #    (enqueue_job คืน None ตอนลงคิวสำเร็จปกติ จึงไม่มีสัญญาณเตือนใด ๆ)
        await redis.enqueue_job("process_student_import", job_id, _queue_name=IMPORT_QUEUE)
        logger.info(f"✅ Enqueued import job {job_id} → Redis ({IMPORT_QUEUE})")
    finally:
        await redis.aclose()


# ============================================================
# 📝 สร้าง Job (Upload)
# ============================================================
async def create_import_job(
    pool: asyncpg.Pool,
    *,
    content: bytes,
    original_filename: str,
    default_password: str = "1234",
    allowed_level: Optional[str] = None,
    academic_year_id: Optional[int] = None,
    actor_user_id: Optional[int] = None,
    client_source: str = "web",
) -> dict:
    """
    ตรวจคอลัมน์แบบเป๊ะ → บันทึกไฟล์ลง storage → สร้าง record (status=PENDING) + audit
    (ตรวจคอลัมน์ก่อนบันทึกไฟล์ กันไฟล์ขยะค้างใน storage เมื่อคอลัมน์ผิด)

    🌟 `academic_year_id` (migration 028) — ปีของชุดที่กำลังนำเข้า
      · ระบุ → แถวที่ **ไม่กรอก** คอลัมน์ "ปีการศึกษา" ตกมาอยู่ปีนี้ และแถวที่กรอก
        **ต้องตรงกัน** ไม่งั้นเป็น error รายแถว (กันไฟล์ค้างปีถูกนำเข้าทับลงปีใหม่เงียบ ๆ)
      · ไม่ระบุ (None) → โหมดผ่อนปรน: แถวไหนไม่กรอกก็ใช้ **ปีปัจจุบัน** และแถวที่กรอก
        ปีใดก็ได้ที่ **มีอยู่ในระบบ** (ใช้ตอน backfill ประวัติย้อนหลัง)
    """
    data_rows, _ = load_workbook_rows(content)  # Raise ValidationError ถ้าคอลัมน์/ไฟล์ผิด

    # ไฟล์ที่ไม่มีข้อมูลเลย (มีแค่หัวตาราง / แถวว่างล้วน) — กันส่งงานที่เปล่าประโยชน์เข้าคิว
    if not data_rows:
        raise ValidationError("ไฟล์นี้มีแค่หัวตาราง ไม่มีข้อมูลนักเรียนให้นำเข้า — กรุณาใส่ข้อมูลก่อนอัปโหลด")

    # จำกัดจำนวนแถวต่อไฟล์ (กันไฟล์ยักษ์ลาก worker หลายชั่วโมง — DoS)
    if len(data_rows) > settings.IMPORT_MAX_ROWS:
        raise ValidationError(
            f"ไฟล์มีข้อมูลเกิน {settings.IMPORT_MAX_ROWS} แถว — กรุณาแบ่งไฟล์ออกเป็นหลายไฟล์"
        )

    # 🌟 ตรวจว่าปีที่ระบุมีอยู่จริง **ก่อน** บันทึกไฟล์ — หลักการเดียวกับ "ตรวจคอลัมน์ก่อน
    #    บันทึกไฟล์": ถ้าปีผิด ให้ล้มตั้งแต่ยังไม่มีไฟล์ตกค้างใน storage
    if academic_year_id is not None:
        async with pool.acquire() as conn:
            year_ok = await conn.fetchval(
                "SELECT 1 FROM academic_years WHERE id = $1 AND deleted_at IS NULL",
                academic_year_id,
            )
        if not year_ok:
            raise ValidationError("ไม่พบปีการศึกษาที่ระบุ — อาจถูกลบไปแล้ว")

    file_path = save_upload_file(content, original_filename)

    async with pool.acquire() as conn:
        async with conn.transaction():
            job_id = await conn.fetchval(
                """
                INSERT INTO student_import_jobs
                    (file_name, file_path, status, total_rows, default_password, allowed_level,
                     academic_year_id, created_by)
                VALUES ($1, $2, 'PENDING', $3, $4, $5, $6, $7)
                RETURNING id
                """,
                original_filename, file_path, len(data_rows),
                default_password or "1234", allowed_level, academic_year_id, actor_user_id,
            )

            # 🛡️ Audit log (กฎ: ทุก create ต้องบันทึกใน transaction เดียวกัน)
            await AuditLogger("import_service").log(
                conn=conn,
                action="UPLOAD_IMPORT_EXCEL",
                actor_identifier=str(actor_user_id) if actor_user_id else "system",
                client_source=client_source,
                user_id=actor_user_id,
                entity_type="student_import_job",
                entity_id=str(job_id),
                new_values={"file_name": original_filename, "total_rows": len(data_rows)},
            )

            row = await conn.fetchrow("SELECT * FROM student_import_jobs WHERE id = $1", job_id)

    return dict(row)


# ============================================================
# ▶️ เริ่ม Job (Start → Enqueue)
# ============================================================
async def start_import_job(
    pool: asyncpg.Pool,
    job_id: int,
    *,
    actor_user_id: Optional[int] = None,
    client_source: str = "web",
    access_scope: str = "all",
    access_level: Optional[str] = None,
    selected_rows: Optional[List[int]] = None,
) -> dict:
    """
    สั่งรันงาน: ล็อกแถว (FOR UPDATE) → ตรวจสิทธิ์/สถานะ → ตั้ง QUEUED (ล้าง error เก่า) → ยิง Redis
    ถ้า Redis ล้มเหลว → rollback (สถานะกลับเดิม) + Raise ServiceUnavailableError (503)

    🌟 `selected_rows` — row_no (1-based) ที่ผู้ใช้เลือกจากหน้า dry-run ·
       `None` = ใช้ทั้งไฟล์ (client เดิม) · `[]`/ค่านอกรange = ValidationError (400)
    """
    async with pool.acquire() as conn:
        async with conn.transaction():
            job = await conn.fetchrow(
                "SELECT * FROM student_import_jobs WHERE id = $1 FOR UPDATE", job_id
            )
            if not job:
                raise NotFoundError("ไม่พบงาน import นี้")

            # 🛡️ scope check: ครูระดับชั้นเริ่มงานได้เฉพาะของระดับชั้นตัวเอง; ครูที่ยังไม่มีระดับชั้นเริ่มไม่ได้
            if access_scope == "none":
                raise ForbiddenError("คุณยังไม่มีระดับชั้นที่รับผิดชอบ — ไม่สามารถเริ่มงานนำเข้าได้")
            if access_scope == "level" and job["allowed_level"] != access_level:
                raise ForbiddenError("งานนี้ไม่ใช่ระดับชั้นของคุณ — ไม่สามารถเริ่มได้")

            if job["status"] not in RESTARTABLE_STATUS:
                raise ConflictError(
                    f"งานนี้เริ่มไม่ได้เพราะสถานะ '{job['status']}' — รอให้เสร็จ/รอ worker ทำงานก่อน"
                )

            # 🌟 ตรวจรายการแถวที่เลือก (None = ทั้งไฟล์)
            clean_selected: Optional[List[int]] = None
            if selected_rows is not None:
                if not selected_rows:
                    raise ValidationError("ยังไม่ได้เลือกแถวที่จะนำเข้า — เลือกอย่างน้อย 1 แถว")
                try:
                    unique_selected = sorted({int(x) for x in selected_rows})
                except (TypeError, ValueError):
                    raise ValidationError("รายการแถวที่เลือกไม่ถูกต้อง — ต้องเป็นตัวเลข")
                total_rows = job["total_rows"] or 0
                out_of_range = [n for n in unique_selected if n < 1 or n > total_rows]
                if out_of_range:
                    raise ValidationError(
                        f"แถวที่เลือกไม่ถูกต้อง: {out_of_range[:10]} (ต้องอยู่ระหว่าง 1-{total_rows})"
                    )
                clean_selected = unique_selected

            # ล้าง error/ความคืบหน้าเก่า (กรณี FAILED → ลองใหม่) เพื่อให้ progress bar เริ่มนับใหม่
            await conn.execute(
                """
                UPDATE student_import_jobs
                SET status = 'QUEUED', error_message = NULL, error_logs = '[]'::jsonb,
                    processed_rows = 0, imported_count = 0, skipped_count = 0,
                    selected_rows = $2::jsonb,
                    completed_at = NULL, updated_at = NOW()
                WHERE id = $1
                """,
                job_id,
                json.dumps(clean_selected) if clean_selected is not None else None,
            )

            # 🛡️ Audit log (ภายใน transaction เดียวกับสถานะ)
            await AuditLogger("import_service").log(
                conn=conn,
                action="START_IMPORT_JOB",
                actor_identifier=str(actor_user_id) if actor_user_id else "system",
                client_source=client_source,
                user_id=actor_user_id,
                entity_type="student_import_job",
                entity_id=str(job_id),
                old_values={"status": job["status"]},
                new_values={
                    "status": "QUEUED",
                    # count เท่านั้น — ไม่ยัด list 5,000 ตัวลง audit_logs
                    "selected_count": len(clean_selected) if clean_selected is not None else None,
                },
            )

            # 🚀 ยิงเข้า Redis — ถ้าล้ม (Redis ลง) transaction rollback → สถานะกลับ PENDING
            try:
                await enqueue_import_job(job_id)
            except Exception as e:
                logger.error(f"❌ enqueue job {job_id} ล้มเหลว: {e}")
                raise ServiceUnavailableError("ระบบคิว (Redis) ไม่พร้อมใช้งาน — กรุณาลองใหม่ภายหลัง")

            row = await conn.fetchrow("SELECT * FROM student_import_jobs WHERE id = $1", job_id)

    return dict(row)


# ============================================================
# 📋 ดูรายการ Job + Progress
# ============================================================
async def list_import_jobs(
    pool: asyncpg.Pool,
    limit: int = 50,
    *,
    access_scope: str = "all",
    access_level: Optional[str] = None,
) -> list:
    """รายการงาน import เรียงใหม่สุดก่อน (มี LIMIT) — กรองตาม access scope ของผู้เรียก"""
    safe_limit = max(1, min(int(limit), 200))
    async with pool.acquire() as conn:
        if access_scope == "level":
            # ครูระดับชั้น: เห็นเฉพาะงานของระดับชั้นตัวเอง
            rows = await conn.fetch(
                """
                SELECT * FROM student_import_jobs
                WHERE allowed_level = $2
                ORDER BY created_at DESC
                LIMIT $1
                """,
                safe_limit, access_level,
            )
        elif access_scope == "none":
            # ครูที่ยังไม่มีระดับชั้น: ไม่เห็นงาน import ใดๆ เลย (upload/start ก็ถูก block แล้ว)
            rows = []
        else:
            rows = await conn.fetch(
                """
                SELECT * FROM student_import_jobs
                ORDER BY created_at DESC
                LIMIT $1
                """,
                safe_limit,
            )
    return [dict(r) for r in rows]


# ============================================================
# ⚙️ Worker — ประมวลผลงาน import (ทยอย insert + progress)
# ============================================================
class _ImportCtx:
    """Cache ต่อ 1 job — กัน SELECT ซ้ำ + กันสร้าง user/room ซ้ำในไฟล์เดียวกัน"""

    def __init__(self) -> None:
        self.room_cache: dict = {}   # room_code -> room_id
        self.user_cache: dict = {}   # username -> user_id
        # 🌟 year_be -> academic_year_id (None = ไม่พบในระบบ) — migration 028
        #    ⚠️ cache ค่า None ไว้ด้วยโดยเจตนา: ปีที่ไม่มีจะไม่มีโผล่มาระหว่าง job
        #       ⇒ ไม่ต้อง query ซ้ำทุกแถวที่มีปีผิด (ไฟล์ 2,000 แถวพิมพ์ปีผิด = 2,000 query)
        self.year_cache: dict = {}


def _get(r: tuple, col_index: dict, name: str):
    """ดึงค่าคอลัมน์ตามชื่อจาก tuple แถว (ปลอดภัยถ้า index เกิน)"""
    i = col_index.get(name)
    return r[i] if i is not None and i < len(r) else None


def _row_permissions(raw) -> list:
    """แปลง JSONB permissions จาก asyncpg (str) → list (กันค่าผิดรูปเป็น [])"""
    if not raw:
        return []
    if isinstance(raw, list):
        return list(raw)
    try:
        parsed = json.loads(raw)
        return list(parsed) if isinstance(parsed, list) else []
    except (json.JSONDecodeError, TypeError):
        return []


async def _resolve_row_year(
    conn: asyncpg.Connection,
    r: tuple,
    col_index: dict,
    ctx: _ImportCtx,
    job_year_id: Optional[int],
) -> Tuple[Optional[int], Optional[str]]:
    """ปีการศึกษาของแถวนี้ — คืน (year_id, error)

    ลำดับการตัดสิน:
      1. เซลล์ "ปีการศึกษา" กรอกมา → **ต้องเป็น พ.ศ. ที่มีอยู่ในระบบเท่านั้น**
         🔴 **ห้ามสร้างปีจากเซลล์ Excel เงียบ ๆ** — ถ้าพิมพ์ 2571 ผิดเป็น 2751 แล้วระบบ
            สร้างปีให้เอง จะได้ปีผีที่ลบยาก และเทสต์/invariant "ปีปัจจุบันมีได้ตัวเดียว"
            จะพังแบบหาสาเหตุไม่เจอ ⇒ ปีที่ไม่มี = **error รายแถว** (ไม่ใช่ FAILED ทั้ง job
            ตาม contract เดิมของ import: แถวผิด = ข้าม + บันทึก error_logs)
      2. เซลล์ว่าง → ใช้ **ปีของ job** (ไม่ใช่ "ปีปัจจุบัน" — ถ้ากำลัง import ย้อนหลัง
         ปีปัจจุบันจะผิดทันที) · job เก่าที่ไม่มีปี → ปีปัจจุบัน (พฤติกรรมเดิม)
    """
    raw = cell_to_str(_get(r, col_index, "ปีการศึกษา"))

    if not raw:
        if job_year_id is not None:
            return job_year_id, None
        current = await year_service.fetch_current_year(conn)
        return (current["id"] if current else None), None

    # cell_to_str แปลง float ที่ลงตัวเป็น "2569" แล้ว (ไม่ใช่ "2569.0") ⇒ int() ตรง ๆ ได้
    try:
        year_be = int(raw)
    except (ValueError, TypeError):
        return None, f"ปีการศึกษาต้องเป็นตัวเลข พ.ศ. (ได้ค่า: {raw!r})"

    if year_be not in ctx.year_cache:
        ctx.year_cache[year_be] = await conn.fetchval(
            "SELECT id FROM academic_years WHERE year_be = $1 AND deleted_at IS NULL",
            year_be,
        )
    found = ctx.year_cache[year_be]
    if found is None:
        return None, f"ไม่พบปีการศึกษา {year_be} ในระบบ — สร้างปีการศึกษาก่อนนำเข้า"
    # ⚠️ ไม่ตรงกับปีของ job = error โดยเจตนา — กันไฟล์ที่ค้างมาจากปีก่อนถูกนำเข้าทับ
    #    ลงปีใหม่เงียบ ๆ (ข้อมูลจะไปอยู่ผิดปีโดยที่ผู้ใช้อ่านหน้าจอไม่ออก)
    if job_year_id is not None and found != job_year_id:
        return None, "ปีการศึกษาในไฟล์ไม่ตรงกับปีของงานนำเข้านี้"
    return found, None


async def _resolve_room(
    conn: asyncpg.Connection,
    room_code: str,
    ctx: _ImportCtx,
    *,
    create: bool,
) -> Tuple[Optional[int], Optional[str], bool]:
    """
    หาห้องจากรหัส — คืน (room_id, level, will_be_created)

    `create=False` (preview) → **ไม่สร้าง**; ถ้ายังไม่มีคืน (None, level ที่ derive จากรหัส, True)
    `create=True` (apply)    → สร้างให้ถ้ายังไม่มี (พฤติกรรมเดิมของ import)
    """
    if not room_code:
        return None, None, False

    room_id = ctx.room_cache.get(room_code)
    if room_id is None:
        room_id = await conn.fetchval(
            "SELECT id FROM rooms WHERE room_code = $1 AND deleted_at IS NULL", room_code
        )
        if room_id:
            ctx.room_cache[room_code] = room_id

    if room_id is not None:
        level = await conn.fetchval("SELECT level FROM rooms WHERE id = $1", room_id)
        return room_id, level, False

    level = room_code.split("/")[0] if "/" in room_code else room_code
    if not create:
        return None, level, True

    room_id = await conn.fetchval(
        """
        INSERT INTO rooms (room_code, room_name, level, room_number)
        VALUES ($1, $2, $3, NULL)
        RETURNING id
        """,
        room_code, room_code, level,
    )
    ctx.room_cache[room_code] = room_id
    return room_id, level, True


async def _load_student_rows(
    conn: asyncpg.Connection,
    student_ids: List[str],
    *,
    year_ids: Optional[List[int]] = None,
) -> dict:
    """
    โหลดแถว students (ทุกสถานะ, deleted_at IS NULL) ของรหัสที่ระบุ → group by
    `(student_id, academic_year_id)` · ใช้ทั้ง preview (ทีละหลายพันรหัส) และ apply (ทีละคน)
    """
    if not student_ids:
        return {}

    query = """
        SELECT s.id, s.student_id, s.room_id, r.room_code, s.user_id, s.student_no,
               s.prefix, s.first_name, s.last_name, s.nickname, s.class_role,
               s.staff_level, s.is_admin, s.permissions, s.status, s.updated_at,
               s.academic_year_id
        FROM students s
        LEFT JOIN rooms r ON r.id = s.room_id
        WHERE s.deleted_at IS NULL AND s.student_id = ANY($1::text[])
    """
    args: list = [student_ids]
    if year_ids:
        query += " AND s.academic_year_id = ANY($2::int[])"
        args.append(year_ids)

    rows = await conn.fetch(query, *args)
    grouped: dict = {}
    for row in rows:
        item = ExistingStudentRow(
            id=row["id"],
            student_id=row["student_id"],
            room_id=row["room_id"],
            room_code=row["room_code"],
            user_id=row["user_id"],
            student_no=row["student_no"],
            prefix=row["prefix"],
            first_name=row["first_name"],
            last_name=row["last_name"],
            nickname=row["nickname"],
            class_role=row["class_role"],
            staff_level=row["staff_level"],
            is_admin=bool(row["is_admin"]),
            permissions=_row_permissions(row["permissions"]),
            status=row["status"],
            updated_at=row["updated_at"],
        )
        grouped.setdefault((row["student_id"], row["academic_year_id"]), []).append(item)
    return grouped


async def _load_room_lookup(conn: asyncpg.Connection, room_codes: List[str]) -> dict:
    """room_code → {id, level, deleted} — **รวมแถว soft-deleted** เพื่อตรวจชน unique ใน preview"""
    if not room_codes:
        return {}
    rows = await conn.fetch(
        "SELECT id, room_code, level, deleted_at FROM rooms WHERE room_code = ANY($1::text[])",
        room_codes,
    )
    return {
        r["room_code"]: {"id": r["id"], "level": r["level"], "deleted": r["deleted_at"] is not None}
        for r in rows
    }


async def _load_user_lookup(conn: asyncpg.Connection, usernames: List[str]) -> dict:
    """username → {id, deleted} — รวม soft-deleted เพื่อตรวจชน unique ใน preview"""
    if not usernames:
        return {}
    rows = await conn.fetch(
        "SELECT id, username, deleted_at FROM users WHERE username = ANY($1::text[])",
        usernames,
    )
    return {
        r["username"]: {"id": r["id"], "deleted": r["deleted_at"] is not None}
        for r in rows
    }


def _parse_selected_rows(raw) -> Optional[set]:
    """JSONB selected_rows → set[int] (None = ทั้งไฟล์)"""
    if raw is None:
        return None
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except (json.JSONDecodeError, TypeError):
            return None
    if not isinstance(raw, list):
        return None
    try:
        return {int(x) for x in raw}
    except (TypeError, ValueError):
        return None


async def _process_single_row(
    conn: asyncpg.Connection,
    r: tuple,
    col_index: dict,
    ctx: _ImportCtx,
    *,
    default_password: str,
    allowed_level: Optional[str],
    job_year_id: Optional[int] = None,
) -> Tuple[bool, Optional[str], str]:
    """
    ประมวลผล 1 แถว (สร้าง/อัปเดต users + rooms + students)
    คืน (ok, error_msg, action) — action มาจาก `import_planner` (create/update/move/
    reactivate/unchanged/error) ใช้รายงานผลและตัดสินใจข้ามแถวที่ไม่เปลี่ยน

    🌟 ตำแหน่งที่ช่องว่างในไฟล์ = **ใช้ตำแหน่งเดิม** (planner เป็นคนตัดสิน) ไม่ใช่ reset เป็น student

    จับเฉพาะ data error (ValueError/TypeError/UniqueViolation) → คืนเป็น error รายแถว;
    asyncpg error อื่น ๆ ปล่อยให้ลอยขึ้นไป (batch fallback / job FAILED)
    """
    try:
        parsed = parse_row(r, col_index)
        if parsed.error:
            return False, parsed.error, ACTION_ERROR

        # 🌟 0. ปีการศึกษา (migration 028) — ต้องรู้ก่อน INSERT
        row_year_id, year_err = await _resolve_row_year(conn, r, col_index, ctx, job_year_id)
        if year_err:
            return False, year_err, ACTION_ERROR
        if row_year_id is None:
            return False, "ยังไม่มีปีการศึกษาในระบบ — สร้างปีการศึกษาก่อนนำเข้า", ACTION_ERROR

        # 🌟 1. ห้อง — ยังไม่สร้าง (ทำหลัง classify เพื่อไม่สร้างห้องให้แถวที่ถูกข้าม/ผิด)
        room_id, room_level, room_will_be_created = await _resolve_room(
            conn, parsed.room_code, ctx, create=False
        )

        # 🌟 2. แถวเดิมของคนนี้ในปีนี้ → ตัดสิน action + ตำแหน่งเดิม
        grouped = await _load_student_rows(conn, [parsed.student_id], year_ids=[row_year_id])
        state = grouped.get((parsed.student_id, row_year_id), [])
        active_rows = [x for x in state if x.status == "active"]
        target_row = target_row_for(state, room_id, parsed.room_code)

        # 🌟 3. User — หา (ยังไม่สร้าง; สร้างหลัง classify ถ้าต้องเขียนจริง)
        username = parsed.student_id
        resolved_user_id = ctx.user_cache.get(username)
        if resolved_user_id is None:
            resolved_user_id = await conn.fetchval(
                "SELECT id FROM users WHERE username = $1 AND deleted_at IS NULL", username
            )
            if resolved_user_id:
                ctx.user_cache[username] = resolved_user_id
        user_will_be_created = resolved_user_id is None

        plan = classify_row(
            parsed,
            target_row=target_row,
            all_rows=state,
            active_rows=active_rows,
            room_id=room_id,
            room_level=room_level,
            allowed_level=allowed_level,
            resolved_user_id=resolved_user_id,
            user_will_be_created=user_will_be_created,
            room_will_be_created=room_will_be_created,
        )
        if plan.error:
            return False, plan.error, ACTION_ERROR
        if plan.action == ACTION_UNCHANGED:
            # ไม่มีอะไรเปลี่ยน → ไม่สร้าง user / ไม่เขียน / ไม่รัน supersede guard
            return True, None, ACTION_UNCHANGED

        # 🌟 4. สร้างห้อง (ถ้ายังไม่มี) — เฉพาะเมื่อจะเขียนจริง · ทำก่อน user
        #    เพื่อไม่ให้ห้องชน unique (soft-deleted) แล้วเหลือ user กำพร้าที่สร้างไปแล้ว
        if parsed.room_code and room_id is None:
            room_id, room_level, _ = await _resolve_room(conn, parsed.room_code, ctx, create=True)

        # 🌟 5. สร้าง user ถ้ายังไม่มี (logic เดิม)
        user_id = resolved_user_id
        if user_id is None:
            initial_password = parsed.student_id if default_password in ("", "1234") else default_password
            hashed = auth_service.hash_password(initial_password)
            full_name = parsed.full_name or username
            user_id = await conn.fetchval(
                """
                INSERT INTO users (username, password_hash, full_name, must_change_password)
                VALUES ($1, $2, $3, TRUE)
                RETURNING id
                """,
                username, hashed, full_name,
            )
            ctx.user_cache[username] = user_id

        # 🌟 6. Student — upsert แบบ atomic (SQL เดิม; ใช้ค่าที่ planner ตัดสิน)
        if room_id is not None:
            # แถวที่มีห้อง → ON CONFLICT ต้องตรงกับ partial unique index
            # `uq_students_room_year_student (room_id, academic_year_id, student_id)` (migration 028)
            # 🔴 **ห้ามถอยกลับไปใช้ `(room_id, student_id)`** — index นั้นถูก DROP ไปแล้ว
            #    และถ้าใส่ arbiter ที่ไม่มี index รองรับ PostgreSQL จะโยน error ทันที
            await conn.execute(
                """
                INSERT INTO students
                    (room_id, user_id, student_id, student_no, prefix,
                     first_name, last_name, nickname, class_role, staff_level,
                     is_admin, permissions, academic_year_id)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                ON CONFLICT (room_id, academic_year_id, student_id) WHERE deleted_at IS NULL
                DO UPDATE SET
                    -- 🔴 ปลุกแถวที่ถูกปิดเป็น `superseded` กลับมา — ไม่งั้น "ย้ายกลับห้องเดิม"
                    --    จะเหลือ **ศูนย์แถว active** (ดูเหตุผลเต็มใน migration 028)
                    status = CASE WHEN students.status = 'superseded'
                                  THEN 'active' ELSE students.status END,
                    user_id = EXCLUDED.user_id,
                    student_no = EXCLUDED.student_no,
                    prefix = EXCLUDED.prefix,
                    first_name = EXCLUDED.first_name,
                    last_name = EXCLUDED.last_name,
                    nickname = EXCLUDED.nickname,
                    class_role = EXCLUDED.class_role,
                    staff_level = EXCLUDED.staff_level,
                    is_admin = EXCLUDED.is_admin,
                    permissions = EXCLUDED.permissions,
                    updated_at = NOW()
                """,
                room_id, user_id, parsed.student_id, parsed.student_no, parsed.prefix,
                parsed.first_name, parsed.last_name, parsed.nickname,
                plan.effective_role, plan.staff_level, plan.is_admin,
                json.dumps(plan.permissions), row_year_id,
            )

            # 🛡️ กัน "แถว active ซ้อนในปีเดียวกัน" — SQL เดิมทุกตัวอักษร
            await conn.execute(
                """
                UPDATE students SET status = 'superseded', updated_at = NOW()
                WHERE academic_year_id = $1 AND student_id = $2 AND deleted_at IS NULL
                  AND status = 'active'
                  AND (
                        (room_id IS NOT NULL AND room_id <> $3)
                     OR (room_id IS NULL AND class_role <> ALL($4::text[]))
                  )
                """,
                row_year_id, parsed.student_id, room_id, sorted(SCHOOL_WIDE_ROLES),
            )
        else:
            # school-wide (room_id NULL): ไม่มี guard / ไม่เปิดแถว superseded คืน (พฤติกรรมเดิม)
            if plan.target_row_id is not None:
                await conn.execute(
                    """
                    UPDATE students
                    SET user_id = $1, student_no = $2, prefix = $3,
                        first_name = $4, last_name = $5, nickname = $6,
                        class_role = $7, staff_level = $8, is_admin = $9,
                        permissions = $10, updated_at = NOW()
                    WHERE id = $11
                    """,
                    user_id, parsed.student_no, parsed.prefix, parsed.first_name,
                    parsed.last_name, parsed.nickname, plan.effective_role,
                    plan.staff_level, plan.is_admin, json.dumps(plan.permissions),
                    plan.target_row_id,
                )
            else:
                await conn.execute(
                    """
                    INSERT INTO students
                        (room_id, user_id, student_id, student_no, prefix,
                         first_name, last_name, nickname, class_role, staff_level,
                         is_admin, permissions, academic_year_id)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                    """,
                    None, user_id, parsed.student_id, parsed.student_no, parsed.prefix,
                    parsed.first_name, parsed.last_name, parsed.nickname,
                    plan.effective_role, plan.staff_level, plan.is_admin,
                    json.dumps(plan.permissions), row_year_id,
                )

        return True, None, plan.action
    except (ValueError, TypeError, asyncpg.UniqueViolationError) as e:
        return False, f"ข้อมูลผิดรูปแบบ/ซ้ำ ({e})", ACTION_ERROR


# ============================================================
# 🔍 Preview (Dry Run) — อ่านอย่างเดียว ไม่เขียนอะไรเลย
# ============================================================
def _preview_row_dict(parsed, plan=None, error: Optional[str] = None) -> dict:
    """แปลง (ParsedRow, RowPlan|None, error) → dict สำหรับ response"""
    return {
        "row_no": parsed.row_no,
        "student_id": parsed.student_id or None,
        "full_name": parsed.full_name,
        "student_no": parsed.student_no,
        "action": plan.action if plan is not None else ACTION_ERROR,
        "old_room_code": plan.old_room_code if plan is not None else None,
        # error plan ไม่ได้ใส่ new_room_code — fallback เป็นห้องที่พิมพ์มาเพื่อให้ครูเห็นแถวผิดบริบท
        "new_room_code": (plan.new_room_code if plan is not None else None) or (parsed.room_code or None),
        "old_role_label": plan.old_role_label if plan is not None else None,
        "new_role_label": plan.new_role_label if plan is not None else None,
        "changed_fields": list(plan.changed_fields) if plan is not None else [],
        "warnings": list(plan.warnings) if plan is not None else [],
        "error": error,
        "room_will_be_created": plan.room_will_be_created if plan is not None else False,
    }


async def preview_import_job(
    pool: asyncpg.Pool,
    job_id: int,
    *,
    access_scope: str = "all",
    access_level: Optional[str] = None,
) -> dict:
    """
    Dry Run: อ่านไฟล์ของงาน + เทียบกับ DB แล้วคืน "จะเกิดอะไรขึ้นบ้าง" — **ไม่เขียนอะไรเลย**

    - จำลองแถวตามลำดับ (ไฟล์อาจมีรหัสคนเดียวกัน 2 แถว — แถวหลังเห็นผลของแถวก่อน)
    - ตรวจสิทธิ์/ขอบเขตเดียวกับ `start_import_job` (ครูระดับชั้นเห็นเฉพาะงานระดับตัวเอง)
    - ดูได้เฉพาะงาน PENDING/FAILED (COMPLETED ลบไฟล์ทิ้งแล้ว)
    """
    async with pool.acquire() as conn:
        job = await conn.fetchrow("SELECT * FROM student_import_jobs WHERE id = $1", job_id)
        if not job:
            raise NotFoundError("ไม่พบงาน import นี้")

        if access_scope == "none":
            raise ForbiddenError("คุณยังไม่มีระดับชั้นที่รับผิดชอบ — ไม่สามารถดูตัวอย่างการนำเข้าได้")
        if access_scope == "level" and job["allowed_level"] != access_level:
            raise ForbiddenError("งานนี้ไม่ใช่ระดับชั้นของคุณ — ไม่สามารถดูตัวอย่างได้")
        if job["status"] not in (IMPORT_STATUS_PENDING, IMPORT_STATUS_FAILED):
            raise ConflictError("ดูตัวอย่างได้เฉพาะงานที่ยังไม่เริ่ม หรือล้มเหลวแล้ว (ไฟล์ถูกเก็บหลังงานเสร็จ)")

        file_path = job["file_path"]
        try:
            with open(file_path, "rb") as f:
                content = f.read()
        except FileNotFoundError:
            raise NotFoundError(f"ไม่พบไฟล์บน storage: {os.path.basename(file_path)}")
        except OSError as e:
            raise ValidationError(f"อ่านไฟล์จาก storage ไม่สำเร็จ: {e}")

        data_rows, col_index = load_workbook_rows(content)
        total = len(data_rows)
        parsed_rows = [parse_row(row, col_index, i + 1) for i, row in enumerate(data_rows)]

        # 🚀 โหลดล่วงหน้าครั้งเดียว (กัน N+1) — รวม soft-deleted เพื่อตรวจชน unique
        student_ids = sorted({p.student_id for p in parsed_rows if p.student_id})
        room_codes = sorted({p.room_code for p in parsed_rows if p.room_code})
        rooms = await _load_room_lookup(conn, room_codes)
        users = await _load_user_lookup(conn, student_ids)
        students_state = await _load_student_rows(conn, student_ids)

        ctx = _ImportCtx()
        job_year_id = job["academic_year_id"]
        allowed_level = job["allowed_level"]

        by_action = {
            ACTION_CREATE: 0, ACTION_UPDATE: 0, ACTION_MOVE: 0,
            ACTION_REACTIVATE: 0, ACTION_UNCHANGED: 0, ACTION_ERROR: 0,
        }
        out_rows: List[dict] = []
        top_warnings: List[str] = []
        if job_year_id is None:
            top_warnings.append(
                "งานนี้ไม่ได้ระบุปีการศึกษา — แถวที่ไม่กรอกปีจะใช้ปีปัจจุบัน ณ ตอนนำเข้า "
                "(อาจต่างจากตอน preview ถ้ามีการขึ้นปีใหม่ระหว่างนั้น)"
            )

        for idx, parsed in enumerate(parsed_rows):
            row_no = idx + 1

            if parsed.error:
                by_action[ACTION_ERROR] += 1
                out_rows.append(_preview_row_dict(parsed, error=parsed.error))
                continue

            # 🔎 ตรวจที่ DB จะฟ้อง (เฉพาะ preview — apply ปล่อยให้ DB error เป็น row error)
            if len(parsed.student_id) > 10:
                msg = f"รหัสนักเรียนยาวเกิน 10 ตัวอักษร ({len(parsed.student_id)}) — ฐานข้อมูลรับไม่ได้"
                by_action[ACTION_ERROR] += 1
                out_rows.append(_preview_row_dict(parsed, error=msg))
                continue
            if parsed.room_code and len(parsed.room_code) > 10:
                msg = f"รหัสห้องยาวเกิน 10 ตัวอักษร ({len(parsed.room_code)}) — ฐานข้อมูลรับไม่ได้"
                by_action[ACTION_ERROR] += 1
                out_rows.append(_preview_row_dict(parsed, error=msg))
                continue

            year_id, year_err = await _resolve_row_year(
                conn, data_rows[idx], col_index, ctx, job_year_id
            )
            if year_err or year_id is None:
                msg = year_err or "ยังไม่มีปีการศึกษาในระบบ — สร้างปีการศึกษาก่อนนำเข้า"
                by_action[ACTION_ERROR] += 1
                out_rows.append(_preview_row_dict(parsed, error=msg))
                continue

            # ห้อง
            room_info = rooms.get(parsed.room_code) if parsed.room_code else None
            if room_info is not None and room_info["deleted"]:
                msg = (
                    f"ห้อง {parsed.room_code} มีอยู่แต่ถูกลบ (soft-deleted) — "
                    "รหัสห้องนี้ชนกับของเดิม สร้างใหม่ไม่ได้"
                )
                by_action[ACTION_ERROR] += 1
                out_rows.append(_preview_row_dict(parsed, error=msg))
                continue
            if room_info is not None:
                room_id = room_info["id"]
                room_level = room_info["level"]
                room_will_be_created = False
            elif parsed.room_code:
                room_id = None
                room_level = parsed.room_code.split("/")[0] if "/" in parsed.room_code else parsed.room_code
                room_will_be_created = True
            else:
                room_id, room_level, room_will_be_created = None, None, False

            # บัญชีผู้ใช้
            user_info = users.get(parsed.student_id)
            if user_info is not None and user_info["deleted"]:
                msg = (
                    f"บัญชีผู้ใช้ {parsed.student_id} มีอยู่แต่ถูกลบ (soft-deleted) — "
                    "ชื่อนี้ชนกับของเดิม สร้างใหม่ไม่ได้"
                )
                by_action[ACTION_ERROR] += 1
                out_rows.append(_preview_row_dict(parsed, error=msg))
                continue
            resolved_user_id = user_info["id"] if user_info is not None else None
            user_will_be_created = resolved_user_id is None

            key = (parsed.student_id, year_id)
            state = students_state.setdefault(key, [])
            active_rows = [x for x in state if x.status == "active"]
            target_row = target_row_for(state, room_id, parsed.room_code)

            plan = classify_row(
                parsed,
                target_row=target_row,
                all_rows=state,
                active_rows=active_rows,
                room_id=room_id,
                room_level=room_level,
                allowed_level=allowed_level,
                resolved_user_id=resolved_user_id,
                user_will_be_created=user_will_be_created,
                room_will_be_created=room_will_be_created,
            )
            if plan.error:
                by_action[ACTION_ERROR] += 1
                out_rows.append(_preview_row_dict(parsed, plan=plan, error=plan.error))
                continue

            by_action[plan.action] += 1
            out_rows.append(_preview_row_dict(parsed, plan=plan))

            # 🧪 จำลองผลให้แถวถัดไปเห็น (เฉพาะในหน่วยความจำ)
            new_user_id = resolved_user_id
            if plan.user_will_be_created:
                synthetic_user_id = -row_no
                users[parsed.student_id] = {"id": synthetic_user_id, "deleted": False}
                new_user_id = synthetic_user_id
            # ห้องใหม่ที่ยังไม่มีจริง → ให้ id สังเคราะห์ติดลบ *ก่อน* จำลอง เพื่อให้แถวถัดไป
            # ที่ห้องเดียวกันเห็นห้องนี้ (ไม่งั้น room_id จะเป็น None แล้วจับ target ผิด)
            sim_room_id = room_id
            if plan.room_will_be_created and parsed.room_code:
                sim_room_id = -row_no
                rooms[parsed.room_code] = {"id": sim_room_id, "level": room_level, "deleted": False}
            apply_plan_to_state(
                state, plan, parsed,
                room_id=sim_room_id, room_code=parsed.room_code,
                user_id=new_user_id, synthetic_id=-row_no,
            )

    selected = _parse_selected_rows(job["selected_rows"])
    return {
        "job_id": job_id,
        "total_rows": total,
        "academic_year_id": job_year_id,
        "selected_rows": sorted(selected) if selected is not None else None,
        "summary": {
            "total": total,
            "by_action": by_action,
            "selectable": sum(
                by_action[a]
                for a in (ACTION_CREATE, ACTION_UPDATE, ACTION_MOVE, ACTION_REACTIVATE)
            ),
        },
        "rows": out_rows,
        "warnings": top_warnings,
    }


async def _claim_job(pool: asyncpg.Pool, job_id: int) -> Optional[dict]:
    """
    worker ครอบงาน: ล็อกแถว → ตรวจสถานะ (PENDING/QUEUED) → ตั้ง PROCESSING + audit
    คืน job dict (พร้อม file_path) หรือ None ถ้าจบ/ถูกครอบไปแล้ว
    """
    async with pool.acquire() as conn:
        async with conn.transaction():
            job = await conn.fetchrow(
                "SELECT * FROM student_import_jobs WHERE id = $1 FOR UPDATE", job_id
            )
            if not job:
                logger.warning(f"⚠️ Job {job_id} ไม่มีอยู่ — ข้าม")
                return None
            if job["status"] not in CLAIMABLE_STATUS:
                logger.info(f"ℹ️ Job {job_id} จบ/ถูกครอบไปแล้ว (status={job['status']}) — ข้าม")
                return None

            await conn.execute(
                """
                UPDATE student_import_jobs
                SET status = 'PROCESSING', started_at = COALESCE(started_at, NOW()), updated_at = NOW()
                WHERE id = $1
                """,
                job_id,
            )
            await AuditLogger("import_service").log(
                conn=conn,
                action="PROCESS_IMPORT_JOB",
                actor_identifier=str(job["created_by"]) if job["created_by"] else "worker",
                client_source="worker",
                user_id=job["created_by"],
                entity_type="student_import_job",
                entity_id=str(job_id),
                old_values={"status": job["status"]},
                new_values={"status": "PROCESSING"},
            )
    return dict(job)


async def _set_job_result(
    pool: asyncpg.Pool,
    job_id: int,
    *,
    status: str,
    error_message: Optional[str] = None,
    total: Optional[int] = None,
    imported: Optional[int] = None,
    skipped: Optional[int] = None,
    errors: Optional[list] = None,
) -> None:
    """จบงาน: เขียนผลลัพธ์ (COMPLETED/FAILED) + error_logs + audit ภายใน transaction เดียว"""
    error_logs = (errors or [])[:MAX_ERROR_LOGS]

    async with pool.acquire() as conn:
        async with conn.transaction():
            job = await conn.fetchrow(
                "SELECT status, created_by, file_path FROM student_import_jobs WHERE id = $1", job_id
            )
            if not job:
                return
            old_status = job["status"]

            if status == IMPORT_STATUS_FAILED:
                await conn.execute(
                    """
                    UPDATE student_import_jobs
                    SET status = 'FAILED', error_message = $2, error_logs = $3::jsonb,
                        completed_at = NOW(), updated_at = NOW()
                    WHERE id = $1
                    """,
                    job_id, error_message, json.dumps(error_logs, ensure_ascii=False),
                )
            else:
                await conn.execute(
                    """
                    UPDATE student_import_jobs
                    SET status = 'COMPLETED', total_rows = $2, processed_rows = $2,
                        imported_count = $3, skipped_count = $4, error_logs = $5::jsonb,
                        error_message = NULL,   -- ล้าง error เก่า (กัน UI โชว์ค้างหลังเสร็จ)
                        completed_at = NOW(), updated_at = NOW()
                    WHERE id = $1
                    """,
                    job_id, total, imported, skipped, json.dumps(error_logs, ensure_ascii=False),
                )

            # 🛡️ Audit log — ต้องอยู่ใน transaction เดียวกับการเปลี่ยนสถานะ (กฎทุก create/update/delete)
            # (เดิมเขียนผิดไปอยู่ใต้ except ของการลบไฟล์ → audit ไม่ถูกเขียนตอนจบงานปกติ)
            await AuditLogger("import_service").log(
                conn=conn,
                action="COMPLETE_IMPORT_JOB" if status == IMPORT_STATUS_COMPLETED else "FAIL_IMPORT_JOB",
                actor_identifier=str(job["created_by"]) if job["created_by"] else "worker",
                client_source="worker",
                user_id=job["created_by"],
                entity_type="student_import_job",
                entity_id=str(job_id),
                status="success" if status == IMPORT_STATUS_COMPLETED and not error_logs else
                       ("partial" if status == IMPORT_STATUS_COMPLETED else "error"),
                error_detail=error_message,
                old_values={"status": old_status},
                new_values={"status": status, **({"error_message": error_message} if error_message else {})},
            )

    # งานเสร็จแล้ว → ลบไฟล์ออกจาก storage (นอก transaction — ไม่กระทบสถานะงาน)
    # FAILED เก็บไฟล์ไว้ให้ลองใหม่ (start_import_job ล้าง error และสร้าง queue ใหม่)
    if status == IMPORT_STATUS_COMPLETED and job.get("file_path"):
        try:
            os.remove(job["file_path"])
        except OSError as e:
            logger.warning(f"⚠️ ลบไฟล์ storage ไม่สำเร็จ: {job['file_path']} ({e})")


async def process_import_job(pool: asyncpg.Pool, job_id: int) -> dict:
    """
    ⚙️ ฟังก์ชันหลักของ Worker — ครอบงาน → อ่านไฟล์ → ทยอย insert เป็น batch → update progress → จบ

    - แต่ละ batch เป็น transaction แยก (กันล็อกยาว + commit progress เป็นระยะ)
    - อัปเดต processed_rows ทุก batch → เอาไปทำ progress bar
    - แถวที่ข้อมูลผิด → ข้าม (บันทึกลง error_logs) ; ไฟล์พัง/ข้อผิดพลาดร้ายแรง → FAILED
    """
    job = await _claim_job(pool, job_id)
    if job is None:
        return {"status": "SKIPPED", "reason": "already_finished_or_claimed"}

    file_path = job["file_path"]
    default_password = job["default_password"] or "1234"
    allowed_level = job["allowed_level"]
    created_by = job["created_by"]
    # 🌟 ปีของงานนี้ (migration 028) — ไฟล์ที่ไม่มีคอลัมน์ "ปีการศึกษา" จะตกมาอยู่ปีนี้
    #    job เก่าที่ค้างอยู่ (คอลัมน์ยัง NULL) → worker จะถอยไปใช้ปีปัจจุบันให้เอง
    job_year_id = job["academic_year_id"]
    # 🌟 row_no ที่ผู้ใช้เลือกจากหน้า dry-run (None = ใช้ทั้งไฟล์ — client เดิม)
    selected_rows = _parse_selected_rows(job.get("selected_rows"))
    imported = 0
    skipped = 0
    errors: List[str] = []

    try:
        # 1. อ่านไฟล์จาก storage
        try:
            with open(file_path, "rb") as f:
                content = f.read()
        except FileNotFoundError:
            # แสดงแค่ basename — อย่า leak path เต็มบน server ออกไปยังผู้ใช้
            raise ValidationError(f"ไม่พบไฟล์บน storage: {os.path.basename(file_path)}")
        except OSError as e:
            raise ValidationError(f"อ่านไฟล์จาก storage ไม่สำเร็จ: {e}")

        # 2. แยกแถว + ตรวจคอลัมน์ (เป๊ะ)
        data_rows, col_index = load_workbook_rows(content)
        total = len(data_rows)

        # 3. ทยอย insert เป็น batch
        batch_size = settings.IMPORT_BATCH_SIZE
        ctx = _ImportCtx()

        async with pool.acquire() as conn:
            for start in range(0, total, batch_size):
                chunk = data_rows[start:start + batch_size]

                # 📸 snapshot ตัวนับก่อนลอง batch — ถ้า batch rollback จะได้คืนค่า (กันนับซ้ำ)
                snapshot_imported, snapshot_skipped, snapshot_errors_len = imported, skipped, len(errors)
                try:
                    # Batch ปกติ: transaction เดียวทั้ง chunk
                    async with conn.transaction():
                        for idx, r in enumerate(chunk):
                            row_no = start + idx + 1
                            # 🌟 ข้ามแถวที่ผู้ใช้ไม่เลือก — ก่อนแตะ DB เพื่อไม่สร้าง user/room
                            if selected_rows is not None and row_no not in selected_rows:
                                continue
                            ok, err, _action = await _process_single_row(
                                conn, r, col_index, ctx,
                                default_password=default_password, allowed_level=allowed_level,
                                job_year_id=job_year_id,
                            )
                            if ok:
                                imported += 1
                            else:
                                skipped += 1
                                errors.append(f"แถว {row_no}: {err}")
                except asyncpg.PostgresError as e:
                    # Batch พัง (rollback ทั้ง chunk) → คืน counter + เคลียร์ cache
                    # (IDs ที่ insert ใน batch ที่พังถูก rollback ไปแล้ว → cache เก่า = phantom ID)
                    imported, skipped = snapshot_imported, snapshot_skipped
                    del errors[snapshot_errors_len:]
                    ctx.room_cache.clear()
                    ctx.user_cache.clear()
                    # 🌟 year_cache ต้องเคลียร์ด้วยเหตุผลเดียวกัน — แต่จริง ๆ แล้วค่าปีไม่ผูกกับ
                    #    transaction (อ่านจาก academic_years ซึ่งไม่ได้ถูก insert ในงานนี้)
                    #    ⇒ เคลียร์เพื่อความสม่ำเสมอของสัญญา "cache ทั้งชุดถูกล้างพร้อมกัน"
                    ctx.year_cache.clear()
                    logger.error(f"⚠️ batch job {job_id} พัง ({e}) — fallback ทีละแถว")
                    for idx, r in enumerate(chunk):
                        row_no = start + idx + 1
                        if selected_rows is not None and row_no not in selected_rows:
                            continue
                        try:
                            async with conn.transaction():
                                ok, err, _action = await _process_single_row(
                                    conn, r, col_index, ctx,
                                    default_password=default_password, allowed_level=allowed_level,
                                    job_year_id=job_year_id,
                                )
                        except Exception as row_err:
                            ok, err = False, f"ไม่สามารถบันทึกแถวนี้ได้ ({row_err})"
                        if ok:
                            imported += 1
                        else:
                            skipped += 1
                            errors.append(f"แถว {row_no}: {err}")

                # 4. อัปเดต progress ทุก batch (หลังจาก batch commit แล้ว)
                await conn.execute(
                    """
                    UPDATE student_import_jobs
                    SET processed_rows = $2, updated_at = NOW()
                    WHERE id = $1
                    """,
                    job_id, start + len(chunk),
                )

    except ValidationError as e:
        logger.error(f"❌ Job {job_id} invalid: {e}")
        await _set_job_result(pool, job_id, status=IMPORT_STATUS_FAILED, error_message=str(e), errors=errors)
        return {"status": "FAILED", "reason": str(e)}
    except Exception as e:
        logger.exception(f"❌ Job {job_id} พังแบบไม่คาดคิด: {e}")
        await _set_job_result(pool, job_id, status=IMPORT_STATUS_FAILED, error_message=str(e), errors=errors)
        return {"status": "FAILED", "reason": str(e)}
    else:
        # 5. สำเร็จ — เขียนผลรวม + COMPLETED
        await _set_job_result(
            pool, job_id,
            status=IMPORT_STATUS_COMPLETED,
            total=total, imported=imported, skipped=skipped, errors=errors,
        )
        logger.info(f"✅ Job {job_id} COMPLETED — total={total} imported={imported} skipped={skipped}")
        return {"status": "COMPLETED", "total_rows": total, "imported": imported, "skipped": skipped, "errors": errors[:50]}


# ============================================================
# 🔧 Recovery — กู้คืนงานค้างเมื่อ worker restart
# ============================================================
async def recover_stuck_jobs(pool: asyncpg.Pool) -> None:
    """
    เรียกตอน worker เริ่มต้น: งานที่ค้างนานเกิน → reset กลับ QUEUED + ยิงคิวใหม่
    - PROCESSING ค้าง > 35 นาที: worker ก่อนหน้าตายกลางคัน
    - QUEUED ค้าง > 35 นาที: Redis หายไป (job ที่ start แล้วแต่คิวหาย) — กันติดค้างถาวร
      (QUEUED ถูกกันออกจาก RESTARTABLE_STATUS แล้ว ต้องพึ่ง recovery นี้แทน)
    """
    async with pool.acquire() as conn:
        async with conn.transaction():
            rows = await conn.fetch(
                """
                SELECT id, created_by, status FROM student_import_jobs
                WHERE status IN ('PROCESSING', 'QUEUED')
                  AND updated_at < NOW() - make_interval(mins => $1)
                FOR UPDATE
                """,
                settings.IMPORT_RECOVERY_STALE_MINUTES,
            )
            for r in rows:
                await conn.execute(
                    "UPDATE student_import_jobs SET status = 'QUEUED', updated_at = NOW() WHERE id = $1",
                    r["id"],
                )
                await AuditLogger("import_service").log(
                    conn=conn,
                    action="RECOVER_IMPORT_JOB",
                    actor_identifier=str(r["created_by"]) if r["created_by"] else "worker",
                    client_source="worker",
                    user_id=r["created_by"],
                    entity_type="student_import_job",
                    entity_id=str(r["id"]),
                    old_values={"status": r["status"]},
                    new_values={"status": "QUEUED"},
                )

    for r in rows:
        try:
            await enqueue_import_job(r["id"])
        except Exception as e:
            logger.error(f"⚠️ re-enqueue job {r['id']} หลัง recovery ล้มเหลว: {e}")
