<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  restoreAnnouncement,
  retireAnnouncement,
  unretireAnnouncement,
  updateAnnouncement,
} from '@/services/announcement'
import { deleteMedia, uploadMedia } from '@/services/media'
import type {
  Announcement,
  AnnouncementPriority,
  AnnouncementStatus,
} from '@/types/announcement'
import type { MediaImage } from '@/types/media'
import { compressImages } from '@/utils/imageCompress'
import { absoluteMediaUrl } from '@/utils/media'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvAttachmentPicker from '@/v2/primitives/PvAttachmentPicker.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvTag from '@/v2/primitives/PvTag.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { FIXTURE_ANNOUNCEMENTS } from '@/v2/fixtures/notificationsReference'
import {
  ANNOUNCEMENT_PRIORITY_LABELS,
  ANNOUNCEMENT_PRIORITY_TAG_COLOR,
  buildAnnouncementCreatePayload,
  buildAnnouncementUpdatePatch,
  normalizeAnnouncementLink,
  parseAnnouncementStatus,
  validateAnnouncementMessage,
} from './announcementPresentation'

type AnnAction = 'retire' | 'unretire' | 'delete' | 'restore'

const PAGE_SIZE = 20

const route = useRoute()
const router = useRouter()
const { showToast } = usePvToast()
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const items = ref<Announcement[]>([])
const total = ref(0)
const offset = ref(0)
const status = ref<'loading' | 'error' | 'ready'>('loading')
const errorMsg = ref('')
let requestSeq = 0

// Create / Edit form sheet state
const formOpen = ref(false)
const formStep = ref<'edit' | 'review'>('edit')
const editingTarget = ref<Announcement | null>(null)
const formMessage = ref('')
const formPriority = ref<AnnouncementPriority>('normal')
const formLink = ref('')
const formImageFile = ref<File | null>(null)
const existingImage = ref<MediaImage | null>(null)
const removeExistingImage = ref(false)
const formError = ref('')
const formSubmitting = ref(false)
const normalizedReviewLink = computed(() => {
  const r = normalizeAnnouncementLink(formLink.value, window.location.origin)
  return r.ok ? r.value : formLink.value
})

// Preview & confirm sheets
const previewItem = ref<Announcement | null>(null)
const zoomSrc = ref<string | null>(null)
const pendingAction = ref<{ action: AnnAction; item: Announcement } | null>(null)
const actionBusy = ref(false)
const actionError = ref('')

const activeStatus = computed<AnnouncementStatus>(() =>
  parseAnnouncementStatus(route.query.status),
)

const tabEntries = computed<Array<{ key: AnnouncementStatus; label: string }>>(() =>
  isFixture
    ? [
        { key: 'active', label: 'เผยแพร่อยู่' },
        { key: 'retired', label: 'ปลดระวาง' },
      ]
    : [
        { key: 'active', label: 'เผยแพร่อยู่' },
        { key: 'retired', label: 'ปลดระวาง' },
        { key: 'deleted', label: 'ถังขยะ' },
      ],
)
const tabLabels = computed(() => tabEntries.value.map((t) => t.label))
const activeTabIndex = computed(() => {
  const idx = tabEntries.value.findIndex((t) => t.key === activeStatus.value)
  return idx >= 0 ? idx : 0
})

async function load() {
  if (isFixture) {
    items.value = FIXTURE_ANNOUNCEMENTS.filter((a) =>
      activeStatus.value === 'retired' ? Boolean(a.retired_at) : !a.retired_at && !a.deleted_at,
    )
    total.value = items.value.length
    status.value = 'ready'
    errorMsg.value = ''
    return
  }

  const seq = ++requestSeq
  status.value = 'loading'
  errorMsg.value = ''
  try {
    const res = await listAnnouncements({
      status: activeStatus.value,
      limit: PAGE_SIZE,
      offset: offset.value,
    })
    if (seq !== requestSeq) return
    items.value = res.items
    total.value = res.total
    status.value = 'ready'
  } catch (err) {
    if (seq !== requestSeq) return
    errorMsg.value = extractError(err, 'โหลดรายการประกาศไม่สำเร็จ')
    status.value = 'error'
  }
}

watch(
  () => route.query.status,
  () => {
    offset.value = 0
    void load()
  },
  { immediate: true },
)

function selectTab(index: number) {
  const next = tabEntries.value[index]?.key ?? 'active'
  void router.replace({
    name: 'announcements',
    query: next !== 'active' ? { status: next } : {},
  })
}

function openCreate() {
  editingTarget.value = null
  formMessage.value = ''
  formPriority.value = 'normal'
  formLink.value = ''
  formImageFile.value = null
  existingImage.value = null
  removeExistingImage.value = false
  formError.value = ''
  formStep.value = 'edit'
  formOpen.value = true
}

