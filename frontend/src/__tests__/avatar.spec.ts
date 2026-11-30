import { describe, it, expect } from 'vitest'
import { avatarCharOf } from '@/utils/avatar'

/**
 * 👤 avatarCharOf — ตัวอักษร avatar
 *
 * ⭐ เป้าหมายของไฟล์นี้: ชื่อที่มี **ป้าย** (`[ADMIN]`) หรือ **คำนำหน้าชื่อไทย**
 *    ต้องไม่ทำให้ avatar กลายเป็น "[" หรือ "น" · และพฤติกรรมสระนำหน้าเดิม
 *    ("แอดมิน" → "แอ") ต้องไม่ถูกทำพัง
 */

describe('avatarCharOf — ป้ายในวงเล็บเหลี่ยม', () => {
  it('ตัด [ADMIN] / [STAFF] ก่อนเลือกตัวอักษรแรก', () => {
    expect(avatarCharOf('[ADMIN] สมชาย')).toBe('ส')
    expect(avatarCharOf('[STAFF] สมหญิง')).toBe('ส')
    expect(avatarCharOf('[ADMIN]นายสมชาย')).toBe('ส')
  })

  it('ตัดป้ายที่อยู่กลางชื่อได้', () => {
    expect(avatarCharOf('สม[ADMIN]ชาย')).toBe('ส')
  })

  it('★ เหลือแต่ป้าย/ช่องว่าง ⇒ fallback ไม่ใช่ "["', () => {
    expect(avatarCharOf('[ADMIN]')).toBe('ส')
    expect(avatarCharOf('[STAFF] [ADMIN]')).toBe('ส')
    expect(avatarCharOf('  [STAFF]  ')).toBe('ส')
    expect(avatarCharOf('[ADMIN]', 'A')).toBe('A')
  })

  it('ป้าย + คำนำหน้า + สระนำหน้า ทำงานร่วมกัน', () => {
    expect(avatarCharOf('[STAFF] นางสาวแอน')).toBe('แอ')
  })
})

const PREFIX_CASES: Array<[string, string]> = [
  ['นายสมชาย', 'ส'],
  ['นางสมหญิง', 'ส'],
  ['นางสาวสมหญิง', 'ส'],
  ['ด.ช. ณัฐ', 'ณ'],
  ['ด.ญ. มีน', 'ม'],
  ['ครูสมชาย', 'ส'],
  ['เด็กชายสมชาย', 'ส'],
  ['เด็กหญิงสมหญิง', 'ส'],
]

describe('avatarCharOf — คำนำหน้าชื่อไทย', () => {
  it.each(PREFIX_CASES)('ตัด "%s" ⇒ "%s"', (source, expected) => {
    expect(avatarCharOf(source)).toBe(expected)
  })

  it('★ นางสาว ต้องถูกตัดก่อน นาง — "นางสาวอรุณี" ⇒ "อ" ไม่ใช่ "ส"', () => {
    // ถ้าลำดับใน regex ผิด (นาง มาก่อน) จะเหลือ "สาวอรุณี" ⇒ avatar เป็น "ส"
    expect(avatarCharOf('นางสาวอรุณี')).toBe('อ')
  })

  it('คำนำหน้าซ้อนกันถูกตัดจนหมด', () => {
    expect(avatarCharOf('ครู นางสาวอรุณี')).toBe('อ')
  })

  it('มีแต่คำนำหน้า ⇒ fallback', () => {
    expect(avatarCharOf('นางสาว')).toBe('ส')
    expect(avatarCharOf('   นาย   ')).toBe('ส')
  })
})

const VOWEL_CASES: Array<[string, string]> = [
  ['แอดมิน', 'แอ'],
  ['เอก', 'เอ'],
  ['โสม', 'โส'],
  ['ใย', 'ใย'],
  ['ไก่', 'ไก'],
  ['แก้ว', 'แก'],
]

describe('avatarCharOf — สระนำหน้า (พฤติกรรมเดิม ห้ามพัง)', () => {
  it.each(VOWEL_CASES)('"%s" ⇒ "%s"', (source, expected) => {
    expect(avatarCharOf(source)).toBe(expected)
  })

  it('สระนำหน้ายังทำงานหลังตัดคำนำหน้า', () => {
    expect(avatarCharOf('นางสาวแอน')).toBe('แอ')
  })
})

describe('avatarCharOf — ชื่อปกติ / ค่าว่าง', () => {
  it('ชื่อทั่วไป', () => {
    expect(avatarCharOf('สมชาย')).toBe('ส')
    expect(avatarCharOf('Somchai')).toBe('S')
  })

  it('ค่าว่าง/null/undefined ⇒ fallback', () => {
    expect(avatarCharOf('')).toBe('ส')
    expect(avatarCharOf('   ')).toBe('ส')
    expect(avatarCharOf(null)).toBe('ส')
    expect(avatarCharOf(undefined)).toBe('ส')
  })

  it('fallback ที่กำหนดเอง', () => {
    expect(avatarCharOf('', 'A')).toBe('A')
    expect(avatarCharOf(null, '?')).toBe('?')
  })
})
