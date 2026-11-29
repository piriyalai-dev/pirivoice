// 🏫 ระบบอื่นของโรงเรียน — **ที่เดียวที่ประกาศว่า "มีระบบอะไรให้ไปต่อบ้าง"**
//
// ⚠️ ไฟล์นี้เป็น **ข้อมูลนิ่ง ไม่ผูกกับ Pinia / ไม่ยิง API** โดยเจตนา (แบบเดียวกับ `nav.ts`)
//    ⇒ เทสต์ได้โดยไม่ต้อง mount อะไร และ **การ์ดนี้ยังขึ้นได้แม้ API ของ PIRIvoice ล่ม**
//    ซึ่งเป็นพฤติกรรมที่ต้องการ: ถ้าระบบเรามีปัญหา นักเรียนยังต้องเข้าถึงระบบอื่นของโรงเรียนได้
//
// ⚠️ **เรียงลำดับไม่ใช่เรื่องบังเอิญ** — `ess` ต้องอยู่ก่อนเสมอ เพราะทุกวันเด็กเข้า
//    "ระบบดูแลช่วยเหลือนักเรียน" เป็นอันดับแรก (ระบบอื่นของโรงเรียนอ้างอิงจากระบบนี้)
//    เจ้าของระบบสั่งไว้ตรงๆ ⇒ มีเทสต์ล็อกลำดับไว้ กันคนเรียงใหม่ตามตัวอักษรในอนาคต
//
// ⚠️ URL เป็น **absolute + https ทั้งคู่** (ตรวจแล้วว่าตอบ 200) — ห้ามเปลี่ยนเป็น path
//    ภายในแอป เพราะสองระบบนี้อยู่นอก PIRIvoice คนละโดเมน และห้ามตัด trailing slash
//    ของ `ess` (root path ของระบบเดิม) โดยไม่ตรวจก่อน
//
// 🌟 `pixel` เป็น **ปลายทางภายในแอป** (RouteLink ไป `/app/sso/pixel`) ไม่ใช่เว็บภายนอก
//    ⇒ discriminated union แยก `kind: 'external' | 'internal'` ให้ type-check กันเผลอใช้
//    `url` กับของ internal หรือ `to` กับของ external

import type { RouteLocationRaw } from 'vue-router'

interface SchoolSystemBase {
  /** id นิ่ง — ใช้เป็น `key` และอ้างในเทสต์ (**ไม่ใช่ `label`** เพราะข้อความไทยแก้ได้) */
  key: string
  /** ชื่อที่แสดงบนไทล์ — ไทยล้วน สั้นที่สุดที่ยังอ่านออก */
  label: string
  /** คำอธิบายสำหรับ screen reader (ไม่แสดงบนจอ — ไทล์เล็กเกินกว่าจะใส่บรรทัดที่ 3) */
  hint: string
  /** bootstrap-icons base name เช่น 'bi-globe2' (ไม่รวม -fill) */
  icon: string
}

/** ระบบภายนอกหนึ่งระบบ ที่หน้าแรกส่งผู้ใช้ต่อไป */
export type SchoolSystem = SchoolSystemBase &
  (
    | { kind: 'external'; url: string; to?: undefined }
    | { kind: 'internal'; to: RouteLocationRaw; url?: undefined }
  )

export const SCHOOL_SYSTEMS: readonly SchoolSystem[] = [
  {
    key: 'ess',
    kind: 'external',
    label: 'ระบบดูแลช่วยเหลือนักเรียน',
    hint: 'ระบบหลักของโรงเรียน',
    url: 'https://ess.sesa37.go.th/',
    icon: 'bi-person-heart',
  },
  {
    key: 'pixel',
    kind: 'internal',
    label: 'Pixel แปรอักษร',
    hint: 'ระบบแปรอักษรของโรงเรียน',
    to: { name: 'sso-pixel' },
    icon: 'bi-palette',
  },
  {
    key: 'school-site',
    kind: 'external',
    label: 'เว็บโรงเรียน',
    hint: 'เว็บรวมทุกอย่างของโรงเรียน',
    url: 'https://sites.google.com/piriyalai.ac.th/piriyalai/home',
    icon: 'bi-globe2',
  },
]

/**
 * ประโยคที่บอกผู้ใช้ว่าปลายทางอยู่นอกระบบเรา — ใช้ทั้งเป็นคำอธิบายใต้หัวการ์ด
 * และเป็นข้อความลับสำหรับ screen reader (ผู้ใช้ต้องรู้ล่วงหน้า ไม่ใช่รู้ตอนกดแล้ว)
 *
 * ⚠️ **สองระบบภายนอกเปิดในแท็บเดิม ไม่ใช่แท็บใหม่** (`target="_blank"` ถูกถอดออกตาม
 *    ที่เจ้าของระบบสั่ง — "ตอนเปิดบนแอพ จะได้เนียนไปกับระบบเรา") ⇒ ข้อความนี้ต้อง
 *    สื่อว่า *ออกจาก PIRIvoice* ไม่ใช่ *เปิดเพิ่มอีแท็บ* · ห้ามเปลี่ยนคำกลับเป็น
 *    "เปิดในแท็บใหม่" โดยไม่ใส่ `target="_blank"` กลับด้วย (จะกลายเป็นคำโกหก)
 */
export const EXTERNAL_NOTICE = 'เปิดเว็บไซต์ภายนอก'
