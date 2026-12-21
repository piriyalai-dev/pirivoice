import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './v2/styles/tokens.css'
import './v2/styles/base.css'

import App from './App.vue'
import router from './router'
import { registerPwa } from './pwa'
import { useAuthStore } from './stores/auth'

if (typeof document !== 'undefined') {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  document.documentElement.dataset.ui = path === '/' ? 'landing' : 'v2'
}

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)

// เฉพาะโหมดทดสอบเทียบภาพ (VITE_UI_FIXTURE=1) เท่านั้น — ห้ามทำงานใน production เด็ดขาด
if (import.meta.env.VITE_UI_FIXTURE === '1') {
  const authStore = useAuthStore(pinia)
  authStore.setToken('fixture-visual-test-token')
  authStore.setUser({
    id: 1,
    username: 'fixture_student',
    full_name: 'ต้นกล้า',
    first_name: 'ต้นกล้า',
    is_admin: ['/app/students', '/app/users', '/app/admin/special-accounts','/app/settings/years','/app/students/reconciliation','/app/audit-logs'].includes(location.pathname),
    permissions: [
      'VIEW_DASHBOARD',
      'MANAGE_EVENTS',
      'MANAGE_ANNOUNCEMENTS',
      'MANAGE_SETTINGS',
    ],
    must_change_password: false,
    account_type: 'student',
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
  })
}

app.use(router)

app.mount('#app')

// 📱 PWA (A1) — ลงทะเบียน service worker + ดัก beforeinstallprompt
// ⚠️ เรียก **หลัง** mount เพื่อไม่ให้การลงทะเบียน SW แย่ง main thread กับการวาดหน้าจอแรก
//    (ในไฟล์นี้ลงทะเบียนเฉพาะ production — ดูเหตุผลใน src/pwa.ts)
registerPwa()
