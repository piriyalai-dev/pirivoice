<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  cancelIssue,
  createComment,
  deleteComment,
  getIssue,
  getIssueImages,
  updateComment,
} from '@/services/issue'
import { createBookmark, deleteBookmark, getBookmarkStatus } from '@/services/bookmark'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import { goUnavailable } from '@/router/unavailable'
import type { ApiError } from '@/services/api'
import { fmtDateTime } from '@/datetime'
import {
  MAIN_CATEGORY_LABELS,
  subcategoryLabel,
  type Issue,
  type IssueComment,
  type IssueImage,
  type IssueImagesResponse,
} from '@/types/issue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvToast from '@/v2/primitives/PvToast.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import PvIssueImages from './PvIssueImages.vue'
import {
  canCancelIssue,
  canCommentIssue,
  canEditIssue,
  isFromReceivedQueue,
  selectBackQuery,
  selectQueueBackQuery,
  shouldWarnRealName,
} from './issueAccess'
import { buildIssueTimeline } from './issueTimeline'
import {
  errorMessage,
  issueDestinationLabel,
  issueDueLabel,
  issueLevelLabel,
  issueStatusLabel,
  issueStatusTag,
} from './issuePresentation'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const { showToast, toastMessage } = usePvToast()

const FixtureMyIssuesBg =
  import.meta.env.VITE_UI_FIXTURE === '1'
    ? defineAsyncComponent(() => import('@/v2/views/me/PvMeHub.vue'))
    : null
const FixtureQueueBg =
  import.meta.env.VITE_UI_FIXTURE === '1'
    ? defineAsyncComponent(() => import('@/v2/views/issues/PvReceivedIssuesView.vue'))
    : null
const fromReceived = computed(() => isFromReceivedQueue(route.query as Record<string, unknown>))
const FixtureBackground = computed(() => (fromReceived.value ? FixtureQueueBg : FixtureMyIssuesBg))
const id = computed(() => Number(route.params.id))
const issue = ref<Issue | null>(null)
const loading = ref(true)
const loadError = ref('')
const images = ref<IssueImage[]>([])
const imagesError = ref('')
const commentBody = ref('')
const sending = ref(false)
const bookmarked = ref(false)
const bookmarkId = ref<number | null>(null)
const bookmarkBusy = ref(false)

const cancelOpen = ref(false)
const cancelReason = ref('')
const cancelling = ref(false)
const editComment = ref<{ id: number; body: string } | null>(null)
const deleteCommentTarget = ref<IssueComment | null>(null)

const viewer = computed(() => {
  if (import.meta.env.VITE_UI_FIXTURE === '1') {
    return { id: fromReceived.value ? 11 : 21, isAdmin: false }
  }
  if (auth.user) return { id: auth.user.id, isAdmin: auth.isAdmin }
  return null
})
const closed = computed(() => (issue.value ? !canCommentIssue(issue.value) : true))
const editable = computed(() => Boolean(issue.value && canEditIssue(issue.value, viewer.value)))
const cancellable = computed(() =>
  Boolean(issue.value && canCancelIssue(issue.value, viewer.value)),
)
const warnRealName = computed(() =>
  Boolean(issue.value && shouldWarnRealName(issue.value, viewer.value)),
)
const timeline = computed(() => (issue.value ? buildIssueTimeline(issue.value) : []))
const completedSteps = computed(
  () => issue.value?.steps?.filter((step) => step.is_completed).length ?? 0,
)
const comments = computed(() => issue.value?.comments ?? [])
const backQuery = computed(() => selectBackQuery(route.query as Record<string, unknown>))
const queueReturnQuery = computed(() =>
  selectQueueBackQuery(route.query as Record<string, unknown>),
)
const commentAsName = computed(
  () => auth.user?.full_name || (import.meta.env.VITE_UI_FIXTURE === '1' ? 'ต้นกล้า' : 'ของคุณ'),
)

function closeSheet() {
  if (fromReceived.value) {
    void router.push({ name: 'received-issues', query: queueReturnQuery.value })
    return
  }
  void router.push({ name: 'my-issues', query: backQuery.value })
}

async function loadImages() {
  if (!issue.value) return
  imagesError.value = ''
  try {
    if (import.meta.env.VITE_UI_FIXTURE === '1') {
      const fixture = await import('@/v2/fixtures/issueReference')
      images.value = fixture.FIXTURE_ISSUE_IMAGES.items
    } else {
      const res: IssueImagesResponse = await getIssueImages(issue.value.id)
      images.value = res.items
    }
  } catch (cause) {
    imagesError.value = errorMessage(cause, 'โหลดรูปหลักฐานไม่สำเร็จ')
  }
}

