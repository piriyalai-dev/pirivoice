<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  cancelMyRegistration,
  getMyRegistration,
  getPublicEvent,
  registerForEvent,
} from '@/services/event'
import { fmtTime } from '@/datetime'
import {
  CATEGORY_LABELS,
  checkInCardState,
  closingLabel,
  eventShareUrl,
  seatsLabel,
  seatsWarning,
  type MyRegistration,
  type PublicEvent,
} from '@/types/event'
import { absoluteMediaUrl } from '@/utils/media'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { getFixtureEventDetail } from '@/v2/fixtures/eventReference'
import PvQrTicket from './PvQrTicket.vue'
import { extractEventError, formatEventDateTime } from './eventPresentation'

const route = useRoute()
const router = useRouter()
const { showToast } = usePvToast()
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const event = ref<PublicEvent | null>(null)
const mine = ref<MyRegistration | null>(null)
const status = ref<'loading' | 'error' | 'ready'>('loading')
const errorMsg = ref('')
const actionError = ref('')
const submitting = ref(false)
const confirmCancel = ref(false)
const zoomSrc = ref<string | null>(null)
let requestSeq = 0

const eventId = computed(() => Number(route.params.id))

const coverSrc = computed(() => {
  const ev = event.value
  if (!ev) return null
  const raw = ev.cover_image?.url ?? ev.cover_image?.thumb_url ?? ev.cover_image_url
  return raw ? absoluteMediaUrl(raw) : null
})

const qrState = computed(() => checkInCardState(mine.value, event.value))

const canRegister = computed(() => {
  const ev = event.value
  if (!ev || ev.status === 'cancelled' || !ev.is_registration_open) return false
  return !mine.value?.registered
})

const canCancel = computed(() => {
  const ev = event.value
  if (!ev || ev.status === 'cancelled') return false
  if (!mine.value?.registered) return false
  return mine.value.status !== 'checked_in'
})

async function load() {
  if (!Number.isInteger(eventId.value) || eventId.value <= 0) {
    status.value = 'error'
    errorMsg.value = 'ไม่พบรหัสกิจกรรมที่ต้องการ'
    return
  }

  if (isFixture) {
    const entry = getFixtureEventDetail(eventId.value)
    if (!entry) {
      status.value = 'error'
      errorMsg.value = 'ไม่พบกิจกรรมนี้'
      return
    }
    event.value = { ...entry.publicEvent }
    mine.value = { ...entry.myRegistration }
    status.value = 'ready'
    errorMsg.value = ''
    return
  }

  const seq = ++requestSeq
  status.value = 'loading'
  errorMsg.value = ''
  actionError.value = ''
  try {
    const [ev, reg] = await Promise.all([
      getPublicEvent(eventId.value),
      getMyRegistration(eventId.value),
    ])
    if (seq !== requestSeq) return
    event.value = ev
    mine.value = reg
    status.value = 'ready'
  } catch (err) {
    if (seq !== requestSeq) return
    errorMsg.value = extractEventError(err, 'โหลดรายละเอียดกิจกรรมไม่สำเร็จ')
    status.value = 'error'
  }
}

watch(eventId, () => void load(), { immediate: true })

function goBack() {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push({ name: 'events' })
  }
}

