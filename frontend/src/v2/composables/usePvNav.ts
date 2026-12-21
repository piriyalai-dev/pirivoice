import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { canOpenSchoolPage } from '@/v2/views/admin/schoolOperations'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import { useIdentity } from '@/composables/useIdentity'
import type { PvStrokeIconName } from '@/v2/icons/PvIcon.vue'
import {
  resolveWorkAreaForRoute,
  useWorkMode,
  type PvWorkAreaKey,
} from '@/v2/composables/useWorkMode'
import { resolveQueueScopeLabels } from '@/v2/views/issues/receivedQueue'

export interface PvStudentNavItem {
  key: 'today' | 'talk' | 'events' | 'me'
  label: string
  icon: PvStrokeIconName
  to: string
}

export interface PvWorkAreaItem {
  key: PvWorkAreaKey
  label: string
  icon: PvStrokeIconName
  to: string
}

const STUDENT_ITEMS: readonly PvStudentNavItem[] = [
  { key: 'today', label: 'วันนี้', icon: 'home', to: '/app/home' },
  { key: 'talk', label: 'พูดคุย', icon: 'people', to: '/app/boards' },
  { key: 'events', label: 'กิจกรรม', icon: 'cal', to: '/app/events' },
  { key: 'me', label: 'ของฉัน', icon: 'me', to: '/app/issues/mine' },
]

const ALL_WORK_AREAS: readonly PvWorkAreaItem[] = [
  { key: 'dash', label: 'ภาพรวม', icon: 'vote', to: '/app/dashboard' },
  { key: 'queue', label: 'เรื่องที่รับผิดชอบ', icon: 'job', to: '/app/issues/received' },
  { key: 'ann', label: 'ประกาศโรงเรียน', icon: 'meg', to: '/app/announcements' },
  { key: 'mod', label: 'รายงานเนื้อหา', icon: 'flag', to: '/app/boards/reports' },
  { key: 'event', label: 'จัดการกิจกรรม', icon: 'cal', to: '/app/events/manage' },
  { key: 'people', label: 'สมาชิกและสิทธิ์', icon: 'people', to: '/app/students' },
  { key: 'year', label: 'ปีการศึกษา', icon: 'school', to: '/app/settings/years' },
  { key: 'audit', label: 'บันทึกการทำงาน', icon: 'time', to: '/app/audit-logs' },
  { key: 'prefs', label: 'ตั้งค่าโรงเรียน', icon: 'tune', to: '/app/settings#quiet-hours' },
  { key: 'help', label: 'คู่มือการทำงาน', icon: 'book', to: '/app/playbooks' },
]

const RECEIVER_ROLES = new Set([
  'class_leader',
  'class_president',
  'deputy_leader',
  'class_vice_president',
  'vice_academic',
  'vice_discipline',
  'vice_activity',
  'vice_reception',
  'level_president',
  'level_vice_president',
  'council_member',
  'council_president',
  'teacher_council',
  'teacher',
  'admin',
])

/**
 * ระบบนำทางของ PIRIvoice v2
 * - ไม่มี `Swal` และไม่มีปุ่มสลับบทบาทจำลอง (demo role switcher) ในระบบจริง
 * - คำนวณสิทธิ์โหมดพื้นที่ทำงานจาก `authStore` จริง 100%
 */
export function usePvNav() {
  const route = useRoute()
  const router = useRouter()
  const authStore = useAuthStore()
  const notificationsStore = useNotificationsStore()
  const identity = useIdentity()
  const { setManualWorkMode, resetWorkMode } = useWorkMode()

  const canAccessQueue = computed(() => {
    if (authStore.hasPermission('RECEIVE_ISSUES') || authStore.isCouncilAuthority) return true
    return authStore.roles.some((r) => Boolean(r.role && RECEIVER_ROLES.has(r.role)))
  })

  const permittedWorkAreas = computed<PvWorkAreaItem[]>(() => {
    const allowed = new Set<PvWorkAreaKey>()
    if (authStore.hasPermission('VIEW_DASHBOARD')) allowed.add('dash')
    if (canAccessQueue.value) allowed.add('queue')
    if (authStore.hasPermission('MANAGE_ANNOUNCEMENTS')) allowed.add('ann')
    if (authStore.isCouncilAuthority) allowed.add('mod')
    if (authStore.hasPermission('MANAGE_EVENTS')) allowed.add('event')
    if (authStore.hasPermission('MANAGE_STUDENTS') || authStore.isAdmin) allowed.add('people')
    if (authStore.hasPermission('MANAGE_SETTINGS')) {
      allowed.add('year')
      allowed.add('prefs')
    }
    if (canOpenSchoolPage('audit-logs',authStore)) allowed.add('audit')

    if (allowed.size === 0) return []
    allowed.add('help')
    return ALL_WORK_AREAS.filter((item) => allowed.has(item.key))
  })

  const hasWorkAccess = computed(() => permittedWorkAreas.value.length > 0)

  const activeWorkArea = computed<PvWorkAreaKey | null>(() =>
    resolveWorkAreaForRoute(route.name, route.hash, route.query as Record<string, unknown>),
  )

  const workScopeSubtitle = computed(() => {
    const { navScopeSubtitle } = resolveQueueScopeLabels({
      roles: authStore.roles,
      isAdmin: authStore.isAdmin,
    })
    return navScopeSubtitle !== 'ไม่มีขอบเขตรับเรื่อง' ? navScopeSubtitle : identity.roleLine.value
  })

  const activeStudentTab = computed<PvStudentNavItem['key']>(() => {
    const name = typeof route.name === 'string' ? route.name : ''
    if (name.startsWith('board')) return 'talk'
    if (name.startsWith('event')) return 'events'
    if (
      name === 'my-issues' ||
      name === 'my-activity' ||
      name === 'more' ||
      name.startsWith('profile') ||
      name === 'settings' ||
      name.startsWith('issue')
    ) {
      return 'me'
    }
    return 'today'
  })

  const canManageAnnouncements = computed(() => authStore.hasPermission('MANAGE_ANNOUNCEMENTS'))

  async function enterWorkMode() {
    const first = permittedWorkAreas.value[0]
    if (!first) return
    setManualWorkMode(true)
    await router.push(first.to)
  }

  async function exitWorkMode() {
    setManualWorkMode(false)
    await router.push('/app/home')
  }

  async function goToWorkArea(areaKey: PvWorkAreaKey) {
    const target = permittedWorkAreas.value.find((a) => a.key === areaKey)
    if (!target) return
    setManualWorkMode(true)
    await router.push(target.to)
  }

  async function performLogout() {
    resetWorkMode()
    notificationsStore.stopStream()
    notificationsStore.stopPolling()
    notificationsStore.resetBadge()
    authStore.logout()
    await router.push('/login')
  }

  return {
    studentItems: STUDENT_ITEMS,
    allWorkAreas: ALL_WORK_AREAS,
    permittedWorkAreas,
    hasWorkAccess,
    activeWorkArea,
    workScopeSubtitle,
    activeStudentTab,
    canManageAnnouncements,
    identity,
    unreadTotal: computed(() => notificationsStore.total),
    enterWorkMode,
    exitWorkMode,
    goToWorkArea,
    performLogout,
  }
}
