"""
🧠 ตัววางแผนการนำเข้านักเรียน (Pure — ไม่แตะ DB / FastAPI)
=========================================================
ใช้ร่วมกันสองที่:
- `import_service.preview_import_job`  → dry-run (อ่าน DB แล้วจำลองผลด้วย `apply_plan_to_state`)
- `import_service._process_single_row` → งานจริง (ใช้ `classify_row` ตัดสิน action/ค่าที่จะเขียน)

เหตุผลที่ต้องมีที่เดียว: preview กับ apply ต้องตอบตรงกัน ("จะแก้อะไร") — ถ้าเขียน diff
แยกกันสองชุด วันหนึ่งจะเพี้ยนโดยไม่มีใครรู้ จนครูเห็น preview อย่าง แต่ข้อมูลถูกเขียนอีกอย่าง

⚠️ ห้าม import `import_service` จากที่นี่ (จะ circular) — โมดูลนี้พึ่งแค่
`student_service.map_role_label` + `core.rbac` และ helper แปลงเซลล์Excelเท่านั้น
"""
from dataclasses import dataclass, field
from datetime import datetime
from typing import List, Optional, Iterable

from services.student_service import map_role_label, SCHOOL_WIDE_ROLES
from core.rbac import get_role_permissions, get_role_is_admin, get_role_info

# ============================================================
# 🏷️ Action ที่เป็นไปได้
# ============================================================
ACTION_CREATE = "create"           # ยังไม่มีแถวของคนนี้ในปี/ห้องเป้าหมาย → เพิ่มใหม่
ACTION_UPDATE = "update"           # มีแถวอยู่แล้ว แต่ข้อมูล/สิทธิ์ต่าง (หรือต้องปิดแถวซ้ำ)
ACTION_MOVE = "move"               # ย้ายเข้าห้องเป้าหมาย (แถวเดิมที่อื่นจะถูกปิด)
ACTION_REACTIVATE = "reactivate"   # แถวเดิมที่ห้องเป้าหมายถูก superseded → เปิดคืน
ACTION_UNCHANGED = "unchanged"     # เหมือนเดิมทุกอย่าง → ไม่ต้องเขียน
ACTION_ERROR = "error"             # ข้อมูลผิด / ไม่มีสิทธิ์ / ชน unique

# action ที่ผู้ใช้เลือกนำเข้าได้ (unchanged/error ไม่มีความหมายให้เลือก)
SELECTABLE_ACTIONS = {ACTION_CREATE, ACTION_UPDATE, ACTION_MOVE, ACTION_REACTIVATE}


# ============================================================
# 🔧 Helper แปลงค่าเซลล์ (ใช้ร่วมกับ import_service — ที่เดียว)
# ============================================================
def cell_to_str(value) -> str:
    """แปลงค่าเซลล์ Excel → string ที่อ่านง่าย (ตัด .0 ของ float ที่ลงตัว เช่น 40000.0 → '40000')"""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def to_int(value) -> int:
    """แปลงค่าจาก Excel → int (รับ int/float/str; ว่าง = 0) — raise ValueError ถ้าไม่ใช่ตัวเลข"""
    if value is None:
        return 0
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value)
    s = str(value).strip()
    return int(s) if s else 0


def _get(r: tuple, col_index: dict, name: str):
    """ดึงค่าคอลัมน์ตามชื่อจาก tuple แถว (ปลอดภัยถ้า index เกิน)"""
    i = col_index.get(name)
    return r[i] if i is not None and i < len(r) else None


def _norm_opt(value) -> Optional[str]:
    """ normalize ค่า string ที่อาจเป็น None/"" → None; ที่เหลือ strip """
    if value is None:
        return None
    s = str(value).strip()
    return s or None


def _norm_str(value) -> str:
    return "" if value is None else str(value).strip()


# ============================================================
# 🧾 แถวที่อ่านจาก Excel (ผ่านการตรวจพื้นฐานแล้ว)
# ============================================================
@dataclass
class ParsedRow:
    row_no: int                      # 1-based ลำดับใน data_rows (ตรงกับ error_logs เดิม)
    student_id: str
    room_code: str
    student_no: int
    prefix: Optional[str]
    first_name: str
    last_name: str
    nickname: Optional[str]
    role_label: str                  # ข้อความดิบจากไฟล์ ("" = เว้นว่าง)
    explicit_role: Optional[str]     # None = เว้นว่าง (ให้ใช้ตำแหน่งเดิม); ไม่ใช่ None = ผู้ใช้ระบุชัด
    error: Optional[str] = None

    @property
    def full_name(self) -> str:
        return " ".join(p for p in (self.prefix, self.first_name, self.last_name) if p).strip()


