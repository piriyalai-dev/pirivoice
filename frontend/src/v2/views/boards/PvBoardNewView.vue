<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { createSuggestion, type SuggestionCreated } from '@/services/board'
import { uploadMedia } from '@/services/media'
import { compressImages } from '@/utils/imageCompress'
import PvAvatar from '@/v2/icons/PvAvatar.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvAttachmentPicker from '@/v2/primitives/PvAttachmentPicker.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import { backFromBoard, errorMessage } from './boardPresentation'

const router = useRouter()
const auth = useAuthStore()
const fixture = import.meta.env.VITE_UI_FIXTURE === '1'
const draftKey = `piri_v2_suggestion_draft_${auth.user?.id ?? ''}`
const title = ref('')
const description = ref('')
const anonymous = ref(false)
const cover = ref<File | null>(null)
const reviewing = ref(false)
const submitting = ref(false)
const published = ref<SuggestionCreated | null>(null)
const error = ref('')
const coverError = ref('')
const restored = ref(false)
const confirmLeave = ref(false)
let resumeLeave: ((leave: boolean) => void) | undefined
const coverPreview = ref('')
const titleError = computed(() =>
  title.value.trim().length < 3 ? 'หัวข้อต้องมีอย่างน้อย 3 ตัวอักษร' : '',
)
const descriptionError = computed(() => (description.value.trim() ? '' : 'กรุณาใส่ข้อความ'))
const dirty = computed(() =>
  Boolean(title.value.trim() || description.value.trim() || anonymous.value || cover.value),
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
      restored.value = true
    }
  } catch {
    /* ignore invalid or unavailable storage */
  }
}
restoreDraft()

watch([title, description, anonymous], () => {
  if (fixture || !auth.user || published.value) return
  if (!title.value.trim() && !description.value.trim() && !anonymous.value) {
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
      }),
    )
  } catch {
    /* storage is optional */
  }
})

watch(cover, (value) => {
  if (coverPreview.value) URL.revokeObjectURL(coverPreview.value)
  coverPreview.value =
    value && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(value) : ''
})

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
  try {
    if (!published.value) {
      published.value = await createSuggestion({
        title: title.value.trim(),
        description: description.value.trim(),
        is_anonymous: anonymous.value,
      })
      clearDraft()
    }
    if (cover.value) {
      try {
        await uploadMedia('board', published.value.id, await compressImages([cover.value]))
        cover.value = null
      } catch (err) {
        coverError.value = errorMessage(err, 'แนบรูปไม่สำเร็จ')
        return
      }
    }
    await openPost()
  } catch (err) {
    error.value = errorMessage(err, 'เผยแพร่โพสต์ไม่สำเร็จ')
  } finally {
    submitting.value = false
  }
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (published.value ? !cover.value : !dirty.value) return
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
  if (published.value && (to.name === 'board-detail' || !cover.value)) return true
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
  if (coverPreview.value) URL.revokeObjectURL(coverPreview.value)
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
      <PvNote>เผยแพร่ข้อเสนอแล้ว แต่แนบรูปไม่สำเร็จ</PvNote>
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
    <form v-else-if="reviewing" @submit.prevent="publish">
      <small>{{ anonymous ? 'ไม่แสดงชื่อ' : author }} · ข้อเสนอแนะ</small>
      <h2 class="space">{{ title.trim() }}</h2>
      <p class="detailtext">{{ description.trim() }}</p>
      <div v-if="coverPreview" class="pics">
        <div class="thumb"><img :src="coverPreview" alt="รูปปกที่เลือก" /></div>
      </div>
      <PvNote>รูปและข้อความจะเผยแพร่ทันที ตรวจชื่อและข้อมูลส่วนตัวก่อนส่ง</PvNote>
      <p v-if="error" class="red" role="alert">{{ error }}</p>
      <div class="foot row">
        <button type="button" class="light" :disabled="submitting" @click="reviewing = false">
          แก้ไข
        </button>
        <button type="submit" class="primary grow" :disabled="submitting">
          {{ submitting ? 'กำลังเผยแพร่…' : 'เผยแพร่โพสต์' }}
        </button>
      </div>
    </form>
    <form v-else @submit.prevent="review">
      <div class="row">
        <PvAvatar :name="author" :variant="fixture ? 0 : null" />
        <div>
          <b>{{ author }}</b
          ><small>ข้อเสนอแนะจะขึ้นบอร์ดสาธารณะทันที</small>
        </div>
      </div>
      <small v-if="restored" role="status">กู้คืนข้อความที่บันทึกเป็นร่างแล้ว</small>
      <PvField id="pt" v-model="title" label="หัวข้อ" :maxlength="200" />
      <PvField id="pb" v-model="description" kind="area" label="ข้อความ" :maxlength="2000" />
      <PvAttachmentPicker v-model="cover" />
      <PvSwitchLine
        v-model="anonymous"
        title="ไม่แสดงชื่อบนบอร์ด"
        subtitle="ผู้ดูแลระบบยังตรวจสอบผู้เขียนได้ ความคิดเห็นจะแสดงชื่อ"
      />
      <p v-if="error" class="red" role="alert">{{ error }}</p>
      <div class="foot row"><button type="submit" class="primary grow">ดูตัวอย่าง</button></div>
    </form>
  </section>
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
</style>
