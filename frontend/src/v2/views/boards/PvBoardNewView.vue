<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { createSuggestion, type SuggestionCreated } from '@/services/board'
import { uploadMedia } from '@/services/media'
import { BOARD_MAX_IMAGES } from '@/types/media'
import { compressImages } from '@/utils/imageCompress'
import PvAvatar from '@/v2/icons/PvAvatar.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvAttachmentPicker from '@/v2/primitives/PvAttachmentPicker.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvGallery from '@/v2/primitives/PvGallery.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import { backFromBoard, errorMessage } from './boardPresentation'

const UPLOAD_CHUNK_SIZE = 10

const router = useRouter()
const auth = useAuthStore()
const fixture = import.meta.env.VITE_UI_FIXTURE === '1'
const draftKey = `piri_v2_suggestion_draft_${auth.user?.id ?? ''}`
const title = ref('')
const description = ref('')
const anonymous = ref(false)
const isSuggestion = ref(false)
const photos = ref<File[]>([])
const reviewing = ref(false)
const submitting = ref(false)
const uploadProgress = ref('')
const uploadDone = ref(0)
const uploadTotal = ref(0)
const uploadPercent = computed(() =>
  uploadTotal.value > 0 ? Math.min(100, Math.round((uploadDone.value / uploadTotal.value) * 100)) : 0,
)
const published = ref<SuggestionCreated | null>(null)
const error = ref('')
const coverError = ref('')
const restored = ref(false)
const confirmLeave = ref(false)
let resumeLeave: ((leave: boolean) => void) | undefined
const previewUrls = new Map<File, string>()
const photoPreviews = ref<{ thumb: string; full: string }[]>([])
const previewSlide = ref(0)
const zoom = ref<string | null>(null)
const titleError = computed(() =>
  title.value.trim().length < 3 ? 'หัวข้อต้องมีอย่างน้อย 3 ตัวอักษร' : '',
)
const descriptionError = computed(() => (description.value.trim() ? '' : 'กรุณาใส่ข้อความ'))
const dirty = computed(() =>
  Boolean(
    title.value.trim() ||
      description.value.trim() ||
      anonymous.value ||
      isSuggestion.value ||
      photos.value.length,
  ),
)
const author = computed(() => (fixture ? 'ต้นกล้า' : auth.user?.full_name))

function clearDraft() {
  try {
    sessionStorage.removeItem(draftKey)
  } catch {
    /* storage is optional */
  }
}

function restoreDraft() {
  if (fixture || !auth.user) return
  try {
    const record = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null')
    if (
      record?.v === 1 &&
      typeof record.title === 'string' &&
      typeof record.description === 'string' &&
      typeof record.anonymous === 'boolean'
    ) {
      title.value = record.title.slice(0, 200)
      description.value = record.description.slice(0, 2000)
      anonymous.value = record.anonymous
      if (typeof record.is_suggestion === 'boolean') isSuggestion.value = record.is_suggestion
      restored.value = true
    }
  } catch {
    /* ignore invalid or unavailable storage */
  }
}
restoreDraft()

watch([title, description, anonymous, isSuggestion], () => {
  if (fixture || !auth.user || published.value) return
  if (!title.value.trim() && !description.value.trim() && !anonymous.value && !isSuggestion.value) {
    clearDraft()
    return
  }
  try {
    sessionStorage.setItem(
      draftKey,
      JSON.stringify({
        v: 1,
        title: title.value,
        description: description.value,
        anonymous: anonymous.value,
        is_suggestion: isSuggestion.value,
      }),
    )
  } catch {
    /* storage is optional */
  }
})

watch(
  photos,
  (next) => {
    const keep = new Set(next)
    for (const [file, url] of previewUrls.entries()) {
      if (!keep.has(file)) {
        URL.revokeObjectURL(url)
        previewUrls.delete(file)
      }
    }
    const list: { thumb: string; full: string }[] = []
    if (typeof URL.createObjectURL === 'function') {
      for (const file of next) {
        let url = previewUrls.get(file)
        if (!url) {
          url = URL.createObjectURL(file)
          previewUrls.set(file, url)
        }
        list.push({ thumb: url, full: url })
      }
    }
    photoPreviews.value = list
    if (previewSlide.value >= list.length) {
      previewSlide.value = Math.max(0, list.length - 1)
    }
  },
  { immediate: true },
)

function review() {
  if (titleError.value || descriptionError.value) {
    error.value = titleError.value || descriptionError.value
    document.getElementById(titleError.value ? 'pt' : 'pb')?.focus()
    return
  }
  error.value = ''
  reviewing.value = true
}

