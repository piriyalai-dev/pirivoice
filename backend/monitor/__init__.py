"""🖥️ monitor — collector ตัวเล็กที่อ่าน metric ของ host + Docker

⚠️ แพ็กเกจนี้ถูก import โดย **สองที่เท่านั้น**:
1. service `monitor` ใน docker-compose.app.yml (`python -m monitor.main`)
2. unit tests ของ parser (`tests/test_monitor_parsers.py`)

backend ปกติ **ไม่ import แพ็กเกจนี้** — คุยกับ collector ผ่าน HTTP เท่านั้น
(ตาม layering: monitor คือ "process ภายนอก" ไม่ใช่ส่วนหนึ่งของ API)
"""
