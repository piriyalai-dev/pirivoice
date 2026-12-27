<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import {
  getBoard,
  getPublicBoard,
  addComment,
  reportComment,
  hideComment,
  hideBoard,
} from '@/services/board'
import { deleteMedia, uploadMedia } from '@/services/media'
import { BOARD_MAX_IMAGES } from '@/types/media'
import { compressImages } from '@/utils/imageCompress'
import {
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  type BoardComment,
  type BoardDetail,
  type ReportReason,
} from '@/types/board'
import { FIXTURE_FEED_POSTS } from '@/v2/fixtures/referenceAdapter'
import { fixtureBoard } from '@/v2/fixtures/boardReference'
import { goUnavailable, unavailableMessage } from '@/router/unavailable'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvAttachmentPicker from '@/v2/primitives/PvAttachmentPicker.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvToast from '@/v2/primitives/PvToast.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import PvBoardCard from './PvBoardCard.vue'
import PvBoardComment from './PvBoardComment.vue'
import PvBoardPoll from './PvBoardPoll.vue'
import { backFromBoard, boardPhotos, errorMessage, httpStatus } from './boardPresentation'
import { useBoardBookmarks } from './useBoardBookmarks'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const { showToast, toastMessage } = usePvToast()
const bookmarks = useBoardBookmarks()
const fixture = import.meta.env.VITE_UI_FIXTURE === '1'
const FixtureBackground =
  import.meta.env.VITE_UI_FIXTURE === '1'
    ? defineAsyncComponent(() => import('@/v2/views/student/PvTodayView.vue'))
    : null
const fixturePost = computed(() =>
  import.meta.env.VITE_UI_FIXTURE === '1'
    ? FIXTURE_FEED_POSTS.find((post) => post.id === id.value)
    : undefined,
)
const id = computed(() => Number(route.params.id))
const isPublic = computed(() => route.name === 'public-board-detail')
const authenticated = computed(() => auth.isAuthenticated && !isPublic.value)
const canModerate = computed(() => authenticated.value && auth.isCouncilAuthority)
const board = ref<BoardDetail | null>(null)
const error = ref('')
const unavailable = ref(false)
const loading = ref(true)
const fixtureOverlay = computed(() => fixture && ['#menu', '#lightbox'].includes(route.hash))
const frame = computed(() => (isPublic.value ? 'main' : PvSheet))
const frameProps = computed(() => (isPublic.value ? {} : { modelValue: true, title: 'โพสต์' }))
const slide = ref(0)
const zoom = ref<string | null>(null)
const shareView = computed(
  () =>
    router.resolve({
      name: 'board-detail',
      params: { id: route.params.id },
      query: route.query,
      hash: route.hash,
    }).fullPath,
)
const isVote = computed(() => board.value?.board_type === 'vote')
const canReply = computed(() =>
  Boolean(board.value?.allow_comments && board.value.status === 'active' && !isVote.value),
)
const body = ref('')
const file = ref<File | null>(null)
const parent = ref<BoardComment | null>(null)
const replyInput = ref<HTMLInputElement | null>(null)
const comments = ref<HTMLElement | null>(null)
const posting = ref(false)
const attachmentRetry = ref<{ commentId: number; file: File } | null>(null)
const commentError = ref('')
const action = ref<
  | { type: 'report' | 'hide-comment'; comment: BoardComment }
  | { type: 'hide-board' | 'remove-cover' }
  | null
>(null)
const actionReason = ref('')
const reportReason = ref<ReportReason | ''>('')
const actionError = ref('')
const acting = ref(false)
const coverEditing = ref(false)
const coverFiles = ref<File[]>([])
const coverPending = ref(false)
const remainingCoverSlots = computed(() => {
  const count = board.value?.cover_images?.length ?? (board.value?.cover_image ? 1 : 0)
  return Math.max(0, BOARD_MAX_IMAGES - count)
})
let request = 0
const reasons = REPORT_REASONS.map((value) => ({ value, label: REPORT_REASON_LABELS[value] }))
const modalTitle = computed(() => {
  switch (action.value?.type) {
    case 'report':
      return 'รายงานความคิดเห็น'
    case 'hide-comment':
      return 'ซ่อนความคิดเห็น'
    case 'hide-board':
      return 'ซ่อนบอร์ดจากสาธารณะ'
    default:
      return 'ลบรูปปกนี้?'
  }
})

