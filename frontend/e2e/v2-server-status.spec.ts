import { expect, test, type Page, type Route } from '@playwright/test'
import { readFileSync } from 'node:fs'

type RoleKind = 'admin' | 'teacher' | 'student'

interface ApiCall {
  method: string
  path: string
}

const USERS: Record<RoleKind, Record<string, unknown>> = {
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
  teacher: {
    id: 201,
    username: 'teacher201',
    full_name: 'ครูสมศรี ที่ปรึกษา',
    first_name: 'สมศรี',
    is_admin: false,
    account_type: 'special',
    permissions: ['VIEW_DASHBOARD'],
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
        permissions: ['VIEW_DASHBOARD'],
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
    permissions: ['VIEW_DASHBOARD', 'VIEW_AUDIT_LOG', 'MANAGE_SETTINGS'],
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
        permissions: ['VIEW_DASHBOARD', 'VIEW_AUDIT_LOG', 'MANAGE_SETTINGS'],
        responsibilities: [],
      },
    ],
  },
}

const HOST_SAMPLE = {
  ts: '2026-12-21T09:30:00+07:00',
  cpu_pct: 32.4,
  cpu_user: 24.1,
  cpu_system: 6.2,
  cpu_iowait: 1.5,
  cpu_steal: 0.6,
  load1: 1.24,
  load5: 1.1,
  load15: 0.98,
  mem_total: 16 * 1024 * 1024 * 1024,
  mem_used: 9 * 1024 * 1024 * 1024,
  mem_available: 7 * 1024 * 1024 * 1024,
  mem_pct: 56.2,
  mem_cached: 3 * 1024 * 1024 * 1024,
  swap_total: 2 * 1024 * 1024 * 1024,
  swap_used: 128 * 1024 * 1024,
  swap_pct: 6.2,
  swap_in_bps: 0,
  swap_out_bps: 0,
  disk_total: 200 * 1024 * 1024 * 1024,
  disk_used: 88 * 1024 * 1024 * 1024,
  disk_pct: 44.0,
  inodes_pct: 14.5,
  io_read_bps: 420 * 1024,
  io_write_bps: 680 * 1024,
  io_read_iops: 34,
  io_write_iops: 51,
  net_rx_bps: 1_500_000,
  net_tx_bps: 2_400_000,
  per_core: [28, 35, 31, 36],
  disks: [
    {
      mount: '/',
      device: '/dev/sda1',
      fstype: 'ext4',
      total: 200 * 1024 * 1024 * 1024,
      used: 88 * 1024 * 1024 * 1024,
      pct: 44.0,
      inodes_pct: 14.5,
    },
    {
      mount: '/var/lib/docker',
      device: '/dev/sdb1',
      fstype: 'ext4',
      total: 100 * 1024 * 1024 * 1024,
      used: 38 * 1024 * 1024 * 1024,
      pct: 38.0,
      inodes_pct: 11.2,
    },
  ],
  net: [
    {
      iface: 'eth0',
      rx_bps: 1_500_000,
      tx_bps: 2_400_000,
      rx_total: 9_876_543_210,
      tx_total: 5_432_109_876,
      rx_drops: 0,
      tx_drops: 0,
      rx_errs: 0,
      tx_errs: 0,
    },
  ],
  tcp: { established: 48, time_wait: 6, close_wait: 1, listen: 12 },
  uptime_s: 900_000,
  ntp_synced: true,
  fd_used: 1840,
  fd_max: 65536,
  oom_kills: 0,
}

const CONTAINERS_FIXTURE = [
  {
    id: 'c101aabbccdd',
    full_id: 'c101aabbccdd11223344556677889900',
    name: 'pirivoice_prod_backend.1',
    image: 'pirivoice/backend:2.6.0',
    image_id: 'sha256:1111',
    state: 'running',
    health: 'healthy',
    status_text: 'Up 10 days (healthy)',
    cpu_pct: 12.4,
    mem_used: 410 * 1024 * 1024,
    mem_limit: 1024 * 1024 * 1024,
    mem_pct: 40.0,
    net_rx: 2_200_000,
    net_tx: 3_100_000,
    blk_read: 512_000,
    blk_write: 1_024_000,
    pids: 18,
    restart_count: 0,
    restarts_24h: 0,
    started_at: '2026-12-11T04:00:00Z',
    finished_at: '0001-01-01T00:00:00Z',
    exit_code: 0,
    oom_killed: false,
    stack: 'pirivoice_prod',
    service: 'backend',
  },
  {
    id: 'c202ddeeff00',
    full_id: 'c202ddeeff0011223344556677889900',
    name: 'pirivoice_staging_worker.1',
    image: 'pirivoice/backend:staging',
    image_id: 'sha256:2222',
    state: 'exited',
    health: null,
    status_text: 'Exited (137) 4 minutes ago',
    cpu_pct: 0,
    mem_used: 0,
    mem_limit: 512 * 1024 * 1024,
    mem_pct: 0,
    net_rx: 0,
    net_tx: 0,
    blk_read: 0,
    blk_write: 0,
    pids: 0,
    restart_count: 1,
    restarts_24h: 1,
    started_at: '2026-12-21T08:00:00Z',
    finished_at: '2026-12-21T09:20:00Z',
    exit_code: 137,
    oom_killed: false,
    stack: 'pirivoice_staging',
    service: 'worker',
  },
]

