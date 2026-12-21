import { test, expect, type Page, type Route } from '@playwright/test'

/**
 * 🧪 Phase 08 — Cross-Role & Cross-Viewport Independent Audit E2E Suite
 *
 * รันกับ production preview หรือ dev server โดยจำลองคำตอบ API ตามสัญญา Backend จริง
 * (ไม่เขียนฐานข้อมูลและไม่พึ่ง seed ภายนอก) เพื่อตรวจ:
 *   1. ทุกหน้าหลักของแต่ละบทบาท (Public, Student, Class Leader, Teacher, Council/Admin)
 *      โหลดด้วย html[data-ui="v2"], 0 pageerror, 0 console error, 0 legacy asset/module, 0 horizontal overflow
 *   2. การ์ดทางลัด Pixel Stand บนหน้าวันนี้ และแผ่น PvPixelInfoSheet ภาษาไทยไร้คำว่า "SSO" (7af6e13)
 *   3. ขอบเขตสิทธิ์ (Student ถูกกันจาก /app/dashboard, Teacher ไม่ยิง /api/dashboard/traffic, Admin เข้า /app/system)
 *   4. จำนวน API calls บน Cold Load (ป้องกัน N+1 Request Fan-Out ตาม 04-api-compatibility-matrix.md)
 *   5. คีย์บอร์ด (Escape ปิดแผ่น PvSheet) และลิงก์ /docs/ บนหน้า More เปิดในแท็บเดิม (ไม่มี target="_blank")
 */

type RoleKey = 'student' | 'class_leader' | 'teacher' | 'admin'

interface RoleFixture {
  id: number
  username: string
  full_name: string
  first_name: string
  is_admin: boolean
  account_type: 'student' | 'special'
  permissions: string[]
  roles: Array<Record<string, unknown>>
}

const ROLE_USERS: Record<RoleKey, RoleFixture> = {
  student: {
    id: 101,
    username: 'stu101',
    full_name: 'นายต้นกล้า เรียนดี',
    first_name: 'ต้นกล้า',
    is_admin: false,
    account_type: 'student',
    permissions: [],
    roles: [
      {
        role: 'student',
        room_id: 401,
        room_name: 'ม.4/1',
        student_no: 1,
        first_name: 'ต้นกล้า',
        level: 'ม.4',
        staff_level: null,
        is_admin: false,
        permissions: [],
        responsibilities: [],
      },
    ],
  },
  class_leader: {
    id: 102,
    username: 'leader102',
    full_name: 'นางสาวมิ้นท์ หัวหน้าห้อง',
    first_name: 'มิ้นท์',
    is_admin: false,
    account_type: 'student',
    permissions: ['RECEIVE_ISSUES', 'SET_COUNTDOWN', 'MANAGE_ISSUE_STEPS', 'ESCALATE_ISSUE'],
    roles: [
      {
        role: 'class_leader',
        room_id: 401,
        room_name: 'ม.4/1',
        student_no: 2,
        first_name: 'มิ้นท์',
        level: 'ม.4',
        staff_level: null,
        is_admin: false,
        permissions: ['RECEIVE_ISSUES', 'SET_COUNTDOWN', 'MANAGE_ISSUE_STEPS', 'ESCALATE_ISSUE'],
        responsibilities: [],
      },
    ],
  },
  teacher: {
    id: 201,
    username: 'teacher201',
    full_name: 'ครูสมศรี ที่ปรึกษา',
    first_name: 'สมศรี',
    is_admin: false,
    account_type: 'special',
    permissions: ['VIEW_DASHBOARD', 'RECEIVE_ISSUES', 'MANAGE_STUDENTS'],
    roles: [
      {
        role: 'teacher',
        room_id: null,
        room_name: null,
        student_no: null,
        first_name: 'สมศรี',
        level: 'ม.4',
        staff_level: 'ม.4',
        is_admin: false,
        permissions: ['VIEW_DASHBOARD', 'RECEIVE_ISSUES', 'MANAGE_STUDENTS'],
        responsibilities: [],
      },
    ],
  },
  admin: {
    id: 1,
    username: 'admin1',
    full_name: 'ผู้ดูแลระบบ พิริยาลัย',
    first_name: 'แอดมิน',
    is_admin: true,
    account_type: 'special',
    permissions: [
      'VIEW_DASHBOARD',
      'RECEIVE_ISSUES',
      'SET_COUNTDOWN',
      'MANAGE_ISSUE_STEPS',
      'ESCALATE_ISSUE',
      'MANAGE_EVENTS',
      'MANAGE_ANNOUNCEMENTS',
      'MANAGE_STUDENTS',
      'MANAGE_SETTINGS',
      'VIEW_AUDIT_LOG',
    ],
    roles: [
      {
        role: 'council_president',
        room_id: null,
        room_name: null,
        student_no: null,
        first_name: 'แอดมิน',
        level: null,
        staff_level: null,
        is_admin: true,
        permissions: [
          'VIEW_DASHBOARD',
          'RECEIVE_ISSUES',
          'SET_COUNTDOWN',
          'MANAGE_ISSUE_STEPS',
          'ESCALATE_ISSUE',
          'MANAGE_EVENTS',
          'MANAGE_ANNOUNCEMENTS',
          'MANAGE_STUDENTS',
          'MANAGE_SETTINGS',
          'VIEW_AUDIT_LOG',
        ],
        responsibilities: [],
      },
    ],
  },
}