async function loadBookmark() {
  if (!issue.value || import.meta.env.VITE_UI_FIXTURE === '1') return
  try {
    const status = await getBookmarkStatus('issue', issue.value.id)
    bookmarked.value = status.bookmarked
    bookmarkId.value = status.bookmark_id
  } catch {
    /* กดบันทึกซ้ำได้เพราะ POST idempotent */
  }
}

async function toggleBookmark() {
  if (!issue.value || bookmarkBusy.value) return
  bookmarkBusy.value = true
  const previous = bookmarked.value
  bookmarked.value = !previous
  try {
    if (bookmarked.value) {
      const created = await createBookmark('issue', issue.value.id)
      bookmarkId.value = created.id
    } else if (bookmarkId.value !== null) {
      await deleteBookmark(bookmarkId.value)
      bookmarkId.value = null
    }
    showToast(bookmarked.value ? 'บันทึกเรื่องไว้แล้ว' : 'เลิกบันทึกเรื่องนี้แล้ว')
  } catch (cause) {
    bookmarked.value = previous
    showToast(errorMessage(cause, 'บันทึกไม่สำเร็จ'))
  } finally {
    bookmarkBusy.value = false
  }
}

async function load() {
  if (!Number.isFinite(id.value)) {
    loading.value = false
    loadError.value = 'รหัสเรื่องไม่ถูกต้อง'
    return
  }
  loading.value = true
  loadError.value = ''
  try {
    if (import.meta.env.VITE_UI_FIXTURE === '1') {
      const fixture = await import('@/v2/fixtures/issueReference')
      const found = fixture.fixtureIssue(id.value)
      if (!found) throw new Error('ไม่พบเรื่องนี้')
      issue.value = found
    } else {
      issue.value = await getIssue(id.value)
      if (auth.isAuthenticated) {
        void notifications.read({ entity_type: 'issue', entity_id: id.value })
      }
    }
    void loadImages()
    void loadBookmark()
  } catch (cause) {
    if (cause instanceof Error && (cause as ApiError).status === 404) {
      await goUnavailable(router, 'issue')
      return
    }
    if (!issue.value) loadError.value = errorMessage(cause, 'โหลดเรื่องนี้ไม่สำเร็จ')
  } finally {
    loading.value = false
  }
}

function openCancel() {
  cancelReason.value = ''
  cancelOpen.value = true
}

async function confirmCancel() {
  if (!issue.value || cancelling.value) return
  cancelling.value = true
  try {
    await cancelIssue(issue.value.id, cancelReason.value.trim() || undefined)
    cancelOpen.value = false
    showToast('ยกเลิกเรื่องแล้ว')
    await load()
  } catch (cause) {
    showToast(errorMessage(cause, 'ยกเลิกเรื่องไม่สำเร็จ'))
  } finally {
    cancelling.value = false
  }
}

async function sendComment() {
  if (!issue.value || sending.value || !commentBody.value.trim()) return
  sending.value = true
  try {
    await createComment(issue.value.id, commentBody.value.trim())
    commentBody.value = ''
    await load()
  } catch (cause) {
    showToast(errorMessage(cause, 'ส่งความคิดเห็นไม่สำเร็จ'))
  } finally {
    sending.value = false
  }
}

function startEditComment(comment: IssueComment) {
  editComment.value = { id: comment.id, body: comment.body }
}

async function confirmEditComment() {
  if (!issue.value || !editComment.value || !editComment.value.body.trim()) return
  const target = editComment.value
  try {
    await updateComment(issue.value.id, target.id, target.body.trim())
    editComment.value = null
    showToast('แก้ไขความคิดเห็นแล้ว')
    await load()
  } catch (cause) {
    showToast(errorMessage(cause, 'แก้ไขความคิดเห็นไม่สำเร็จ'))
  }
}

function openDeleteComment(comment: IssueComment) {
  deleteCommentTarget.value = comment
}

async function confirmDeleteComment() {
  if (!issue.value || !deleteCommentTarget.value) return
  const target = deleteCommentTarget.value
  try {
    await deleteComment(issue.value.id, target.id)
    deleteCommentTarget.value = null
    showToast('ลบความคิดเห็นแล้ว')
    await load()
  } catch (cause) {
    showToast(errorMessage(cause, 'ลบความคิดเห็นไม่สำเร็จ'))
  }
}

onMounted(load)
</script>

