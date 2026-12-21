import fs from 'node:fs'
import path from 'node:path'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import {
  applyDocumentUiMode,
  isRouteV2Ready,
  resolveEffectiveUi,
  UI_VERSION_STORAGE_KEY,
} from '@/v2/composables/useUiVersion'
import { usePvNav } from '@/v2/composables/usePvNav'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvStudentNav from '@/v2/shell/PvStudentNav.vue'

function collectFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...collectFiles(full))
    } else if (/\.(vue|ts|css)$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

describe('Phase 01 — v2 Namespace Isolation & Core Primitives', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('กราฟ import ทั้งหมดภายใต้ src/v2/** ต้องไม่อ้างถึง legacy visual components, Swal หรือ bootstrap-icons', () => {
    const v2Root = path.resolve(__dirname, '../v2')
    const files = collectFiles(v2Root)
    expect(files.length).toBeGreaterThanOrEqual(25)

    const forbidden = [
      /@\/layouts\//,
      /@\/components\//,
      /@\/views\//,
      /\.\.\/layouts\//,
      /\.\.\/components\//,
      /\.\.\/views\//,
      /sweetalert2/,
      /bootstrap-icons/,
    ]

    const violations: string[] = []
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      for (const pattern of forbidden) {
        if (pattern.test(content)) {
          violations.push(`${path.relative(v2Root, file)} matched ${String(pattern)}`)
        }
      }
    }

    expect(violations).toEqual([])
  })

  it('Home, Pixel and Boards resolve no transitive legacy visual imports', () => {
    const root = path.resolve(__dirname, '..')
    const visited = new Set<string>()
    const pending = [
      'v2/shell/PvAppShell.vue',
      'v2/views/student/PvTodayView.vue',
      'v2/views/sso/PvPixelEmbedView.vue',
      'v2/views/boards/PvBoardsView.vue',
      'v2/views/boards/PvBoardDetailView.vue',
      'v2/views/boards/PvBoardNewView.vue',
      'v2/views/issues/PvReceivedIssuesView.vue',
    ].map((source) => path.join(root, source))
    while (pending.length) {
      const file = pending.pop()!
      if (visited.has(file)) continue
      visited.add(file)
      const local = path.relative(root, file)
      expect(local).not.toMatch(/^(components|layouts|views)\//)
      const code = fs.readFileSync(file, 'utf8')
      for (const [, specifier] of code.matchAll(
        /(?:from\s+|import\s*(?:\(\s*)?)['"]([^'"]+)['"]/g,
      )) {
        if (specifier && (specifier.startsWith('@/') || specifier.startsWith('.'))) {
          const base = specifier.startsWith('@/')
            ? path.join(root, specifier.slice(2))
            : path.resolve(path.dirname(file), specifier)
          const resolved = [base, `${base}.ts`, `${base}/index.ts`].find(
            (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
          )
          if (resolved) pending.push(resolved)
        }
      }
    }
  })

  it('useUiVersion แยก scope html[data-ui="v2"] กับ html[data-ui="legacy"] และปฏิเสธค่าไม่อยู่ใน allowlist', () => {
    expect(isRouteV2Ready('home')).toBe(true)
    expect(isRouteV2Ready('academic-years')).toBe(true)
    expect(isRouteV2Ready('unknown-route')).toBe(false)

    // ค่าเริ่มต้นบน route home คือ v2
    const modeHome = resolveEffectiveUi('home', undefined)
    applyDocumentUiMode(modeHome)
    expect(modeHome).toBe('v2')
    expect(document.documentElement.dataset.ui).toBe('v2')

    // สลับ ?ui=legacy ต้องติด data-ui="legacy" และจำใน localStorage
    const modeLegacy = resolveEffectiveUi('home', 'legacy')
    applyDocumentUiMode(modeLegacy)
    expect(modeLegacy).toBe('legacy')
    expect(document.documentElement.dataset.ui).toBe('legacy')
    expect(window.localStorage.getItem(UI_VERSION_STORAGE_KEY)).toBe('legacy')

    // ค่าแปลกปลอมนอก allowlist ต้องไม่ถูกเขียนทับ
    const modeInvalid = resolveEffectiveUi('home', '<script>alert(1)</script>')
    expect(modeInvalid).toBe('legacy')

    // สลับกลับ ?ui=v2
    const modeBackToV2 = resolveEffectiveUi('home', 'v2')
    applyDocumentUiMode(modeBackToV2)
    expect(modeBackToV2).toBe('v2')
    expect(document.documentElement.dataset.ui).toBe('v2')

    // หน้าคิวรับเรื่องที่ย้ายใน Phase 04-A เป็น v2 แล้ว ส่วนหน้าที่ยังไม่ย้ายตกไปใช้ legacy theme โดยอัตโนมัติ
    expect(resolveEffectiveUi('received-issues', undefined)).toBe('v2')
    expect(resolveEffectiveUi('orphaned-assignments', undefined)).toBe('v2')
    expect(resolveEffectiveUi('unknown-route', undefined)).toBe('legacy')
  })

  it('PvStudentNav จัดลำดับปุ่ม "สร้าง" ไว้ตรงกลาง (index 2) ที่ <=760px และท้ายสุด (index 4) ที่ >=761px', () => {
    const items = [
      { key: 'today', label: 'วันนี้', icon: 'home', to: '/app/home' },
      { key: 'talk', label: 'พูดคุย', icon: 'people', to: '/app/boards' },
      { key: 'events', label: 'กิจกรรม', icon: 'cal', to: '/app/events' },
      { key: 'me', label: 'ของฉัน', icon: 'me', to: '/app/issues/mine' },
    ] as const

    const makeMql = (matches: boolean, media: string): MediaQueryList => ({
      matches,
      media,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })

    const origMatchMedia = window.matchMedia
    try {
      // Desktop (>760px)
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: (query: string) => makeMql(false, query),
      })

      const deskWrapper = mount(PvStudentNav, {
        props: { items, activeKey: 'today', hasWorkAccess: false },
      })
      const deskLabels = deskWrapper.findAll('nav.nav button').map((b) => b.text())
      expect(deskLabels).toEqual(['วันนี้', 'พูดคุย', 'กิจกรรม', 'ของฉัน', 'สร้าง'])

      // Mobile (<=760px)
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: (query: string) => makeMql(query.includes('760px'), query),
      })

      const mobWrapper = mount(PvStudentNav, {
        props: { items, activeKey: 'today', hasWorkAccess: false },
      })
      const mobLabels = mobWrapper.findAll('nav.nav button').map((b) => b.text())
      expect(mobLabels).toEqual(['วันนี้', 'พูดคุย', 'สร้าง', 'กิจกรรม', 'ของฉัน'])
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      })
    }
  })

  it('usePvNav คำนวณเมนูพื้นที่ทำงานจากสิทธิ์จริงของ authStore เท่านั้น (ไม่มี role switcher จำลอง)', async () => {
    const testRouter = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/app/home', name: 'home', component: { template: '<div />' } },
        { path: '/app/dashboard', name: 'dashboard', component: { template: '<div />' } },
        {
          path: '/app/issues/received',
          name: 'received-issues',
          component: { template: '<div />' },
        },
        { path: '/login', name: 'login', component: { template: '<div />' } },
      ],
    })
    await testRouter.push('/app/home')
    await testRouter.isReady()

    const authStore = useAuthStore()
    authStore.setToken('tok-student')
    authStore.setUser({
      id: 10,
      username: 'stu10',
      full_name: 'นักเรียนทั่วไป',
      first_name: 'นักเรียน',
      is_admin: false,
      permissions: [],
      must_change_password: false,
      roles: [],
    })

    let capturedNav: ReturnType<typeof usePvNav> | null = null
    const Probe = defineComponent({
      setup() {
        capturedNav = usePvNav()
        return () => h('div')
      },
    })

    mount(Probe, {
      global: { plugins: [testRouter] },
    })

    if (!capturedNav) throw new Error('usePvNav failed to initialize')
    const nav: ReturnType<typeof usePvNav> = capturedNav

    expect(nav.hasWorkAccess.value).toBe(false)
    expect(nav.permittedWorkAreas.value).toEqual([])

    // ยกระดับสิทธิ์เป็นหัวหน้าห้อง (RECEIVE_ISSUES) + ดูแดชบอร์ด (VIEW_DASHBOARD)
    authStore.setUser({
      id: 11,
      username: 'leader11',
      full_name: 'หัวหน้าห้อง',
      first_name: 'มิ้นท์',
      is_admin: false,
      permissions: ['RECEIVE_ISSUES', 'VIEW_DASHBOARD'],
      must_change_password: false,
      roles: [
        {
          role: 'class_leader',
          room_id: 1,
          room_name: 'ม.4/1',
          student_no: 2,
          first_name: 'มิ้นท์',
          level: 'ม.4',
          staff_level: null,
          is_admin: false,
          permissions: ['RECEIVE_ISSUES', 'VIEW_DASHBOARD'],
          responsibilities: [],
        },
      ],
    })

    expect(nav.hasWorkAccess.value).toBe(true)
    expect(nav.permittedWorkAreas.value.map((a) => a.key)).toEqual(['dash', 'queue', 'help'])
  })

  it('PvTabs และ PvEmpty แยกสถานะ aria-pressed และ error vs empty อย่างถูกต้อง', async () => {
    const tabs = mount(PvTabs, {
      props: { items: ['สำหรับฉัน', 'ล่าสุด', 'ประกาศ', 'โหวต'], modelValue: 0 },
    })
    const btns = tabs.findAll('button')
    expect(btns[0]?.attributes('aria-pressed')).toBe('true')
    expect(btns[2]?.attributes('aria-pressed')).toBe('false')
    await btns[2]?.trigger('click')
    expect(tabs.emitted('update:modelValue')?.[0]).toEqual([2])

    const emptyView = mount(PvEmpty, {
      props: { mode: 'empty', message: 'ยังไม่มีรายการ' },
    })
    expect(emptyView.attributes('role')).toBe('status')
    expect(emptyView.find('button').exists()).toBe(false)

    const errView = mount(PvEmpty, {
      props: { mode: 'error', message: 'โหลดข้อมูลไม่สำเร็จ' },
    })
    expect(errView.attributes('role')).toBe('alert')
    await errView.find('button').trigger('click')
    expect(errView.emitted('retry')).toHaveLength(1)
  })
})
