import { test, expect, type Page } from '@playwright/test'
import * as fs from 'node:fs'

/**
 * 🧪 E2E — PIRI Boards Full Flow (Frontend v2 ↔ Backend Seam)
 * ข้อกำหนด: ต้องมี backend รันที่ http://localhost:8000 (ชี้ e2e_piri_db) + seed users
 * (run ผ่าน backend/scripts/e2e_seed.py → /tmp/e2e_credentials.json)
 *
 * อัปเดต Phase 08 ให้ชี้ DOM และ `data-testid` ของระบบแสดงผล v2 ทั้งหมด
 * (ไม่มี `.swal2-*` หรือ `.bg-ok-bright` ของ legacy เหลืออยู่)
 *
 * Flow:
 * 1. Vote: นักเรียนแจ้งเรื่องขอโหวต → สภาอนุมัติ (ตั้งตัวเลือก) → นักเรียนเข้าไปโหวต
 * 2. Talk: นักเรียนแจ้งเรื่องขอพูดคุย → สภาอนุมัติ → คอมเมนต์ 2 ฝ่าย →
 *    กด "รายงาน" → สภาจัดการผ่านคิว: ยกคำรายงาน 1 + ซ่อนเนื้อหา 1 → ตรวจ visibility
 */
const API = 'http://localhost:8000'

interface Cred {
  username: string
  password: string
  user_id: number
  token: string
}
let creds: Record<string, Cred> = {}
try {
  creds = JSON.parse(fs.readFileSync('/tmp/e2e_credentials.json', 'utf8'))
} catch {
  /* seed ทำก่อนรัน */
}

// login ผ่าน API → inject token เข้า localStorage (เลี่ยง UI login ช้าตอนสลับบทบาท)
async function loginAs(page: Page, key: string): Promise<void> {
  const c = creds[key]
  expect(c, `credentials สำหรับ ${key} ต้องมี (seed แล้วไหม?)`).toBeTruthy()
  const res = await page.request.post(`${API}/api/auth/login`, {
    data: { username: c.username, password: c.password },
  })
  expect(res.ok(), `login ${key} ต้องสำเร็จ`).toBeTruthy()
  const body = await res.json()
  await page.addInitScript(
    ([tok, uid]) => {
      localStorage.setItem('access_token', tok)
      localStorage.setItem('user_id_str', String(uid))
    },
    [body.access_token as string, body.user.id as number],
  )
}

async function submitIssue(page: Page, title: string, dest: 'vote' | 'talk'): Promise<string> {
  await page.goto(`/app/issues/new?dest=${dest}`)

  // ── ขั้น 1: ประเภท (เลือกหมวดหลัก → แตะหมวดย่อยแล้วไปขั้น 2 ทันที) ─────
  await page.locator('.issue-form .choice', { hasText: 'เสนอความคิดเห็น' }).click()
  await page.locator('.issue-form .subpick', { hasText: 'วิชาการ' }).click()

  // ── ขั้น 2: รายละเอียด ──────────────────────────────────────────────────
  await page.locator('#it').fill(title)
  await page.locator('#ib').fill('E2E test — รายละเอียดอัตโนมัติ')
  await page.getByRole('button', { name: 'ตรวจสอบก่อนส่ง' }).click()

  // ── ขั้น 3: ตรวจสอบ + ส่ง ───────────────────────────────────────────────
  await page.locator('#dest').selectOption(dest)
  await page.getByRole('button', { name: /ส่งคำขอให้สภา|ส่งเรื่อง/ }).click()

  // หน้าสำเร็จ → กด "ดูเรื่องนี้" เพื่อไปหน้ารายละเอียด
  await page.getByTestId('goto-created-issue').click()
  await page.waitForURL(/\/app\/issues\/\d+/)
  return page.url()
}

