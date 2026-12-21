<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { deepLinkTarget } from '@/router/deepLink'
import { listNotifications, markRead } from '@/services/notification'
import { useNotificationsStore } from '@/stores/notifications'
import {
  GROUP_TABS,
  type NotificationGroup,
  type NotificationItem,
} from '@/types/notification'
import type { PvStrokeIconName } from '@/v2/icons/PvIcon.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvChip from '@/v2/primitives/PvChip.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { FIXTURE_NOTIFICATIONS } from '@/v2/fixtures/notificationsReference'

const PAGE_SIZE = 50

const router = useRouter()
const notificationsStore = useNotificationsStore()
const { showToast } = usePvToast()
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const items = ref<NotificationItem[]>([])
const total = ref(0)
const offset = ref(0)
const tabIndex = ref(0) // 0: ทั้งหมด, 1: ยังไม่อ่าน, 2: โรงเรียน
const selectedGroup = ref<'' | NotificationGroup>('')
const status = ref<'loading' | 'error' | 'ready'>('loading')
const errorMsg = ref('')
const markingAll = ref(false)
let requestSeq = 0

const TAB_LABELS = ['ทั้งหมด', 'ยังไม่อ่าน', 'โรงเรียน'] as const

const GROUP_LABEL_MAP: Readonly<Record<string, string>> = Object.fromEntries(
  GROUP_TABS.filter((g) => g.value !== '').map((g) => [g.value, g.label]),
)

function iconForGroup(group: NotificationGroup): PvStrokeIconName {
  if (group === 'issue_mine') return 'lock'
  if (group === 'issue_received') return 'job'
  if (group === 'event') return 'cal'
  if (group === 'board') return 'vote'
  if (group === 'report') return 'flag'
  return 'meg'
}

const effectiveGroup = computed<NotificationGroup | undefined>(() => {
  if (tabIndex.value === 2) return 'announcement'
  return selectedGroup.value || undefined
})

const unreadOnly = computed(() => tabIndex.value === 1)

async function load() {
  if (isFixture) {
    items.value = FIXTURE_NOTIFICATIONS.filter((n) => {
      if (tabIndex.value === 1 && n.read_at !== null) return false
      if (tabIndex.value === 2 && n.group_type !== 'announcement') return false
      return true
    })
    total.value = items.value.length
    status.value = 'ready'
    errorMsg.value = ''
    return
  }

  const seq = ++requestSeq
  status.value = 'loading'
  errorMsg.value = ''
  try {
    const res = await listNotifications({
      group_type: effectiveGroup.value,
      unread_only: unreadOnly.value,
      limit: PAGE_SIZE,
      offset: offset.value,
    })
    if (seq !== requestSeq) return
    items.value = res.items
    total.value = res.total
    status.value = 'ready'
  } catch (err) {
    if (seq !== requestSeq) return
    errorMsg.value = extractError(err, 'โหลดการแจ้งเตือนไม่สำเร็จ')
    status.value = 'error'
  }
}

watch(
  [tabIndex, selectedGroup],
  () => {
    offset.value = 0
    void load()
  },
  { immediate: true },
)

async function markAllRead() {
  if (markingAll.value) return
  if (isFixture) {
    const nowIso = new Date().toISOString()
    items.value = items.value.map((n) => ({ ...n, read_at: n.read_at ?? nowIso }))
    showToast('อ่านทั้งหมดแล้ว')
    return
  }

  markingAll.value = true
  try {
    await markRead(effectiveGroup.value ? { group_type: effectiveGroup.value } : { read_all: true })
    await notificationsStore.fetchCounts()
    showToast('ทำเครื่องหมายว่าอ่านแล้ว')
    await load()
  } catch (err) {
    showToast(extractError(err, 'ทำเครื่องหมายอ่านไม่สำเร็จ'))
  } finally {
    markingAll.value = false
  }
}