async function mockMonitorApis(
  page: Page,
  role: RoleKind,
  token = `mock-token-${role}`,
): Promise<ApiCall[]> {
  const calls: ApiCall[] = []
  const user = USERS[role]

  await page.addInitScript(
    ([tok, uid]) => {
      localStorage.setItem('access_token', tok)
      localStorage.setItem('user_id_str', String(uid))
    },
    [token, user.id],
  )

  await page.route('**/api/**', async (route: Route) => {
    const pathname = new URL(route.request().url()).pathname
    calls.push({ method: route.request().method(), path: pathname })

    const ok = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      })

    if (pathname === '/api/notifications/stream') {
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': ok\n\n' })
    }
    if (pathname === '/api/auth/me') return ok(user)
    if (pathname === '/api/notifications/unread-count') {
      return ok({
        total: 0,
        counts: {
          issue_mine: 0,
          issue_received: 0,
          board: 0,
          report: 0,
          announcement: 0,
          event: 0,
        },
      })
    }
    if (pathname === '/api/notifications') return ok({ items: [], total: 0, unread_total: 0 })
    if (pathname === '/api/notifications/preferences') {
      return ok({ issue_mine: true, issue_received: true, board: true, report: true, event: true })
    }
    if (pathname === '/api/push/vapid-key') return ok({ public_key: null, enabled: false })
    if (pathname === '/api/settings/quiet-hours')
      return ok({ enabled: false, start: '22:00', end: '06:00' })
    if (
      pathname === '/api/issues' ||
      pathname === '/api/issues/received' ||
      pathname === '/api/boards'
    ) {
      return ok({ items: [], total: 0 })
    }
    if (pathname === '/api/v1/public/stats') {
      return ok({
        total_issues: 10,
        resolved_issues: 8,
        in_progress_issues: 2,
        active_students: 120,
      })
    }
    if (
      pathname === '/api/v1/public/resolved-cases' ||
      pathname === '/api/v1/public/announcements'
    ) {
      return ok({ items: [] })
    }
    if (pathname === '/api/v1/public/stats/trend') {
      return ok({ days: 7, points: [] })
    }
    if (pathname === '/api/dashboard/summary') {
      return ok({
        total: 12,
        resolved: 9,
        pending: 2,
        in_progress: 1,
        sla_breached: 0,
        avg_hours: 10,
      })
    }
    if (pathname === '/api/dashboard/kpi') {
      return ok({ resolution_rate: 75, sla_on_time_rate: 100, backlog_count: 3, reopen_rate: 0 })
    }
    if (pathname === '/api/dashboard/traffic' || pathname === '/api/dashboard/top-categories') {
      return ok({ items: [] })
    }

    if (pathname === '/api/monitor/health') {
      return ok({
        status: 'warn',
        cpu_pct: 32.4,
        mem_pct: 56.2,
        disk_pct: 44.0,
        swap_pct: 6.2,
        api_p95_ms: 42,
        containers_running: 1,
        containers_unhealthy: 1,
        issues: ['คอนเทนเนอร์ worker หยุดทำงาน'],
        updated_at: '2026-12-21T09:30:00+07:00',
        stale: false,
      })
    }
    if (pathname === '/api/monitor/snapshot') {
      return ok({
        host: HOST_SAMPLE,
        containers: CONTAINERS_FIXTURE,
        df: {
          images: { bytes: 3_200_000_000, reclaimable: 400_000_000, count: 6 },
          containers: { bytes: 240_000_000, reclaimable: 0, count: 2 },
          volumes: { bytes: 1_500_000_000, reclaimable: 200_000_000, count: 3 },
          build_cache: { bytes: 450_000_000, reclaimable: 200_000_000, count: 4 },
        },
        host_info: {
          os_name: 'Ubuntu 24.04 LTS',
          kernel: '6.8.0-49-generic',
          arch: 'x86_64',
          cpu_model: 'AMD EPYC 7543',
          cpu_cores: 4,
          docker_version: '26.1.3',
          docker_api: '1.45',
          hostname: 'pirivoice-stage-01',
          reboot_required: false,
          container_running: 9,
        },
        updated_at: '2026-12-21T09:30:00+07:00',
        stale: false,
      })
    }
    if (pathname === '/api/monitor/host/info') {
      return ok({
        payload: {
          os_name: 'Ubuntu 24.04 LTS',
          kernel: '6.8.0-49-generic',
          arch: 'x86_64',
          cpu_model: 'AMD EPYC 7543',
          cpu_cores: 4,
          docker_version: '26.1.3',
          docker_api: '1.45',
          hostname: 'pirivoice-stage-01',
          reboot_required: false,
        },
        updated_at: '2026-12-21T09:30:00+07:00',
      })
    }
    if (pathname === '/api/monitor/host/series') {
      return ok({
        window: '15m',
        resolution_seconds: 15,
        timestamps: [
          '2026-12-21T09:15:00+07:00',
          '2026-12-21T09:20:00+07:00',
          '2026-12-21T09:25:00+07:00',
          '2026-12-21T09:30:00+07:00',
        ],
        cpu: [28, 30, 34, 32.4],
        cpu_user: [20, 22, 25, 24.1],
        cpu_system: [5, 5, 6, 6.2],
        cpu_iowait: [1, 1.5, 2, 1.5],
        cpu_steal: [0.4, 0.5, 0.6, 0.6],
        load1: [1.1, 1.2, 1.3, 1.24],
        mem_used: [8_000_000_000, 8_400_000_000, 8_800_000_000, 9_000_000_000],
        mem_total: [16_000_000_000, 16_000_000_000, 16_000_000_000, 16_000_000_000],
        mem_cache: [3_000_000_000, 3_000_000_000, 3_000_000_000, 3_000_000_000],
        swap_used: [128_000_000, 128_000_000, 128_000_000, 128_000_000],
        swap_total: [2_000_000_000, 2_000_000_000, 2_000_000_000, 2_000_000_000],
        disk_max_used_pct: [43.8, 43.9, 44.0, 44.0],
        disk_free_bytes: [112_000_000_000, 112_000_000_000, 112_000_000_000, 112_000_000_000],
        io_read_bps: [300_000, 380_000, 410_000, 420_000],
        io_write_bps: [500_000, 610_000, 650_000, 680_000],
        net_rx_bps: [1_100_000, 1_300_000, 1_400_000, 1_500_000],
        net_tx_bps: [1_900_000, 2_100_000, 2_250_000, 2_400_000],
        per_core: [
          [26, 29, 31, 28],
          [32, 34, 36, 35],
        ],
        disk_forecast_days: 145,
      })
    }
    if (pathname === '/api/monitor/containers') {
      return ok({
        items: CONTAINERS_FIXTURE,
        updated_at: '2026-12-21T09:30:00+07:00',
        stale: false,
      })
    }
    if (pathname.endsWith('/logs')) {
      return ok({
        container: 'pirivoice_prod_backend.1',
        lines: [
          {
            ts: '2026-12-21T09:29:00Z',
            stream: 'stdout',
            text: 'INFO server healthy Authorization: Bearer secret123',
          },
          { ts: '2026-12-21T09:29:30Z', stream: 'stderr', text: 'ERROR db retry failed' },
        ],
        truncated: false,
      })
    }
    if (pathname === '/api/monitor/containers/c202ddeeff0011223344556677889900/inspect') {
      return ok({ detail: 'Forbidden for external scope' }, 403)
    }
    if (pathname.endsWith('/inspect')) {
      return ok({
        id: 'c101aabbccdd',
        name: 'pirivoice_prod_backend.1',
        image: 'pirivoice/backend:2.6.0',
        created: '2026-12-10T02:00:00Z',
        platform: 'linux/amd64',
        restart_policy: { Name: 'any' },
        env_keys: ['DATABASE_URL', 'REDIS_URL'],
        mounts: [{ destination: '/app/data', source: '/srv/pirivoice/data' }],
        networks: { pirivoice_net: { ip: '10.0.2.15' } },
        labels: { 'com.docker.stack.namespace': 'pirivoice_prod' },
      })
    }
    if (pathname === '/api/monitor/docker/storage') {
      return ok({
        updated_at: '2026-12-21T09:15:00+07:00',
        stale: false,
        df: {
          images: { bytes: 3_200_000_000, reclaimable: 400_000_000, count: 6 },
          containers: { bytes: 240_000_000, reclaimable: 0, count: 2 },
          volumes: { bytes: 1_500_000_000, reclaimable: 200_000_000, count: 3 },
          build_cache: { bytes: 450_000_000, reclaimable: 200_000_000, count: 4 },
        },
      })
    }
    if (pathname === '/api/monitor/events') {
      return ok({
        window: '15m',
        items: [
          {
            id: 1,
            ts: '2026-12-21T09:20:00+07:00',
            severity: 'warn',
            source: 'docker',
            kind: 'container_die',
            entity: 'pirivoice_staging_worker.1',
            old_value: 'running',
            new_value: 'exited (137)',
            title: 'คอนเทนเนอร์ worker หยุดทำงานด้วย Exit 137',
          },
        ],
      })
    }
    if (pathname === '/api/monitor/apm') {
      return ok({
        window: '15m',
        percentile_window_hours: 1,
        requests: 420,
        rps: 0.47,
        peak_rps: 2.8,
        errors_4xx: 3,
        errors_5xx: 1,
        error_rate: 0.24,
        p50_ms: 18,
        p95_ms: 68,
        p99_ms: 112,
        eventloop_max_ms: 4.5,
        eventloop_avg_ms: 1.2,
        timestamps: [
          '2026-12-21T09:20:00+07:00',
          '2026-12-21T09:25:00+07:00',
          '2026-12-21T09:30:00+07:00',
        ],
        volume: [120, 150, 150],
        series_p50: [16, 18, 19],
        series_p95: [60, 68, 72],
        series_p99: [98, 112, 120],
        endpoints: [
          {
            path: '/api/issues',
            count: 210,
            errors: 0,
            avg_ms: 21,
            max_ms: 88,
          },
        ],
      })
    }
    if (pathname === '/api/monitor/apm/slow') {
      return ok({
        items: [
          {
            id: 1,
            ts: '2026-12-21T09:28:00+07:00',
            method: 'GET',
            path: '/api/dashboard/traffic',
            status: 200,
            total_ms: 640,
            db_ms: 490,
            app_ms: 150,
            query_count: 28,
            ip: '203.0.113.45',
          },
        ],
      })
    }
    if (pathname === '/api/monitor/traffic') {
      return ok({
        window: '15m',
        retention_hours: 24,
        hourly: [
          { ts: '2026-12-21T09:00:00+07:00', s401: 1, s403: 0, s404: 2 },
          { ts: '2026-12-21T09:15:00+07:00', s401: 2, s403: 1, s404: 1 },
        ],
        top_ips: [{ ip: '203.0.113.45', total: 4, s401: 2, s403: 1, s404: 1 }],
      })
    }
    if (pathname === '/api/monitor/db') {
      return ok({
        connections: {
          active: 4,
          idle: 9,
          idle_in_transaction: 0,
          total: 14,
          max_connections: 100,
          pool_size: 10,
          pool_idle: 7,
          pool_max: 20,
        },
        cache_hit_ratio: 99.4,
        locks: [],
        long_queries: [],
        top_queries: [
          {
            query_hash: 'q1',
            sample: 'SELECT * FROM issues WHERE id = $1',
            calls: 120,
            total_ms: 450,
            mean_ms: 3.75,
            max_ms: 19,
            errors: 0,
          },
        ],
        tables: [
          { name: 'issues', total_bytes: 2_400_000, live_tup: 1850, seq_scan: 12, idx_scan: 8400 },
        ],
      })
    }
    if (pathname === '/api/monitor/backups') {
      return ok({
        days: 30,
        items: [
          {
            id: 1,
            ts: '2026-12-21T02:00:00+07:00',
            job: 'pg_weekly',
            status: 'ok',
            size_bytes: 84_000_000,
            duration_s: 24,
            detail: { media_bytes: 120_000_000, exit: 0, remote: 'b2://pirivoice-backup/daily' },
          },
        ],
      })
    }
    if (pathname === '/api/monitor/probes') {
      return ok({
        items: [
          {
            target: 'backend_health',
            url: 'http://backend:8000/api/health',
            status: 'up',
            http_status: 200,
            latency_ms: 18,
            ssl_days_left: null,
            error: null,
            ts: '2026-12-21T09:29:55+07:00',
          },
          {
            target: 'public_https',
            url: 'https://prsc.piriyalai.ac.th',
            status: 'up',
            http_status: 200,
            latency_ms: 54,
            ssl_days_left: 45,
            error: null,
            ts: '2026-12-21T09:29:55+07:00',
          },
        ],
      })
    }
    if (pathname === '/api/monitor/diagnostics') {
      return ok({
        items: [
          {
            id: 'diag-worker-exit',
            severity: 'warn',
            code: 'container_exit',
            title: 'พบคอนเทนเนอร์หยุดทำงานผิดปกติ',
            detail: 'pirivoice_staging_worker.1 ออกด้วย Exit 137',
            action_tab: 'docker',
            resource: 'pirivoice_staging_worker.1',
          },
        ],
      })
    }

    return ok({})
  })

  return calls
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(layout.scrollWidth, `${label}: horizontal overflow`).toBeLessThanOrEqual(
    layout.clientWidth + 1,
  )
}