async function load(initial = true) {
  const token = ++request
  const boardId = id.value
  if (initial) {
    loading.value = true
    error.value = ''
    unavailable.value = false
  }
  try {
    if (!Number.isSafeInteger(boardId) || boardId < (fixture ? 0 : 1)) {
      unavailable.value = true
      return
    }
    const data =
      import.meta.env.VITE_UI_FIXTURE === '1' && fixturePost.value
        ? fixtureBoard(fixturePost.value)
        : authenticated.value
          ? await getBoard(boardId, true)
          : await getPublicBoard(boardId, true)
    if (token !== request) return
    if (
      !data ||
      data.id !== boardId ||
      !Array.isArray(data.comments) ||
      !Array.isArray(data.choices)
    ) {
      throw new Error('ข้อมูลโพสต์ไม่ถูกต้อง')
    }
    board.value = data
    if (initial && authenticated.value && !fixture) void notifications.read({ board_id: boardId })
    if (route.hash === '#lightbox' && initial)
      zoom.value =
        fixturePost.value?.pics[slide.value] ?? boardPhotos(data)[slide.value]?.full ?? null
  } catch (err) {
    if (token !== request) return
    if (httpStatus(err) === 404 && initial) {
      if (authenticated.value) await goUnavailable(router, 'board')
      else unavailable.value = true
    } else if (initial) error.value = errorMessage(err, 'โหลดโพสต์ไม่สำเร็จ')
    else showToast(errorMessage(err, 'อัปเดตข้อมูลโพสต์ไม่สำเร็จ'))
  } finally {
    if (token === request && initial) {
      loading.value = false
      if (route.hash === '#comments') {
        await nextTick()
        comments.value?.scrollIntoView?.({ block: 'nearest' })
      }
    }
  }
}

watch(
  [id, authenticated, () => auth.user?.id],
  () => {
    board.value = null
    body.value = ''
    file.value = null
    parent.value = null
    attachmentRetry.value = null
    commentError.value = ''
    zoom.value = null
    action.value = null
    coverEditing.value = false
    coverFiles.value = []
    const savedSlide = window.history.state?.piriBoardSlide
    slide.value = Number.isSafeInteger(savedSlide) ? Math.max(0, savedSlide) : 0
    void load()
    if (authenticated.value && !fixture && Number.isSafeInteger(id.value) && id.value > 0)
      void bookmarks.load(id.value)
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  ++request
})

function login() {
  void router.push({ name: 'login', query: { redirect: shareView.value } })
}

function focusComment(comment?: BoardComment) {
  if (!canReply.value || !authenticated.value) {
    comments.value?.scrollIntoView?.({ block: 'nearest' })
    return
  }
  parent.value = comment ?? null
  replyInput.value?.focus()
}

async function attachComment(created: { commentId: number; file: File }) {
  await uploadMedia('board_comment', created.commentId, await compressImages([created.file]))
}

async function postComment() {
  const boardId = board.value?.id
  if (
    !boardId ||
    !canReply.value ||
    !authenticated.value ||
    posting.value ||
    !body.value.trim() ||
    attachmentRetry.value
  )
    return
  posting.value = true
  commentError.value = ''
  const attachment = file.value
  try {
    const created = await addComment(boardId, body.value.trim(), parent.value?.id)
    if (id.value !== boardId) return
    body.value = ''
    file.value = null
    parent.value = null
    if (attachment) {
      try {
        await attachComment({ commentId: created.id, file: attachment })
      } catch (err) {
        if (id.value !== boardId) return
        attachmentRetry.value = { commentId: created.id, file: attachment }
        commentError.value =
          'ส่งความคิดเห็นแล้ว แต่แนบรูปไม่สำเร็จ · ' + errorMessage(err, 'กรุณาลองอีกครั้ง')
      }
    }
    if (id.value === boardId) await load(false)
  } catch (err) {
    if (id.value === boardId) commentError.value = errorMessage(err, 'ส่งความคิดเห็นไม่สำเร็จ')
  } finally {
    posting.value = false
  }
}