async function openNotification(n: NotificationItem) {
  if (!n.read_at) {
    const nowIso = new Date().toISOString()
    if (isFixture) {
      n.read_at = nowIso
    } else {
      try {
        await markRead({ ids: [n.id] })
        n.read_at = nowIso
        void notificationsStore.fetchCounts()
      } catch {
        /* non-blocking */
      }
    }
  }

  const target = deepLinkTarget(n)
  if (!target) {
    showToast('รายการนี้ไม่สามารถเปิดดูได้แล้ว')
    return
  }
  await router.push(target)
}

function rowSubtitle(n: NotificationItem): string {
  const label = GROUP_LABEL_MAP[n.group_type] ?? n.title
  return n.read_at ? label : `${label} · ยังไม่อ่าน`
}

function goBack() {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push({ name: 'home' })
  }
}

function extractError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const rec = err as { response?: { data?: { detail?: unknown } }; message?: unknown }
    if (typeof rec.response?.data?.detail === 'string' && rec.response.data.detail.trim()) {
      return rec.response.data.detail
    }
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message
  }
  return fallback
}
</script>

<template>
  <PvSheet
    :model-value="true"
    title="การแจ้งเตือน"
    @update:model-value="(open) => { if (!open) goBack() }"
  >
    <div class="row">
      <button
        type="button"
        class="textbtn"
        :disabled="markingAll"
        data-testid="mark-all-read-btn"
        @click="markAllRead"
      >
        อ่านทั้งหมด
      </button>
      <button
        type="button"
        class="light end"
        data-testid="open-notif-settings-btn"
        @click="router.push({ name: 'settings' })"
      >
        <PvIcon name="tune" />ตั้งค่า
      </button>
    </div>

    <PvTabs v-model="tabIndex" :items="TAB_LABELS" />

    <div
      v-if="!isFixture && tabIndex !== 2"
      class="row wrap pv-group-chips"
      role="group"
      aria-label="กรองตามกลุ่ม"
    >
      <PvChip
        v-for="g in GROUP_TABS"
        :key="g.value || 'all'"
        :active="selectedGroup === g.value"
        @click="selectedGroup = g.value"
      >
        {{ g.label }}
      </PvChip>
    </div>

    <div v-if="status === 'loading'" role="status">
      <p class="muted">กำลังโหลดการแจ้งเตือน…</p>
    </div>
    <div v-else-if="status === 'error'" role="alert">
      <PvNote variant="private">{{ errorMsg }}</PvNote>
      <button type="button" class="light space" @click="load">ลองใหม่</button>
    </div>
    <PvEmpty v-else-if="items.length === 0" mode="empty" message="อ่านครบแล้ว" />

    <template v-else>
      <PvLinkRow
        v-for="n in items"
        :key="n.id"
        :icon="iconForGroup(n.group_type)"
        :title="(n.body || n.title).slice(0, 90)"
        :subtitle="rowSubtitle(n)"
        :data-testid="`notif-row-${n.id}`"
        @click="openNotification(n)"
      />

      <div v-if="!isFixture && total > PAGE_SIZE" class="row sp pv-pager">
        <button
          type="button"
          class="light"
          :disabled="offset === 0"
          @click="
            offset = Math.max(0, offset - PAGE_SIZE);
            load()
          "
        >
          ก่อนหน้า
        </button>
        <span class="muted">
          {{ offset + 1 }}–{{ Math.min(offset + items.length, total) }} จาก {{ total }}
        </span>
        <button
          type="button"
          class="light"
          :disabled="offset + PAGE_SIZE >= total"
          @click="
            offset = offset + PAGE_SIZE;
            load()
          "
        >
          ถัดไป
        </button>
      </div>
    </template>
  </PvSheet>
</template>

<style scoped>
.pv-group-chips {
  gap: 6px;
  margin-bottom: 10px;
}

.pv-pager {
  margin-top: 12px;
}
</style>
