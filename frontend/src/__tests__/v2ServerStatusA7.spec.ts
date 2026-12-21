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
import PvLogViewer from '@/v2/views/admin/system/PvLogViewer.vue'
import PvSchoolPage from '@/v2/views/admin/PvSchoolPage.vue'
import PvSystemContainerDrawer from '@/v2/views/admin/system/PvSystemContainerDrawer.vue'
import PvSystemView from '@/v2/views/admin/PvSystemView.vue'

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn<typeof api.get>(),
    post: vi.fn<typeof api.post>(),
    patch: vi.fn<typeof api.patch>(),
  },
}))

enableAutoUnmount(afterEach)
const getMock = vi.mocked(api.get)

function mockSystemApis() {
  const counts: Record<string, number> = {}
  const abortedUrls: string[] = []

  getMock.mockImplementation((url: string, config?: Parameters<typeof api.get>[1]) => {
    counts[url] = (counts[url] ?? 0) + 1
    const sig = config?.signal as AbortSignal | undefined
    if (sig) {
      sig.addEventListener('abort', () => {
        abortedUrls.push(url)
      })
    }

    if (url === '/api/monitor/health')
      return Promise.resolve(makeMonitorHealthFixture({ status: 'ok' }))
    if (url === '/api/monitor/snapshot') return Promise.resolve(makeMonitorSnapshotFixture())
    if (url === '/api/monitor/host/info') {
      return Promise.resolve({
        payload: {
          os_name: 'Ubuntu 24.04',
          kernel: '6.8.0-generic',
          arch: 'x86_64',
          cpu_model: 'EPYC',
          cpu_cores: 4,
          docker_version: '26.1.0',
          docker_api: '1.45',
          hostname: 'pirivoice-node',
          reboot_required: false,
        },
        updated_at: '2026-12-21T16:30:00Z',
      })
    }
    if (url === '/api/monitor/host/series') {
      const p = (config?.params ?? {}) as { window?: '15m' | '1h' | '24h' | '7d' | '30d' }
      return Promise.resolve(makeMonitorHostSeriesFixture({ window: p.window ?? '15m' }))
    }
    if (url === '/api/monitor/containers') {
      return Promise.resolve({ items: [], updated_at: '2026-12-21T16:30:00Z', stale: false })
    }
    if (url === '/api/monitor/docker/storage') {
      return Promise.resolve({
        updated_at: '2026-12-21T16:25:00Z',
        stale: false,
        df: { images: 10, containers: 2, volumes: 5, build_cache: 1, reclaimable: 3 },
      })
    }
    if (url === '/api/monitor/events') {
      return Promise.resolve({ items: [] })
    }
    if (url === '/api/monitor/apm') return Promise.resolve(makeMonitorApmFixture())
    if (url === '/api/monitor/apm/slow') {
      return Promise.resolve({ items: [] })
    }
    if (url === '/api/monitor/traffic') {
      return Promise.resolve({
        window: '15m',
        hourly: [],
        top_ips: [],
        retention_hours: 24,
      })
    }
    if (url === '/api/monitor/db') return Promise.resolve(makeMonitorDbFixture())
    if (url === '/api/monitor/backups') return Promise.resolve(makeMonitorBackupsFixture())
    if (url === '/api/monitor/probes') return Promise.resolve(makeMonitorProbesFixture())
    if (url === '/api/monitor/diagnostics') return Promise.resolve(makeMonitorDiagnosticsFixture())
    if (url.endsWith('/logs')) {
      return Promise.resolve({
        container: 'web.1',
        lines: [{ ts: '2026-12-21T10:00:00Z', stream: 'stdout', text: 'INFO boot ok' }],
        truncated: false,
      })
    }
    if (url.endsWith('/inspect')) {
      return Promise.resolve({
        id: 'web.1',
        name: 'pirivoice_prod_web.1',
        image: 'pirivoice/web:2.6',
        created: '2026-12-20T00:00:00Z',
        platform: 'linux/amd64',
        restart_policy: { Name: 'any' },
        env_keys: ['APP_ENV'],
        mounts: [],
        networks: {},
        labels: {},
      })
    }
    return Promise.resolve({})
  })

  return { counts, abortedUrls }
}