async function retryCommentPhoto() {
  if (!attachmentRetry.value || posting.value) return
  const boardId = id.value
  posting.value = true
  try {
    await attachComment(attachmentRetry.value)
    if (id.value !== boardId) return
    attachmentRetry.value = null
    commentError.value = ''
    await load(false)
  } catch (err) {
    if (id.value === boardId) commentError.value = errorMessage(err, 'แนบรูปไม่สำเร็จ')
  } finally {
    posting.value = false
  }
}

function openAction(next: NonNullable<typeof action.value>) {
  actionReason.value = ''
  reportReason.value = ''
  actionError.value = ''
  action.value = next
}

async function confirmAction() {
  const job = action.value
  const item = board.value
  if (!job || !item || !authenticated.value || acting.value) return
  const reason = actionReason.value.trim()
  acting.value = true
  actionError.value = ''
  try {
    if (
      job.type === 'report' &&
      reportReason.value &&
      (job.comment.user_id == null || job.comment.user_id !== auth.user?.id)
    ) {
      await reportComment(item.id, job.comment.id, {
        reason: reportReason.value,
        detail: reason || undefined,
      })
      showToast('ส่งรายงานแล้ว')
    } else if (job.type === 'hide-comment' && canModerate.value && reason) {
      await hideComment(item.id, job.comment.id, reason)
      if (id.value === item.id) await load(false)
    } else if (job.type === 'hide-board' && canModerate.value && reason) {
      await hideBoard(item.id, reason)
      if (id.value === item.id) void router.replace({ name: 'boards' })
    } else if (job.type === 'remove-cover' && item.cover_editable) {
      const target = item.cover_images?.[slide.value] ?? item.cover_image
      if (!target) return
      await deleteMedia('board', item.id, target.id)
      if (item.cover_images?.length) {
        item.cover_images = item.cover_images.filter((img) => img.id !== target.id)
        item.cover_image = item.cover_images[0] ?? null
        slide.value = Math.min(slide.value, Math.max(0, item.cover_images.length - 1))
      } else {
        item.cover_image = null
      }
    } else return
    if (id.value === item.id) action.value = null
  } catch (err) {
    if (id.value === item.id) actionError.value = errorMessage(err, 'ดำเนินการไม่สำเร็จ')
  } finally {
    acting.value = false
  }
}

async function saveCover() {
  const item = board.value
  if (!authenticated.value || !item?.cover_editable || !coverFiles.value.length || coverPending.value)
    return
  coverPending.value = true
  try {
    const uploaded = [...(item.cover_images ?? (item.cover_image ? [item.cover_image] : []))]
    while (coverFiles.value.length > 0) {
      const batch = coverFiles.value.slice(0, 10)
      const result = await uploadMedia('board', item.id, await compressImages(batch))
      uploaded.push(...result.items)
      coverFiles.value = coverFiles.value.slice(batch.length)
    }
    item.cover_images = uploaded
    item.cover_image = uploaded[0] ?? null
    if (id.value === item.id) {
      coverFiles.value = []
      coverEditing.value = false
    }
  } catch (err) {
    showToast(errorMessage(err, 'บันทึกรูปไม่สำเร็จ'))
  } finally {
    coverPending.value = false
  }
}

async function saveBookmark() {
  try {
    const saved = await bookmarks.toggle(id.value)
    if (saved !== undefined)
      showToast(saved ? 'เก็บไว้ใน ของฉัน → บันทึกไว้' : 'นำออกจากรายการแล้ว')
  } catch (err) {
    showToast(errorMessage(err, 'บันทึกโพสต์ไม่สำเร็จ'))
  }
}

