# Security & untrusted data

กฎการรับค่าเข้า UI: ค่าจากผู้ใช้ ค่าจาก URL และค่าที่ backend สะท้อนกลับ 모두 "โค้ด" จนกว่าจะพิสูจน์
ว่าไม่ใช่

## SweetAlert2 `html:` คือ innerHTML — ต้อง escape

- `Swal.fire({ html: \`ไฟล์ <b>${job.file_name}</b>\` })` แทรกค่าผ่าน innerHTML/DOMParser โดยไม่ escape
- ชื่อไฟล์ `<img src=x onerror=...>.xlsx` เป็นชื่อที่ถูกกฎหมายบน Linux/Mac และ backend สะท้อนกลับ
  verbatim ⇒ script รันตอนโชว์ dialog (self-XSS เฉพาะคนอัปโหลด แต่ยังต้องปิด)
- Vue `{{ }}` escape ให้ แต่ option `html:` ไม่
- ใช้ helper ตัวเดียวทุกจุดที่แทรก user data:

```ts
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}
```

- ถ้าไม่ต้องใช้ layout ให้ใช้ `text:` — Swal escape ให้เอง
- กฎ: ชื่อไฟล์ ชื่อนักเรียน หรือค่าอะไรก็ตามที่ผู้ใช้กรอก/อัปโหลด ห้าม interpolate ลง `html:`
  โดยไม่ escape
- Record lookup ที่อาจไม่เจอคีย์ ให้ใช้ `?? c` คืนค่าเดิม ไม่ปล่อย `undefined` ขึ้นจอ

## URL attribute จากผู้ใช้ = ช่อง XSS — validate scheme ที่ชั้น schema

- Vue escape ข้อความ แต่ **ไม่ validate `href`** — attribute ที่เป็น URL รับ scheme อะไรก็ได้ที่เบราว์เซอร์
  รู้จัก (`javascript:`, `data:`, `vbscript:`) ⇒ การ bind ค่าจากผู้ใช้เข้า `href` คือการ inject โค้ด
- validate ที่ **Pydantic schema** ไม่ใช่แค่ frontend (ยิง API ตรง ๆ ก็ต้องกันได้) และไม่ใช่ sanitize
  ตอน render (ค่าที่ไม่ดีจะเข้า DB ไปแล้ว):

```py
@field_validator("link", mode="before")
@classmethod
def validate_link(cls, v: str | None) -> str | None:
    if v is None:
        return None
    v = v.strip()
    if not v:
        return None                    # สตริงว่าง normalize เป็น NULL
    if not v.startswith(("http://", "https://")):
        raise ValueError("ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://")
    return v
```

- ใช้ helper ตัวเดียวร่วมกันทั้ง Create และ Update schema
- allowlist scheme (`http`/`https`) เท่านั้น — denylist พลาดตัวพิมพ์และ scheme ใหม่เสมอ
- เทสต์แบบ `@pytest.mark.parametrize` ต้องครอบ `javascript:`, `JavaScript:` (ตัวพิมพ์ใหญ่), `data:`,
  `ftp:`, path สัมพัทธ์
- ฝั่งอ่าน: `target="_blank"` ต้องคู่กับ `rel="noopener noreferrer"` (กัน reverse tabnabbing)
- ลิงก์ที่เป็น `NULL` ต้องไม่ render `<a href>` — `href=""` จะ reload หน้าปัจจุบัน; ครอบด้วย `v-if`
- กฎครอบทุก attribute ที่เป็น URL: `href`, `src`, `action`, `formaction`, `xlink:href`

## ค่าจาก `?redirect=` ที่ใช้หลังล็อกอิน ต้องถูกปฏิเสธ ไม่ใช่ถูกซ่อม

- `/login?redirect=https://evil.example` แล้ว `router.replace(target)` หลังใส่รหัสผ่านถูก = ฟิชชิงที่
  น่าเชื่อถือมาก เพราะต้นทางเป็นโดเมนโรงเรียนจริงและเหยื่อเพิ่งพิสูจน์ตัวเองด้วยรหัสผ่าน