def parse_row(r: tuple, col_index: dict, row_no: int = 0) -> ParsedRow:
    """
    อ่าน/ตรวจแถวระดับ "รูปแบบ" (ไม่ต้องรู้ DB):
    - รหัสว่าง / ขึ้นต้น 000 (แถวตัวอย่าง Template) / ไม่มีชื่อ-นามสกุล / เลขที่ไม่ใช่ตัวเลข
    """
    student_id = cell_to_str(_get(r, col_index, "รหัสนักเรียน"))
    room_code = cell_to_str(_get(r, col_index, "ห้องเรียน"))
    prefix = _norm_opt(_get(r, col_index, "คำนำหน้า"))
    first_name = _norm_str(_get(r, col_index, "ชื่อ"))
    last_name = _norm_str(_get(r, col_index, "นามสกุล"))
    nickname = _norm_opt(_get(r, col_index, "ชื่อเล่น"))
    role_label = _norm_str(_get(r, col_index, "ตำแหน่งในห้องเรียน"))
    explicit_role = map_role_label(role_label) if role_label else None

    parsed = ParsedRow(
        row_no=row_no,
        student_id=student_id,
        room_code=room_code,
        student_no=0,
        prefix=prefix,
        first_name=first_name,
        last_name=last_name,
        nickname=nickname,
        role_label=role_label,
        explicit_role=explicit_role,
    )

    if not student_id:
        parsed.error = "ไม่มีรหัสนักเรียน"
        return parsed
    if student_id.startswith("000"):
        parsed.error = "รหัสขึ้นต้น 000 = แถวตัวอย่างจาก Template — ลบแถวตัวอย่างออกก่อนอัปโหลด"
        return parsed

    raw_no = _get(r, col_index, "เลขที่")
    try:
        parsed.student_no = to_int(raw_no)
    except (ValueError, TypeError):
        parsed.error = f"เลขที่ต้องเป็นตัวเลข (ได้ค่า: {raw_no!r})"
        return parsed

    if not first_name and not last_name:
        parsed.error = "ไม่มีชื่อ-นามสกุล"
        return parsed

    return parsed


# ============================================================
# 🗂️ แถว student ที่มีอยู่ใน DB (ต่อคน/ปี)
# ============================================================
@dataclass
class ExistingStudentRow:
    id: int
    student_id: str
    room_id: Optional[int]
    room_code: Optional[str]
    user_id: Optional[int]
    student_no: Optional[int]
    prefix: Optional[str]
    first_name: Optional[str]
    last_name: Optional[str]
    nickname: Optional[str]
    class_role: Optional[str]
    staff_level: Optional[str]
    is_admin: bool
    permissions: list
    status: str
    updated_at: Optional[datetime] = None


def _row_sort_key(row: ExistingStudentRow):
    return (row.updated_at or datetime.min, row.id)


def pick_role_source(rows: Iterable[ExistingStudentRow],
                     target_row: Optional[ExistingStudentRow]) -> Optional[ExistingStudentRow]:
    """
    เลือกแถวต้นทางของ "ตำแหน่งเดิม" (ใช้เมื่อไฟล์เว้นช่องตำแหน่ง):
      1. target row ที่ active อยู่ (คนอยู่ห้องเดิม)
      2. active แถวอื่น (เช่น ย้ายห้อง — ใช้ตำแหน่งจากห้องที่จากมา) — เอาใหม่สุดก่อน
      3. target row (สถานะอื่น เช่น superseded)
      4. แถวใดก็ได้ของคนนี้ในปีนั้น (ใหม่สุด)
      5. ไม่มี
    """
    rows = list(rows or [])
    if target_row and target_row.status == "active":
        return target_row

    active_others = [
        r for r in rows
        if r.status == "active" and (target_row is None or r.id != target_row.id)
    ]
    if active_others:
        return max(active_others, key=_row_sort_key)

    if target_row is not None:
        return target_row
    return max(rows, key=_row_sort_key) if rows else None


# ============================================================
# 📋 แผนของ 1 แถว
# ============================================================
@dataclass
class RowPlan:
    action: str
    effective_role: str
    permissions: List[str]
    is_admin: bool
    staff_level: Optional[str]
    target_row_id: Optional[int] = None
    source_row_id: Optional[int] = None
    old_room_code: Optional[str] = None
    new_room_code: Optional[str] = None
    old_role_label: Optional[str] = None
    new_role_label: Optional[str] = None
    changed_fields: List[str] = field(default_factory=list)
    will_supersede: int = 0
    warnings: List[str] = field(default_factory=list)
    room_will_be_created: bool = False
    user_will_be_created: bool = False
    error: Optional[str] = None


