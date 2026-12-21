import { computed, ref } from 'vue'

export type PvWorkAreaKey =
  | 'dash'
  | 'queue'
  | 'ann'
  | 'mod'
  | 'event'
  | 'people'
  | 'year'
  | 'audit'
  | 'prefs'
  | 'help'

const ROUTE_NAME_TO_WORK_AREA: Readonly<Record<string, PvWorkAreaKey>> = {
  dashboard: 'dash',
  'received-issues': 'queue',
  announcements: 'ann',
  'board-reports': 'mod',
  'event-management': 'event',
  'event-create': 'event',
  'event-edit': 'event',
  'event-registrations': 'event',
  'event-check-in': 'event',
  students: 'people',
  users: 'people',
  'special-accounts': 'people',
  'import-students': 'people',
  'student-moves': 'people',
  'academic-years': 'year',
  'academic-year-new': 'year',
  'academic-year-edit': 'year',
  'academic-terms': 'year',
  'promote-students': 'year',
  'year-reconciliation': 'year',
  'orphaned-assignments': 'year',
  'audit-logs': 'audit',
  'server-status': 'dash',
}

const manualWorkMode = ref(false)

export function syncBodyWorkClass(isWork: boolean): void {
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('work', isWork)
  }
}

export function resolveWorkAreaForRoute(
  routeName: string | symbol | null | undefined,
  routeHash?: string,
  routeQuery?: Record<string, unknown>,
): PvWorkAreaKey | null {
  if (typeof routeName !== 'string') return null
  if (routeName === 'settings' && routeHash === '#quiet-hours') {
    return 'prefs'
  }
  if (
    (routeName === 'issue-detail' || routeName === 'issue-edit') &&
    routeQuery &&
    Object.prototype.hasOwnProperty.call(routeQuery, 'from') &&
    routeQuery.from === 'received'
  ) {
    return 'queue'
  }
  if (
    (routeName === 'playbooks' || routeName === 'playbook-reader') &&
    (manualWorkMode.value || import.meta.env.VITE_UI_FIXTURE === '1')
  ) {
    return 'help'
  }
  return ROUTE_NAME_TO_WORK_AREA[routeName] ?? null
}

export function useWorkMode() {
  function setManualWorkMode(active: boolean) {
    manualWorkMode.value = active
    if (!active) {
      syncBodyWorkClass(false)
    }
  }

  function resetWorkMode() {
    manualWorkMode.value = false
    syncBodyWorkClass(false)
  }

  return {
    manualWorkMode: computed(() => manualWorkMode.value),
    setManualWorkMode,
    resetWorkMode,
  }
}
