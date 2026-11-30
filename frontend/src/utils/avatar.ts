// 👤 ตัวอักษรสำหรับ avatar — แยกออกมาเป็นฟังก์ชันบริสุทธิ์เพื่อให้เทสต์ได้
//
// 🐛 บั๊กเดิม: `name.charAt(0).toUpperCase()` ให้ **"แ"** สำหรับชื่อ "แอดมิน"
//    เพราะ "แ" เป็น *สระนำหน้า* ที่ต้องคู่กับพยัญชนะที่ตามมาจึงจะอ่านออก
//    ⇒ ผู้ใช้เห็น avatar เป็นสระลอย ๆ ซึ่งดูเหมือนบั๊กการแสดงผล
//
// 🐛 บั๊กที่สอง: ชื่ออาจมีป้าย (`[ADMIN]` / `[STAFF]`) หรือคำนำหน้าชื่อไทย
//    ("นายสมชาย") ⇒ ตัวอักษรแรกกลายเป็น "[" หรือ "น" ซึ่งอ่านไม่ออก
//    ⇒ ล้างป้าย/คำนำหน้าทิ้งก่อนเลือกตัวอักษร
//
// ⚠️ ใช้ `Array.from()` ไม่ใช่ `charAt()` — ชื่อที่มีอักขระนอกรางวัล (emoji, ตัวอักษร
//    ประกอบ) จะถูกตัดกลางตัวถ้าใช้ index ของ UTF-16 code unit

/** สระนำหน้า — ต้องดึงพยัญชนะที่ตามมาด้วย */
const THAI_LEADING_VOWELS = /[เแโใไ]/

/** วรรณยุกต์/สระบน-ล่าง — ข้ามเมื่อกำลังหาพยัญชนะฐาน */
const THAI_COMBINING = /[ัิ-ฺ็-๎]/

/**
 * 🏷️ คำนำหน้าชื่อไทย — เรียง **ยาว → สั้น**
 * ⚠️ "นางสาว" ต้องมาก่อน "นาง" ไม่งั้น "นางสาวอรุณี" จะเหลือ "สาวอรุณี" (avatar "ส")
 */
const THAI_TITLE_PREFIX = /^(?:เด็กหญิง|เด็กชาย|นางสาว|ด\.ช\.|ด\.ญ\.|นาง|นาย|ครู)\s*/

/** 🧹 ป้ายในวงเล็บเหลี่ยม เช่น `[ADMIN]` / `[STAFF]` — แทนด้วยช่องว่างเพื่อไม่ให้คำติดกัน */
const BRACKET_TAG = /\[[^\]]*\]/g

/** ล้างป้าย/คำนำหน้าให้เหลือชื่อจริง (คืนสตริงว่างถ้าไม่เหลืออะไร) */
function stripNameDecorations(source: string): string {
  let name = source.replace(BRACKET_TAG, ' ').trim()

  // คำนำหน้าซ้อนกันได้ (เช่น "ครู นางสาว…") ⇒ ตัดซ้ำจนกว่าไม่มีอะไรเปลี่ยน
  let previous: string
  do {
    previous = name
    name = name.replace(THAI_TITLE_PREFIX, '').trimStart()
  } while (name !== previous)

  return name.trim()
}

/**
 * ตัวอักษรแรกของชื่อสำหรับแสดงใน avatar
 *
 * - ล้างป้าย `[ADMIN]`/`[STAFF]` และคำนำหน้าชื่อไทยก่อน (รวมช่องว่างรอบ ๆ)
 * - ภาษาไทย: ถ้าเริ่มด้วยสระนำหน้า จะคืน **สระ + พยัญชนะฐาน** (เช่น "แอ")
 * - ภาษาอื่น: คืนตัวอักษรแรกตามที่เก็บไว้
 * - ชื่อว่าง/เหลือแต่ป้ายหรือคำนำหน้า: คืน `fallback` (ค่าเริ่มต้น "ส" = สภานักเรียน)
 */
export function avatarCharOf(source: string | null | undefined, fallback = 'ส'): string {
  const name = stripNameDecorations(source ?? '')
  if (!name) return fallback

  const [first, ...rest] = Array.from(name)
  if (!first) return fallback

  let out = ''
  let i = 0

  if (THAI_LEADING_VOWELS.test(first)) {
    out += first
    // ข้ามวรรณยุกต์ที่แทรกอยู่ก่อนพยัญชนะฐาน (เช่น "แ" + "่" + "อ")
    let next = rest[i]
    while (next !== undefined && THAI_COMBINING.test(next)) {
      i += 1
      next = rest[i]
    }
    if (next !== undefined) out += next
  } else {
    out += first
  }

  return out || fallback
}
