<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import {
  applyUpdate,
  dismissInstall,
  dismissIosHint,
  promptInstall,
  showInstallBanner,
  showIosHint,
  showUpdateBanner,
} from '@/pwa'
import { isFixtureMode } from '@/v2/fixtures/referenceAdapter'
import { usePvToast } from '@/v2/composables/usePvToast'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'

const route = useRoute()
const { showToast } = usePvToast()
const isWorking = ref(false)

const canShow = computed(() => {
  if (isFixtureMode) return false
  if (route.meta.navHidden === true || route.meta.fullscreen === true) return false
  return true
})

async function onInstall() {
  if (isWorking.value) return
  isWorking.value = true
  try {
    const outcome = await promptInstall()
    if (outcome === 'accepted') {
      showToast('ติดตั้ง PIRIvoice เรียบร้อยแล้ว')
    }
  } finally {
    isWorking.value = false
  }
}
</script>

<template>
  <div v-if="canShow && showUpdateBanner" class="pv-pwa-anchor" role="status">
    <div class="paper pv-pwa-card">
      <PvIcon name="logo" icon-class="pv-pwa-logo" />
      <div class="grow">
        <b>มีเวอร์ชันใหม่ของ PIRIvoice</b>
        <small class="muted">อัปเดตเมื่อพร้อม — ระบบจะโหลดหน้าใหม่ให้</small>
      </div>
      <PvButton variant="primary" @click="applyUpdate">อัปเดต</PvButton>
    </div>
  </div>

  <div
    v-else-if="canShow && showInstallBanner && !showUpdateBanner"
    class="pv-pwa-anchor"
    role="region"
    aria-label="ติดตั้งแอป"
  >
    <div class="paper pv-pwa-card">
      <PvIcon name="logo" icon-class="pv-pwa-logo" />
      <div class="grow">
        <b>ติดตั้ง PIRIvoice</b>
        <small class="muted">เพิ่มลงหน้าจอ เปิดได้เร็วเหมือนแอพ</small>
      </div>
      <PvButton variant="primary" :disabled="isWorking" @click="onInstall">
        {{ isWorking ? 'กำลังเปิด...' : 'ติดตั้ง' }}
      </PvButton>
      <PvButton variant="ic" icon="x" aria-label="ปิด" @click="dismissInstall" />
    </div>
  </div>

  <div
    v-else-if="canShow && showIosHint && !showUpdateBanner"
    class="pv-pwa-anchor"
    role="region"
    aria-label="วิธีติดตั้งแอปบน iOS"
  >
    <div class="paper pv-pwa-card">
      <PvIcon name="logo" icon-class="pv-pwa-logo" />
      <div class="grow">
        <b>ติดตั้ง PIRIvoice</b>
        <small class="muted">แตะปุ่มแชร์ที่แถบล่างจอ แล้วเลือก “เพิ่มไปที่หน้าจอ”</small>
      </div>
      <PvButton variant="ic" icon="x" aria-label="ปิด" @click="dismissIosHint" />
    </div>
  </div>
</template>

<style scoped>
.pv-pwa-anchor {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 74px);
  z-index: 40;
  pointer-events: none;
  display: flex;
  justify-content: center;
}
.pv-pwa-card {
  pointer-events: auto;
  width: 100%;
  max-width: 440px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  box-shadow: 0 10px 26px rgba(29, 33, 48, 0.12);
}
.pv-pwa-card .grow {
  min-width: 0;
}
.pv-pwa-card :deep(.pv-pwa-logo) {
  width: 28px;
  height: 28px;
  flex: none;
}
.pv-pwa-card button {
  flex: none;
}
.pv-pwa-card b,
.pv-pwa-card small {
  display: block;
}
@media (min-width: 761px) {
  .pv-pwa-anchor {
    bottom: 20px;
  }
}
</style>
