<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { createEvent, getEvent, updateEvent } from '@/services/event'
import { deleteMedia, uploadMedia } from '@/services/media'
import { useAuthStore } from '@/stores/auth'
import { CATEGORY_LABELS, EVENT_CATEGORIES, type Event } from '@/types/event'
import type { MediaImage } from '@/types/media'
import { compressImages } from '@/utils/imageCompress'
import { absoluteMediaUrl } from '@/utils/media'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvAttachmentPicker from '@/v2/primitives/PvAttachmentPicker.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import {
  buildEventCreatePayload,
  buildEventUpdatePatch,
  createEmptyEventForm,
  eventDraftStorageKey,
  eventToBaseline,
  eventToFormState,
  extractEventError,
  isEventFormDirty,
  validateEventForm,
  type EventFormBaseline,
  type EventFormState,
} from './eventPresentation'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { showToast } = usePvToast()

const isEdit = computed(() => route.name === 'event-edit')
const eventId = computed(() => (isEdit.value ? Number(route.params.id) : undefined))

const form = ref<EventFormState>(createEmptyEventForm())
const baseline = ref<EventFormBaseline | null>(null)
const loadedEvent = ref<Event | null>(null)
const existingCover = ref<MediaImage | null>(null)
const coverRemoved = ref(false)
const coverFile = ref<File | null>(null)

const loadStatus = ref<'loading' | 'error' | 'ready'>(isEdit.value ? 'loading' : 'ready')
const loadError = ref('')
const fieldErrors = ref<Record<string, string>>({})
const submitError = ref('')
const coverError = ref('')
const submitting = ref(false)
const savedOk = ref(false)
const restoredDraft = ref(false)
const confirmLeaveOpen = ref(false)
let pendingLeaveResolve: ((allow: boolean) => void) | undefined

const isDeleted = computed(() => Boolean(loadedEvent.value?.deleted_at))

const dirty = computed(() => {
  if (savedOk.value || isDeleted.value) return false
  return isEventFormDirty(form.value, baseline.value, Boolean(coverFile.value || coverRemoved.value))
})

const draftKey = computed(() => eventDraftStorageKey(auth.user?.id, eventId.value))

function clearDraft() {
  try {
    sessionStorage.removeItem(draftKey.value)
  } catch {
    /* ignore */
  }
}

function restoreDraftIfPresent() {
  if (!auth.user) return
  try {
    const raw = sessionStorage.getItem(draftKey.value)
    if (!raw) return
    const parsed = JSON.parse(raw) as Partial<EventFormState> & { v?: number }
    if (parsed.v !== 1) return
    form.value = {
      title: typeof parsed.title === 'string' ? parsed.title : form.value.title,
      category:
        typeof parsed.category === 'string' &&
        (EVENT_CATEGORIES as readonly string[]).includes(parsed.category)
          ? (parsed.category as EventFormState['category'])
          : form.value.category,
      description:
        typeof parsed.description === 'string' ? parsed.description : form.value.description,
      location: typeof parsed.location === 'string' ? parsed.location : form.value.location,
      eventDate: typeof parsed.eventDate === 'string' ? parsed.eventDate : form.value.eventDate,
      registrationDeadline:
        typeof parsed.registrationDeadline === 'string'
          ? parsed.registrationDeadline
          : form.value.registrationDeadline,
      capacity: typeof parsed.capacity === 'string' ? parsed.capacity : form.value.capacity,
    }
    restoredDraft.value = true
  } catch {
    /* ignore */
  }
}

watch(
  form,
  (val) => {
    if (!auth.user || savedOk.value || loadStatus.value !== 'ready' || isDeleted.value) return
    if (!isEventFormDirty(val, baseline.value, false)) {
      clearDraft()
      return
    }
    try {
      sessionStorage.setItem(draftKey.value, JSON.stringify({ v: 1, ...val }))
    } catch {
      /* ignore */
    }
  },
  { deep: true },
)