<template>
  <component
    :is="FixtureBackground"
    v-if="FixtureBackground"
    v-bind="fromReceived ? {} : { initialTab: 'issues' }"
  />
  <PvToast :message="toastMessage" />

  <PvSheet
    :model-value="true"
    :title="issue ? `เรื่อง #${issue.id}` : 'รายละเอียดเรื่อง'"
    @update:model-value="!$event && closeSheet()"
  >
    <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดเรื่อง…" />
    <PvEmpty v-else-if="loadError" mode="error" :message="loadError" @retry="load" />

    <template v-else-if="issue">
      <div class="row">
        <span class="tag" :class="issueStatusTag(issue.status)">
          {{ issueStatusLabel(issue.status) }}
        </span>
        <span class="muted grow">{{ issueDestinationLabel(issue.requested_destination) }}</span>
        <PvButton
          variant="ic"
          :icon="bookmarked ? 'save' : 'save'"
          :selected="bookmarked"
          :disabled="bookmarkBusy"
          :aria-label="bookmarked ? 'เลิกบันทึกไว้' : 'บันทึกไว้'"
          @click="toggleBookmark"
        />
      </div>

      <h2 class="ticketTitle">{{ issue.title }}</h2>
      <small>
        {{ MAIN_CATEGORY_LABELS[issue.main_category] }} /
        {{ subcategoryLabel(issue.main_category, issue.category) }}
        · {{ issue.room_name || issueLevelLabel(issue.current_level) }}
      </small>
      <p class="detailtext sp">{{ issue.description }}</p>

      <PvIssueImages
        :images="images"
        :has-assignee="Boolean(issue.current_assignee_id)"
        @refresh="loadImages"
      />
      <p v-if="imagesError" class="red" role="alert">
        {{ imagesError }}
        <PvButton variant="textbtn" @click="loadImages">ลองใหม่</PvButton>
      </p>
      <img
        v-if="!images.length && issue.image_url"
        :src="issue.image_url"
        alt="ภาพประกอบที่แนบมากับเรื่อง"
        class="legacy-image"
      />

      <small class="sp">
        ผู้แจ้ง ·
        {{ issue.is_anonymous ? 'ซ่อนชื่อ' : issue.reporter_name || 'ไม่ระบุชื่อ' }}
      </small>

      <PvNote class="sp">
        <b>{{ issueLevelLabel(issue.current_level) }}</b>
        <br />
        <template v-if="issue.current_assignee_name">
          {{ issue.current_assignee_name }} ·
        </template>
        {{ issueDueLabel(issue) }}
      </PvNote>

      <div v-if="editable || cancellable" class="row sp">
        <PvButton
          v-if="editable"
          icon="edit"
          data-testid="issue-edit-button"
          @click="router.push({ name: 'issue-edit', params: { id: issue.id }, query: backQuery })"
        >
          แก้ไขเรื่อง
        </PvButton>
        <PvButton
          v-if="cancellable"
          variant="textbtn"
          data-testid="issue-cancel-button"
          @click="openCancel"
        >
          ยกเลิกเรื่อง
        </PvButton>
      </div>

      <PvButton
        v-if="issue.published_board_id"
        variant="light"
        wide
        icon="out"
        class="sp"
        @click="router.push({ name: 'board-detail', params: { id: issue.published_board_id } })"
      >
        เปิดโพสต์ที่อนุมัติแล้ว
      </PvButton>

      <div v-if="issue.steps && issue.steps.length" class="opscard">
        <div class="row">
          <b class="grow">ขั้นตอนการดำเนินงาน</b>
          <span>{{ completedSteps }}/{{ issue.steps.length }}</span>
        </div>
        <label v-for="step in issue.steps" :key="step.id" class="step">
          <input type="checkbox" :checked="step.is_completed" disabled />
          <span>
            {{ step.step_title }}
            <small v-if="step.step_detail"> · {{ step.step_detail }}</small>
          </span>
        </label>
      </div>

      <hr />
      <h3>ประวัติการดำเนินงาน</h3>
      <ol v-if="timeline.length" class="history" style="margin-top: 6px; margin-bottom: 26px">
        <li v-for="entry in timeline" :key="entry.key" :title="fmtDateTime(entry.at)">
          {{ entry.note || entry.label }}
        </li>
      </ol>
      <p v-else class="muted">ไม่มีประวัติ</p>

      <hr />
      <h3 class="space">ความคิดเห็น ({{ comments.length }})</h3>
      <div v-if="comments.length" class="comments">
        <div v-for="comment in comments" :key="comment.id" class="comment">
          <div class="row">
            <b class="grow">{{ comment.commenter_name || 'ไม่ระบุชื่อ' }}</b>
            <small>{{ fmtDateTime(comment.created_at) }}</small>
            <template v-if="comment.user_id === auth.user?.id && !closed">
              <PvButton
                variant="textbtn"
                icon="edit"
                aria-label="แก้ไขความคิดเห็นนี้"
                @click="startEditComment(comment)"
              />
              <PvButton
                variant="textbtn"
                aria-label="ลบความคิดเห็นนี้"
                @click="openDeleteComment(comment)"
              >
                ลบ
              </PvButton>
            </template>
          </div>
          <p>{{ comment.body }}</p>
          <small v-if="comment.updated_at">แก้ไข · {{ fmtDateTime(comment.updated_at) }}</small>
        </div>
      </div>

      <PvNote v-if="warnRealName" tone="private" class="space">
        ถ้าตอบกลับ ชื่อจริงของคุณจะแสดงพร้อมความคิดเห็น
      </PvNote>

      <form v-if="!closed" class="replybox" @submit.prevent="sendComment">
        <div class="row">
          <PvIcon name="photo" icon-class="muted" />
          <input
            v-model="commentBody"
            type="text"
            placeholder="เขียนความคิดเห็น..."
            aria-label="เขียนความคิดเห็น"
            :maxlength="1000"
          />
          <PvButton
            variant="ic"
            icon="send"
            type="submit"
            :disabled="sending || !commentBody.trim()"
            data-testid="comment-send"
            aria-label="ส่งความคิดเห็น"
          />
        </div>
        <small class="muted">
          ตอบในชื่อ
          {{ commentAsName }}
          · ช่องนี้เป็นข้อความ ไม่รองรับการแนบรูป
        </small>
      </form>
      <p v-else class="muted">เรื่องนี้ปิดแล้ว — ยังอ่านความคิดเห็นได้แต่ไม่สามารถตอบกลับได้</p>
    </template>
  </PvSheet>

  <!-- ยืนยันยกเลิกเรื่อง -->
  <PvSheet v-model="cancelOpen" :title="`ยกเลิกเรื่อง #${issue?.id ?? ''}`">
    <p>กันส่งผิดหรือไม่ต้องการแล้ว — เมื่อยกเลิกแล้วจะกู้คืนไม่ได้</p>
    <PvField v-model="cancelReason" kind="area" label="เหตุผล (ไม่บังคับ)" :maxlength="500" />
    <template #footer>
      <PvButton :disabled="cancelling" @click="cancelOpen = false">กลับไป</PvButton>
      <PvButton
        variant="primary"
        :disabled="cancelling"
        data-testid="confirm-cancel"
        @click="confirmCancel"
      >
        {{ cancelling ? 'กำลังยกเลิก…' : 'ยกเลิกเรื่อง' }}
      </PvButton>
    </template>
  </PvSheet>

  <!-- แก้ไขความคิดเห็น -->
  <PvSheet
    :model-value="Boolean(editComment)"
    title="แก้ไขความคิดเห็น"
    @update:model-value="!$event && (editComment = null)"
  >
    <PvField
      v-if="editComment"
      v-model="editComment.body"
      kind="area"
      label="ข้อความ"
      :maxlength="1000"
    />
    <template #footer>
      <PvButton @click="editComment = null">ยกเลิก</PvButton>
      <PvButton variant="primary" @click="confirmEditComment">บันทึก</PvButton>
    </template>
  </PvSheet>

  <!-- ลบความคิดเห็น -->
  <PvSheet
    :model-value="Boolean(deleteCommentTarget)"
    title="ลบความคิดเห็นนี้?"
    @update:model-value="!$event && (deleteCommentTarget = null)"
  >
    <p>ความคิดเห็นของคุณจะถูกลบถาวร</p>
    <template #footer>
      <PvButton @click="deleteCommentTarget = null">ยกเลิก</PvButton>
      <PvButton variant="primary" @click="confirmDeleteComment">ลบ</PvButton>
    </template>
  </PvSheet>
</template>

<style scoped>
.comments {
  display: grid;
  gap: 12px;
  margin-top: 8px;
}
.comment {
  border-bottom: 1px solid var(--pv-line);
  padding-bottom: 10px;
}
.comment:last-child {
  border-bottom: 0;
}
.comment p {
  margin: 6px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.history {
  margin-top: 6px;
  margin-bottom: 26px;
}
.legacy-image {
  max-width: 100%;
  border-radius: 12px;
  border: 1px solid var(--pv-line);
}
</style>
