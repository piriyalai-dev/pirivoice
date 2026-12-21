<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { checkInRegistration, getEvent, listRegistrations } from '@/services/event'
import { fmtTime } from '@/datetime'
import {
  REGISTRATION_LABELS,
  type Event,
  type EventRegistration,
  type RegistrationStatus,
} from '@/types/event'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { getFixtureEventDetail } from '@/v2/fixtures/eventReference'
import { extractEventError } from './eventPresentation'

const PAGE_SIZE = 50

const route = useRoute()
const router = useRouter()
const { showToast } = usePvToast()
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const event = ref<Event | null>(null)
const items = ref<EventRegistration[]>([])
const total = ref(0)
const offset = ref(0)
const filterStatus = ref<'all' | RegistrationStatus>('all')
const counts = ref<Record<'all' | RegistrationStatus, number>>({
  all: 0,
  registered: 0,
  waitlisted: 0,
  checked_in: 0,
  cancelled: 0,
})
const status = ref<'loading' | 'error' | 'ready'>('loading')
const errorMsg = ref('')
const checkingId = ref<number | null>(null)
const actionError = ref('')
let requestSeq = 0

const eventId = computed(() => Number(route.params.id))

const filterEntries = computed<Array<{ key: 'all' | RegistrationStatus; label: string }>>(() => [
  { key: 'all', label: `ทั้งหมด (${counts.value.all})` },
  { key: 'registered', label: `ลงทะเบียน (${counts.value.registered})` },
  { key: 'waitlisted', label: `คิวสำรอง (${counts.value.waitlisted})` },
  { key: 'checked_in', label: `เช็กอินแล้ว (${counts.value.checked_in})` },
  { key: 'cancelled', label: `ยกเลิก (${counts.value.cancelled})` },
])
const filterLabels = computed(() => filterEntries.value.map((f) => f.label))
const filterTabIndex = computed(() => {
  const idx = filterEntries.value.findIndex((f) => f.key === filterStatus.value)
  return idx >= 0 ? idx : 0
})

async function loadCounts(id: number) {
  const [allRes, regRes, waitRes, checkedRes, cancelRes] = await Promise.all([
    listRegistrations(id, { limit: 1 }, { noCache: true }),
    listRegistrations(id, { status: 'registered', limit: 1 }, { noCache: true }),
    listRegistrations(id, { status: 'waitlisted', limit: 1 }, { noCache: true }),
    listRegistrations(id, { status: 'checked_in', limit: 1 }, { noCache: true }),
    listRegistrations(id, { status: 'cancelled', limit: 1 }, { noCache: true }),
  ])
  counts.value = {
    all: allRes.total,
    registered: regRes.total,
    waitlisted: waitRes.total,
    checked_in: checkedRes.total,
    cancelled: cancelRes.total,
  }
}

async function load() {
  if (!Number.isInteger(eventId.value) || eventId.value <= 0) {
    status.value = 'error'
    errorMsg.value = 'ไม่พบรหัสกิจกรรม'
    return
  }

  if (isFixture) {
    const entry = getFixtureEventDetail(eventId.value)
    if (!entry) {
      status.value = 'error'
      errorMsg.value = 'ไม่พบกิจกรรมนี้'
      return
    }
    event.value = { ...entry.adminEvent }
    items.value = entry.registrations.map((r) => ({ ...r }))
    total.value = items.value.length
    status.value = 'ready'
    return
  }

  const seq = ++requestSeq
  status.value = 'loading'
  errorMsg.value = ''
  try {
    const [ev, listRes] = await Promise.all([
      getEvent(eventId.value),
      listRegistrations(
        eventId.value,
        {
          status: filterStatus.value === 'all' ? undefined : filterStatus.value,
          limit: PAGE_SIZE,
          offset: offset.value,
        },
        { noCache: true },
      ),
    ])
    if (seq !== requestSeq) return
    event.value = ev
    items.value = listRes.items
    total.value = listRes.total
    status.value = 'ready'
    void loadCounts(eventId.value).catch(() => {})
  } catch (err) {
    if (seq !== requestSeq) return
    errorMsg.value = extractEventError(err, 'โหลดรายชื่อผู้สมัครไม่สำเร็จ')
    status.value = 'error'
  }
}