def _diff_fields(
    baseline: Optional[ExistingStudentRow],
    parsed: ParsedRow,
    *,
    effective_role: str,
    staff_level: Optional[str],
    is_admin: bool,
    permissions: List[str],
) -> List[str]:
    """ฟิลด์ที่ค่าที่จะเขียนต่างจากแถวเดิม (normalize ""≡None, permissions เทียบเป็น set)"""
    if baseline is None:
        return []
    changed: List[str] = []
    # NULL กับ 0 ถือว่าเท่ากัน (apply เขียนค่าที่แปลงแล้ว)
    if (baseline.student_no if baseline.student_no is not None else 0) != parsed.student_no:
        changed.append("เลขที่")
    if _norm_opt(baseline.prefix) != parsed.prefix:
        changed.append("คำนำหน้า")
    if _norm_str(baseline.first_name) != parsed.first_name:
        changed.append("ชื่อ")
    if _norm_str(baseline.last_name) != parsed.last_name:
        changed.append("นามสกุล")
    if _norm_opt(baseline.nickname) != parsed.nickname:
        changed.append("ชื่อเล่น")
    if (baseline.class_role or "student") != effective_role:
        changed.append("ตำแหน่ง")
    if _norm_opt(baseline.staff_level) != _norm_opt(staff_level):
        changed.append("ระดับชั้น")
    if bool(baseline.is_admin) != bool(is_admin):
        changed.append("สิทธิ์ผู้ดูแล")
    if set(baseline.permissions or []) != set(permissions or []):
        changed.append("สิทธิ์การใช้งาน")
    return changed


