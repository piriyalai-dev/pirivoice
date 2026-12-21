<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { REDIRECT_QUERY, safeRedirect } from '@/router/redirect'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'

const authStore = useAuthStore()
const router = useRouter()
const route = useRoute()

const isStaging = import.meta.env.VITE_APP_ENV === 'staging'
const username = ref('')
const password = ref('')
const showPassword = ref(false)
const isLoading = ref(false)
const errorMessage = ref('')

async function handleLogin() {
  errorMessage.value = ''
  if (!username.value.trim() || !password.value) {
    errorMessage.value = 'กรุณากรอกรหัสนักเรียน/บุคลากร และรหัสผ่าน'
    return
  }

  isLoading.value = true
  try {
    await authStore.login(username.value.trim(), password.value)

    // คำนวณ target ก่อนแยกเส้นทาง mustChangePassword เพื่อไม่ให้ deep link หาย
    const target = safeRedirect(route.query[REDIRECT_QUERY])

    if (authStore.mustChangePassword) {
      await router.push({
        name: 'profile-password',
        query: target ? { [REDIRECT_QUERY]: target } : {},
      })
      return
    }

    await router.replace(target ?? { name: 'home' })
  } catch (e: unknown) {
    errorMessage.value =
      typeof e === 'string'
        ? e
        : e instanceof Error
          ? e.message
          : 'รหัสนักเรียนหรือรหัสผ่านไม่ถูกต้อง'
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="pv-auth-page">
    <div v-if="isStaging" class="pv-staging-bar" role="status">
      สภาพแวดล้อมทดสอบ (Staging) — ข้อมูลในระบบนี้ใช้สำหรับการทดสอบเท่านั้น
    </div>

    <header class="topbar">
      <div class="frame topin">
        <RouterLink to="/" class="brandmark">
          <PvIcon name="logo" />
          <span>PIRIvoice</span>
        </RouterLink>
        <span class="grow" />
        <RouterLink to="/" class="textbtn">หน้าหลัก</RouterLink>
      </div>
    </header>

    <main class="pv-auth-main">
      <PvPaper class="pv-auth-card">
        <div class="pv-auth-logos">
          <img src="/logos/school-logo.png" alt="ตราโรงเรียนพิริยาลัยจังหวัดแพร่" />
          <span class="pv-logo-sep" aria-hidden="true" />
          <img src="/logos/council-logo.png" alt="ตราสภานักเรียน" />
        </div>

        <div class="pv-auth-head">
          <small>Student Council · PIRIvoice</small>
          <h1>เข้าสู่ระบบ</h1>
          <p class="muted">ลงชื่อเข้าใช้ด้วยรหัสนักเรียน หรือรหัสบุคลากร</p>
        </div>

        <PvNote
          v-if="errorMessage"
          role="alert"
          class="pv-auth-error"
        >
          {{ errorMessage }}
        </PvNote>

        <form class="pv-auth-form" @submit.prevent="handleLogin">
          <PvField
            id="login-username"
            v-model="username"
            label="รหัสนักเรียน / ชื่อผู้ใช้"
            placeholder="เช่น 41001"
            :disabled="isLoading"
          />

          <div class="pv-pass-wrap">
            <label class="label" for="login-password">รหัสผ่าน</label>
            <div class="pv-pass-row">
              <input
                id="login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="••••••••"
                :disabled="isLoading"
              />
              <button
                type="button"
                class="pv-pass-toggle"
                data-testid="toggle-password-visibility"
                :aria-label="showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'"
                :aria-pressed="showPassword"
                :disabled="isLoading"
                @click="showPassword = !showPassword"
              >
                <PvIcon :name="showPassword ? 'eyeOff' : 'eye'" />
              </button>
            </div>
          </div>

          <PvButton
            type="submit"
            variant="primary"
            icon="right"
            wide
            :disabled="isLoading"
          >
            {{ isLoading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ' }}
          </PvButton>
        </form>

        <PvNote class="pv-auth-hint">
          รหัสผ่านเริ่มต้นสำหรับนักเรียนและบุคลากร คือ รหัสนักเรียน/บุคลากรของท่าน
        </PvNote>
      </PvPaper>

      <PvFooterNote />
    </main>
  </div>
</template>

<style scoped>
.brandmark {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 800;
  font-size: 18px;
  color: var(--pv-ink);
  text-decoration: none;
}
.brandmark :deep(svg) {
  width: 28px;
  height: 28px;
  flex: none;
}
.pv-auth-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.pv-staging-bar {
  background: var(--pv-red);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  padding: 8px 16px;
  text-align: center;
}
.pv-auth-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 14px 36px;
  gap: 18px;
}
.pv-auth-card {
  width: 100%;
  max-width: 420px;
}
.pv-auth-logos {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-bottom: 14px;
}
.pv-auth-logos img {
  height: 40px;
  width: auto;
  object-fit: contain;
}
.pv-logo-sep {
  width: 1px;
  height: 24px;
  background: var(--pv-line);
}
.pv-auth-head {
  text-align: center;
  margin-bottom: 16px;
}
.pv-auth-head small {
  color: var(--pv-red);
  font-weight: 700;
  font-size: 12px;
}
.pv-auth-head h1 {
  margin: 4px 0;
  font-size: 24px;
}
.pv-auth-head p {
  margin: 0;
}
.pv-auth-error {
  margin-bottom: 12px;
  border-color: var(--pv-red);
  color: var(--pv-red);
}
.pv-auth-form {
  display: grid;
  gap: 12px;
}
.pv-pass-row {
  position: relative;
  display: flex;
  align-items: center;
}
.pv-pass-row input {
  width: 100%;
  min-width: 0;
  padding-right: 48px;
}
.pv-pass-toggle {
  position: absolute;
  right: 4px;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--pv-dim);
}
.pv-pass-toggle:hover:not(:disabled) {
  background: var(--pv-light-bg);
  color: var(--pv-ink);
}
.pv-auth-hint {
  margin-top: 14px;
}
</style>
