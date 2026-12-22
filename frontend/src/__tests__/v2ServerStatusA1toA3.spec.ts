import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import api from '@/services/api'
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
import PvSystemView from '@/v2/views/admin/PvSystemView.vue'
import PvSystemHealthStrip from '@/v2/views/admin/system/PvSystemHealthStrip.vue'
import PvMonitorChart from '@/v2/views/admin/system/PvMonitorChart.vue'
import { buildMonitorTabs } from '@/v2/views/admin/system/monitorTabs'

function makeTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/app/system', name: 'server-status', component: PvSystemView }],
  })
}

function setupDefaultApiMock(
  overrides: Partial<Record<string, (config?: Record<string, unknown>) => unknown>> = {},
) {
  return vi.spyOn(api, 'get').mockImplementation(async (url: string, config?: unknown) => {
    const cfg = (config ?? {}) as Record<string, unknown>
    if (overrides[url]) return overrides[url]!(cfg)
    if (url === '/api/monitor/health') return makeMonitorHealthFixture()
    if (url === '/api/monitor/snapshot') return makeMonitorSnapshotFixture()
    if (url === '/api/monitor/host/info')
      return { payload: makeMonitorSnapshotFixture().host_info, updated_at: '2026-12-21T12:45:06Z' }
    if (url === '/api/monitor/host/series') {
      const params = (cfg.params ?? {}) as { window?: '15m' | '1h' | '24h' | '7d' | '30d' }
      return makeMonitorHostSeriesFixture({ window: params.window ?? '15m' })
    }
    if (url === '/api/monitor/diagnostics') return makeMonitorDiagnosticsFixture()
    if (url === '/api/monitor/probes') return makeMonitorProbesFixture()
    if (url === '/api/monitor/backups') return makeMonitorBackupsFixture()
    if (url === '/api/monitor/apm') return makeMonitorApmFixture()
    if (url === '/api/monitor/db') return makeMonitorDbFixture()
    if (url === '/api/monitor/containers')
      return {
        updated_at: '2026-12-21T12:46:11Z',
        stale: false,
        total: 2,
        items: makeMonitorSnapshotFixture().containers,
      }
    if (url === '/api/monitor/docker/storage') return { stale: false, df: null }
    if (url === '/api/monitor/events') return { items: [] }
    if (url === '/api/monitor/apm/slow') return { items: [] }
    if (url === '/api/monitor/traffic') return { hourly: [], top_ips: [] }
    return { items: [] }
  })
}

describe('Phase A1 · โครงหน้า 6 แท็บ, keyboard/Back, stale guard, error isolation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('แสดง 6 แท็บหลัก เริ่มต้น overview + 15m และไม่แสดงปุ่มแท็บที่ 7 หลอก', async () => {
    setupDefaultApiMock()
    const router = makeTestRouter()
    await router.push('/app/system')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()

    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs).toHaveLength(6)
    expect(tabs.map((b) => b.attributes('data-tab'))).toEqual([
      'overview',
      'host',
      'docker',
      'apm',
      'db',
      'jobs',
    ])
    expect(wrapper.text()).not.toContain('Live Logs')
    const select = wrapper.find('[data-testid="mon-window-select"]').element as HTMLSelectElement
    expect(select.value).toBe('15m')
    expect(wrapper.find('[data-testid="overview-tab"]').exists()).toBe(true)

    const disabledExtra = buildMonitorTabs({
      extraTabs: [{ key: 'live-logs', label: 'Live Logs', enabled: false }],
    })
    expect(disabledExtra).toHaveLength(6)
    wrapper.unmount()
  })

  it('รองรับการเลื่อนแท็บด้วยลูกศรซ้าย/ขวา และย้อนแท็บด้วย router.back()', async () => {
    setupDefaultApiMock()
    const router = makeTestRouter()
    await router.push('/app/system')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()

    const overviewTabBtn = wrapper.find('[data-tab="overview"]')
    await overviewTabBtn.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()

    expect(router.currentRoute.value.query.tab).toBe('host')
    expect(wrapper.find('[data-testid="host-tab"]').exists()).toBe(true)

    router.back()
    await flushPromises()
    expect(router.currentRoute.value.query.tab ?? 'overview').toBe('overview')
    wrapper.unmount()
  })

  it('ทิ้งคำตอบเก่าเมื่อเปลี่ยนช่วงเวลาเร็ว (15m -> 24h -> 15m)', async () => {
    let resolve24h!: (val: unknown) => void
    setupDefaultApiMock({
      '/api/monitor/host/series': (cfg) => {
        const params = (cfg?.params ?? {}) as { window?: string }
        if (params.window === '24h') {
          return new Promise((resolve) => {
            resolve24h = resolve
          })
        }
        return makeMonitorHostSeriesFixture({
          window: '15m',
          timestamps: ['2026-12-21T12:45:00Z', '2026-12-21T12:46:06Z'],
          cpu: [11, 22],
        })
      },
    })

    const router = makeTestRouter()
    await router.push('/app/system?tab=host&range=15m')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()

    const select = wrapper.find('[data-testid="mon-window-select"]')
    await select.setValue('24h')
    await flushPromises()
    await select.setValue('15m')
    await flushPromises()

    resolve24h(
      makeMonitorHostSeriesFixture({
        window: '24h',
        timestamps: ['2026-12-20T00:00:00Z', '2026-12-21T00:00:00Z'],
        cpu: [99, 99],
      }),
    )
    await flushPromises()

    // กราฟยังต้องแสดงจุดของ 15m (2 จุด) ไม่ถูกผล 24h เขียนทับ
    expect(wrapper.find('[data-testid="host-cpu-chart-card"]').text()).toContain('2 จุด')
    wrapper.unmount()
  })

  it('แสดง partial error เมื่อบาง endpoint ล่ม และแยก 403/404 ใน Docker drawer', async () => {
    setupDefaultApiMock({
      '/api/monitor/probes': () => Promise.reject(new Error('probes timeout')),
      '/api/monitor/containers/pixel-1/logs': () =>
        Promise.reject(Object.assign(new Error('Forbidden'), { status: 403 })),
    })

    const router = makeTestRouter()
    await router.push('/app/system?tab=overview&container=pixel-1')
    const wrapper = mount(RouterView, {
      global: { plugins: [router] },
      attachTo: document.body,
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="mon-partial-warning"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="overview-tab"]').exists()).toBe(true)

    const logsTabBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Logs',
    )
    expect(logsTabBtn).toBeDefined()
    logsTabBtn!.click()
    await flushPromises()

    expect(document.body.textContent).toContain('403')
    wrapper.unmount()
  })
})

