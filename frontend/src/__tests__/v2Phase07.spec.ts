import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import appRouter from '@/router'
import { useAuthStore } from '@/stores/auth'
import PvLandingView from '@/v2/views/public/PvLandingView.vue'
import PvLoginView from '@/v2/views/auth/PvLoginView.vue'
import PvChangePasswordView from '@/v2/views/profile/PvChangePasswordView.vue'
import PvSsoLogoutView from '@/v2/views/sso/PvSsoLogoutView.vue'
import PvMoreView from '@/v2/views/profile/PvMoreView.vue'
import PvProfileView from '@/v2/views/profile/PvProfileView.vue'
import PvProfileEditView from '@/v2/views/profile/PvProfileEditView.vue'
import { buildProfilePatch } from '@/v2/views/profile/profileForm'
import PvPlaybooksView from '@/v2/views/playbooks/PvPlaybooksView.vue'
import PvPlaybookReaderView from '@/v2/views/playbooks/PvPlaybookReaderView.vue'
import PvInstallBanner from '@/v2/shell/PvInstallBanner.vue'

const apiGetMock = vi.fn<(url: string, ...args: unknown[]) => Promise<unknown>>()
const getMyProfileMock = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const updateMyProfileMock = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const changePasswordMock = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const getMyStatsMock = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const uploadMediaMock = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const deleteMediaMock = vi.fn<(...args: unknown[]) => Promise<unknown>>()

const pwaMocks = vi.hoisted(() => ({
  showUpdateBanner: { value: false },
  showInstallBanner: { value: false },
  showIosHint: { value: false },
  installDiagnostics: {
    value: {
      standalone: false,
      promptReady: false,
      iosSafari: false,
      swRegistered: false,
      dismissed: false,
      autoAsked: false,
      installedBefore: false,
    },
  },
  installHint: { value: 'เปิดด้วย Chrome เพื่อติดตั้ง' },
  applyUpdate: vi.fn<() => void>(),
  dismissInstall: vi.fn<() => void>(),
  dismissIosHint: vi.fn<() => void>(),
  promptInstall: vi.fn<() => Promise<'accepted' | 'dismissed' | 'unavailable'>>(),
  installNow: vi.fn<() => Promise<'accepted' | 'dismissed' | 'unavailable'>>(),
}))

vi.mock('@/services/api', () => ({
  default: {
    get: (url: string, ...args: unknown[]) => apiGetMock(url, ...args),
  },
  api: {
    get: (url: string, ...args: unknown[]) => apiGetMock(url, ...args),
  },
}))

vi.mock('@/services/profile', () => ({
  getMyProfile: (...args: unknown[]) => getMyProfileMock(...args),
  updateMyProfile: (...args: unknown[]) => updateMyProfileMock(...args),
  changePassword: (...args: unknown[]) => changePasswordMock(...args),
}))

vi.mock('@/services/me', () => ({
  getMyStats: (...args: unknown[]) => getMyStatsMock(...args),
}))

vi.mock('@/services/media', () => ({
  uploadMedia: (...args: unknown[]) => uploadMediaMock(...args),
  deleteMedia: (...args: unknown[]) => deleteMediaMock(...args),
}))

vi.mock('@/utils/imageCompress', () => ({
  compressImages: vi.fn<(files: File[]) => Promise<File[]>>(async (files: File[]) => files),
}))

vi.mock('@/pwa', () => ({
  showUpdateBanner: ref(false),
  showInstallBanner: ref(false),
  showIosHint: ref(false),
  installDiagnostics: ref(pwaMocks.installDiagnostics.value),
  installHint: ref(pwaMocks.installHint.value),
  applyUpdate: pwaMocks.applyUpdate,
  dismissInstall: pwaMocks.dismissInstall,
  dismissIosHint: pwaMocks.dismissIosHint,
  promptInstall: pwaMocks.promptInstall,
  installNow: pwaMocks.installNow,
}))

function makeTestRouter(initialPath = '/') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'landing', component: PvLandingView },
      { path: '/login', name: 'login', component: PvLoginView },
      { path: '/app/home', name: 'home', component: { template: '<div>home</div>' } },
      { path: '/app/more', name: 'more', component: PvMoreView },
      { path: '/app/profile', name: 'profile', component: PvProfileView },
      { path: '/app/profile/edit', name: 'profile-edit', component: PvProfileEditView },
      { path: '/app/profile/password', name: 'profile-password', component: PvChangePasswordView },
      { path: '/app/settings', name: 'settings', component: { template: '<div>settings</div>' } },
      { path: '/app/me', name: 'my-activity', component: { template: '<div>me</div>' } },
      { path: '/app/issues/:id', name: 'issue-detail', component: { template: '<div>issue</div>' } },
      { path: '/app/playbooks', name: 'playbooks', component: PvPlaybooksView },
      { path: '/app/playbooks/:id', name: 'playbook-reader', component: PvPlaybookReaderView },
      { path: '/app/sso/logout', name: 'sso-logout', component: PvSsoLogoutView },
      { path: '/app/sso/pixel', name: 'sso-pixel', component: { template: '<div>pixel</div>' } },
    ],
  })
  void router.push(initialPath)
  return router
}