function openEdit(item: Announcement) {
  editingTarget.value = item
  formMessage.value = item.message
  formPriority.value = item.priority
  formLink.value = item.link ?? ''
  formImageFile.value = null
  existingImage.value = item.image ?? null
  removeExistingImage.value = false
  formError.value = ''
  formStep.value = 'edit'
  formOpen.value = true
}

function goToReview() {
  formError.value = ''
  const msgErr = validateAnnouncementMessage(formMessage.value)
  if (msgErr) {
    formError.value = msgErr
    return
  }
  const linkCheck = normalizeAnnouncementLink(formLink.value, window.location.origin)
  if (!linkCheck.ok) {
    formError.value = linkCheck.error
    return
  }
  formStep.value = 'review'
}

async function submitAnnouncement() {
  if (formSubmitting.value) return
  formError.value = ''
  const msgErr = validateAnnouncementMessage(formMessage.value)
  if (msgErr) {
    formError.value = msgErr
    formStep.value = 'edit'
    return
  }
  const linkCheck = normalizeAnnouncementLink(formLink.value, window.location.origin)
  if (!linkCheck.ok) {
    formError.value = linkCheck.error
    formStep.value = 'edit'
    return
  }

  formSubmitting.value = true
  try {
    let savedId = editingTarget.value?.id
    if (editingTarget.value) {
      const patch = buildAnnouncementUpdatePatch(editingTarget.value, {
        message: formMessage.value,
        priority: formPriority.value,
        link: linkCheck.value,
      })
      if (Object.keys(patch).length > 0) {
        await updateAnnouncement(editingTarget.value.id, patch)
      }
      if (removeExistingImage.value && existingImage.value && !formImageFile.value) {
        await deleteMedia('announcement', editingTarget.value.id, existingImage.value.id)
      }
    } else {
      const created = await createAnnouncement(
        buildAnnouncementCreatePayload(formMessage.value, formPriority.value, linkCheck.value),
      )
      savedId = created.id
    }

    if (formImageFile.value && savedId) {
      const prepared = await compressImages([formImageFile.value])
      await uploadMedia('announcement', savedId, prepared)
    }

    formOpen.value = false
    showToast(editingTarget.value ? 'บันทึกประกาศแล้ว' : 'เผยแพร่ประกาศแล้ว')
    await load()
  } catch (err) {
    formError.value = extractError(err, 'บันทึกประกาศไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    formSubmitting.value = false
  }
}

function openActionConfirm(action: AnnAction, item: Announcement) {
  actionError.value = ''
  pendingAction.value = { action, item }
}

const confirmTitle = computed(() => {
  switch (pendingAction.value?.action) {
    case 'retire':
      return 'ปลดระวางประกาศ'
    case 'unretire':
      return 'นำประกาศกลับมาใช้'
    case 'delete':
      return 'ลบประกาศ'
    case 'restore':
      return 'กู้คืนประกาศ'
    default:
      return ''
  }
})

const confirmBody = computed(() => {
  switch (pendingAction.value?.action) {
    case 'retire':
      return 'ยืนยันปลดระวางประกาศนี้? ประกาศจะถูกนำออกจากหน้าแรกและเก็บไว้ในแท็บปลดระวาง'
    case 'unretire':
      return 'ยืนยันนำประกาศนี้กลับมาเผยแพร่อีกครั้ง?'
    case 'delete':
      return 'ยืนยันลบประกาศนี้? หากต้องการนำกลับมาใช้ภายหลังแนะนำให้เลือกปลดระวางแทน'
    case 'restore':
      return 'ยืนยันกู้คืนประกาศนี้ออกจากถังขยะ?'
    default:
      return ''
  }
})

async function executeAction() {
  if (!pendingAction.value || actionBusy.value) return
  const { action, item } = pendingAction.value
  actionBusy.value = true
  actionError.value = ''
  try {
    if (action === 'retire') {
      await retireAnnouncement(item.id)
      showToast('ปลดระวางประกาศแล้ว')
    } else if (action === 'unretire') {
      await unretireAnnouncement(item.id)
      showToast('นำประกาศกลับมาใช้แล้ว')
    } else if (action === 'delete') {
      await deleteAnnouncement(item.id)
      showToast('ลบประกาศแล้ว')
    } else if (action === 'restore') {
      await restoreAnnouncement(item.id)
      showToast('กู้คืนประกาศแล้ว')
    }
    pendingAction.value = null
    await load()
  } catch (err) {
    actionError.value = extractError(err, 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    actionBusy.value = false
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
  <section>
    <PvTitleBar title="ประกาศโรงเรียน">
      <button
        type="button"
        class="primary"
        data-testid="create-announcement-btn"
        @click="openCreate"
      >
        <PvIcon name="plus" />สร้างประกาศ
      </button>
    </PvTitleBar>

    <p v-if="isFixture" class="muted">
      ประกาศที่เปิดอยู่แสดงใน “วันนี้” และกล่องแจ้งเตือนของโรงเรียน
    </p>

    <PvTabs :items="tabLabels" :model-value="activeTabIndex" @update:model-value="selectTab" />

    <PvEmpty v-if="status === 'loading'" mode="loading" message="กำลังโหลดประกาศ…" />
    <PvEmpty v-else-if="status === 'error'" mode="error" :message="errorMsg" @retry="load" />
    <PvEmpty
      v-else-if="items.length === 0"
      mode="empty"
      message="ยังไม่มีประกาศในหมวดนี้"
    />

    <template v-else>
      <article v-for="ann in items" :key="ann.id" class="paper">
        <div class="row">
          <PvTag :color="ANNOUNCEMENT_PRIORITY_TAG_COLOR[ann.priority]">
            {{ ANNOUNCEMENT_PRIORITY_LABELS[ann.priority] }}
          </PvTag>
          <small>{{ ann.created_by_name || 'สภานักเรียน' }} · ทั้งโรงเรียน</small>
        </div>

        <p class="space detailtext">{{ ann.message }}</p>

        <div v-if="ann.image" class="pv-ann-thumb">
          <button
            type="button"
            class="pv-img-btn"
            @click="zoomSrc = absoluteMediaUrl(ann.image.url)"
          >
            <img :src="absoluteMediaUrl(ann.image.thumb_url)" alt="รูปแนบประกาศ" />
          </button>
        </div>

        <small v-if="ann.link && !isFixture" class="muted pv-ann-link">
          ลิงก์: {{ ann.link }}
        </small>

        <div class="stafflinks">
          <template v-if="ann.deleted_at">
            <button
              type="button"
              class="primary"
              :data-testid="`restore-ann-${ann.id}`"
              @click="openActionConfirm('restore', ann)"
            >
              กู้คืน
            </button>
          </template>
          <template v-else>
            <button
              v-if="!ann.retired_at"
              type="button"
              class="light"
              :data-testid="`preview-ann-${ann.id}`"
              @click="previewItem = ann"
            >
              <PvIcon name="meg" />ดูในมุมนักเรียน
            </button>

            <button
              v-if="!isFixture"
              type="button"
              class="light"
              :data-testid="`edit-ann-${ann.id}`"
              @click="openEdit(ann)"
            >
              <PvIcon name="edit" />แก้ไข
            </button>

            <button
              type="button"
              class="light"
              :data-testid="`${ann.retired_at ? 'unretire' : 'retire'}-ann-${ann.id}`"
              @click="openActionConfirm(ann.retired_at ? 'unretire' : 'retire', ann)"
            >
              {{ ann.retired_at ? 'นำกลับมาใช้' : 'ปลดระวาง' }}
            </button>

            <button
              type="button"
              class="textbtn"
              :data-testid="`delete-ann-${ann.id}`"
              @click="openActionConfirm('delete', ann)"
            >
              ลบ
            </button>
          </template>
        </div>
      </article>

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

    <!-- Create / Edit Sheet with Review Step -->
    <PvSheet
      :model-value="formOpen"
      :title="
        formStep === 'review'
          ? 'ยืนยันประกาศ'
          : editingTarget
            ? 'แก้ไขประกาศ'
            : 'สร้างประกาศ'
      "
      @update:model-value="(open) => { if (!open && !formSubmitting) formOpen = false }"
    >
      <template v-if="formStep === 'edit'">
        <PvNote>เผยแพร่ให้ทั้งโรงเรียน · สำหรับประกาศด่วนมากจะแจ้งเตือน Push ทั้งโรงเรียน</PvNote>
        <PvField
          id="ann-msg"
          v-model="formMessage"
          label="ข้อความประกาศ"
          kind="area"
          :maxlength="1000"
          :disabled="formSubmitting"
        />
        <PvField
          id="ann-priority"
          v-model="formPriority"
          label="ความสำคัญ"
          kind="select"
          :options="[
            { value: 'normal', label: 'ทั่วไป' },
            { value: 'high', label: 'สำคัญ' },
            { value: 'urgent', label: 'ด่วนมาก (แจ้งเตือนทั้งโรงเรียน)' },
          ]"
          :disabled="formSubmitting"
        />
        <PvField
          id="ann-link"
          v-model="formLink"
          label="ลิงก์ปลายทาง (ไม่บังคับ)"
          placeholder="เช่น /app/events/1 หรือ https://..."
          :maxlength="500"
          :disabled="formSubmitting"
        />

        <div class="field">
          <label class="label">รูปแนบประกาศ (สูงสุด 1 รูป)</label>
          <div v-if="existingImage && !removeExistingImage && !formImageFile" class="row sp">
            <img
              :src="absoluteMediaUrl(existingImage.thumb_url)"
              alt="รูปแนบเดิม"
              class="pv-existing-img"
            />
            <button type="button" class="light" @click="removeExistingImage = true">
              ลบรูปเดิม
            </button>
          </div>
          <PvAttachmentPicker v-model="formImageFile" :disabled="formSubmitting" />
        </div>

        <PvNote v-if="formError" variant="private">{{ formError }}</PvNote>

        <div class="foot">
          <button
            type="button"
            class="primary"
            data-testid="review-announcement-btn"
            @click="goToReview"
          >
            ตรวจสอบก่อนเผยแพร่
          </button>
        </div>
      </template>

      <template v-else>
        <p class="eyebrow">
          {{ ANNOUNCEMENT_PRIORITY_LABELS[formPriority] }} · ทั้งโรงเรียน
        </p>
        <p class="detailtext space">{{ formMessage.trim() }}</p>
        <PvNote v-if="formLink.trim()">
          ลิงก์: {{ normalizedReviewLink }}
        </PvNote>
        <PvNote>
          {{
            formPriority === 'urgent'
              ? 'ด่วนมากจะแสดงก่อนนัดหมายบนหน้าวันนี้และส่งแจ้งเตือนทั้งโรงเรียน'
              : 'เปิดดูได้ที่หน้าวันนี้และกล่องประกาศ'
          }}
        </PvNote>
        <PvNote v-if="formError" variant="private">{{ formError }}</PvNote>
        <div class="foot">
          <button
            type="button"
            class="light"
            :disabled="formSubmitting"
            @click="formStep = 'edit'"
          >
            แก้ไข
          </button>
          <button
            type="button"
            class="primary"
            :disabled="formSubmitting"
            data-testid="submit-announcement-btn"
            @click="submitAnnouncement"
          >
            {{
              formSubmitting
                ? 'กำลังบันทึก…'
                : editingTarget
                  ? 'บันทึกประกาศ'
                  : 'เผยแพร่ทั้งโรงเรียน'
            }}
          </button>
        </div>
      </template>
    </PvSheet>

    <!-- Student Preview Sheet -->
    <PvSheet
      :model-value="previewItem !== null"
      title="ประกาศโรงเรียน"
      @update:model-value="(open) => { if (!open) previewItem = null }"
    >
      <template v-if="previewItem">
        <PvTag :color="ANNOUNCEMENT_PRIORITY_TAG_COLOR[previewItem.priority]">
          {{ ANNOUNCEMENT_PRIORITY_LABELS[previewItem.priority] }}
        </PvTag>
        <p class="detailtext space">{{ previewItem.message }}</p>
        <small>{{ previewItem.created_by_name || 'สภานักเรียน' }}</small>
      </template>
    </PvSheet>

    <!-- Action Confirm Sheet -->
    <PvSheet
      :model-value="pendingAction !== null"
      :title="confirmTitle"
      @update:model-value="(open) => { if (!open && !actionBusy) pendingAction = null }"
    >
      <p>{{ confirmBody }}</p>
      <PvNote v-if="actionError" variant="private">{{ actionError }}</PvNote>
      <div class="foot">
        <button type="button" class="light" :disabled="actionBusy" @click="pendingAction = null">
          ยกเลิก
        </button>
        <button
          type="button"
          class="primary"
          :disabled="actionBusy"
          data-testid="confirm-ann-action"
          @click="executeAction"
        >
          {{ actionBusy ? 'กำลังดำเนินการ…' : 'ยืนยัน' }}
        </button>
      </div>
    </PvSheet>

    <PvLightbox :src="zoomSrc" @close="zoomSrc = null" />
  </section>
</template>

<style scoped>
.pv-ann-thumb {
  margin-top: 8px;
}

.pv-img-btn {
  padding: 0;
  border-radius: 10px;
  overflow: hidden;
}

.pv-img-btn img {
  max-height: 180px;
  border-radius: 10px;
  object-fit: cover;
}

.pv-ann-link {
  display: block;
  margin-top: 6px;
  word-break: break-all;
}

.pv-existing-img {
  width: 72px;
  height: 54px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid var(--pv-line);
}

.pv-pager {
  margin-top: 12px;
}
</style>