function skipCommentPhoto() {
  attachmentRetry.value = null
  commentError.value = ''
}

function closeAction() {
  if (!acting.value) action.value = null
}

function close() {
  backFromBoard(router, isPublic.value ? 'landing' : 'boards')
}
</script>

<template>
  <component :is="FixtureBackground" v-if="FixtureBackground" />
  <header v-if="isPublic" class="pv-public-board">
    <div class="row titlebar">
      <RouterLink :to="{ name: 'landing' }" aria-label="PIRIvoice"
        ><PvIcon name="logo"
      /></RouterLink>
      <RouterLink class="primary end" :to="{ name: 'login', query: { redirect: shareView } }"
        >เข้าสู่ระบบ</RouterLink
      >
    </div>
  </header>
  <component
    :is="frame"
    v-if="!fixtureOverlay"
    v-bind="frameProps"
    :class="isPublic ? 'pv-public-board' : undefined"
    @update:model-value="close"
  >
    <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดโพสต์…" />
    <PvEmpty v-else-if="unavailable" :message="unavailableMessage('board')" />
    <PvEmpty v-else-if="error" mode="error" :message="error" @retry="load()" />
    <template v-else-if="board">
      <PvBoardCard
        :key="id"
        v-model:slide="slide"
        :board="board"
        :fixture="fixturePost"
        full
        :authenticated="authenticated"
        :moderator="canModerate"
        :can-comment="!isVote && board.allow_comments"
        :saved="bookmarks.ids.has(id)"
        :saving="bookmarks.loading.value || bookmarks.pending.has(id)"
        @open="focusComment()"
        @login="login"
        @zoom="zoom = $event"
        @save="saveBookmark"
        @hide="openAction({ type: 'hide-board' })"
      >
        <PvBoardPoll
          v-if="isVote"
          :board="board"
          :authenticated="authenticated"
          :illustrate="Boolean(fixturePost?.poll?.withArt)"
          @refresh="load(false)"
          @login="login"
        />
      </PvBoardCard>
      <div v-if="authenticated && board.cover_editable" class="row pv-cover-tools">
        <button
          v-if="remainingCoverSlots > 0 || coverEditing"
          type="button"
          class="light"
          :disabled="coverPending"
          @click="coverEditing = !coverEditing"
        >
          {{ coverEditing ? 'ยกเลิก' : 'เพิ่มรูปภาพ' }}
        </button>
        <template v-if="coverEditing">
          <PvAttachmentPicker
            v-model:files="coverFiles"
            multiple
            :max-files="remainingCoverSlots"
            :disabled="coverPending"
          />
          <button
            type="button"
            class="primary"
            :disabled="!coverFiles.length || coverPending"
            @click="saveCover"
          >
            บันทึกรูป
          </button>
        </template>
        <button
          v-if="(board.cover_images?.length || board.cover_image) && !coverEditing"
          type="button"
          class="light"
          :disabled="coverPending"
          @click="openAction({ type: 'remove-cover' })"
        >
          {{ (board.cover_images?.length ?? 0) > 1 ? 'ลบรูปนี้' : 'ลบรูปปก' }}
        </button>
      </div>
      <section v-if="!isVote" :class="{ paper: isPublic }">
        <hr ref="comments" />
        <h2 v-if="isPublic">ความคิดเห็น</h2>
        <button v-if="isPublic && canReply" type="button" class="light sp" @click="login">
          เข้าสู่ระบบเพื่อแสดงความคิดเห็น
        </button>
        <PvNote v-if="!canReply">โพสต์นี้ปิดรับความคิดเห็น</PvNote>
        <div v-if="board.comments.length" class="comments">
          <PvBoardComment
            v-for="comment in board.comments"
            :key="comment.id"
            :comment="comment"
            :board-id="id"
            :authenticated="authenticated"
            :viewer-id="auth.user?.id"
            :can-reply="canReply && authenticated"
            :moderator="canModerate"
            :fixture="fixture"
            @reply="focusComment"
            @report="openAction({ type: 'report', comment: $event })"
            @hide="openAction({ type: 'hide-comment', comment: $event })"
            @zoom="zoom = $event"
            @login="login"
          />
        </div>
        <form v-if="canReply && authenticated" class="replybox" @submit.prevent="postComment">
          <div v-if="parent" class="row muted">
            <span class="grow">ตอบกลับ {{ parent.commenter_name || 'ผู้ใช้' }}</span>
            <button class="ic" type="button" aria-label="ยกเลิกการตอบ" @click="parent = null">
              <PvIcon name="x" />
            </button>
          </div>
          <div v-if="attachmentRetry" class="row">
            <button type="button" class="light" :disabled="posting" @click="retryCommentPhoto">
              ลองแนบรูปอีกครั้ง
            </button>
            <button type="button" :disabled="posting" @click="skipCommentPhoto">ข้ามรูปนี้</button>
          </div>
          <div v-else class="row">
            <PvAttachmentPicker v-model="file" compact :disabled="posting" />
            <input
              ref="replyInput"
              v-model="body"
              class="grow"
              aria-label="เขียนความคิดเห็น"
              placeholder="เขียนความคิดเห็น…"
              maxlength="1000"
              :disabled="posting"
            />
            <button
              class="ic"
              type="submit"
              aria-label="ส่งความคิดเห็น"
              :disabled="posting || !body.trim()"
            >
              <PvIcon name="send" />
            </button>
          </div>
          <small
            >ตอบในชื่อ {{ fixture ? 'ต้นกล้า' : auth.user?.full_name }} ·
            ชื่อและรูปจะแสดงบนโพสต์</small
          >
          <small v-if="commentError" class="red" role="alert">{{ commentError }}</small>
        </form>
      </section>
      <PvToast v-if="isPublic" :message="toastMessage" />
    </template>
  </component>
  <div v-else-if="fixture && board && route.hash === '#menu'" hidden>
    <PvBoardCard :board="board" :fixture="fixturePost" :authenticated="authenticated" open-menu />
  </div>

  <PvLightbox :src="zoom" @close="zoom = null" />
  <PvSheet :model-value="Boolean(action)" :title="modalTitle" @update:model-value="closeAction">
    <form id="pv-board-action" @submit.prevent="confirmAction">
      <template v-if="action?.type === 'report'">
        <PvField
          v-model="reportReason"
          kind="select"
          label="เหตุผล"
          :options="[{ value: '', label: 'เลือกเหตุผล' }, ...reasons]"
        />
        <PvField
          v-model="actionReason"
          kind="area"
          label="รายละเอียดเพิ่มเติม (ถ้ามี)"
          :maxlength="500"
        />
      </template>
      <PvField
        v-else-if="action?.type !== 'remove-cover'"
        v-model="actionReason"
        label="เหตุผลที่ซ่อน"
        :maxlength="200"
      />
      <PvNote v-else>รูปปกจะถูกนำออกจากโพสต์</PvNote>
      <small v-if="actionError" role="alert" class="red">{{ actionError }}</small>
    </form>
    <template #footer>
      <button type="button" class="light" :disabled="acting" @click="action = null">ยกเลิก</button>
      <button
        type="submit"
        form="pv-board-action"
        class="primary grow"
        :disabled="
          acting ||
          (action?.type === 'report'
            ? !reportReason
            : action?.type !== 'remove-cover' && !actionReason.trim())
        "
      >
        ยืนยัน
      </button>
    </template>
  </PvSheet>
</template>

<style scoped>
.pv-public-board {
  max-width: 660px;
  margin: auto;
  padding: 12px;
}
.pv-cover-tools {
  flex-wrap: wrap;
  margin-block: 12px;
}
</style>