describe('Phase 07 — Public, Auth, Profile, More, Playbooks & PWA', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    sessionStorage.clear()
    vi.clearAllMocks()
  })

  it('registers all 9 Phase 07 routes directly in app router', () => {
    const routes = [
      'landing',
      'login',
      'sso-logout',
      'more',
      'profile',
      'profile-edit',
      'profile-password',
      'playbooks',
      'playbook-reader',
    ]
    for (const name of routes) {
      expect(appRouter.getRoutes().find((r) => r.name === name)?.components?.default).toBeTruthy()
    }
  })

  it('PvLandingView calls only /api/v1/public/* and blocks unsafe announcement links', async () => {
    apiGetMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/public/stats') {
        return {
          total_issues: 12,
          resolved_issues: 9,
          routed_issues: 3,
          resolved_rate_percent: 75,
          avg_resolve_hours: 18,
          active_talk_threads: 4,
          active_votes: 2,
        }
      }
      if (url === '/api/v1/public/stats/trend') return [{ date: '2026-12-20T00:00:00Z', count: 3 }]
      if (url === '/api/v1/public/resolved-cases') return []
      if (url === '/api/v1/public/announcements') {
        return [
          { id: '1', message: 'ประกาศดี', priority: 'urgent', link: 'https://school.example/a' },
          { id: '2', message: 'ลิงก์อันตราย', priority: 'normal', link: 'javascript:alert(1)' },
          { id: '3', message: 'ลิงก์ protocol-relative', priority: 'normal', link: '//evil.example' },
        ]
      }
      return null
    })

    const router = makeTestRouter('/')
    await router.isReady()
    const wrapper = mount(PvLandingView, { global: { plugins: [router] } })
    await flushPromises()

    const calledUrls = apiGetMock.mock.calls.map((c) => c[0])
    expect(calledUrls.every((u) => String(u).startsWith('/api/v1/public/'))).toBe(true)
    expect(wrapper.text()).toContain('75%')
    const links = wrapper.findAll('a').map((a) => a.attributes('href'))
    expect(links).toContain('https://school.example/a')
    expect(links).not.toContain('javascript:alert(1)')
    expect(links).not.toContain('//evil.example')
  })

  it('PvLoginView preserves safeRedirect through mustChangePassword and rejects open redirects', async () => {
    const auth = useAuthStore()
    const loginSpy = vi.spyOn(auth, 'login').mockImplementation(async () => {
      auth.setToken('tok-1')
      auth.setUser({
        id: 10,
        username: '41001',
        full_name: 'นักเรียน ทดสอบ',
        first_name: 'นักเรียน',
        is_admin: false,
        permissions: [],
        must_change_password: true,
        roles: [],
      })
      return auth.user!
    })

    const router = makeTestRouter('/login?redirect=/app/issues/42')
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')

    const wrapper = mount(PvLoginView, { global: { plugins: [router] } })

    // ปุ่มสลับการมองเห็นรหัสผ่านเป็นไอคอนตาเปิด/ปิด ไม่มีข้อความ "แสดง"/"ซ่อน"
    const toggleBtn = wrapper.get('[data-testid="toggle-password-visibility"]')
    const passInput = wrapper.get('#login-password')
    expect(toggleBtn.text().trim()).toBe('')
    expect(toggleBtn.find('svg').exists()).toBe(true)
    expect(toggleBtn.attributes('aria-label')).toBe('แสดงรหัสผ่าน')
    expect(passInput.attributes('type')).toBe('password')
    const eyePathClosed = toggleBtn.find('svg path').attributes('d')

    await toggleBtn.trigger('click')
    expect(passInput.attributes('type')).toBe('text')
    expect(toggleBtn.attributes('aria-label')).toBe('ซ่อนรหัสผ่าน')
    expect(toggleBtn.find('svg path').attributes('d')).not.toBe(eyePathClosed)

    await toggleBtn.trigger('click')
    expect(passInput.attributes('type')).toBe('password')

    await wrapper.find('#login-username').setValue('41001')
    await wrapper.find('#login-password').setValue('41001')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(loginSpy).toHaveBeenCalledWith('41001', '41001')
    expect(pushSpy).toHaveBeenCalledWith({
      name: 'profile-password',
      query: { redirect: '/app/issues/42' },
    })

    // Open redirect payload must be rejected
    const router2 = makeTestRouter('/login?redirect=//evil.example/phish')
    await router2.isReady()
    const replaceSpy = vi.spyOn(router2, 'replace')
    loginSpy.mockImplementationOnce(async () => {
      auth.setToken('tok-2')
      auth.setUser({
        id: 11,
        username: '41002',
        full_name: 'นักเรียน สอง',
        first_name: 'นักเรียน',
        is_admin: false,
        permissions: [],
        must_change_password: false,
        roles: [],
      })
      return auth.user!
    })
    const wrapper2 = mount(PvLoginView, { global: { plugins: [router2] } })
    await wrapper2.find('#login-username').setValue('41002')
    await wrapper2.find('#login-password').setValue('pass1234')
    await wrapper2.find('form').trigger('submit')
    await flushPromises()
    expect(replaceSpy).toHaveBeenCalledWith({ name: 'home' })
  })

  it('PvChangePasswordView completes forced password change and returns to safeRedirect target', async () => {
    const auth = useAuthStore()
    auth.setToken('tok')
    auth.setUser({
      id: 1,
      username: '41001',
      full_name: 'ทดสอบ',
      first_name: 'ทดสอบ',
      is_admin: false,
      permissions: [],
      must_change_password: true,
      roles: [],
    })
    vi.spyOn(auth, 'loadMe').mockResolvedValue(auth.user)
    changePasswordMock.mockResolvedValue(undefined)

    const router = makeTestRouter('/app/profile/password?redirect=/app/issues/42')
    await router.isReady()
    const replaceSpy = vi.spyOn(router, 'replace')

    const wrapper = mount(PvChangePasswordView, { global: { plugins: [router] } })
    await wrapper.find('#old-password').setValue('41001')
    await wrapper.find('#new-password').setValue('newpass123')
    await wrapper.find('#confirm-password').setValue('newpass123')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(changePasswordMock).toHaveBeenCalledWith('41001', 'newpass123')
    expect(auth.mustChangePassword).toBe(false)
    expect(replaceSpy).toHaveBeenCalledWith('/app/issues/42')
  })

  it('PvSsoLogoutView logs out authStore on mount', async () => {
    const auth = useAuthStore()
    auth.setToken('tok')
    const logoutSpy = vi.spyOn(auth, 'logout')
    const replaceStub = vi.fn<(url: string | URL) => void>()
    Object.defineProperty(window, 'location', {
      value: { ...window.location, replace: replaceStub },
      configurable: true,
    })

    const router = makeTestRouter('/app/sso/logout')
    await router.isReady()
    mount(PvSsoLogoutView, { global: { plugins: [router] } })
    await flushPromises()

    expect(logoutSpy).toHaveBeenCalledTimes(1)
    expect(replaceStub).toHaveBeenCalledWith('/login')
  })

  it('PvProfileView falls back to authStore.user on 404 for special accounts', async () => {
    const auth = useAuthStore()
    auth.setToken('tok')
    auth.setUser({
      id: 99,
      username: 'advisor01',
      full_name: 'ครูที่ปรึกษา สภา',
      first_name: 'ครูที่ปรึกษา',
      is_admin: false,
      permissions: ['VIEW_DASHBOARD'],
      must_change_password: false,
      account_type: null,
      title_position: 'ครูที่ปรึกษาสภานักเรียน',
      roles: [],
    })
    getMyProfileMock.mockRejectedValue(Object.assign(new Error('Not Found'), { status: 404 }))
    getMyStatsMock.mockResolvedValue({
      term: null,
      total_reported: 2,
      resolved_count: 1,
      in_progress_count: 1,
      votes_cast: 3,
      board_comments_posted: 1,
      issue_comments_posted: 0,
    })

    const router = makeTestRouter('/app/profile')
    await router.isReady()
    const wrapper = mount(PvProfileView, {
      global: { plugins: [router], stubs: { Teleport: true } },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('ครูที่ปรึกษา สภา')
    expect(wrapper.text()).toContain('บัญชีบุคลากร / พิเศษ')
    expect(wrapper.text()).not.toContain('ไม่สามารถโหลดโปรไฟล์ได้')
  })

  it('PvProfileView displays logout button and logs out to /login when clicked', async () => {
    const auth = useAuthStore()
    auth.setToken('tok-logout-test')
    auth.setUser({
      id: 99,
      username: 'stu99',
      full_name: 'นักเรียน ทดสอบ',
      first_name: 'นักเรียน',
      is_admin: false,
      permissions: [],
      must_change_password: false,
      account_type: 'special',
      roles: [],
    })
    const logoutSpy = vi.spyOn(auth, 'logout')
    getMyStatsMock.mockResolvedValue({
      term: null,
      total_reported: 0,
      resolved_count: 0,
      in_progress_count: 0,
      votes_cast: 0,
      board_comments_posted: 0,
      issue_comments_posted: 0,
    })

    const router = makeTestRouter('/app/profile')
    await router.isReady()
    const replaceSpy = vi.spyOn(router, 'replace')

    const wrapper = mount(PvProfileView, {
      global: { plugins: [router], stubs: { Teleport: true } },
    })
    await flushPromises()

    const logoutBtn = wrapper.get('[data-testid="profile-logout-btn"]')
    expect(logoutBtn.classes()).toContain('primary')
    expect(logoutBtn.text()).toContain('ออกจากระบบ')
    await logoutBtn.trigger('click')
    expect(logoutSpy).toHaveBeenCalledTimes(1)
    expect(replaceSpy).toHaveBeenCalledWith({ name: 'login' })
  })

  it('buildProfilePatch normalizes optional strings to null and omits unchanged fields', () => {
    const base = {
      prefix: 'นาย',
      first_name: 'ต้นกล้า',
      last_name: 'พิริยะ',
      nickname: 'กล้า',
      phone_number: '0812345678',
      email: '',
    }
    expect(buildProfilePatch(base, { ...base, first_name: ' ต้นกล้า ' })).toEqual({})
    expect(
      buildProfilePatch(base, { ...base, nickname: '  ', email: 'a@b.com' }),
    ).toEqual({ nickname: null, email: 'a@b.com' })
  })

  it('PvProfileEditView uploads avatar and protects dirty form on route leave', async () => {
    const auth = useAuthStore()
    auth.setToken('tok')
    auth.setUser({
      id: 7,
      username: '41001',
      full_name: 'ต้นกล้า พิริยะ',
      first_name: 'ต้นกล้า',
      is_admin: false,
      permissions: [],
      must_change_password: false,
      roles: [],
    })
    vi.spyOn(auth, 'loadMe').mockResolvedValue(auth.user)
    getMyProfileMock.mockResolvedValue({
      id: 7,
      student_id: '41001',
      student_no: 1,
      prefix: 'นาย',
      first_name: 'ต้นกล้า',
      last_name: 'พิริยะ',
      nickname: 'กล้า',
      class_role: 'student',
      staff_level: null,
      status: 'active',
      room_id: 1,
      room_code: 'ม.4/1',
      room_name: 'ม.4/1',
      level: 'ม.4',
      username: '41001',
      full_name: 'ต้นกล้า พิริยะ',
      phone_number: null,
      email: null,
      avatar: null,
    })

    const router = makeTestRouter('/app/profile/edit')
    await router.isReady()
    const host = mount({ template: '<RouterView />' }, { global: { plugins: [router] } })
    await flushPromises()
    const wrapper = host.findComponent(PvProfileEditView)

    await wrapper.find('#profile-nickname').setValue('กล้าใหม่')
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await router.push('/app/profile')
    expect(confirmSpy).toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('profile-edit')

    updateMyProfileMock.mockResolvedValue({})
    confirmSpy.mockReturnValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(updateMyProfileMock).toHaveBeenCalledWith({ nickname: 'กล้าใหม่' })
    expect(router.currentRoute.value.name).toBe('profile')
  })

  it('PvPlaybooksView & PvPlaybookReaderView render 6 volumes and persist reading page', async () => {
    const router = makeTestRouter('/app/playbooks')
    await router.isReady()
    const catalog = mount(PvPlaybooksView, { global: { plugins: [router] } })
    await flushPromises()
    expect(catalog.findAll('.linkrow').length).toBe(6)

    await router.push('/app/playbooks/vol2')
    await router.isReady()
    const reader = mount(PvPlaybookReaderView, { global: { plugins: [router] } })
    await flushPromises()

    await reader.find('button[aria-label="หน้าถัดไป"]').trigger('click')
    await flushPromises()
    expect(localStorage.getItem('piri_playbook_page_vol2')).toBe('2')
  })

  it('PvInstallBanner hides on navHidden routes and shows when allowed', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/app/home', name: 'home', component: { template: '<div/>' }, meta: { navHidden: false } },
        { path: '/app/profile/edit', name: 'profile-edit', component: { template: '<div/>' }, meta: { navHidden: true } },
      ],
    })
    await router.push('/app/home')
    await router.isReady()

    const pwa = await import('@/pwa')
    ;(pwa.showInstallBanner as unknown as { value: boolean }).value = true

    const wrapper = mount(PvInstallBanner, { global: { plugins: [router] } })
    await flushPromises()
    expect(wrapper.text()).toContain('ติดตั้ง PIRIvoice')
    expect(wrapper.find('svg').attributes('width')).toBe('28')
    expect(wrapper.find('svg').attributes('height')).toBe('28')

    await router.push('/app/profile/edit')
    await flushPromises()
    expect(wrapper.text()).toBe('')
  })
})
