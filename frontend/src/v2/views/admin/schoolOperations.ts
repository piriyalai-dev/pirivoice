import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { manageScope, message } from './people'

export function canOpenSchoolPage(name: string, auth: ReturnType<typeof useAuthStore>) {
  const manage = auth.hasPermission('MANAGE_STUDENTS')
  const scope = manageScope(auth.isAdmin, manage, auth.roles)
  switch (name) {
    case 'import-students':
      return (
        manage && (auth.isAdmin || !auth.roles.some((r) => r.role === 'teacher' && !r.staff_level))
      )
    case 'student-moves':
      return manage && scope.mode !== 'none'
    case 'orphaned-assignments':
    case 'promote-students':
    case 'year-reconciliation':
      return manage && scope.mode === 'school'
    case 'audit-logs':
      return (
        auth.hasPermission('VIEW_AUDIT_LOG') &&
        (auth.isCouncilAuthority ||
          (auth.user?.account_type === 'special' && !auth.roles.some((r) => r.role === 'teacher')))
      )
    case 'server-status':
      return auth.isAdmin
    default:
      return (
        ['academic-years', 'academic-year-edit', 'academic-year-new', 'academic-terms'].includes(
          name,
        ) && auth.hasPermission('MANAGE_SETTINGS')
      )
  }
}

// Lock before awaiting confirmation or network I/O. A failed write is retried by user action only.
export function useSchoolAction() {
  const busy = ref(false)
  const error = ref('')
  async function run(action: () => Promise<void>) {
    if (busy.value) return
    busy.value = true
    error.value = ''
    try {
      await action()
    } catch (e) {
      error.value = message(e)
    } finally {
      busy.value = false
    }
  }
  return { busy, error, run }
}