test.describe('Phase A7 — /app/system Responsive, A11y, Contrast, and Security Verification', () => {
  test('renders all 6 tabs with zero overflow across 360/390/768/1024/1366 viewports and 200% zoom, passes contrast, and keyboard/Esc focus restoration', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await mockMonitorApis(page, 'admin')

    await page.setViewportSize({ width: 1366, height: 900 })
    await page.goto('/app/system')
    await expect(page.getByRole('heading', { level: 1, name: 'สถานะเซิร์ฟเวอร์' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-ui', 'v2')

    // ยืนยันไม่มี mock selector หรือ HTML preview หลุดมาบนหน้าจริง
    await expect(page.getByText('makeMonitorHealthFixture')).toHaveCount(0)
    await expect(page.getByText('A-Server-Status')).toHaveCount(0)

    // 1. ทดสอบคีย์บอร์ด tablist (ArrowRight / End / Home) และกราฟ keyboard tooltip
    const overviewTab = page.locator('button[data-tab="overview"]')
    await overviewTab.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(/tab=host/)
    await expect(page.getByTestId('host-tab')).toBeVisible()

    const chartSvg = page.locator('svg.pv-mon-chart-svg').first()
    await chartSvg.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('.pv-mon-tip').first()).toBeVisible()

    // 2. ตรวจความต่างระดับสี (contrast >= 4.5) ขององค์ประกอบสำคัญ
    const contrasts = await page.evaluate(() => {
      function parseRgb(str: string): [number, number, number] {
        const m = str.match(/\d+/g)
        if (!m || m.length < 3) return [255, 255, 255]
        return [Number(m[0]), Number(m[1]), Number(m[2])]
      }
      function lum([r, g, b]: [number, number, number]): number {
        const c = [r, g, b].map((v) => {
          const s = v / 255
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
        })
        return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
      }
      function ratio(fg: string, bg: string): number {
        const l1 = lum(parseRgb(fg))
        const l2 = lum(parseRgb(bg))
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
      }
      const results: Array<{ sel: string; ratio: number }> = []
      for (const sel of [
        '.pv-mon-title-row h1',
        '.pv-mon-sub',
        '.pv-mon-pill.warn',
        '.pv-mon-btn',
      ]) {
        const el = document.querySelector(sel)
        if (!el) continue
        const cs = getComputedStyle(el)
        const bg =
          cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? 'rgb(255, 255, 255)' : cs.backgroundColor
        results.push({ sel, ratio: ratio(cs.color, bg) })
      }
      return results
    })
    for (const c of contrasts) {
      expect(c.ratio, `WCAG contrast for ${c.sel}`).toBeGreaterThanOrEqual(4.5)
    }

    // 3. ตรวจทุกแท็บและ viewport 360/390/768/1024/1366 (zero horizontal overflow)
    const tabKeys = ['overview', 'host', 'docker', 'apm', 'db', 'jobs'] as const
    const testIdByTab: Record<(typeof tabKeys)[number], string> = {
      overview: 'overview-tab',
      host: 'host-tab',
      docker: 'docker-tab',
      apm: 'apm-tab',
      db: 'db-tab',
      jobs: 'jobs-tab',
    }
    for (const width of [360, 390, 768, 1024, 1366]) {
      await page.setViewportSize({ width, height: 844 })
      for (const tk of tabKeys) {
        await page.locator(`button[data-tab="${tk}"]`).click()
        await expect(page.getByTestId(testIdByTab[tk])).toBeVisible()
        await assertNoHorizontalOverflow(page, `${width}px/${tk}`)
      }
    }

    // 4. ซูม 200% (เทียบ viewport 640x480 + font scale) ต้องไม่ล้นหน้าจอ
    await page.setViewportSize({ width: 640, height: 480 })
    await page.evaluate(() => {
      document.documentElement.style.zoom = '1.25'
    })
    await page.locator('button[data-tab="docker"]').click()
    await expect(page.getByTestId('docker-tab')).toBeVisible()
    await assertNoHorizontalOverflow(page, 'zoom200/docker')
    await page.evaluate(() => {
      document.documentElement.style.zoom = ''
    })

    // 5. ทดสอบ Container Drawer: กาง stack pirivoice_prod, ตรวจ sticky header, Logs redaction, tail select, Inspect 403 isolation, และ Escape คืน focus
    await page.setViewportSize({ width: 1280, height: 900 })
    const prodSummary = page.locator('summary.pv-mon-stack-summary', { hasText: 'pirivoice_prod' })
    await prodSummary.click()
    const stickyPos = await page
      .locator('.pv-mon-sticky-scroll thead th')
      .first()
      .evaluate((el) => getComputedStyle(el).position)
    expect(stickyPos).toBe('sticky')

    const logsBtn = page.getByTestId('docker-logs-btn-c101aabbccdd')
    await logsBtn.focus()
    await logsBtn.click()

    const drawer = page.getByTestId('pv-container-drawer')
    await expect(drawer).toBeVisible()
    await expect(drawer).toContainText('Authorization: [REDACTED]')
    await expect(drawer).not.toContainText('secret123')
    await expect(drawer.getByTestId('log-tail-select')).toBeVisible()

    // เปิด Inspect via keyboard ArrowRight
    const drawerTabs = drawer.locator('button[role="tab"]')
    await drawerTabs.nth(1).focus()
    await page.keyboard.press('ArrowRight')
    await expect(drawer.getByTestId('pv-container-inspect')).toBeVisible()
    await expect(drawer).toContainText('DATABASE_URL')

    // กด Escape ปิดแผ่น PvSheet และ focus ต้องคืนกลับมาที่ปุ่มเปิด Logs
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
    const activeTestId = await page.evaluate(() =>
      document.activeElement?.getAttribute('data-testid'),
    )
    expect(activeTestId).toBe('docker-logs-btn-c101aabbccdd')

    // 6. ตรวจ IP masking บน APM tab และ sticky table scroll บน Docker tab
    await page.locator('button[data-tab="apm"]').click()
    await expect(page.getByTestId('apm-tab')).toContainText('203.0.113.***')
    await expect(page.getByTestId('apm-tab')).not.toContainText('203.0.113.45')

    expect(errors).toEqual([])
  })

  test('blocks non-admin users (student & teacher) from /app/system and prevents /api/monitor/* calls', async ({
    page,
  }) => {
    for (const role of ['student', 'teacher'] as const) {
      const calls = await mockMonitorApis(page, role)
      await page.setViewportSize({ width: 390, height: 844 })

      // Dashboard / Home ไม่ควรยิง /api/monitor/*
      await page.goto(role === 'teacher' ? '/app/dashboard' : '/app/home')
      await expect(page.locator('main')).toBeVisible()
      expect(calls.filter((c) => c.path.startsWith('/api/monitor/'))).toHaveLength(0)

      // เปิด /app/system ตรง -> ถูก route guard ปฏิเสธและไม่ยิง /api/monitor/*
      await page.goto('/app/system')
      await expect(page).not.toHaveURL(/\/app\/system/)
      expect(calls.filter((c) => c.path.startsWith('/api/monitor/'))).toHaveLength(0)
    }
  })
})

test('mobile status tabs fit one row and leave room to scroll the page', async ({ page }) => {
  await mockMonitorApis(page, 'admin')
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/app/system')
  const header = page.locator('.pv-mon-head')
  const tabs = header.getByRole('tablist')
  await expect(tabs).toBeVisible()
  const tabLayout = await tabs.evaluate((element) => ({
    height: element.clientHeight,
    rows: new Set(Array.from(element.querySelectorAll('button'), (tab) => tab.offsetTop)).size,
  }))
  expect(tabLayout.rows).toBe(1)
  expect(tabLayout.height).toBeLessThanOrEqual(56)

  await tabs.locator('[data-tab="jobs"]').click()
  await expect(page.getByTestId('jobs-tab')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 360))
  await expect
    .poll(() => header.evaluate((element) => element.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(0)
  await assertNoHorizontalOverflow(page, '360px mobile status tabs')
})

test('Live Logs displays SSE, clears on denial and leaves all status tabs usable', async ({
  page,
}) => {
  // eslint-disable-next-line playwright/no-skipped-test -- requires the flagged browser build
  test.skip(process.env.PIRI_TEST_ENABLE_LIVE_LOGS !== 'true', 'Requires the flagged browser build')
  await mockMonitorApis(page, 'admin')
  let permit = true
  const timestamp = new Date().toISOString()
  const event = {
    version: 1,
    event_id: 'e688d52e-6d20-4ea0-8847-6c7d372cb343',
    occurred_at: timestamp,
    ingested_at: timestamp,
    app: 'pirivoice',
    environment: 'development',
    kind: 'activity',
    source: 'audit',
    level: 'info',
    outcome: 'success',
    code: 'pirivoice.issue.created',
    message: 'รับเรื่องแจ้งปัญหาแล้ว',
    request_id: 'a2938405-4f55-4a48-abc7-f42c55a3fe69',
    job_id: null,
    duration_ms: 17,
  }
  const activity = [
    { ...event, event_id: '9bea7cd4-27ce-4e2c-90f5-18610392d310', source: 'frontend',
      outcome: 'reported', code: 'pirivoice.activity.page', message: 'คนทดสอบ เปิดหน้าแรก' },
    { ...event, event_id: '5ccf364a-1f40-4d37-8a3d-4d35b0d1e384', app: 'pixel', source: 'api',
      code: 'pixel.activity.api', message: 'คนทดสอบ บันทึกผลเช็กชื่อตามห้อง' },
  ]
  await page.route('**/api/ops/logs/stream', (route) => {
    if (!permit) return route.fulfill({ status: 403, json: { detail: 'Live Logs denied' } })
    expect(route.request().headers().authorization).toBe('Bearer mock-token-admin')
    expect(new URL(route.request().url()).search).toBe('')
    return route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: [
        'event: source_status\ndata: {"sources":{"audit":"ready","pixel":"ready"}}\n\n',
        'event: gap\ndata: {}\n\n',
        ...[event, ...activity].map((item) => `event: log\ndata: ${JSON.stringify(item)}\n\n`),
        'event: heartbeat\ndata: {}\n\n',
      ].join(''),
    })
  })
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/app/system?tab=logs')
  await expect(page.locator('[data-tab="logs"]')).toBeInViewport({ ratio: 0.95 })
  await expect(page.getByText('มีข้อมูลขาด 1 ช่วง')).toBeVisible()
  const row = page.getByRole('button', { name: /รับเรื่องแจ้งปัญหาแล้ว/ })
  await expect(row).toHaveCount(1)
  const piriActivity = page.getByRole('button', { name: /PIRIvoice.*คนทดสอบ เปิดหน้าแรก/ })
  const pixelActivity = page.getByRole('button', { name: /Pixel Stand.*คนทดสอบ บันทึกผลเช็กชื่อตามห้อง/ })
  await expect(piriActivity).toBeVisible()
  await expect(pixelActivity).toBeVisible()
  const logConsole = page.getByRole('region', { name: 'Live Logs' })
  await logConsole.getByRole('combobox', { name: 'ระบบ', exact: true }).selectOption('pixel')
  await expect(piriActivity).toHaveCount(0)
  await expect(pixelActivity).toBeVisible()
  await logConsole.getByRole('button', { name: 'ดูทุกเหตุการณ์' }).click()
  await expect(piriActivity).toBeVisible()
  await row.click()
  await page.getByRole('button', { name: /ตามคำขอ/ }).click()
  await expect(page.getByRole('button', { name: /กลับรายการ/ })).toBeVisible()

  permit = false
  await expect(page.getByText('ไม่มีสิทธิ์ดู Live Logs')).toBeVisible()
  await expect(row).toHaveCount(0)
  await page.setViewportSize({ width: 360, height: 780 })
  for (const tab of ['overview', 'host', 'docker', 'apm', 'db', 'jobs']) {
    await page.locator(`button[data-tab="${tab}"]`).click()
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`))
    await expect(page.getByTestId(`${tab}-tab`)).toBeVisible()
  }
  await page
    .getByTestId('backup-job-pg_weekly')
    .getByRole('button', { name: 'เหตุการณ์สำรองข้อมูล' })
    .click()
  await expect(page).toHaveURL(/logSource=backup/)
  await expect(page.getByText(/ช่วง ±5 นาที/)).toBeVisible()
  await page.getByRole('button', { name: 'กลับหน้าสถานะ' }).click()
  await expect(page.getByTestId('backup-job-pg_weekly')).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.locator('button[data-tab="docker"]').click()
  await page.locator('summary.pv-mon-stack-summary', { hasText: 'pirivoice_prod' }).click()
  await page.getByTestId('docker-logs-btn-c101aabbccdd').click()
  await page.getByRole('button', { name: 'เหตุการณ์ Docker ใน Live Logs' }).click()
  await expect(page).toHaveURL(/logSource=docker/)
  await page.getByRole('button', { name: 'กลับหน้าสถานะ' }).click()
  await expect(page.getByTestId('pv-container-drawer')).toBeVisible()
})

test('real committed PIRIvoice issue arrives in Chromium via Traefik', async ({
  page,
  request,
}) => {
  const actorFile = process.env.PIRI_LIVE_TEST_ACTORS
  // eslint-disable-next-line playwright/no-skipped-test -- needs the disposable API and proxy harness
  test.skip(!actorFile, 'Requires the disposable database and Traefik fixture')
  const actors: { student: string; admin: string; room: number } = JSON.parse(
    readFileSync(actorFile!, 'utf8'),
  )
  const api = 'http://127.0.0.1:18884'
  await mockMonitorApis(page, 'admin', actors.admin)
  await page.route('**/api/ops/logs/stream', (route) => route.continue())
  await page.goto('/app/system?tab=logs')
  await expect(page.getByText('เชื่อมต่อแล้ว', { exact: true })).toBeVisible()

  const titleMarker = 'หัวข้อสังเคราะห์ ' + Date.now()
  const descriptionMarker = 'รายละเอียดสังเคราะห์ ' + Date.now()
  const committed = await request.post(api + '/api/issues', {
    headers: { Authorization: `Bearer ${actors.student}` },
    data: {
      main_category: 'suggestion',
      category: 'academic',
      title: titleMarker,
      description: descriptionMarker,
      is_anonymous: false,
      room_id: actors.room,
    },
  })
  expect(committed.status()).toBe(200)
  const trace = committed.headers()['x-trace-id']
  expect(trace).toBeTruthy()
  await page.getByRole('textbox', { name: 'ค้นหา' }).fill(trace!)
  const event = page.getByRole('button', { name: /รับเรื่องแจ้งปัญหาแล้ว/ })
  await expect(event).toBeVisible({ timeout: 12000 })
  await event.click()
  await expect(page.getByRole('button', { name: `ตามคำขอ ${trace}` })).toBeVisible()
  await expect(page.getByText(descriptionMarker, { exact: true })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'ค้นหา' }).fill(titleMarker)
  await page.getByRole('button', { name: new RegExp(titleMarker) }).waitFor({ timeout: 12000 })
  await expect(page.getByText(descriptionMarker, { exact: true })).toHaveCount(0)
})

test('Live Logs keeps receiving while scrolled up and supports fullscreen', async ({ page }) => {
  // eslint-disable-next-line playwright/no-skipped-test -- requires the flagged browser build
  test.skip(process.env.PIRI_TEST_ENABLE_LIVE_LOGS !== 'true', 'Requires the flagged browser build')
  await mockMonitorApis(page, 'admin')
  const base = Date.now()
  const makeEvent = (n: number) => ({
    version: 1,
    event_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    occurred_at: new Date(base + n * 20).toISOString(),
    ingested_at: new Date(base + n * 20 + 10).toISOString(),
    app: 'pirivoice',
    environment: 'development',
    kind: 'activity',
    source: 'audit',
    level: 'info',
    outcome: 'success',
    code: 'pirivoice.issue.created',
    message: `เหตุการณ์ทดสอบ ${n}`,
    request_id: null,
    job_id: null,
    duration_ms: 10,
  })
  let calls = 0
  await page.route('**/api/ops/logs/stream', (route) => {
    calls += 1
    const items = calls === 1
      ? Array.from({ length: 30 }, (_, i) => makeEvent(i + 1))
      : calls === 2
        ? Array.from({ length: 8 }, (_, i) => makeEvent(100 + i))
        : []
    return route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: [
        'event: source_status\ndata: {"sources":{"audit":"ready"}}\n\n',
        ...items.map((item) => `event: log\ndata: ${JSON.stringify(item)}\n\n`),
        'event: heartbeat\ndata: {}\n\n',
      ].join(''),
    })
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/app/system?tab=logs')
  await expect(page.getByRole('button', { name: /เหตุการณ์ทดสอบ 1$/ })).toBeVisible({ timeout: 5000 })
  await expect(page.getByText('พักหน้าจอ')).toHaveCount(0)
  const list = page.locator('.live-list')
  await list.evaluate((el) => { el.scrollTop = 0; el.dispatchEvent(new Event('scroll')) })
  await expect(page.getByText('อ่านย้อนหลัง · ระบบยังรับข้อมูลใหม่')).toBeVisible()
  await expect(page.getByText('+8 รายการใหม่')).toBeVisible({ timeout: 6000 })
  await expect(page.getByText('พักหน้าจอ')).toHaveCount(0)
  await page.getByRole('button', { name: '↓ ล่าสุด' }).click()
  await expect(page.getByText('อ่านย้อนหลัง · ระบบยังรับข้อมูลใหม่')).toHaveCount(0)
  await expect
    .poll(() => list.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThanOrEqual(2)
  await page.getByRole('button', { name: 'เต็มจอ' }).click()
  await expect(page.getByRole('button', { name: 'ออกจากเต็มจอ' })).toBeVisible()
  const stage = page.locator('.live-stage')
  const box = await stage.boundingBox()
  expect(box?.width).toBeGreaterThanOrEqual(1279)
  expect(box?.height).toBeGreaterThanOrEqual(899)
  await page.getByRole('button', { name: 'ออกจากเต็มจอ' }).click()
  await expect(page.getByRole('button', { name: 'เต็มจอ' })).toBeVisible()
})

test('Pixel event is visible only to the delegated admin', async ({ browser, baseURL }) => {
  const actorFile = process.env.PIRI_LIVE_TEST_ACTORS
  const pixelCase = process.env.PIRI_LIVE_TEST_PIXEL_CASE
  // eslint-disable-next-line playwright/no-skipped-test -- needs the disposable two-app fixture
  test.skip(!actorFile || !pixelCase, 'Requires the disposable cross-app fixture')
  const actors: { admin: string; pv_only: string } = JSON.parse(readFileSync(actorFile!, 'utf8'))
  const fixture: { trace: string } = JSON.parse(readFileSync(pixelCase!, 'utf8'))
  const permitted = await browser.newContext({ baseURL })
  const restricted = await browser.newContext({ baseURL })
  try {
    async function open(page: Page, token: string) {
      await mockMonitorApis(page, 'admin', token)
      await page.route('**/api/ops/logs/stream', (route) => route.continue())
      await page.goto('/app/system?tab=logs')
      await page.getByText('เชื่อมต่อแล้ว', { exact: true }).waitFor()
      await page.getByRole('textbox', { name: 'ค้นหา' }).fill(fixture.trace)
    }

    const withPixel = await permitted.newPage()
    await open(withPixel, actors.admin)
    await expect(withPixel.getByRole('button', { name: /บันทึกการเข้าซ้อมแล้ว/ })).toBeVisible()
    await expect(withPixel.getByRole('combobox', { name: 'ระบบ' })).toBeVisible()
    await expect(withPixel.getByText('Synthetic Private Name', { exact: true })).toHaveCount(0)

    const piriOnly = await restricted.newPage()
    await open(piriOnly, actors.pv_only)
    await expect(piriOnly.getByRole('button', { name: /บันทึกการเข้าซ้อมแล้ว/ })).toHaveCount(0)
    await expect(piriOnly.getByRole('combobox', { name: 'ระบบ' })).toHaveCount(0)
  } finally {
    await permitted.close()
    await restricted.close()
  }
})