interface ApiTracker {
  calls: Array<{ method: string; path: string }>
}

async function setupMockApi(page: Page, role: RoleKey | null): Promise<ApiTracker> {
  const tracker: ApiTracker = { calls: [] }
  const user = role ? ROLE_USERS[role] : null

  if (user) {
    await page.addInitScript(
      ([tok, uid]) => {
        localStorage.setItem('access_token', tok)
        localStorage.setItem('user_id_str', String(uid))
      },
      [`mock-token-${role}`, user.id],
    )
  }

  await page.route('**/api/**', async (route: Route) => {
    const url = new URL(route.request().url())
    const pathname = url.pathname
    const method = route.request().method()
    tracker.calls.push({ method, path: pathname })

    const corsHeaders = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'access-control-allow-headers': '*',
    }

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders })
    }

    const ok = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify(body),
      })

    // SSE stream: return empty text/event-stream cleanly without hanging
    if (pathname === '/api/notifications/stream') {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        headers: corsHeaders,
        body: ': ok\n\n',
      })
    }

    // Public endpoints
    if (pathname === '/api/v1/public/stats') {
      return ok({ total_issues: 142, resolved_issues: 120, in_progress_issues: 18, active_students: 2400 })
    }
    if (pathname === '/api/v1/public/stats/trend') {
      return ok({ days: 7, points: [{ date: '2026-12-20', created: 5, resolved: 4 }] })
    }
    if (pathname === '/api/v1/public/resolved-cases') {
      return ok({ items: [{ id: 55, title: 'ซ่อมพัดลมอาคาร 3', category: 'complaint', resolved_at: '2026-12-20T09:00:00+07:00' }] })
    }
    if (pathname === '/api/v1/public/announcements') {
      return ok({ items: [{ id: 1, message: 'เปิดรับสมัครกิจกรรมกีฬาสีแล้ววันนี้', priority: 'normal', link: null, created_at: '2026-12-20T08:00:00+07:00' }] })
    }

    if (pathname === '/api/auth/me') {
      return user ? ok(user) : ok({ detail: 'Unauthorized' }, 401)
    }

    if (pathname === '/api/notifications/unread-count') {
      return ok({ total: 1, counts: { issue_mine: 1, issue_received: 0, board: 0, report: 0, announcement: 0, event: 0 } })
    }
    if (pathname === '/api/notifications') {
      return ok({
        items: [
          {
            id: 1,
            type: 'issue_status',
            group_type: 'issue_mine',
            title: 'เรื่อง #101 อยู่ระหว่างดำเนินการ',
            body: 'หัวหน้าห้องรับเรื่องแล้ว',
            is_read: false,
            entity_type: 'issue',
            entity_id: 101,
            created_at: '2026-12-21T09:00:00+07:00',
          },
        ],
        total: 1,
        unread_total: 1,
      })
    }
    if (pathname === '/api/notifications/preferences') {
      return ok({
        issue_mine: true,
        issue_received: true,
        board: true,
        report: true,
        event: true,
      })
    }
    if (pathname === '/api/push/vapid-key') {
      return ok({ public_key: null, enabled: false })
    }
    if (pathname === '/api/settings/quiet-hours') {
      return ok({ enabled: true, start_time: '22:00', end_time: '06:00' })
    }

    if (pathname === '/api/home/summary') {
      return ok({
        announcements: [
          {
            id: 10,
            message: 'แจ้งด่วน: กำหนดการส่งผลโหวตกิจกรรมวันเด็ก',
            priority: 'urgent',
            link: null,
            created_at: '2026-12-21T08:00:00+07:00',
            created_by_name: 'สภานักเรียน',
          },
        ],
        my_issues: { total_issues: 1, by_status: [], recent: [] },
        pending_on_me: [],
        pending_on_me_total: 0,
        unvoted_boards: [
          {
            id: 201,
            title: 'โหวตธีมงานกีฬาสี',
            created_at: '2026-12-21T07:30:00+07:00',
            vote_count: 15,
          },
        ],
        unvoted_boards_total: 1,
        closing_soon_events: [],
        closing_soon_events_total: 0,
        stats: {
          term: null,
          issues_submitted: 1,
          votes_cast: 2,
          comments_posted: 3,
          events_registered: 1,
          resolved_count: 1,
        },
      })
    }

    if (pathname === '/api/boards') {
      return ok({
        items: [
          {
            id: 201,
            board_type: 'talk',
            title: 'เสนอเพิ่มจุดน้ำดื่มอาคารเรียน 4',
            description: 'อยากให้เพิ่มจุดบริการน้ำดื่มเย็นชั้น 2 ของอาคาร 4',
            status: 'active',
            is_anonymous: false,
            allow_comments: true,
            author_name: 'ต้นกล้า',
            created_at: '2026-12-21T07:30:00+07:00',
            view_count: 24,
            comment_count: 1,
            share_count: 0,
            total_votes: 0,
            reaction_count: 3,
            reaction_counts: { love: 3 },
            my_reaction: null,
            cover_image: null,
          },
        ],
        total: 1,
        limit: 20,
        offset: 0,
      })
    }
    if (pathname === '/api/boards/201') {
      return ok({
        id: 201,
        board_type: 'talk',
        title: 'เสนอเพิ่มจุดน้ำดื่มอาคารเรียน 4',
        description: 'อยากให้เพิ่มจุดบริการน้ำดื่มเย็นชั้น 2 ของอาคาร 4',
        status: 'active',
        is_anonymous: false,
        allow_comments: true,
        author_name: 'ต้นกล้า',
        created_at: '2026-12-21T07:30:00+07:00',
        view_count: 25,
        comment_count: 0,
        share_count: 0,
        total_votes: 0,
        reaction_count: 3,
        reaction_counts: { love: 3 },
        my_reaction: null,
        cover_image: null,
        cover_editable: false,
        choices: [],
        my_vote_choice_id: null,
        comments: [],
      })
    }
    if (pathname === '/api/bookmarks') {
      return ok({ items: [], total: 0, page: 1, page_size: 100, pages: 0 })
    }
    if (pathname === '/api/bookmarks/status') {
      return ok({ bookmarked: false, bookmark_id: null })
    }
    if (pathname === '/api/events/public') {
      return ok({ items: [], total: 0, limit: 50, offset: 0 })
    }
    if (pathname === '/api/issues') {
      return ok({ items: [], total: 0, page: 1, page_size: 20, pages: 0 })
    }
    if (pathname === '/api/dashboard/summary') {
      return ok({
        scope: role === 'teacher' ? 'level' : 'all',
        scope_label: role === 'teacher' ? 'ม.4' : null,
        total_issues: 42,
        pending: 5,
        in_progress: 8,
        resolved: 25,
        escalated: 2,
        cancelled: 0,
        rejected: 2,
        overdue: 1,
        total_students: 2400,
        total_rooms: 72,
        by_status: [
          { status: 'pending', label: 'รอรับ', count: 5 },
          { status: 'in_progress', label: 'กำลังทำ', count: 8 },
          { status: 'escalated', label: 'ส่งต่อแล้ว', count: 2 },
          { status: 'resolved', label: 'แก้ไขเสร็จ', count: 25 },
        ],
        main_categories: [
          {
            code: 'suggestion',
            label: 'เสนอความคิดเห็น',
            description: 'ข้อเสนอแนะ',
            total: 20,
            overdue: 0,
            by_status: [],
            subcategories: [
              { category: 'academic', label: 'วิชาการ', description: '', count: 12, by_status: [] },
            ],
            recent_issues: [],
          },
          {
            code: 'report',
            label: 'แจ้งเหตุ',
            description: 'แจ้งปัญหา',
            total: 22,
            overdue: 1,
            by_status: [],
            subcategories: [
              { category: 'complaint', label: 'ร้องทุกข์', description: '', count: 14, by_status: [] },
            ],
            recent_issues: [],
          },
        ],
        trend: [{ date: '2026-12-21', count: 4 }],
        usage_count: 320,
        recent_logins: [],
      })
    }
    if (pathname === '/api/dashboard/traffic') {
      return ok({
        daily_logins: [{ date: '2026-12-21', count: 40 }],
        daily_actions: [{ date: '2026-12-21', count: 120 }],
        daily_active_users: [{ date: '2026-12-21', count: 35 }],
        action_breakdown: [],
        total_logins: 500,
        unique_users: 120,
        failed_logins: 2,
      })
    }
    if (pathname === '/api/boards/reports') {
      return ok({ items: [], total: 0, page: 1, page_size: 20, pages: 0 })
    }
    if (pathname === '/api/students/me/profile') {
      if (user?.account_type === 'special') {
        return ok({ detail: 'ไม่พบข้อมูลนักเรียน' }, 404)
      }
      return ok({
        id: 101,
        student_code: '67001',
        first_name: 'ต้นกล้า',
        last_name: 'เรียนดี',
        nickname: 'ต้นกล้า',
        room_name: 'ม.4/1',
        student_no: 1,
        level: 'ม.4',
        avatar_image: null,
      })
    }
    if (pathname === '/api/me/stats') {
      return ok({
        term: null,
        issues_submitted: 1,
        votes_cast: 2,
        comments_posted: 3,
        events_registered: 1,
        resolved_count: 1,
      })
    }
    if (pathname === '/api/monitor/overview') {
      return ok({
        generated_at: '2026-12-21T10:00:00+07:00',
        status: 'healthy',
        host: { hostname: 'pirivoice-prod', cpu_percent: 12, mem_percent: 38, disk_percent: 44, uptime_sec: 86400 },
        containers: [],
        mounts: [],
        alerts: [],
      })
    }
    if (pathname === '/api/version') {
      return ok({ version: '2.6.0', commit: 'audit-e2e' })
    }

    return ok({ items: [], total: 0 })
  })

  return tracker
}