async function openPost() {
  if (published.value)
    await router.replace({ name: 'board-detail', params: { id: published.value.id } })
}

async function publish() {
  if (submitting.value || (!published.value && (titleError.value || descriptionError.value))) return
  submitting.value = true
  error.value = ''
  coverError.value = ''
  uploadProgress.value = ''
  try {
    if (!published.value) {
      published.value = await createSuggestion({
        title: title.value.trim(),
        description: description.value.trim(),
        is_anonymous: anonymous.value,
        is_suggestion: isSuggestion.value,
      })
      clearDraft()
    }
    if (photos.value.length) {
      const total = photos.value.length
      uploadTotal.value = total
      uploadDone.value = 0
      try {
        while (photos.value.length > 0) {
          const batch = photos.value.slice(0, UPLOAD_CHUNK_SIZE)
          uploadProgress.value = `กำลังอัปโหลดรูปภาพ ${uploadDone.value + 1}–${uploadDone.value + batch.length} / ${total} รูป…`
          await uploadMedia('board', published.value.id, await compressImages(batch))
          uploadDone.value += batch.length
          photos.value = photos.value.slice(batch.length)
        }
      } catch (err) {
        coverError.value = errorMessage(err, 'แนบรูปไม่สำเร็จ')
        return
      }
    }
    await openPost()
  } catch (err) {
    error.value = errorMessage(err, 'เผยแพร่โพสต์ไม่สำเร็จ')
  } finally {
    uploadProgress.value = ''
    submitting.value = false
  }
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (published.value ? !photos.value.length : !dirty.value) return
  event.preventDefault()
  event.returnValue = ''
}

function finishLeave(leave: boolean) {
  confirmLeave.value = false
  if (leave) clearDraft()
  resumeLeave?.(leave)
  resumeLeave = undefined
}

onBeforeRouteLeave((to) => {
  if (!auth.isAuthenticated || to.name === 'login') return true
  if (published.value && (to.name === 'board-detail' || !photos.value.length)) return true
  if (submitting.value) return false
  if (!dirty.value) return true
  resumeLeave?.(false)
  confirmLeave.value = true
  return new Promise<boolean>((resolve) => {
    resumeLeave = resolve
  })
})

onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload)
  for (const url of previewUrls.values()) URL.revokeObjectURL(url)
  previewUrls.clear()
  resumeLeave?.(false)
})
</script>