def classify_row(
    parsed: ParsedRow,
    *,
    target_row: Optional[ExistingStudentRow],
    all_rows: List[ExistingStudentRow],
    active_rows: List[ExistingStudentRow],
    room_id: Optional[int],
    room_level: Optional[str],
    allowed_level: Optional[str],
    resolved_user_id: Optional[int],
    user_will_be_created: bool,
    room_will_be_created: bool = False,
) -> RowPlan:
    """
    ตัดสิน action + ค่าที่จะเขียนของ 1 แถว

    ⚠️ ตรวจสิทธิ์ school-wide/scope จาก **explicit_role เท่านั้น** (ป้ายที่ผู้ใช้พิมพ์)
       ไม่ใช่ role ที่ถูก preserve — กันช่องโหว่ให้ครูระดับชั้น "แก้" แถวแอดมิน
       ที่ช่องตำแหน่งเว้นว่าง (การสร้าง role ระดับโรงเรียนยังถูกบล็อกโดยปริยาย)
    """
    # 1) สิทธิ์
    if allowed_level is not None and parsed.explicit_role in SCHOOL_WIDE_ROLES:
        return RowPlan(
            action=ACTION_ERROR,
            effective_role=parsed.explicit_role or "student",
            permissions=[], is_admin=False, staff_level=None,
            error=(
                f"ตำแหน่ง '{parsed.role_label}' ({parsed.explicit_role}) สร้างได้เฉพาะผู้ดูแลทั้งโรงเรียน — "
                f"ครูระดับชั้น ({allowed_level}) นำเข้าไม่ได้"
            ),
        )

    school_wide_explicit = parsed.explicit_role in SCHOOL_WIDE_ROLES
    if allowed_level is not None and not school_wide_explicit and room_level != allowed_level:
        return RowPlan(
            action=ACTION_ERROR,
            effective_role=parsed.explicit_role or "student",
            permissions=[], is_admin=False, staff_level=None,
            error=f"ระดับชั้น {room_level or '-'} ไม่ตรงกับสิทธิ์ของคุณ ({allowed_level})",
        )

    # 2) ตำแหน่งที่มีผลจริง (เว้นว่าง = ใช้ของเดิม)
    role_source = pick_role_source(all_rows, target_row)
    if parsed.explicit_role is not None:
        effective_role = parsed.explicit_role
    elif role_source is not None and role_source.class_role:
        effective_role = role_source.class_role
    else:
        effective_role = "student"

    permissions = get_role_permissions(effective_role)
    is_admin = get_role_is_admin(effective_role)

    if effective_role == "teacher":
        if parsed.explicit_role is None and role_source is not None and role_source.staff_level:
            staff_level = role_source.staff_level
        else:
            staff_level = room_level
    else:
        staff_level = None

    # 3) แถว baseline สำหรับ diff (target ถ้ามี; กรณีย้าย/active อยู่ที่อื่นใช้ role_source)
    baseline = target_row
    if baseline is None and role_source is not None:
        # ใช้เฉพาะตอนเป็น move/placement — create ที่มี active school-wide อยู่จะไม่ใช่ move
        baseline = role_source

    changed_fields = _diff_fields(
        baseline, parsed,
        effective_role=effective_role, staff_level=staff_level,
        is_admin=is_admin, permissions=permissions,
    )
    user_changed = (
        user_will_be_created
        or (baseline is not None and baseline.user_id != resolved_user_id)
    )

    # 4) แถว active ที่ supersede guard จะปิด (เฉพาะกรณี "มีห้อง")
    # 🔑 ใช้ `parsed.room_code` ไม่ใช่ `room_id is not None` — ห้องที่ยังไม่มีในระบบก็ยังเป็น
    #    "มีห้อง" (apply จะสร้างให้แล้วใช้ guard ตามปกติ) ⇒ ถ้าใช้ room_id จะเข้าใจผิดเป็น
    #    แถว school-wide (ห้องว่าง) และไม่ปิดแถวเดิม
    has_room = bool(parsed.room_code)
    guard_rows: List[ExistingStudentRow] = []
    if has_room:
        for x in active_rows:
            if target_row is not None and x.id == target_row.id:
                continue
            # room_id None = ห้องใหม่ที่ยังไม่สร้าง ⇒ แถวในห้องอื่นทุกแถวจะถูกปิด
            if x.room_id is not None and x.room_id != room_id:
                guard_rows.append(x)
            elif x.room_id is None and x.class_role is not None and x.class_role not in SCHOOL_WIDE_ROLES:
                guard_rows.append(x)

    guard_ids = {x.id for x in guard_rows}
    preserved_active = [
        x for x in active_rows
        if x.id not in guard_ids and not (target_row is not None and x.id == target_row.id)
    ]

    # 5) action
    warnings: List[str] = []
    if has_room:
        if target_row is not None and target_row.status == "superseded":
            action = ACTION_MOVE if guard_rows else ACTION_REACTIVATE
        elif target_row is not None:
            if changed_fields or user_changed or guard_rows:
                action = ACTION_UPDATE
            else:
                action = ACTION_UNCHANGED
        else:
            action = ACTION_MOVE if guard_rows else ACTION_CREATE
    else:
        # ห้องว่าง (ไม่ระบุห้อง): apply ไม่มี supersede guard และไม่เปิดแถว superseded คืน
        if target_row is not None:
            if target_row.status == "superseded":
                warnings.append("แถวนี้ถูกปิดอยู่ (superseded) — การนำเข้าห้องว่างจะไม่อัปเดตสถานะให้")
            if changed_fields or user_changed:
                action = ACTION_UPDATE
            else:
                action = ACTION_UNCHANGED
        else:
            action = ACTION_CREATE
        if preserved_active:
            warnings.append(
                "มีแถว active อื่นอยู่ — การนำเข้าห้องว่างจะไม่ปิดแถวนั้น (อาจเหลือ active ซ้อน)"
            )

    if has_room and preserved_active:
        warnings.append(
            "มีแถว active ที่ supersede guard ยกเว้น (เช่น บทบาทระดับโรงเรียน) — จะเหลือ active ซ้อน"
        )
    if room_will_be_created:
        warnings.append(f"ห้อง {parsed.room_code} ยังไม่มี — ระบบจะสร้างให้ตอนนำเข้า")

    # 6) ห้อง/ตำแหน่งเดิม-ใหม่ สำหรับแสดงผล
    if action == ACTION_MOVE:
        old_room_code = role_source.room_code if role_source is not None else None
    elif target_row is not None:
        old_room_code = target_row.room_code
    else:
        old_room_code = None

    if action == ACTION_CREATE:
        old_role_label = None
    elif action == ACTION_MOVE:
        old_role_label = (
            get_role_info(role_source.class_role)["label"]
            if role_source is not None and role_source.class_role else None
        )
    elif target_row is not None:
        old_role_label = (
            get_role_info(target_row.class_role)["label"]
            if target_row.class_role else None
        )
    else:
        old_role_label = None

    return RowPlan(
        action=action,
        effective_role=effective_role,
        permissions=permissions,
        is_admin=is_admin,
        staff_level=staff_level,
        target_row_id=target_row.id if target_row is not None else None,
        source_row_id=role_source.id if role_source is not None else None,
        old_room_code=old_room_code,
        new_room_code=parsed.room_code or None,
        old_role_label=old_role_label,
        new_role_label=get_role_info(effective_role)["label"],
        changed_fields=changed_fields,
        will_supersede=len(guard_rows),
        warnings=warnings,
        room_will_be_created=room_will_be_created,
        user_will_be_created=user_will_be_created,
    )


