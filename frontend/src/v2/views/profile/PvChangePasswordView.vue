<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { changePassword } from '@/services/profile'
import { useAuthStore } from '@/stores/auth'
import { REDIRECT_QUERY, safeRedirect } from '@/router/redirect'
import { usePvToast } from '@/v2/composables/usePvToast'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvNote from '@/v2/primitives/PvNote.vue'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const { showToast } = usePvToast()

const oldPass = ref('')
const newPass = ref('')
const confirmPass = ref('')
const isSaving = ref(false)
const errorMessage = ref('')

const isForced = computed(() => authStore.mustChangePassword)

async function submit() {
  errorMessage.value = ''
  if (!oldPass.value || !newPass.value || !confirmPass.value) {
    errorMessage.value = 'กรุณากรอกรหัสผ่านเดิม รหัสผ่านใหม่ และยืนยันรหัสผ่านให้ครบ'
    return
  }
  if (newPass.value.length < 4) {
    errorMessage.value = 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร'
    return
  }
  if (newPass.value !== confirmPass.value) {
    errorMessage.value = 'รหัสผ่านใหม่และการยืนยันไม่ตรงกัน'
    return
  }

  isSaving.value = true
  try {
    await changePassword(oldPass.value, newPass.value)
    oldPass.value = ''
    newPass.value = ''
    confirmPass.value = ''
    authStore.markPasswordChanged()
    try {
      await authStore.loadMe()
    } catch {
      /* ignore */
    }
    showToast('เปลี่ยนรหัสผ่านสำเร็จ')
    const target = safeRedirect(route.query[REDIRECT_QUERY])
    if (target) {
      await router.replace(target)
    } else {
      await router.replace({ name: 'home' })
    }
  } catch (e: unknown) {
    errorMessage.value = e instanceof Error ? e.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้'
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <section class="pv-password-view">
    <PvTitleBar title="เปลี่ยนรหัสผ่าน">
      <PvButton
        v-if="!isForced"
        variant="light"
        icon="back"
        @click="router.push({ name: 'settings' })"
      >
        ตั้งค่า
      </PvButton>
    </PvTitleBar>

    <PvNote v-if="isForced" class="pv-forced-note">
      กรุณาตั้งรหัสผ่านส่วนตัวใหม่ก่อนเข้าใช้งานระบบ เพื่อความปลอดภัยของบัญชี
    </PvNote>

    <PvNote v-if="errorMessage" role="alert" class="pv-error-note">
      {{ errorMessage }}
    </PvNote>

    <PvPaper>
      <form class="pv-password-form" @submit.prevent="submit">
        <PvField
          id="old-password"
          v-model="oldPass"
          kind="password"
          label="รหัสผ่านเดิม"
          placeholder="••••••"
          :disabled="isSaving"
        />
        <PvField
          id="new-password"
          v-model="newPass"
          kind="password"
          label="รหัสผ่านใหม่"
          placeholder="อย่างน้อย 4 ตัวอักษร"
          :disabled="isSaving"
        />
        <PvField
          id="confirm-password"
          v-model="confirmPass"
          kind="password"
          label="ยืนยันรหัสผ่านใหม่"
          placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
          :disabled="isSaving"
        />
        <PvButton
          type="submit"
          variant="primary"
          icon="lock"
          wide
          :disabled="isSaving"
        >
          {{ isSaving ? 'กำลังบันทึก...' : 'เปลี่ยนรหัสผ่าน' }}
        </PvButton>
      </form>
    </PvPaper>
  </section>
</template>

<style scoped>
.pv-password-view {
  display: grid;
  gap: 12px;
}
.pv-forced-note,
.pv-error-note {
  border-color: var(--pv-red);
  color: var(--pv-red);
}
.pv-password-form {
  display: grid;
  gap: 12px;
}
</style>
