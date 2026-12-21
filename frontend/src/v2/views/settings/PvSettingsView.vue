<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvNotificationPrefs from './PvNotificationPrefs.vue'
import PvQuietHoursPanel from './PvQuietHoursPanel.vue'

const route = useRoute()
const router = useRouter()

const isQuietHoursWork = computed(() => route.hash === '#quiet-hours')

function closeSheet() {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push({ name: 'home' })
  }
}
</script>

<template>
  <section v-if="isQuietHoursWork">
    <PvTitleBar title="ตั้งค่าโรงเรียน" />
    <PvQuietHoursPanel />
  </section>

  <PvSheet
    v-else
    :model-value="true"
    title="ตั้งค่าการแจ้งเตือน"
    @update:model-value="(open) => { if (!open) closeSheet() }"
  >
    <PvNotificationPrefs />
  </PvSheet>
</template>