test.describe('PIRI Boards full flow (frontend v2 ↔ backend)', () => {
  test('Vote: นักเรียนแจ้ง → สภาอนุมัติตั้งตัวเลือก → นักเรียนโหวต', async ({ page }) => {
    // 1) student ส่งเรื่องขอโหวตผ่านฟอร์ม v2
    await loginAs(page, 'e2estu')
    const issueUrl = await submitIssue(page, 'E2E ขอโหวตเลือกสถานที่จัดงานกีฬาสี', 'vote')
    await expect(page.locator('html')).toHaveAttribute('data-ui', 'v2')
    await expect(page.getByText(/โหวต/).first()).toBeVisible()

    // 2) admin อนุมัติ + ตั้งตัวเลือกโหวตผ่านแผ่น PvCaseAction
    await loginAs(page, 'e2eadm')
    await page.goto(issueUrl)
    await page.getByTestId('approve').click()
    await page.locator('#choices').fill('สนามในร่ม\nสนามกลางแจ้ง')
    await page.getByRole('button', { name: 'อนุมัติและเผยแพร่' }).click()
    await page.getByRole('button', { name: 'เปิดโพสต์ที่อนุมัติแล้ว' }).click()
    await page.waitForURL(/\/app\/boards\/\d+/)
    const boardUrl = page.url()

    // 3) student เข้า board → เลือกตัวเลือก → ยืนยันโหวต
    await loginAs(page, 'e2estu')
    await page.goto(boardUrl)
    await page.locator('.poll button.opt').first().click()
    await page.getByRole('button', { name: 'ยืนยันโหวต' }).click()

    // 4) ยืนยันผล: ข้อความ "โหวตแล้ว" + แถบผลโหวต (.poll .opt.sel .bar) + ยอด 1 เสียง
    await expect(page.locator('.poll .good', { hasText: 'โหวตแล้ว' })).toBeVisible()
    await expect(page.locator('.poll', { hasText: '1 เสียง' })).toBeVisible()
    await expect(page.locator('.poll .opt.sel .bar')).toBeVisible()
  })

  test('Talk: คอมเมนต์ → รีพอร์ต → สภาจัดการ (ยกคำรายงาน + ซ่อนเนื้อหา)', async ({ page }) => {
    // 1) student ส่งเรื่องขอพูดคุย
    await loginAs(page, 'e2estu')
    const issueUrl = await submitIssue(page, 'E2E ขอพูดคุยเรื่องห้องน้ำ', 'talk')

    // 2) admin อนุมัติ talk (ไม่มี choice)
    await loginAs(page, 'e2eadm')
    await page.goto(issueUrl)
    await page.getByTestId('approve').click()
    await page.getByRole('button', { name: 'อนุมัติและเผยแพร่' }).click()
    await page.getByRole('button', { name: 'เปิดโพสต์ที่อนุมัติแล้ว' }).click()
    await page.waitForURL(/\/app\/boards\/\d+/)
    const boardUrl = page.url()

    // 3) student คอมเมนต์ A
    await loginAs(page, 'e2estu')
    await page.goto(boardUrl)
    await page.getByLabel('เขียนความคิดเห็น').fill('E2E คอมเมนต์จากนักเรียน')
    await page.getByRole('button', { name: 'ส่งความคิดเห็น' }).click()
    await expect(page.getByText('E2E คอมเมนต์จากนักเรียน')).toBeVisible()

    // 4) council คอมเมนต์ B
    await loginAs(page, 'e2ecou')
    await page.goto(boardUrl)
    await page.getByLabel('เขียนความคิดเห็น').fill('E2E คอมเมนต์จากสภา')
    await page.getByRole('button', { name: 'ส่งความคิดเห็น' }).click()
    await expect(page.getByText('E2E คอมเมนต์จากสภา')).toBeVisible()

    // 5) student รีพอร์ตคอมเมนต์ B (ของสภา) — เหตุผล bullying ผ่านแผ่น PvSheet
    await loginAs(page, 'e2estu')
    await page.goto(boardUrl)
    const commentB = page.locator('.cm', { hasText: 'E2E คอมเมนต์จากสภา' })
    await commentB.getByRole('button', { name: 'รายงาน' }).click()
    await page.locator('dialog[open] select').selectOption('bullying')
    await page.locator('dialog[open] textarea').fill('E2E ทดสอบรีพอร์ตคำหยาบ')
    await page.locator('dialog[open]').getByRole('button', { name: 'ยืนยัน' }).click()
    await expect(page.getByText('ส่งรายงานแล้ว')).toBeVisible()

    // 6) council รีพอร์ตคอมเมนต์ A (ของนักเรียน) — เหตุผล spam
    await loginAs(page, 'e2ecou')
    await page.goto(boardUrl)
    const commentA = page.locator('.cm', { hasText: 'E2E คอมเมนต์จากนักเรียน' })
    await commentA.getByRole('button', { name: 'รายงาน' }).click()
    await page.locator('dialog[open] select').selectOption('spam')
    await page.locator('dialog[open]').getByRole('button', { name: 'ยืนยัน' }).click()
    await expect(page.getByText('ส่งรายงานแล้ว')).toBeVisible()

    // 7) admin เปิดคิวรายงาน → เห็น 2 รายการ open
    await loginAs(page, 'e2eadm')
    await page.goto('/app/boards/reports')
    const cards = page.locator('[data-testid^="report-card-"]')
    await expect(cards).toHaveCount(2)

    // 8) ยกคำรายงานคอมเมนต์ A (ไม่ซ่อน — ยังแสดงอยู่)
    await cards
      .filter({ hasText: 'E2E คอมเมนต์จากนักเรียน' })
      .locator('[data-testid^="dismiss-report-"]')
      .click()
    await page.getByTestId('moderation-confirm-submit').click()
    await expect(page.getByText('ยกคำรายงานแล้ว')).toBeVisible()

    // 9) ซ่อนรายงานคอมเมนต์ B (ซ่อน subtree — หายจาก board)
    await page
      .locator('[data-testid^="report-card-"]')
      .filter({ hasText: 'E2E คอมเมนต์จากสภา' })
      .locator('[data-testid^="hide-report-"]')
      .click()
    await page.getByTestId('moderation-confirm-submit').click()
    await expect(page.getByText('ซ่อนเนื้อหาที่ถูกรายงานแล้ว')).toBeVisible()

    // 10) ตรวจ final state: A ยังแสดง, B ถูกซ่อน
    await loginAs(page, 'e2estu')
    await page.goto(boardUrl)
    await expect(page.getByText('E2E คอมเมนต์จากนักเรียน')).toBeVisible()
    await expect(page.getByText('E2E คอมเมนต์จากสภา')).toBeHidden()
  })
})