<template>
  <section class="paper pv-suggestion">
    <div class="sheethead row">
      <h1 class="grow">
        {{ published ? 'เผยแพร่โพสต์แล้ว' : reviewing ? 'ก่อนเผยแพร่' : 'เขียนโพสต์' }}
      </h1>
      <button
        type="button"
        class="ic"
        aria-label="ย้อนกลับ"
        :disabled="submitting"
        @click="backFromBoard(router)"
      >
        <PvIcon name="x" />
      </button>
    </div>
    <template v-if="published">
      <div v-if="submitting" class="pv-uploading" role="status" aria-live="polite">
        <div class="pv-spinner" aria-hidden="true"></div>
        <b>กำลังอัปโหลดรูปภาพ…</b>
        <p>{{ uploadProgress || 'กรุณารอสักครู่ อย่าปิดหน้านี้' }}</p>
        <div class="pv-progress-track" aria-hidden="true">
          <div class="pv-progress-fill" :style="{ width: `${uploadPercent}%` }"></div>
        </div>
      </div>
      <template v-else>
        <PvNote>เผยแพร่โพสต์แล้ว แต่แนบรูปไม่สำเร็จ (เหลือ {{ photos.length }} รูป)</PvNote>
        <p v-if="coverError" class="red" role="alert">{{ coverError }}</p>
        <div class="foot row">
          <button type="button" class="light" :disabled="submitting" @click="openPost">
            ไปที่โพสต์
          </button>
          <button type="button" class="primary grow" :disabled="submitting" @click="publish">
            ลองอัปโหลดรูปอีกครั้ง
          </button>
        </div>
      </template>
    </template>
    <form v-else-if="reviewing" @submit.prevent="publish">
      <article class="post pv-ig-preview">
        <div class="row face">
          <PvAvatar :name="anonymous ? 'ไม่แสดงชื่อ' : author" :variant="fixture ? 0 : null" />
          <div class="grow">
            <b class="who">{{ anonymous ? 'ไม่แสดงชื่อ' : author }}</b>
            <small>เมื่อสักครู่ · {{ isSuggestion ? 'ข้อเสนอแนะ' : 'โพสต์' }}</small>
          </div>
        </div>
        <PvGallery
          v-if="photoPreviews.length"
          v-model="previewSlide"
          :photos="photoPreviews"
          eager
          @zoom="zoom = $event"
        />
        <h2 class="title space">{{ title.trim() }}</h2>
        <p class="detailtext">{{ description.trim() }}</p>
      </article>
      <PvNote>รูปและข้อความจะเผยแพร่ทันที ตรวจชื่อและข้อมูลส่วนตัวก่อนส่ง</PvNote>
      <p v-if="error" class="red" role="alert">{{ error }}</p>
      <div class="foot row">
        <button type="button" class="light" :disabled="submitting" @click="reviewing = false">
          แก้ไข
        </button>
        <button type="submit" class="primary grow" :disabled="submitting">
          {{ uploadProgress || (submitting ? 'กำลังเผยแพร่…' : 'เผยแพร่โพสต์') }}
        </button>
      </div>
    </form>
    <form v-else @submit.prevent="review">
      <div class="row">
        <PvAvatar :name="author" :variant="fixture ? 0 : null" />
        <div>
          <b>{{ author }}</b
          ><small>{{
            isSuggestion ? 'ข้อเสนอแนะจะขึ้นบอร์ดสาธารณะทันที' : 'โพสต์จะขึ้นบอร์ดสาธารณะทันที'
          }}</small>
        </div>
      </div>
      <small v-if="restored" role="status">กู้คืนข้อความที่บันทึกเป็นร่างแล้ว</small>
      <PvField id="pt" v-model="title" label="หัวข้อ" :maxlength="200" />
      <PvField id="pb" v-model="description" kind="area" label="ข้อความ" :maxlength="2000" />
      <PvAttachmentPicker v-model:files="photos" multiple :max-files="BOARD_MAX_IMAGES" />
      <PvSwitchLine
        v-model="isSuggestion"
        title="โพสต์เป็นข้อเสนอแนะ"
        subtitle="เปิดเมื่อต้องการติดป้ายว่าเป็นข้อเสนอแนะถึงสภานักเรียน"
      />
      <PvSwitchLine
        v-model="anonymous"
        title="ไม่แสดงชื่อบนบอร์ด"
        subtitle="ผู้ดูแลระบบยังตรวจสอบผู้เขียนได้ ความคิดเห็นจะแสดงชื่อ"
      />
      <p v-if="error" class="red" role="alert">{{ error }}</p>
      <div class="foot row"><button type="submit" class="primary grow">ดูตัวอย่าง</button></div>
    </form>
  </section>
  <PvLightbox :src="zoom" @close="zoom = null" />
  <PvSheet
    :model-value="confirmLeave"
    title="ยังไม่ได้เผยแพร่"
    @update:model-value="finishLeave(false)"
  >
    <p>หากออกจากหน้านี้ ข้อความและรูปที่เตรียมไว้จะถูกล้าง</p>
    <template #footer>
      <button type="button" class="light" @click="finishLeave(true)">ออกจากหน้านี้</button>
      <button type="button" class="primary grow" @click="finishLeave(false)">อยู่ต่อ</button>
    </template>
  </PvSheet>
</template>

<style scoped>
.pv-suggestion {
  width: min(100%, 530px);
  margin-inline: auto;
}
.pv-suggestion .sheethead {
  position: static;
  padding: 0 0 12px;
  margin-bottom: 14px;
}
.pv-suggestion .foot {
  position: static;
  margin-inline: 0;
  padding-inline: 0;
}
.pv-ig-preview {
  padding: 0 0 12px;
  margin-bottom: 12px;
  border: none;
  box-shadow: none;
}
.pv-uploading {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  padding: 36px 16px;
}
.pv-uploading p {
  margin: 0;
  color: var(--pv-muted, #6b7280);
  font-size: 14px;
}
.pv-spinner {
  width: 36px;
  height: 36px;
  border: 3px solid var(--pv-line, #e5e7eb);
  border-top-color: var(--pv-accent, #b91c1c);
  border-radius: 50%;
  animation: pv-spin 0.8s linear infinite;
}
@keyframes pv-spin {
  to {
    transform: rotate(360deg);
  }
}
.pv-progress-track {
  width: min(100%, 280px);
  height: 6px;
  border-radius: 999px;
  background: var(--pv-line, #e5e7eb);
  overflow: hidden;
}
.pv-progress-fill {
  height: 100%;
  background: var(--pv-accent, #b91c1c);
  border-radius: 999px;
  transition: width 0.25s ease;
}
</style>
