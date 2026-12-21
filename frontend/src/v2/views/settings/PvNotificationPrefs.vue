<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  describePushError,
  disablePush,
  enablePush,
  pushAvailable,
  pushBusy,
  pushDeviceCount,
  pushEnabled,
  pushPermission,
  pushSubscriptionStale,
  refreshPushStatus,
  repairPush,
} from '@/push'
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '@/services/notification'
import { getQuietHours } from '@/services/settings'
import { useAuthStore } from '@/stores/auth'
import {
  GROUP_DESCRIPTIONS,
  PREFERENCE_GROUPS,
  type NotificationGroup,
  type NotificationPreference,
} from '@/types/notification'
import type { QuietHours } from '@/types/quietHours'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import {
  FIXTURE_PREFERENCES,
  FIXTURE_QUIET_HOURS,
} from '@/v2/fixtures/notificationsReference'

const auth = useAuthStore()
const { showToast } = usePvToast()
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const prefs = ref<Record<string, boolean>>({})
const quietHours = ref<QuietHours | null>(null)
const fixturePush = ref(false)
const loading = ref(!isFixture)
const loadError = ref('')
const savingGroup = ref<NotificationGroup | null>(null)
const pushError = ref('')

const visibleGroups = computed(() =>
  PREFERENCE_GROUPS.filter((g) => {
    if (g.value === 'issue_received') {
      return isFixture ? false : auth.hasPermission('RECEIVE_ISSUES') || auth.isCouncilAuthority
    }
    if (g.value === 'report') {
      return isFixture ? false : auth.isCouncilAuthority
    }
    return true
  }),
)

const pushSubtitle = computed(() => {
  if (isFixture) return 'ไม่ขอสิทธิ์จากเบราว์เซอร์จริง'
  if (!pushAvailable.value) return 'เบราว์เซอร์หรือสภาพแวดล้อมนี้ไม่รองรับ Web Push'
  if (pushPermission.value === 'denied') {
    return 'เบราว์เซอร์บล็อกการแจ้งเตือนไว้ — กรุณาเปิดสิทธิ์ในการตั้งค่าเบราว์เซอร์'
  }
  if (pushSubscriptionStale.value) {
    return 'การเชื่อมต่อ Push หมดอายุ — กดเปิดใหม่เพื่อซ่อมแซม'
  }
  if (pushEnabled.value) {
    return `เปิดใช้งานอยู่ (${pushDeviceCount.value} อุปกรณ์)`
  }
  return 'รับการแจ้งเตือนบนอุปกรณ์นี้เมื่อไม่ได้เปิดหน้าเว็บ'
})

const quietHoursText = computed(() => {
  const q = quietHours.value
  if (!q) return 'ช่วงเงียบของโรงเรียน · กำลังโหลด…'
  if (!q.enabled) return 'ช่วงเงียบของโรงเรียน · ไม่ได้เปิดใช้'
  return `ช่วงเงียบของโรงเรียน · ${q.start} – ${q.end}`
})

async function loadAll() {
  if (isFixture) {
    const map: Record<string, boolean> = {}
    for (const p of FIXTURE_PREFERENCES) map[p.group_type] = p.enabled
    prefs.value = map
    quietHours.value = { ...FIXTURE_QUIET_HOURS }
    loading.value = false
    return
  }

  loading.value = true
  loadError.value = ''
  try {
    const [prefRes, qhRes] = await Promise.all([
      getNotificationPreferences(),
      getQuietHours().catch(() => null),
      refreshPushStatus().catch(() => undefined),
    ])
    const map: Record<string, boolean> = {}
    for (const p of prefRes.preferences) {
      map[p.group_type] = p.enabled
    }
    prefs.value = map
    quietHours.value = qhRes
  } catch {
    loadError.value = 'โหลดการตั้งค่าการแจ้งเตือนไม่สำเร็จ'
  } finally {
    loading.value = false
  }
}

onMounted(() => void loadAll())

async function togglePush(next: boolean) {
  if (isFixture) {
    fixturePush.value = next
    return
  }
  pushError.value = ''
  try {
    if (next) {
      const res = pushSubscriptionStale.value ? await repairPush() : await enablePush()
      if (res === 'enabled') {
        showToast('เปิดรับแจ้งเตือนบนอุปกรณ์นี้แล้ว')
      } else if (res === 'denied') {
        pushError.value = 'ไม่ได้รับอนุญาตให้ส่งการแจ้งเตือนจากเบราว์เซอร์'
      }
    } else {
      await disablePush()
      showToast('ปิดรับแจ้งเตือนบนอุปกรณ์นี้แล้ว')
    }
  } catch (err) {
    pushError.value = describePushError(err)
  }
}

async function toggleGroup(group: NotificationGroup, enabled: boolean) {
  // ป้องกันการส่ง announcement ใน PUT (backend ตอบ 422)
  if (group === 'announcement') return
  if (isFixture) {
    prefs.value = { ...prefs.value, [group]: enabled }
    return
  }
  if (savingGroup.value) return

  const prev = prefs.value[group] ?? true
  prefs.value = { ...prefs.value, [group]: enabled }
  savingGroup.value = group
  try {
    const payload: NotificationPreference[] = [{ group_type: group, enabled }]
    const res = await updateNotificationPreferences(payload)
    const map: Record<string, boolean> = { ...prefs.value }
    for (const p of res.preferences) map[p.group_type] = p.enabled
    prefs.value = map
    showToast('บันทึกการตั้งค่าแล้ว')
  } catch {
    prefs.value = { ...prefs.value, [group]: prev }
    showToast('บันทึกไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    savingGroup.value = null
  }
}
</script>

<template>
  <div>
    <PvNote v-if="isFixture">
      จำลองการตั้งค่า Push เท่านั้น รายการในกระดิ่งยังเปิดดูได้
    </PvNote>

    <div v-if="loading" role="status">
      <p class="muted">กำลังโหลดการตั้งค่า…</p>
    </div>

    <div v-else-if="loadError" role="alert">
      <PvNote variant="private">{{ loadError }}</PvNote>
      <button type="button" class="light space" @click="loadAll">ลองใหม่</button>
    </div>

    <template v-else>
      <PvSwitchLine
        id="pref-push"
        :model-value="isFixture ? fixturePush : pushEnabled"
        title="Push บนอุปกรณ์นี้"
        :subtitle="pushSubtitle"
        :disabled="!isFixture && (!pushAvailable || pushBusy)"
        data-testid="push-toggle"
        @update:model-value="togglePush"
      />
      <PvNote v-if="pushError" variant="private">{{ pushError }}</PvNote>

      <PvSwitchLine
        v-for="g in visibleGroups"
        :key="g.value"
        :id="`pref-${g.value}`"
        :model-value="prefs[g.value] ?? true"
        :title="g.label"
        :subtitle="isFixture ? '' : GROUP_DESCRIPTIONS[g.value]"
        :disabled="savingGroup === g.value"
        :data-testid="`pref-toggle-${g.value}`"
        @update:model-value="(val) => toggleGroup(g.value, val)"
      />

      <PvSwitchLine
        id="pref-announcement-locked"
        :model-value="true"
        title="ประกาศฉุกเฉิน"
        subtitle="ปิดไม่ได้"
        disabled
        data-testid="pref-toggle-announcement-locked"
      />

      <PvNote>{{ quietHoursText }}</PvNote>
    </template>
  </div>
</template>