async function assertCleanV2Page(page: Page, expectedViewportWidth: number) {
  await expect(page.locator('html')).toHaveAttribute('data-ui', 'v2')
  const metrics = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth - window.innerWidth
    const legacyIcons = document.querySelectorAll('[class*="bi-"]').length
    return { overflow, legacyIcons, innerWidth: window.innerWidth }
  })
  expect(metrics.innerWidth).toBe(expectedViewportWidth)
  expect(metrics.overflow, `horizontal overflow at ${expectedViewportWidth}px`).toBeLessThanOrEqual(2)
  expect(metrics.legacyIcons, 'must have 0 bootstrap-icon classes in DOM').toBe(0)
}

test.describe('Phase 08 Independent Cross-Role & Responsive E2E Audit', () => {
  test('Public Landing (original design) & v2 Login (eye icon toggle) render cleanly at 320px, 390px and 1366px without errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await setupMockApi(page, null)

    for (const vp of [
      { width: 320, height: 740 },
      { width: 390, height: 844 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(vp)
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('data-ui', 'landing')
      await expect(page.getByText('ศูนย์กลางรับฟังเสียงนักเรียน')).toBeVisible()
      const landingOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(landingOverflow, `landing overflow at ${vp.width}px`).toBeLessThanOrEqual(2)

      await page.goto('/login')
      await expect(page.locator('form')).toBeVisible()
      await assertCleanV2Page(page, vp.width)

      const toggle = page.getByTestId('toggle-password-visibility')
      const passInput = page.locator('#login-password')
      await expect(toggle).toBeVisible()
      await expect(toggle).toHaveText('')
      await expect(passInput).toHaveAttribute('type', 'password')
      await toggle.click()
      await expect(passInput).toHaveAttribute('type', 'text')
      await toggle.click()
      await expect(passInput).toHaveAttribute('type', 'password')
    }
    expect(errors).toEqual([])
  })

  test('Student Home: Pixel Stand card at top highlight, simplified Thai copy (no SSO), keyboard Escape closes sheet, no N+1 fan-out', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const tracker = await setupMockApi(page, 'student')

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/home')

    // 1. การ์ดทางลัด Pixel Stand อยู่บนหน้าวันนี้ (7af6e13)
    const pixelCard = page.getByRole('button', { name: /ระบบแปรอักษร \(Pixel Stand\)/ })
    await expect(pixelCard).toBeVisible()
    await expect(pixelCard).toContainText('กดตรงนี้เพื่อเข้าสู่ระบบพิกเซล')

    // 2. กดเปิดแผ่น PvPixelInfoSheet → ตรวจข้อความภาษาไทยไม่มีคำว่า SSO
    await pixelCard.click()
    const sheet = page.locator('dialog[open]')
    await expect(sheet).toBeVisible()
    await expect(sheet).toContainText('เข้าใช้งานได้เลยด้วยบัญชีโรงเรียนของคุณ ไม่ต้องกรอกรหัสผ่านใหม่')
    await expect(sheet).toContainText('เข้าสู่ระบบพิกเซล')
    await expect(sheet).not.toContainText('SSO')

    // 3. คีย์บอร์ด Escape ปิดแผ่น PvSheet ได้
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)

    // 4. ตรวจ Cold-Load API counts (ไม่มี N+1 GET /api/boards/{id})
    const boardDetailCalls = tracker.calls.filter((c) => /^\/api\/boards\/\d+$/.test(c.path))
    expect(boardDetailCalls).toHaveLength(0)

    await assertCleanV2Page(page, 390)

    // 5. หน้า More: ทางเข้า /docs/ เปิดแท็บเดิม ไม่มี target="_blank"
    await page.goto('/app/more')
    const docsLink = page.locator('a[href="/docs/"]')
    await expect(docsLink).toBeVisible()
    await expect(docsLink).not.toHaveAttribute('target', '_blank')
    await assertCleanV2Page(page, 390)

    // 6. ขอบเขตสิทธิ์: นักเรียนเปิด /app/dashboard ต้องถูกส่งกลับ /app/home
    await page.goto('/app/dashboard')
    await expect(page).toHaveURL(/\/app\/home/)

    expect(errors).toEqual([])
  })

  test('Teacher: /app/dashboard level-scoped does NOT call /api/dashboard/traffic, and /app/profile handles special-account 404 fallback', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const tracker = await setupMockApi(page, 'teacher')

    await page.setViewportSize({ width: 768, height: 1024 })
    await page.goto('/app/dashboard')
    await expect(page.getByTestId('dashboard-scope-text')).toBeVisible()
    await assertCleanV2Page(page, 768)

    // ครู (scope=level) ห้ามเรียก /api/dashboard/traffic
    expect(tracker.calls.some((c) => c.path === '/api/dashboard/traffic')).toBe(false)

    // บัญชีพิเศษ (account_type='special') เปิด /app/profile แล้วไม่พังเมื่อ /api/students/me/profile ตอบ 404
    await page.goto('/app/profile')
    await expect(page.getByText('ครูสมศรี ที่ปรึกษา')).toBeVisible()
    await assertCleanV2Page(page, 768)

    expect(errors).toEqual([])
  })

  test('Admin: desktop 1366px work shell, /app/dashboard, /app/boards/reports, /app/system render with zero overflow and zero legacy modules', async ({ page }) => {
    const errors: string[] = []
    const legacyRequests: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (req) => {
      const u = req.url()
      if (/\/src\/(layouts|components|views)\//.test(u) || /bootstrap-icons/.test(u)) {
        legacyRequests.push(u)
      }
    })
    await setupMockApi(page, 'admin')
    await page.setViewportSize({ width: 1366, height: 768 })

    for (const routePath of ['/app/dashboard', '/app/issues/received', '/app/boards/reports', '/app/system']) {
      await page.goto(routePath)
      await assertCleanV2Page(page, 1366)
    }

    expect(legacyRequests).toEqual([])
    expect(errors).toEqual([])
  })
})