describe('Phase A2 · Overview & Dashboard Health Strip', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('3 probes ผ่าน + backup เตือน + reboot_required: เห็นครบทุกเรื่อง ไม่สรุปว่าปกติ และ action_tab พาไป Jobs/Host', async () => {
    setupDefaultApiMock({
      '/api/monitor/health': () => makeMonitorHealthFixture({ status: 'ok', issues: [] }),
      '/api/monitor/snapshot': () =>
        makeMonitorSnapshotFixture({
          host: { ...makeMonitorSnapshotFixture().host, reboot_required: true },
        }),
      '/api/monitor/diagnostics': () =>
        makeMonitorDiagnosticsFixture({
          items: [
            {
              code: 'backup_stale',
              severity: 'warn',
              title: 'ผ่านไป 34 ชม. นับจากสำรองข้อมูลล่าสุด',
              detail: 'รอบล่าสุดสำเร็จ · ตรวจรอบการรัน',
              action_tab: 'jobs',
            },
            {
              code: 'custom_check',
              severity: 'info',
              title: 'รายการตรวจกำหนดเอง',
              detail: ' action_tab ไม่รู้จักต้องเปิดรายละเอียดเดิม',
              action_tab: 'not_a_real_tab',
            },
          ],
        }),
    })

    const router = makeTestRouter()
    await router.push('/app/system?tab=overview')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()

    const heroText = wrapper.find('[data-testid="overview-summary-hero"]').text()
    expect(heroText).toContain('Probe ผ่าน 3/3')
    expect(heroText).toContain('มีเรื่องต้องติดตาม')
    expect(heroText).not.toContain('จุดตรวจทั้งหมด 3 จุดตอบสนอง')

    // unknown action_tab ไม่พาไป Docker
    const customRow = wrapper.find('[data-triage-code="custom_check"]')
    await customRow.find('button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.tab ?? 'overview').toBe('overview')
    expect(customRow.text()).toContain('not_a_real_tab')

    // กด backup warning → ไป jobs
    const backupRow = wrapper.find('[data-triage-code="backup_stale"]')
    await backupRow.find('button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.tab).toBe('jobs')

    // กลับ overview แล้วกด reboot → ไป host
    await router.push('/app/system?tab=overview')
    await flushPromises()
    const rebootRow = wrapper.find('[data-triage-code="reboot_required"]')
    await rebootRow.find('button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.tab).toBe('host')

    wrapper.unmount()
  })

  it('Overview stale & critical probe ล้มเหลว & PvSystemHealthStrip บน Dashboard', async () => {
    setupDefaultApiMock({
      '/api/monitor/health': () =>
        makeMonitorHealthFixture({ status: 'critical', stale: true, issues: ['api probe failed'] }),
      '/api/monitor/probes': () =>
        makeMonitorProbesFixture({
          items: [
            {
              target: 'api_health',
              ts: '2026-12-21T12:46:11Z',
              ok: false,
              status: 502,
              latency_ms: null,
              ssl_days_left: null,
              error: 'Bad Gateway',
            },
          ],
        }),
    })

    const router = makeTestRouter()
    await router.push('/app/system?tab=overview')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.find('[data-testid="overview-summary-hero"]').text()).toContain('ข้อมูลเก่า')
    expect(wrapper.find('[data-testid="overview-probes-card"]').text()).toContain('ล้มเหลว 502')

    const strip = mount(PvSystemHealthStrip, { global: { plugins: [router] } })
    await flushPromises()
    expect(strip.find('[data-testid="system-health-strip"]').classes()).toContain('critical')
    expect(strip.text()).toContain('28.7%')

    wrapper.unmount()
    strip.unmount()
  })
})

describe('Phase A3 · Host resources, mounts, units, OOM cumulative & SVG chart', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('ไม่แทน 24h ด้วย 1h, แยก swap_total=0, ไม่บวก mount ซ้ำ, ใช้ bps จริง และไม่สรุป OOM สะสมเป็นเหตุใหม่', async () => {
    setupDefaultApiMock({
      '/api/monitor/snapshot': () =>
        makeMonitorSnapshotFixture({
          host: {
            ...makeMonitorSnapshotFixture().host,
            swap_total: 0,
            swap_used: 0,
            oom_kills: 19,
            net_rx_bps: 1_500_000,
          },
        }),
      '/api/monitor/host/series': (cfg) => {
        const params = (cfg?.params ?? {}) as { window?: string }
        if (params.window === '24h') {
          return makeMonitorHostSeriesFixture({
            window: '24h',
            resolution_seconds: 300,
            timestamps: [],
            cpu: [],
            per_core: null,
            disk_forecast_days: null,
          })
        }
        return makeMonitorHostSeriesFixture({ window: '15m' })
      },
    })

    const router = makeTestRouter()
    await router.push('/app/system?tab=host&range=24h')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.find('[data-testid="host-swap-card"]').text()).toContain('ไม่มี Swap')
    expect(wrapper.find('[data-testid="host-network-card"]').text()).toContain('1.5 Mbps')
    // 24h ไม่มีข้อมูลกราฟ ต้องแสดงข้อความว่างจริง ห้ามใช้ 1h แทน
    expect(wrapper.find('[data-testid="host-cpu-chart-card"]').text()).toContain(
      'ไม่มีข้อมูล CPU ในช่วง 24 ชั่วโมง',
    )

    // เปิด toggle รายแกนเมื่อไม่มี series.per_core บน 24h
    await wrapper.find('[data-testid="host-percore-toggle"]').setValue(true)
    await flushPromises()
    expect(wrapper.find('[data-testid="host-percore-unavailable"]').exists()).toBe(true)

    // OOM 19 ต้องแสดงเป็นตัวนับสะสมและไม่ขึ้นป้าย "รอบนี้" ในครั้งแรก
    const specText = wrapper.find('[data-testid="host-spec-card"]').text()
    expect(specText).toContain('19')
    expect(specText).not.toContain('รอบนี้')

    // Mount table แสดงครบทั้ง 2 mount โดยไม่ยุบรวม
    const diskRows = wrapper.findAll('[data-testid="host-disks-card"] tbody tr')
    expect(diskRows).toHaveLength(2)
    wrapper.unmount()
  })

  it('PvMonitorChart รองรับ keyboard ArrowLeft/ArrowRight และแสดง tooltip เวลาไทย + ค่าที่จุดนั้น', async () => {
    const chart = mount(PvMonitorChart, {
      props: {
        timestamps: ['2026-12-21T12:31:00Z', '2026-12-21T12:46:06Z'],
        series: [{ label: 'CPU รวม', values: [28.5, 42.1] }],
        unit: '%',
        yMin: 0,
        yMax: 100,
      },
    })

    const svg = chart.find('svg.pv-mon-chart-svg')
    await svg.trigger('keydown', { key: 'Home' })
    expect(chart.find('.pv-mon-tip').text()).toContain('28.50 %')

    await svg.trigger('keydown', { key: 'ArrowRight' })
    expect(chart.find('.pv-mon-tip').text()).toContain('42.10 %')

    await svg.trigger('keydown', { key: 'Escape' })
    expect(chart.find('.pv-mon-tip').exists()).toBe(false)
    chart.unmount()
  })
})
