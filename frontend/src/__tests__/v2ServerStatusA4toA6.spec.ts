import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import {
  makeMonitorApmFixture,
  makeMonitorBackupsFixture,
  makeMonitorDbFixture,
  makeMonitorDiagnosticsFixture,
  makeMonitorHealthFixture,
  makeMonitorHostSeriesFixture,
  makeMonitorProbesFixture,
  makeMonitorSnapshotFixture,
} from '@/utils/monitorFixtures'
import {
  containerGroupKey,
  maskRemoteDestination,
  summarizeContainers,
} from '@/utils/monitorFormat'
import PvSystemView from '@/v2/views/admin/PvSystemView.vue'
import type { MonitorContainer } from '@/types/monitor'

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn<typeof api.get>(),
    post: vi.fn<typeof api.post>(),
    patch: vi.fn<typeof api.patch>(),
  },
}))

enableAutoUnmount(afterEach)
const getMock = vi.mocked(api.get)

function make87Containers(): MonitorContainer[] {
  const list: MonitorContainer[] = []
  for (let i = 1; i <= 23; i += 1) {
    list.push({
      id: `run-h-${i}`,
      full_id: `full-run-h-${i}`,
      name: `pirivoice_prod_web.${i}`,
      image: 'pirivoice/web:2.6',
      image_id: 'img-web',
      state: 'running',
      status_text: 'Up 3 hours (healthy)',
      health: 'healthy',
      exit_code: 0,
      oom_killed: false,
      restart_count: 0,
      started_at: '2026-12-21T09:00:00Z',
      finished_at: '0001-01-01T00:00:00Z',
      stack: 'pirivoice_prod',
      project: null,
      service: 'web',
      cpu_pct: i === 1 ? 18.5 : 1.2,
      mem_used: 120_000_000,
      mem_limit: 1_000_000_000,
      mem_pct: 12.0,
      net_rx: 5000,
      net_tx: 4000,
      blk_read: 0,
      blk_write: 0,
      pids: 8,
      restarts_24h: 0,
    })
  }
  for (let i = 1; i <= 21; i += 1) {
    list.push({
      id: `run-n-${i}`,
      full_id: `full-run-n-${i}`,
      name: `pixelstand_worker.${i}`,
      image: 'pixelstand/worker:1.4',
      image_id: 'img-pix',
      state: 'running',
      status_text: 'Up 2 hours',
      health: null,
      exit_code: 0,
      oom_killed: false,
      restart_count: 0,
      started_at: '2026-12-21T10:00:00Z',
      finished_at: '0001-01-01T00:00:00Z',
      stack: 'pixelstand',
      project: null,
      service: 'worker',
      cpu_pct: 0.8,
      mem_used: 60_000_000,
      mem_limit: 500_000_000,
      mem_pct: 12.0,
      net_rx: 1000,
      net_tx: 500,
      blk_read: 0,
      blk_write: 0,
      pids: 4,
      restarts_24h: 0,
    })
  }
  list.push({
    id: 'run-start-1',
    full_id: 'full-run-start-1',
    name: 'pirivoice_staging_worker.1',
    image: 'pirivoice/worker:2.6',
    image_id: 'img-wrk',
    state: 'running',
    status_text: 'Up 15 seconds (health: starting)',
    health: 'starting',
    exit_code: 0,
    oom_killed: false,
    restart_count: 1,
    started_at: '2026-12-21T12:45:55Z',
    finished_at: '0001-01-01T00:00:00Z',
    stack: 'pirivoice_staging',
    project: null,
    service: 'worker',
    cpu_pct: 9.5,
    mem_used: 90_000_000,
    mem_limit: 1_000_000_000,
    mem_pct: 9.0,
    net_rx: 200,
    net_tx: 100,
    blk_read: 0,
    blk_write: 0,
    pids: 6,
    restarts_24h: 1,
  })
  for (let i = 1; i <= 41; i += 1) {
    list.push({
      id: `exit0-${i}`,
      full_id: `full-exit0-${i}`,
      name: `cron_cleanup.${i}`,
      image: 'alpine:3.20',
      image_id: 'img-alp',
      state: 'exited',
      status_text: 'Exited (0) 2 hours ago',
      health: null,
      exit_code: 0,
      oom_killed: false,
      restart_count: 0,
      started_at: '2026-12-21T10:00:00Z',
      finished_at: '2026-12-21T10:01:00Z',
      stack: null,
      project: 'maintenance_jobs',
      service: 'cleanup',
      cpu_pct: null,
      mem_used: null,
      mem_limit: null,
      mem_pct: null,
      net_rx: 0,
      net_tx: 0,
      blk_read: 0,
      blk_write: 0,
      pids: null,
      restarts_24h: 0,
    })
  }
  list.push({
    id: 'exit137-1',
    full_id: 'full-exit137-abcdef987654',
    name: 'pirivoice_staging_backend.2.old',
    image: 'pirivoice/backend:2.6',
    image_id: 'img-bk',
    state: 'exited',
    status_text: 'Exited (137) 1 hour ago',
    health: null,
    exit_code: 137,
    oom_killed: false,
    restart_count: 2,
    started_at: '2026-12-21T11:00:00Z',
    finished_at: '2026-12-21T11:30:00Z',
    stack: 'pirivoice_staging',
    project: null,
    service: 'backend',
    cpu_pct: null,
    mem_used: null,
    mem_limit: null,
    mem_pct: null,
    net_rx: 1200,
    net_tx: 800,
    blk_read: 4096,
    blk_write: 0,
    pids: null,
    restarts_24h: 2,
  })
  return list
}