async function loadExisting() {
  if (!isEdit.value) {
    loadStatus.value = 'ready'
    restoreDraftIfPresent()
    return
  }
  const id = eventId.value
  if (!id || !Number.isInteger(id) || id <= 0) {
    loadStatus.value = 'error'
    loadError.value = 'ไม่พบรหัสกิจกรรม'
    return
  }

  loadStatus.value = 'loading'
  loadError.value = ''
  try {
    const ev = await getEvent(id, { fresh: true })
    loadedEvent.value = ev
    baseline.value = eventToBaseline(ev)
    form.value = eventToFormState(ev)
    existingCover.value = ev.cover_image ?? null
    coverRemoved.value = false
    loadStatus.value = 'ready'
    restoreDraftIfPresent()
  } catch (err) {
    loadError.value = extractEventError(err, 'โหลดข้อมูลกิจกรรมไม่สำเร็จ')
    loadStatus.value = 'error'
  }
}

watch(
  () => [route.name, route.params.id],
  () => void loadExisting(),
  { immediate: true },
)

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (!dirty.value) return
  e.preventDefault()
  e.returnValue = ''
}

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
})

onBeforeRouteLeave(() => {
  if (!dirty.value) return true
  confirmLeaveOpen.value = true
  return new Promise<boolean>((resolve) => {
    pendingLeaveResolve = resolve
  })
})

function resolveLeave(allow: boolean) {
  confirmLeaveOpen.value = false
  if (allow) clearDraft()
  pendingLeaveResolve?.(allow)
  pendingLeaveResolve = undefined
}

function goBack() {
  void router.push({ name: 'event-management' })
}

function removeExistingCover() {
  coverRemoved.value = true
}

function undoRemoveCover() {
  coverRemoved.value = false
}

