"""🧾 logstream — แปลง stream จาก Docker logs API เป็นบรรทัดที่หน้าเว็บอ่านได้

Docker API ตอบ `/containers/{id}/logs` เป็น multiplexed stream (non-TTY):
    [1 byte stream][3 bytes zero][4 bytes big-endian size][payload ...]
- stream 1 = stdout, 2 = stderr, 0 = stdin
- container ที่เปิด TTY จะได้ raw text ล้วน (ไม่มี header)

⚠️ กับดักจริง: frame ถูกตัดกลางทางได้ (partial), มี byte ที่ไม่ใช่ UTF-8,
   และ log มี ANSI color code ติดมา ⇒ parser ต้องทนทุกกรณี (unit test ครอบไว้)
"""
from __future__ import annotations

import re
import struct
from typing import Optional

_ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[0-9A-Za-z]")
_TS_RE = re.compile(r"^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z) (.*)$")


def strip_ansi(text: str) -> str:
    return _ANSI_RE.sub("", text)


def _split_ts(line: str) -> tuple[Optional[str], str]:
    m = _TS_RE.match(line)
    if m:
        return m.group(1), m.group(2)
    return None, line


def _decode(payload: bytes) -> str:
    return payload.decode("utf-8", errors="replace")


def _append_lines(payload: bytes, stream: str) -> list[dict]:
    text = strip_ansi(_decode(payload))
    out = []
    for line in text.splitlines():
        ts, msg = _split_ts(line)
        if msg.strip() == "" and ts is None:
            continue
        out.append({"ts": ts, "stream": stream, "text": msg})
    return out


def _is_frame_header(raw: bytes, pos: int) -> bool:
    return (
        raw[pos] in (0, 1, 2)
        and raw[pos + 1] == 0
        and raw[pos + 2] == 0
        and raw[pos + 3] == 0
    )


def parse_log_bytes(raw: bytes) -> list[dict]:
    """คืน [{ts, stream, text}] โดย ts เป็น ISO string หรือ None"""
    entries: list[dict] = []
    pos = 0
    n = len(raw)
    while pos + 8 <= n:
        if not _is_frame_header(raw, pos):
            # ไม่ใช่ frame → TTY raw stream: เอาไบต์ที่เหลือทั้งหมด
            entries.extend(_append_lines(raw[pos:], "stdout"))
            return entries
        size = struct.unpack(">I", raw[pos + 4:pos + 8])[0]
        stream = "stderr" if raw[pos] == 2 else "stdout"
        end = pos + 8 + size
        payload = raw[pos + 8:min(end, n)]
        pos = end if end <= n else n
        if payload:
            entries.extend(_append_lines(payload, stream))
    if pos < n:
        # เศษท้ายที่ไม่ถึง header ขนาด 8 ไบต์ — ถ้าเป็น raw text เก็บไว้ (TTY mode)
        entries.extend(_append_lines(raw[pos:], "stdout"))
    return entries