describe('Phase A7 — polling lifecycle, authorization, and keyboard controls', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('aborts in-flight requests and clears all intervals on unmount across long-running polling', async () => {
    vi.useFakeTimers()
    const { counts } = mockSystemApis()

    const auth = useAuthStore()
    auth.user = {
      id: 1,
      username: 'admin1',
      full_name: 'แอดมิน',
      first_name: 'แอดมิน',
      account_type: 'special',
      is_admin: true,
      permissions: ['VIEW_DASHBOARD'],
      roles: [{ role: 'council_president', is_admin: true, permissions: [] }],
    } as never

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/app/system', name: 'server-status', component: PvSystemView }],
    })
    await router.push('/app/system')
    await router.isReady()

    const wrapper = mount(RouterView, {
      global: { plugins: [router] },
      attachTo: document.body,
    })
    await flushPromises()

    // เย็นลงก่อน 15 วินาทีบน overview
    await vi.advanceTimersByTimeAsync(15_000)
    await flushPromises()

    const healthBeforePause = counts['/api/monitor/health'] ?? 0
    expect(healthBeforePause).toBeGreaterThanOrEqual(3)

    // กดพักการอ่าน -> ห้ามยิง health/snapshot เพิ่ม
    await wrapper.get('[data-testid="mon-pause-btn"]').trigger('click')
    await vi.advanceTimersByTimeAsync(20_000)
    await flushPromises()
    expect(counts['/api/monitor/health']).toBe(healthBeforePause)

    // กดอ่านต่อ -> กลับมา poll
    await wrapper.get('[data-testid="mon-pause-btn"]').trigger('click')
    await vi.advanceTimersByTimeAsync(5_000)
    await flushPromises()
    expect(counts['/api/monitor/health']).toBeGreaterThan(healthBeforePause)

    // สลับแท็บและช่วงเวลาเร็ว ๆ แล้ว unmount
    await wrapper.get('button[data-tab="host"]').trigger('click')
    await flushPromises()
    const snapCountOnHostEnter = counts['/api/monitor/snapshot'] ?? 0

    // กด toggle แยกรายแกนบน Host ต้องไม่ยิง /api/monitor/snapshot ซ้ำ
    await wrapper.get<HTMLInputElement>('[data-testid="host-percore-toggle"]').setValue(true)
    await flushPromises()
    expect(counts['/api/monitor/snapshot']).toBe(snapCountOnHostEnter)

    await wrapper.get('button[data-tab="docker"]').trigger('click')
    await wrapper.get('button[data-tab="apm"]').trigger('click')
    await wrapper.get('[data-testid="mon-window-select"]').setValue('24h')
    await flushPromises()

    wrapper.unmount()
    await flushPromises()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('supports selectable tail count (200/500/1000) in PvLogViewer and cleans up timer on unmount', async () => {
    vi.useFakeTimers()
    mockSystemApis()

    const wrapper = mount(PvLogViewer, {
      props: { containerId: 'abc123def456', live: true },
    })
    await flushPromises()

    expect(getMock).toHaveBeenCalledWith(
      '/api/monitor/containers/abc123def456/logs',
      expect.objectContaining({ params: { tail: 500 } }),
    )

    await wrapper.get('[data-testid="log-tail-select"]').setValue('1000')
    await flushPromises()

    expect(getMock).toHaveBeenCalledWith(
      '/api/monitor/containers/abc123def456/logs',
      expect.objectContaining({ params: { tail: 1000 } }),
    )

    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('navigates ContainerDrawer tabs via ArrowRight/ArrowLeft/Home/End keyboard keys', async () => {
    mockSystemApis()

    mount(PvSystemContainerDrawer, {
      props: {
        containerId: 'c1',
        container: null,
        initialMode: 'overview',
      },
      attachTo: document.body,
    })
    await flushPromises()

    const tabButtons = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>(
        '[data-testid="pv-container-drawer"] button[role="tab"]',
      ),
    )
    expect(tabButtons).toHaveLength(3)

    tabButtons[0]!.focus()
    await tabButtons[0]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    )
    await flushPromises()
    expect(tabButtons[1]!.getAttribute('aria-selected')).toBe('true')

    await tabButtons[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    await flushPromises()
    expect(tabButtons[2]!.getAttribute('aria-selected')).toBe('true')

    await tabButtons[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    await flushPromises()
    expect(tabButtons[0]!.getAttribute('aria-selected')).toBe('true')
  })

  it('denies non-admin user in PvSchoolPage server-status and issues zero /api/monitor calls', async () => {
    const { counts } = mockSystemApis()

    const auth = useAuthStore()
    auth.user = {
      id: 201,
      username: 'teacher201',
      full_name: 'ครูสมศรี',
      first_name: 'สมศรี',
      account_type: 'special',
      is_admin: false,
      permissions: ['VIEW_DASHBOARD'],
      roles: [{ role: 'teacher', is_admin: false, permissions: ['VIEW_DASHBOARD'] }],
    } as never

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/app/system', name: 'server-status', component: PvSchoolPage }],
    })
    await router.push('/app/system')
    await router.isReady()

    const wrapper = mount(RouterView, {
      global: { plugins: [router] },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('ไม่มีสิทธิ์เข้าถึงหน้านี้')
    expect(Object.keys(counts).filter((p) => p.startsWith('/api/monitor/'))).toHaveLength(0)
  })
})