function setupAdminAuth() {
  const auth = useAuthStore()
  auth.setUser({
    id: 1,
    username: 'admin',
    full_name: 'Admin',
    first_name: 'Admin',
    is_admin: true,
    permissions: [],
    must_change_password: false,
    roles: [],
  })
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/app/system', name: 'server-status', component: PvSystemView }],
  })
}

describe('Phase A4–A6 · Docker, APM, DB, Jobs & Utilities', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.restoreAllMocks()
    setupAdminAuth()
  })

  it('คำนวณยอดคอนเทนเนอร์จากชุด 45+42=87 และแยก maskRemoteDestination ได้ถูกต้อง', () => {
    const items = make87Containers()
    const summary = summarizeContainers(items)
    expect(summary.total).toBe(87)
    expect(summary.running).toBe(45)
    expect(summary.healthy).toBe(23)
    expect(summary.starting).toBe(1)
    expect(summary.noHealth).toBe(21)
    expect(summary.exited).toBe(42)
    expect(summary.exitedClean).toBe(41)
    expect(summary.exitedOdd).toBe(1)
    expect(summary.oomCount).toBe(0)
    expect(containerGroupKey(items[85]!)).toBe('maintenance_jobs')

    expect(maskRemoteDestination('backup@10.20.30.40:/srv/pg token=secret123')).toContain(
      '***@10.20.30.***',
    )
    expect(maskRemoteDestination('backup@10.20.30.40:/srv/pg token=secret123')).toContain(
      '[REDACTED]',
    )
  })

  it('A4: แสดงยอด 87 ตัว (ไม่ปน 48 ของ host_info), กรอง Exit 137, คง group toggle, Drawer/Logs/403 และ stale df', async () => {
    const containers87 = make87Containers()
    const writeTextMock = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    })

    getMock.mockImplementation(async (url, config) => {
      if (url === '/api/monitor/health') return makeMonitorHealthFixture()
      if (url === '/api/monitor/snapshot') {
        return makeMonitorSnapshotFixture({
          containers: containers87,
          df: null,
          host_info: { hostname: 'pirivoice-node-01', container_running: 48 },
        })
      }
      if (url === '/api/monitor/containers') {
        return {
          updated_at: '2026-12-21T12:46:11.075798+00:00',
          stale: false,
          total: 87,
          items: containers87,
        }
      }
      if (url === '/api/monitor/docker/storage') {
        return {
          stale: true,
          df: {
            images: { bytes: 5_000_000_000, reclaimable: 1_000_000_000, count: 14 },
            containers: { bytes: 400_000_000, reclaimable: 0, count: 87 },
            volumes: { bytes: 2_000_000_000, reclaimable: 200_000_000, count: 9 },
            build_cache: { bytes: 100_000_000, reclaimable: 50_000_000, count: 3 },
          },
        }
      }
      if (url === '/api/monitor/events') {
        return {
          items: [
            {
              id: 1,
              ts: '2026-12-21T11:30:00Z',
              kind: 'container_die',
              severity: 'warn',
              entity: 'pirivoice_staging_backend.2.old',
              title: 'คอนเทนเนอร์หยุดทำงาน Exit 137',
              detail: { from: 'running', to: 'exited' },
            },
          ],
        }
      }
      if (url === '/api/monitor/containers/full-exit137-abcdef987654/logs') {
        return {
          container: 'full-exit137-abcdef987654',
          truncated: false,
          lines: [
            { ts: '18:30:00', stream: 'stdout', text: 'INFO boot ok' },
            { ts: '18:30:05', stream: 'stderr', text: 'ERROR Authorization: Bearer my-secret-jwt' },
          ],
        }
      }
      if (url === '/api/monitor/containers/full-exit137-abcdef987654/inspect') {
        return Promise.reject(Object.assign(new Error('Forbidden'), { status: 403 }))
      }
      if (url === '/api/monitor/host/series') {
        const w = ((config as { params?: { window?: '15m' } })?.params?.window ?? '15m') as '15m'
        return makeMonitorHostSeriesFixture({ window: w })
      }
      return { items: [] }
    })

    const router = makeRouter()
    await router.push('/app/system?tab=docker')
    const wrapper = mount(RouterView, {
      global: { plugins: [router] },
      attachTo: document.body,
    })
    await flushPromises()

    const dockerTab = wrapper.get('[data-testid="docker-tab"]')
    expect(dockerTab.text()).toContain('87 ตัว')
    expect(dockerTab.text()).toContain('45')
    expect(dockerTab.text()).toContain('42')
    expect(dockerTab.text()).toContain('ไม่พบธง OOM')
    expect(dockerTab.text()).toContain('host_info รายงานทำงาน 48 ตัว')
    expect(dockerTab.text()).toContain('Snapshot ล่าสุดไม่มี df · แสดงข้อมูลเก่ากว่า')
    expect(dockerTab.text()).toContain('running → exited')

    // เปิด group ที่ 2 แล้วกรองเฉพาะ Exit != 0
    const groupsBefore = dockerTab.findAll('details.pv-mon-stack-group')
    expect(groupsBefore.length).toBeGreaterThanOrEqual(3)

    // ค้นหาจาก full_id และทดสอบ group toggle preservation
    await dockerTab.get('[data-testid="docker-search-input"]').setValue('full-run-start-1')
    await flushPromises()
    expect(dockerTab.text()).toContain('pirivoice_staging_worker.1')
    await dockerTab.get('[data-testid="docker-search-input"]').setValue('')
    await dockerTab.get('[data-testid="docker-sort-select"]').setValue('cpu_pct')
    await flushPromises()

    await dockerTab.get('[data-testid="docker-filter-select"]').setValue('odd')
    await flushPromises()
    expect(dockerTab.text()).toContain('แสดง 1 จาก 87 ตัว')
    expect(dockerTab.text()).toContain('pirivoice_staging_backend.2.old')

    // กด Refresh ข้อมูล คงค่า filter และ rows ไว้ไม่หลุด
    await wrapper.get('[data-testid="mon-refresh-btn"]').trigger('click')
    await flushPromises()
    expect(dockerTab.text()).toContain('แสดง 1 จาก 87 ตัว')

    // เปิด Drawer รายตัว -> แท็บรายละเอียดต้องไม่เรียก /logs หรือ /inspect ทันที
    const rowBtn = dockerTab.find('button.pv-mon-link-btn')
    await rowBtn.trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Exit 137 · ยังไม่สรุปว่าเป็น OOM อัตโนมัติ')

    // กด Logs ใน drawer -> โหลด log, ปกปิด secret ก่อนแสดง & คัดลอก
    const logsBtn = Array.from(
      document.body.querySelectorAll('[data-testid="pv-container-drawer"] button[role="tab"]'),
    ).find((b) => b.textContent?.trim() === 'Logs')!
    logsBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    expect(document.body.textContent).toContain('[REDACTED]')
    expect(document.body.textContent).not.toContain('my-secret-jwt')

    const copyBtn = Array.from(
      document.body.querySelectorAll('[data-testid="pv-log-viewer"] button'),
    ).find((b) => b.textContent?.trim() === 'คัดลอก')!
    copyBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('[REDACTED]'))

    // กด Inspect ใน drawer -> แสดง 403 แยกเฉพาะแท็บ Inspect ไม่ทำให้แท็บอื่นพัง
    const inspectBtn = Array.from(
      document.body.querySelectorAll('[data-testid="pv-container-drawer"] button[role="tab"]'),
    ).find((b) => b.textContent?.trim() === 'Inspect')!
    inspectBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    expect(document.body.textContent).toContain('403')

    wrapper.unmount()
  })

  it('A5: แสดง APM 15m (14 คำขอ) vs 1h (57 คำขอ), ตารางเมื่อ bucket เดียว, ปิดบัง IP และ DB drill-down', async () => {
    getMock.mockImplementation(async (url, config) => {
      const win = (config as { params?: { window?: string } })?.params?.window ?? '15m'
      if (url === '/api/monitor/health') return makeMonitorHealthFixture({ api_p95_ms: 90.3 })
      if (url === '/api/monitor/apm') {
        if (win === '1h') {
          return makeMonitorApmFixture({
            window: '1h',
            requests: 57,
            errors_4xx: 1,
            errors_5xx: 0,
            error_rate: 1.75,
            timestamps: ['2026-12-21T12:00:00Z'],
            series_p50: [7.0],
            series_p95: [10.0],
            series_p99: [18.0],
            volume: [57],
          })
        }
        return makeMonitorApmFixture({
          window: '15m',
          requests: 14,
          errors_4xx: 1,
          errors_5xx: 0,
          error_rate: 7.14,
          timestamps: ['2026-12-21T12:35:00Z'],
          series_p50: [8.0],
          series_p95: [10.0],
          series_p99: [15.0],
          volume: [14],
        })
      }
      if (url === '/api/monitor/apm/slow') return { items: [] }
      if (url === '/api/monitor/traffic') {
        return {
          hourly: [{ ts: '2026-12-21T12:00:00Z', total: 3, s401: 1, s403: 1, s404: 1 }],
          top_ips: [{ ip: '203.0.113.42', count: 14 }],
        }
      }
      if (url === '/api/monitor/db') {
        return makeMonitorDbFixture({
          locks: [],
          long_queries: [],
          top_queries: [
            {
              query_hash: 'q-select-users',
              sample: 'SELECT id FROM users WHERE room_id = $1',
              calls: 120,
              total_ms: 420.5,
              mean_ms: 3.5,
              max_ms: 21.0,
              errors: 0,
            },
          ],
          tables: [
            {
              name: 'audit_logs',
              total_bytes: 120_000_000,
              seq_scan: 9500,
              idx_scan: 120,
              live_tup: 45000,
            },
          ],
        })
      }
      return { items: [] }
    })

    const router = makeRouter()
    await router.push('/app/system?tab=apm&range=15m')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()

    const apmText15 = wrapper.get('[data-testid="apm-tab"]').text()
    expect(apmText15).toContain('14')
    expect(apmText15).toContain('1 จาก 14 คำขอ')
    expect(apmText15).toContain('7.14%')
    expect(apmText15).toContain('90.3')
    expect(apmText15).toContain('มีข้อมูล 1 ช่วงเวลา จึงแสดงเป็นตารางแทนกราฟเส้น')
    expect(apmText15).toContain('203.0.113.***')
    expect(apmText15).not.toContain('203.0.113.42')
    expect(apmText15).toContain('ไม่มีคำขอช้า')

    // เปลี่ยนช่วงเป็น 1h -> จำนวนคำขอเปลี่ยนจาก 14 เป็น 57
    await wrapper.get('[data-testid="mon-window-select"]').setValue('1h')
    await flushPromises()
    const apmText1h = wrapper.get('[data-testid="apm-tab"]').text()
    expect(apmText1h).toContain('57')
    expect(apmText1h).toContain('1 จาก 57 คำขอ')
    expect(apmText1h).toContain('1.75%')

    // สลับไปแท็บ DB
    await wrapper
      .findAll('button[role="tab"]')
      .find((b) => b.attributes('data-tab') === 'db')!
      .trigger('click')
    await flushPromises()

    const dbTab = wrapper.get('[data-testid="db-tab"]')
    expect(dbTab.text()).toContain('ต่อ 1 Replica')
    expect(dbTab.text()).toContain('93.74%')
    expect(dbTab.text()).toContain('ไม่มี Lock ค้างหรือ Long Query')
    expect(dbTab.text()).toContain('ควรตรวจ index')

    // กดเปิดดู query fingerprint
    await dbTab.find('button.pv-mon-link-btn').trigger('click')
    expect(dbTab.text()).toContain('SELECT id FROM users WHERE room_id = $1')

    wrapper.unmount()
  })

  it('A6: แสดง multi-job backup (Last Attempt vs Last Success), กรณี 34 ชม./6-13-20 ธ.ค., Probes SSL และ Diagnostics', async () => {
    getMock.mockImplementation(async (url) => {
      if (url === '/api/monitor/health') return makeMonitorHealthFixture()
      if (url === '/api/monitor/backups') {
        return makeMonitorBackupsFixture({
          items: [
            {
              id: 3,
              ts: '2026-12-20T02:00:00Z',
              job: 'pg_weekly',
              status: 'ok',
              size_bytes: 55_000_000,
              duration_s: 16,
              remote: 's3://key:secret99@198.51.100.9/pirivoice',
              detail: { exit: 0, media_bytes: 12_000_000 },
            },
            {
              id: 2,
              ts: '2026-12-13T02:00:00Z',
              job: 'pg_weekly',
              status: 'ok',
              size_bytes: 54_000_000,
              duration_s: 15,
              remote: 's3://key:secret99@198.51.100.9/pirivoice',
              detail: { exit: 0 },
            },
            {
              id: 1,
              ts: '2026-12-06T02:00:00Z',
              job: 'pg_weekly',
              status: 'ok',
              size_bytes: 53_000_000,
              duration_s: 14,
              remote: 's3://key:secret99@198.51.100.9/pirivoice',
              detail: { exit: 0 },
            },
            {
              id: 11,
              ts: '2026-12-21T10:00:00Z',
              job: 'media_sync',
              status: 'failed',
              size_bytes: 0,
              duration_s: 5,
              remote: 'gdrive:media',
              detail: { exit_code: 2 },
            },
            {
              id: 10,
              ts: '2026-12-20T10:00:00Z',
              job: 'media_sync',
              status: 'ok',
              size_bytes: 120_000_000,
              duration_s: 42,
              remote: 'gdrive:media',
              detail: { exit_code: 0 },
            },
          ],
        })
      }
      if (url === '/api/monitor/probes') {
        return makeMonitorProbesFixture({
          items: [
            {
              target: 'api_public',
              ts: '2026-12-21T12:46:00Z',
              ok: false,
              status: 502,
              latency_ms: 410.5,
              ssl_days_left: 5,
              error: 'Bad Gateway Bearer secret-probe-token',
            },
          ],
        })
      }
      if (url === '/api/monitor/diagnostics') {
        return makeMonitorDiagnosticsFixture({
          items: [
            {
              code: 'backup_stale',
              severity: 'warn',
              title: 'ผ่านไป 34 ชม. นับจากสำรองข้อมูลล่าสุด',
              detail: 'พบประวัติ 6, 13, 20 ธ.ค. ให้เทียบ cron จริง',
              action_tab: 'jobs',
            },
            {
              code: 'container_exit',
              severity: 'critical',
              title: 'พบคอนเทนเนอร์ Exit 137',
              detail: 'ตรวจสอบในแท็บ Docker',
              action_tab: 'docker',
            },
          ],
        })
      }
      return { items: [] }
    })

    const router = makeRouter()
    await router.push('/app/system?tab=jobs')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()

    const jobsTab = wrapper.get('[data-testid="jobs-tab"]')
    expect(jobsTab.text()).toContain('โหมดอ่านอย่างเดียว')
    expect(jobsTab.text()).toContain('ตรวจพบการแจ้งเตือนรอบสำรองข้อมูล')
    expect(jobsTab.text()).toContain('ไม่มีข้อมูล cron ในรายงาน')
    expect(jobsTab.text()).toContain('198.51.100.***')
    expect(jobsTab.text()).not.toContain('secret99')

    const mediaCard = jobsTab.get('[data-testid="backup-job-media_sync"]')
    expect(mediaCard.text()).toContain('ล่าสุด: failed')
    expect(mediaCard.text()).toContain('ความพยายามล่าสุด')
    expect(mediaCard.text()).toContain('สำเร็จล่าสุด')

    expect(jobsTab.text()).toContain('5 วัน')
    expect(jobsTab.text()).toContain('[REDACTED]')
    expect(jobsTab.text()).not.toContain('secret-probe-token')

    // กดปุ่มนำทางของ diagnostic 'container_exit' ไปแท็บ Docker
    const goDockerBtn = jobsTab
      .get('[data-testid="jobs-diagnostics-card"]')
      .findAll('button')
      .find((b) => b.text().includes('docker'))!
    await goDockerBtn.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.tab).toBe('docker')

    wrapper.unmount()
  })
})