watch(eventId, () => {
  offset.value = 0
  void load()
}, { immediate: true })

function selectFilterByIndex(index: number) {
  filterStatus.value = filterEntries.value[index]?.key ?? 'all'
  offset.value = 0
  void load()
}

function rowSubtitle(reg: EventRegistration): string {
  if (reg.status === 'checked_in') {
    return `เช็กอินแล้ว${reg.checked_in_at ? ` ${fmtTime(reg.checked_in_at)}` : ''}`
  }
  return REGISTRATION_LABELS[reg.status] ?? reg.status
}

async function onToggleCheckIn(reg: EventRegistration, nextChecked: boolean) {
  if (!nextChecked || reg.status === 'checked_in' || reg.status === 'cancelled') return
  if (checkingId.value !== null) return

  if (isFixture) {
    reg.status = 'checked_in'
    reg.checked_in_at = '2026-12-21T09:00:00+07:00'
    showToast('เช็กอินสำเร็จ')
    return
  }

  checkingId.value = reg.id
  actionError.value = ''
  try {
    const res = await checkInRegistration(eventId.value, { registration_id: reg.id })
    showToast(res.already_checked_in ? 'เช็กอินไว้แล้วก่อนหน้า' : 'เช็กอินสำเร็จ')
    await load()
  } catch (err) {
    actionError.value = extractEventError(err, 'เช็กอินไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    checkingId.value = null
  }
}

function goBack() {
  void router.push({ name: 'event-management' })
}
</script>

<template>
  <PvSheet
    :model-value="true"
    title="เช็กอินด้วยรายชื่อ"
    data-testid="event-registrations-sheet"
    @update:model-value="(open) => { if (!open) goBack() }"
  >
    <div v-if="status === 'loading'" role="status">
      <p class="muted">กำลังโหลดรายชื่อผู้สมัคร…</p>
    </div>

    <div v-else-if="status === 'error'" role="alert">
      <PvNote variant="private">{{ errorMsg }}</PvNote>
      <div class="foot">
        <button type="button" class="light" @click="load">ลองใหม่</button>
        <button type="button" class="primary" @click="goBack">ปิด</button>
      </div>
    </div>

    <template v-else-if="event">
      <div class="row sp">
        <div class="grow">
          <h3>{{ event.title }}</h3>
          <small>
            {{
              isFixture
                ? 'รายชื่อจำลองสำหรับทดสอบการเช็กอินด้วยมือ'
                : 'การเช็กอินเป็นการยืนยันทางเดียว เมื่อเช็กอินแล้วไม่สามารถถอนสถานะได้'
            }}
          </small>
        </div>
        <button
          v-if="!isFixture"
          type="button"
          class="primary"
          data-testid="open-qr-scanner-btn"
          @click="router.push({ name: 'event-check-in', params: { id: event.id } })"
        >
          <PvIcon name="search" />สแกน QR
        </button>
      </div>

      <PvTabs
        v-if="!isFixture"
        :items="filterLabels"
        :model-value="filterTabIndex"
        class="pv-reg-tabs"
        @update:model-value="selectFilterByIndex"
      />

      <PvNote v-if="actionError" variant="private">{{ actionError }}</PvNote>

      <PvEmpty v-if="items.length === 0" mode="empty" message="ยังไม่มีผู้สมัครในหมวดนี้" />

      <div v-else class="pv-reg-list">
        <PvSwitchLine
          v-for="reg in items"
          :key="reg.id"
          :model-value="reg.status === 'checked_in'"
          :title="reg.user_name || `#${reg.id}`"
          :subtitle="rowSubtitle(reg)"
          :disabled="
            reg.status === 'checked_in' ||
            reg.status === 'cancelled' ||
            checkingId === reg.id
          "
          :data-testid="`checkin-switch-${reg.id}`"
          @update:model-value="(val) => onToggleCheckIn(reg, val)"
        />
      </div>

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
.pv-reg-tabs {
  margin-top: 12px;
}

.pv-reg-list {
  margin-top: 6px;
}

.pv-pager {
  margin-top: 12px;
}
</style>