- ด่าน "ต้องขึ้นต้นด้วย `/`" ไม่พอ — payload ที่ผ่านได้มีจริง:
  `//evil.example` (protocol-relative), `/\evil.example` และ `\\evil.example` (เบราว์เซอร์ตีความ
  `\` เป็น `/`)
- ปฏิเสธที่ "รูปของค่า" ด้วย allowlist คำนำหน้าแคบ ๆ ไม่ใช่พยายามตีความ:

```ts
function safeRedirect(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/app/')) return null   // allowlist แคบ ไม่ใช่ startsWith('/')
  if (value.includes('\\')) return null          // backslash bypass
  return value
}
```

- "ปฏิเสธ" ไม่ใช่ "ซ่อม" ⇒ คืน `null` แล้วให้หน้า Login ไปหน้าแรกตามบทบาท ซึ่งปลอดภัยอยู่แล้ว
- คำนำหน้าต้องแคบ: `/login`, `/`, `/app` (ไม่มีสแลชปิด), `/application/evil`, `' /app/boards/5'`
  (ช่องว่างนำ) ต้องตกทั้งหมด
- ค่าจาก URL รูปร่างเป็นอะไรก็ได้ — query ซ้ำทำให้เป็น array, อาจเป็น number/object ⇒ **ห้าม throw**
  เพราะ throw ที่นี่ = หน้า Login พังทั้งหน้าหลังผู้ใช้ใส่รหัสผ่านถูกแล้ว
- เทสต์ต้องมีทั้ง payload โจมตีจริง (absolute, http, protocol-relative, backslash เดี่ยว/คู่,
  `javascript:`, `data:`) และคุณสมบัติเชิงโครงสร้าง (ผลที่ผ่านขึ้นต้น `/` เสมอ, ไม่ขึ้นต้น `//`,
  ไม่ match scheme) เพื่อกันเคสที่ยังไม่มีใครคิดถึง
- `safeRedirect` อยู่คนละไฟล์กับ guard โดยเจตนา — guard แค่ส่งต่อ `to.fullPath` ไม่ได้แปลว่าค่าปลอดภัย;
  เขียนคอมเมนต์กำกับทั้งสองที่ ไม่งั้นวันหน้าจะมีคนคิดว่า guard กรองให้แล้ว

## `value in obj` เดิน prototype chain — `?unavailable=constructor` ผ่านด่าน

- `'constructor' in {}` เป็น `true` (สืบทอดจาก `Object.prototype`) และ `MESSAGES['constructor']`
  เป็น `undefined` ⇒ ผ่านด่านแล้ว Swal ขึ้นคำว่า "undefined" ให้ผู้ใช้เห็น
- `in` ตรวจทั้ง own property และ property ที่สืบทอดมา ต่างจาก `Object.hasOwn` ⇒ ทุกคีย์ของ
  `Object.prototype` (`constructor`, `toString`, `valueOf`, `hasOwnProperty`, `__proto__`, …) ผ่านหมด
- TypeScript ไม่ช่วย — `value in obj` ไม่ narrow type และ `Record<K, V>` ที่คีย์มาจาก `string`
  ถูกบังคับให้ cast ⇒ ด่านและ type ถูกปิดปากพร้อมกัน
- ใช้ literal chain (narrow type ให้ฟรีและไม่มีทางรั่ว):

```ts
if (value === 'board' || value === 'issue' || value === 'event') return value
```

- ทางเลือกที่ปลอดภัยพอ ๆ กัน: `Object.hasOwn(MESSAGES, value)` หรือ
  `Object.keys(MESSAGES).includes(value)`
- ค่าจาก URL/localStorage/postMessage/JSON ภายนอกเป็น input ที่ไม่เชื่อถือ — การ cast คือการเชื่อ input
  ซึ่งเป็นสิ่งที่ห้ามทำ
- เขียนเทสต์ด้วย `'constructor'` และ `'toString'` จริง ไม่ใช่แค่คอมเมนต์ — ถ้าวันหนึ่งมีคนย่อกลับเป็น
  `in` จะมีเทสต์ที่ล้มพร้อมชื่อที่บอกสาเหตุ
- สัญญาณของคลาสนี้: โค้ดที่ "ตรวจว่าคีย์มีอยู่" ด้วย `in`/indexing บนค่าที่มาจากแหล่งภายนอก

## เช็กลิสต์ก่อนปิดงาน

- [ ] ไม่มี user data ต่อลง `html:` โดยไม่ผ่าน `escapeHtml` (หรือใช้ `text:`)
- [ ] ทุก URL attribute ที่รับค่าจากผู้ใช้ validate scheme ด้วย allowlist ที่ schema
- [ ] ค่าว่างของ URL ถูก normalize เป็น `NULL` และฝั่งอ่านไม่ render `href=""`
- [ ] `?redirect=` ใช้ `safeRedirect` ที่ปฏิเสธ ไม่ซ่อม และไม่ throw กับค่ารูปร่างแปลก
- [ ] ไม่มี `in`/indexing กับค่าจาก URL โดยไม่มี `Object.hasOwn` หรือ literal chain
- [ ] เทสต์มี payload `javascript:`, `data:`, `//host`, `/\host`, `constructor`, `toString`
