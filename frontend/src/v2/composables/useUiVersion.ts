import { computed, ref } from 'vue'

export type UiVersion = 'v2' | 'legacy'

export const UI_VERSION_STORAGE_KEY = 'piri_ui_version'

/**
 * รายชื่อ route name ที่ย้ายขึ้นระบบแสดงผล v2 แล้วในเฟสปัจจุบัน
 * Phase 03-A: Student Home, Pixel SSO, PIRI Boards และฟอร์มแจ้งเรื่อง
 * (ในโหมดทดสอบภาพ `VITE_UI_FIXTURE=1` เปิด `dashboard` สำหรับตรวจแผ่น `#staff-menu` ของ `PvWorkNav`)
 */
const V2_READY_ROUTES = new Set([
  'home',
  'sso-pixel',
  'boards',
  'board-new',
  'board-detail',
  'public-board-detail',
  'new-issue',
  'my-issues',
  'my-activity',
  'issue-detail',
  'issue-edit',
  'received-issues',
])
if (import.meta.env.VITE_UI_FIXTURE === '1') V2_READY_ROUTES.add('dashboard')

function isSwitchAllowed(): boolean {
  return Boolean(import.meta.env.DEV || import.meta.env.MODE === 'test')
}

function parseUiParam(raw: string | null): UiVersion | null {
  if (raw === 'legacy' || raw === 'v2') return raw
  return null
}

function readStoredUiVersion(): UiVersion {
  if (!isSwitchAllowed() || typeof window === 'undefined') return 'v2'
  try {
    const params = new URLSearchParams(window.location.search)
    const fromQuery = parseUiParam(params.get('ui'))
    if (fromQuery) {
      window.localStorage.setItem(UI_VERSION_STORAGE_KEY, fromQuery)
      return fromQuery
    }
    const fromStorage = parseUiParam(window.localStorage.getItem(UI_VERSION_STORAGE_KEY))
    return fromStorage ?? 'v2'
  } catch {
    return 'v2'
  }
}

const preferredUiVersion = ref<UiVersion>(readStoredUiVersion())
const activeDocumentUi = ref<UiVersion>('v2')

export function isRouteV2Ready(routeName: string | symbol | null | undefined): boolean {
  return typeof routeName === 'string' && V2_READY_ROUTES.has(routeName)
}

export function resolveEffectiveUi(
  routeName: string | symbol | null | undefined,
  queryUi?: unknown,
): UiVersion {
  if (isSwitchAllowed() && typeof queryUi === 'string') {
    const parsed = parseUiParam(queryUi)
    if (parsed) {
      preferredUiVersion.value = parsed
      try {
        window.localStorage.setItem(UI_VERSION_STORAGE_KEY, parsed)
      } catch {
        /* ignore storage quota / privacy mode */
      }
    }
  } else {
    preferredUiVersion.value = readStoredUiVersion()
  }

  if (preferredUiVersion.value === 'legacy') return 'legacy'
  return isRouteV2Ready(routeName) ? 'v2' : 'legacy'
}

export function applyDocumentUiMode(mode: UiVersion): void {
  activeDocumentUi.value = mode
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.ui = mode
    if (mode === 'legacy') {
      document.body?.classList.remove('work')
    }
  }
}

export function syncInitialUiMode(): UiVersion {
  if (typeof window === 'undefined') return 'v2'
  const pref = readStoredUiVersion()
  preferredUiVersion.value = pref
  if (pref === 'legacy') {
    applyDocumentUiMode('legacy')
    return 'legacy'
  }
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  const isInitialV2Path =
    path === '/app' ||
    path === '/app/home' ||
    path === '/app/sso/pixel' ||
    path === '/app/me' ||
    path === '/app/issues/new' ||
    path === '/issues/new' ||
    path === '/app/issues/mine' ||
    path === '/issues/mine' ||
    path === '/app/issues/received' ||
    path === '/issues/received' ||
    /^\/(?:app\/)?issues\/\d+(?:\/edit)?$/.test(path) ||
    path === '/app/boards' ||
    (/^\/(?:app\/)?boards\/[^/]+$/.test(path) && !path.endsWith('/reports')) ||
    (import.meta.env.VITE_UI_FIXTURE === '1' && path === '/app/dashboard')
  const initialMode: UiVersion = isInitialV2Path ? 'v2' : 'legacy'
  applyDocumentUiMode(initialMode)
  return initialMode
}

export function useUiVersion() {
  function setUiVersion(next: UiVersion) {
    if (!isSwitchAllowed()) return
    preferredUiVersion.value = next
    try {
      window.localStorage.setItem(UI_VERSION_STORAGE_KEY, next)
    } catch {
      /* ignore */
    }
  }

  return {
    preferredUiVersion: computed(() => preferredUiVersion.value),
    activeDocumentUi: computed(() => activeDocumentUi.value),
    isLegacyPreferred: computed(() => preferredUiVersion.value === 'legacy'),
    setUiVersion,
  }
}
