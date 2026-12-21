<script setup lang="ts">
import { onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'

const authStore = useAuthStore()

onMounted(() => {
  authStore.logout()
  window.location.replace('/login')
})
</script>

<template>
  <div class="pv-sso-logout">
    <PvPaper class="pv-sso-logout-card">
      <PvIcon name="out" />
      <h1>กำลังออกจากระบบ…</h1>
      <p class="muted">กำลังล้างเซสชันและกลับไปหน้าเข้าสู่ระบบ</p>
    </PvPaper>
  </div>
</template>

<style scoped>
.pv-sso-logout {
  min-height: 60vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 14px;
}
.pv-sso-logout-card {
  width: 100%;
  max-width: 380px;
  text-align: center;
  display: grid;
  gap: 8px;
  justify-items: center;
}
.pv-sso-logout-card h1 {
  margin: 4px 0 0;
  font-size: 18px;
}
.pv-sso-logout-card p {
  margin: 0;
}
</style>