async function onRegister() {
  if (submitting.value || !event.value) return
  if (isFixture) {
    mine.value = {
      registered: true,
      registration_id: 999,
      status: event.value.seats_remaining === 0 ? 'waitlisted' : 'registered',
      queue_position: event.value.seats_remaining === 0 ? 1 : null,
      check_in_token:
        event.value.seats_remaining === 0 ? null : `PIRI-EVT1:${event.value.id}:999:FIXTURE`,
      checked_in_at: null,
    }
    showToast('สมัครเข้าร่วมแล้ว')
    return
  }

  submitting.value = true
  actionError.value = ''
  try {
    const res = await registerForEvent(event.value.id)
    mine.value = res
    showToast(
      res.status === 'waitlisted'
        ? `เข้าคิวสำรองลำดับที่ ${res.queue_position ?? '-'}`
        : 'สมัครเข้าร่วมกิจกรรมแล้ว',
    )
    const [freshEv, freshReg] = await Promise.all([
      getPublicEvent(event.value.id),
      getMyRegistration(event.value.id),
    ])
    event.value = freshEv
    mine.value = freshReg
  } catch (err) {
    actionError.value = extractEventError(err, 'ลงทะเบียนไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    submitting.value = false
  }
}

async function onConfirmCancel() {
  if (submitting.value || !event.value) return
  if (isFixture) {
    mine.value = {
      registered: false,
      registration_id: null,
      status: null,
      queue_position: null,
      check_in_token: null,
      checked_in_at: null,
    }
    confirmCancel.value = false
    showToast('ยกเลิกการสมัครแล้ว')
    return
  }

  submitting.value = true
  actionError.value = ''
  try {
    const res = await cancelMyRegistration(event.value.id)
    mine.value = res
    confirmCancel.value = false
    showToast('ยกเลิกการสมัครแล้ว')
    const [freshEv, freshReg] = await Promise.all([
      getPublicEvent(event.value.id),
      getMyRegistration(event.value.id),
    ])
    event.value = freshEv
    mine.value = freshReg
  } catch (err) {
    actionError.value = extractEventError(err, 'ยกเลิกการสมัครไม่สำเร็จ')
  } finally {
    submitting.value = false
  }
}

async function shareEvent() {
  if (!event.value) return
  const url = eventShareUrl(event.value.id, window.location.origin)
  try {
    if (navigator.share) {
      await navigator.share({ title: event.value.title, url })
      return
    }
  } catch {
    /* fallback to clipboard */
  }
  try {
    await navigator.clipboard?.writeText(url)
    showToast('คัดลอกลิงก์กิจกรรมแล้ว')
  } catch {
    showToast('คัดลอกลิงก์ไม่สำเร็จ')
  }
}
</script>

<template>
  <PvSheet
    :model-value="true"
    :title="event ? event.title : 'รายละเอียดกิจกรรม'"
    data-testid="event-detail-sheet"
    @update:model-value="(open) => { if (!open) goBack() }"
  >
    <div v-if="status === 'loading'" role="status">
      <p class="muted">กำลังโหลดรายละเอียดกิจกรรม…</p>
    </div>

    <div v-else-if="status === 'error'" role="alert">
      <PvNote variant="private">{{ errorMsg }}</PvNote>
      <div class="foot">
        <button type="button" class="light" @click="load">ลองใหม่</button>
        <button type="button" class="primary" @click="goBack">ปิด</button>
      </div>
    </div>

    <template v-else-if="event">
      <PvNote>
        {{ formatEventDateTime(event.event_date) }}
        <br />
        <PvIcon name="pin" /> {{ event.location || 'ไม่ระบุสถานที่' }} ·
        {{ CATEGORY_LABELS[event.category as keyof typeof CATEGORY_LABELS] ?? event.category }}
      </PvNote>

      <div v-if="coverSrc" class="pv-detail-cover">
        <button type="button" class="pv-cover-btn" @click="zoomSrc = coverSrc">
          <img :src="coverSrc" :alt="event.title" />
        </button>
      </div>

      <p v-if="event.description">{{ event.description }}</p>

      <hr />

      <div v-if="event.status === 'cancelled'" class="pv-status-line" role="status">
        <b class="red">กิจกรรมนี้ถูกยกเลิกแล้ว</b>
      </div>
      <template v-else>
        <div class="row sp">
          <div>
            <b v-if="mine?.status === 'checked_in'" class="good">
              เช็คอินแล้ว {{ fmtTime(mine.checked_in_at) }}
            </b>
            <b v-else-if="mine?.status === 'registered'" class="good">
              สมัครแล้ว · อยู่ในนัดของฉัน
            </b>
            <b v-else-if="mine?.status === 'waitlisted'">
              อยู่ในคิวสำรอง · ลำดับที่ {{ mine.queue_position ?? '-' }}
            </b>
            <span v-else>{{ seatsLabel(event.seats_remaining) ?? 'ไม่จำกัดจำนวน' }}</span>
            <small v-if="!isFixture && event.is_registration_open">
              {{ closingLabel(event.closes_at) }}
              <template v-if="seatsWarning(event.seats_remaining)">
                · {{ seatsWarning(event.seats_remaining) }}
              </template>
            </small>
          </div>
          <button
            v-if="!isFixture"
            type="button"
            class="light"
            aria-label="แชร์กิจกรรม"
            @click="shareEvent"
          >
            <PvIcon name="out" />แชร์
          </button>
        </div>

        <div v-if="!isFixture && qrState === 'qr' && mine?.check_in_token" class="pv-ticket-box">
          <PvQrTicket :value="mine.check_in_token" />
          <small class="pv-token-text" data-testid="check-in-token">
            รหัสบัตร: <code>{{ mine.check_in_token }}</code>
          </small>
        </div>
        <PvNote v-else-if="!isFixture && qrState === 'checked_in'">
          เช็กอินเข้างานเรียบร้อยแล้วเมื่อ {{ fmtTime(mine?.checked_in_at) }}
        </PvNote>
      </template>

      <PvNote v-if="actionError" variant="private">{{ actionError }}</PvNote>

      <div v-if="confirmCancel" class="pv-confirm-box" role="alert">
        <p>ยืนยันยกเลิกการสมัครกิจกรรมนี้?</p>
        <div class="row sp">
          <button type="button" class="light" :disabled="submitting" @click="confirmCancel = false">
            ไม่ยกเลิก
          </button>
          <button
            type="button"
            class="primary"
            :disabled="submitting"
            data-testid="confirm-cancel-reg"
            @click="onConfirmCancel"
          >
            {{ submitting ? 'กำลังยกเลิก…' : 'ยืนยันยกเลิก' }}
          </button>
        </div>
      </div>

      <div v-else-if="canRegister || canCancel" class="foot">
        <button
          v-if="canCancel"
          type="button"
          class="primary"
          :disabled="submitting"
          data-testid="cancel-reg-btn"
          @click="isFixture ? onConfirmCancel() : (confirmCancel = true)"
        >
          ยกเลิกการสมัคร
        </button>
        <button
          v-else-if="canRegister"
          type="button"
          class="primary"
          :disabled="submitting"
          data-testid="register-btn"
          @click="onRegister"
        >
          {{
            submitting
              ? 'กำลังสมัคร…'
              : event.seats_remaining === 0
                ? 'เข้าคิวสำรอง'
                : 'ยืนยันสมัคร'
          }}
        </button>
      </div>
    </template>

    <PvLightbox :src="zoomSrc" @close="zoomSrc = null" />
  </PvSheet>
</template>

<style scoped>
.pv-detail-cover {
  margin: 12px 0;
}

.pv-cover-btn {
  display: block;
  width: 100%;
  padding: 0;
  border-radius: 12px;
  overflow: hidden;
}

.pv-cover-btn img {
  width: 100%;
  max-height: 260px;
  object-fit: cover;
}

.pv-ticket-box {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid var(--pv-line);
  border-radius: 12px;
  text-align: center;
}

.pv-token-text {
  display: block;
  word-break: break-all;
}

.pv-confirm-box {
  margin-top: 14px;
  padding: 12px;
  border: 1px solid var(--pv-line);
  border-radius: 12px;
  background: var(--pv-bg);
}

.pv-status-line {
  padding: 8px 0;
}
</style>