async function onSubmit() {
  if (submitting.value || isDeleted.value) return
  submitError.value = ''
  coverError.value = ''
  const errors = validateEventForm(form.value)
  fieldErrors.value = errors
  if (Object.keys(errors).length > 0) return

  submitting.value = true
  try {
    let savedId = eventId.value
    if (isEdit.value && savedId && baseline.value) {
      const patch = buildEventUpdatePatch(form.value, baseline.value)
      if (Object.keys(patch).length > 0) {
        await updateEvent(savedId, patch)
      }
      if (coverRemoved.value && existingCover.value && !coverFile.value) {
        await deleteMedia('event', savedId, existingCover.value.id)
      }
    } else {
      const created = await createEvent(buildEventCreatePayload(form.value))
      savedId = created.id
    }

    if (coverFile.value && savedId) {
      try {
        const prepared = await compressImages([coverFile.value])
        await uploadMedia('event', savedId, prepared)
      } catch (imgErr) {
        coverError.value = extractEventError(
          imgErr,
          'บันทึกข้อมูลกิจกรรมแล้ว แต่อัปโหลดรูปปกไม่สำเร็จ — ลองอัปโหลดใหม่จากหน้าแก้ไข',
        )
        clearDraft()
        savedOk.value = true
        if (!isEdit.value) {
          await router.replace({ name: 'event-edit', params: { id: savedId } })
        }
        return
      }
    }

    clearDraft()
    savedOk.value = true
    showToast(isEdit.value ? 'บันทึกกิจกรรมแล้ว' : 'สร้างฉบับร่างกิจกรรมแล้ว')
    await router.push({ name: 'event-management' })
  } catch (err) {
    submitError.value = extractEventError(err, 'บันทึกกิจกรรมไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section>
    <PvTitleBar :title="isEdit ? 'แก้ไขกิจกรรม' : 'สร้างกิจกรรมใหม่'">
      <button type="button" class="light" @click="goBack">
        <PvIcon name="back" />กลับ
      </button>
    </PvTitleBar>

    <PvEmpty v-if="loadStatus === 'loading'" mode="loading" message="กำลังโหลดข้อมูลกิจกรรม…" />
    <PvEmpty v-else-if="loadStatus === 'error'" mode="error" :message="loadError" @retry="loadExisting" />

    <form v-else class="paper" @submit.prevent="onSubmit">
      <PvNote v-if="isDeleted" variant="private">
        กิจกรรมนี้ถูกลบแล้ว ไม่สามารถบันทึกการแก้ไขได้ กรุณากู้คืนจากถังขยะก่อน
      </PvNote>
      <PvNote v-else-if="restoredDraft">
        กู้คืนข้อความร่างที่ยังไม่บันทึกจากเครื่องนี้แล้ว
      </PvNote>

      <PvField
        id="ev-title"
        v-model="form.title"
        label="ชื่อกิจกรรม"
        :maxlength="200"
        :disabled="isDeleted || submitting"
      />
      <small v-if="fieldErrors.title" class="red">{{ fieldErrors.title }}</small>

      <PvField
        id="ev-category"
        v-model="form.category"
        label="หมวดกิจกรรม"
        kind="select"
        :options="EVENT_CATEGORIES.map((cat) => ({ value: cat, label: CATEGORY_LABELS[cat] }))"
        :disabled="isDeleted || submitting"
      />
      <small v-if="fieldErrors.category" class="red">{{ fieldErrors.category }}</small>

      <PvField
        id="ev-desc"
        v-model="form.description"
        label="รายละเอียด"
        kind="area"
        :disabled="isDeleted || submitting"
      />

      <PvField
        id="ev-location"
        v-model="form.location"
        label="สถานที่"
        :disabled="isDeleted || submitting"
      />

      <div class="row pv-two-col">
        <div class="grow">
          <label class="label" for="ev-date">วันและเวลาจัดกิจกรรม (เวลาไทย)</label>
          <input
            id="ev-date"
            v-model="form.eventDate"
            type="datetime-local"
            :disabled="isDeleted || submitting"
          />
          <small v-if="fieldErrors.eventDate" class="red">{{ fieldErrors.eventDate }}</small>
        </div>
        <div class="grow">
          <label class="label" for="ev-deadline">ปิดรับสมัคร (ไม่บังคับ)</label>
          <input
            id="ev-deadline"
            v-model="form.registrationDeadline"
            type="datetime-local"
            :disabled="isDeleted || submitting"
          />
          <small v-if="fieldErrors.registrationDeadline" class="red">
            {{ fieldErrors.registrationDeadline }}
          </small>
        </div>
      </div>

      <PvField
        id="ev-capacity"
        v-model="form.capacity"
        label="จำนวนที่รับ (เว้นว่าง = ไม่จำกัด)"
        kind="number"
        :min="1"
        :disabled="isDeleted || submitting"
      />
      <small v-if="fieldErrors.capacity" class="red">{{ fieldErrors.capacity }}</small>

      <div class="field">
        <label>รูปปกกิจกรรม (สูงสุด 1 รูป)</label>
        <div
          v-if="existingCover && !coverRemoved && !coverFile"
          class="pv-existing-cover"
        >
          <img :src="absoluteMediaUrl(existingCover.thumb_url)" alt="รูปปกปัจจุบัน" />
          <button
            type="button"
            class="light"
            :disabled="isDeleted || submitting"
            @click="removeExistingCover"
          >
            ลบรูปปกเดิม
          </button>
        </div>
        <div v-else-if="existingCover && coverRemoved && !coverFile" class="row sp">
          <small class="muted">จะลบรูปปกเดิมเมื่อกดบันทึก</small>
          <button type="button" class="textbtn" @click="undoRemoveCover">ยกเลิกการลบ</button>
        </div>

        <PvAttachmentPicker
          v-model="coverFile"
          :disabled="isDeleted || submitting"
        />
      </div>

      <PvNote v-if="coverError" variant="private">{{ coverError }}</PvNote>
      <PvNote v-if="submitError" variant="private">{{ submitError }}</PvNote>

      <div class="foot">
        <button type="button" class="light" :disabled="submitting" @click="goBack">
          ยกเลิก
        </button>
        <button
          type="submit"
          class="primary"
          :disabled="isDeleted || submitting"
          data-testid="submit-event-form"
        >
          {{
            submitting
              ? 'กำลังบันทึก…'
              : isEdit
                ? 'บันทึก'
                : 'บันทึกฉบับร่าง'
          }}
        </button>
      </div>
    </form>

    <PvSheet
      :model-value="confirmLeaveOpen"
      title="ออกจากหน้านี้?"
      data-testid="event-dirty-leave-sheet"
      @update:model-value="(open) => { if (!open) resolveLeave(false) }"
    >
      <p>มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการออกจากหน้านี้หรือไม่?</p>
      <div class="foot">
        <button type="button" class="light" @click="resolveLeave(false)">อยู่ต่อ</button>
        <button type="button" class="primary" data-testid="confirm-leave-event-form" @click="resolveLeave(true)">
          ออกจากหน้า
        </button>
      </div>
    </PvSheet>
  </section>
</template>

<style scoped>
.pv-two-col {
  gap: 12px;
  flex-wrap: wrap;
}

.pv-existing-cover {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.pv-existing-cover img {
  width: 96px;
  height: 72px;
  object-fit: cover;
  border-radius: 10px;
  border: 1px solid var(--pv-line);
}
</style>