# ============================================================
# 🧪 จำลองผลลัพธ์บน state (ใช้กับ preview เท่านั้น)
# ============================================================
def apply_plan_to_state(
    state: List[ExistingStudentRow],
    plan: RowPlan,
    parsed: ParsedRow,
    *,
    room_id: Optional[int],
    room_code: str,
    user_id: Optional[int],
    synthetic_id: int,
) -> None:
    """
    ปรับ `state` (list แถวของนักเรียนคนนี้ในปีนี้) ให้เหมือนผลของ SQL จริง:
      - มีห้อง: upsert target (เปิด superseded คืน) + supersede guard
      - ห้องว่าง: update/insert เฉย ๆ ไม่แตะ status ไม่มี guard
    `state` ถูกแก้ในที่ — แถวถัดไปที่คนเดียวกันจะเห็นผลของแถวก่อน
    """
    if plan.action in (ACTION_ERROR, ACTION_UNCHANGED):
        return

    # 🔑 target ต้องมาจาก id ที่ classify เลือกไว้เท่านั้น — ถ้าไม่มี = create
    #    (⚠️ ห้าม fallback ไปหาแถว "room_id เท่ากับ room_id" เมื่อ room_id เป็น None
    #     เพราะกรณีห้องใหม่ที่ยังไม่ถูกสร้าง room_id ก็เป็น None ⇒ จะไปจับแถว school-wide
    #     room_id NULL ผิดคน)
    target = None
    if plan.target_row_id is not None:
        target = next((x for x in state if x.id == plan.target_row_id), None)

    if target is not None:
        target.room_id = room_id
        target.room_code = room_code or None
        target.user_id = user_id
        target.student_no = parsed.student_no
        target.prefix = parsed.prefix
        target.first_name = parsed.first_name
        target.last_name = parsed.last_name
        target.nickname = parsed.nickname
        target.class_role = plan.effective_role
        target.staff_level = plan.staff_level
        target.is_admin = plan.is_admin
        target.permissions = list(plan.permissions)
        if room_id is not None and target.status == "superseded":
            target.status = "active"
    else:
        target = ExistingStudentRow(
            id=synthetic_id,
            student_id=parsed.student_id,
            room_id=room_id,
            room_code=room_code or None,
            user_id=user_id,
            student_no=parsed.student_no,
            prefix=parsed.prefix,
            first_name=parsed.first_name,
            last_name=parsed.last_name,
            nickname=parsed.nickname,
            class_role=plan.effective_role,
            staff_level=plan.staff_level,
            is_admin=plan.is_admin,
            permissions=list(plan.permissions),
            status="active",
            updated_at=None,
        )
        state.append(target)

    # supersede guard — เฉพาะกรณีมีห้อง (ตรงกับ SQL ใน import_service)
    if room_id is not None:
        for x in state:
            if x.id == target.id:
                continue
            if x.status != "active":
                continue
            if (x.room_id is not None and x.room_id != room_id) or (
                x.room_id is None and x.class_role is not None and x.class_role not in SCHOOL_WIDE_ROLES
            ):
                x.status = "superseded"


def target_row_for(
    state: List[ExistingStudentRow],
    room_id: Optional[int],
    room_code: str = "",
) -> Optional[ExistingStudentRow]:
    """
    แถวที่ตรงกับ "ห้องเป้าหมาย" — ใช้เป็น target_row ใน preview/apply

    ⚠️ `room_id is None` มีสองความหมาย:
      - `room_code` ว่าง → ห้องว่าง (school-wide) ⇒ target คือแถว room_id NULL
      - `room_code` ไม่ว่างแต่ room_id None → **ห้องยังไม่มีในระบบ** ⇒ ยังไม่มี target
        (ห้ามไปจับแถว room_id NULL เพราะคนละเรื่อง)
    """
    if room_code and room_id is None:
        return None
    if room_id is not None:
        candidates = [x for x in state if x.room_id == room_id]
    else:
        candidates = [x for x in state if x.room_id is None]
    return min(candidates, key=lambda x: x.id) if candidates else None
