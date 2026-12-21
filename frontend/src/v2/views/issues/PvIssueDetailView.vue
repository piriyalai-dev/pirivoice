<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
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
  type IssueImageLimits,
} from '@/types/issue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvToast from '@/v2/primitives/PvToast.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import PvIssueAttachments from './PvIssueAttachments.vue'
import PvCaseAction from './PvCaseAction.vue'
import { submitCaseCommand, type CasePanel, type CaseCommand } from './casework'
import PvIssueImages from './PvIssueImages.vue'
import {
  casePermissions,
  canDeleteProgress,
  type QueueActorContext,
  canCancelIssue,
  canCommentIssue,
  canEditIssue,
  isFromReceivedQueue,
  selectBackQuery,
  selectQueueBackQuery,
  shouldWarnRealName,
} from './issueAccess'
import { queueStatusLabel } from './receivedQueue'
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

const fixtureActor = ref<QueueActorContext | null>(null)
const fixtureNow = ref<number>()
const fixtureName = ref('')
const viewer = computed<QueueActorContext | null>(() => {
  if (import.meta.env.VITE_UI_FIXTURE === '1') return fixtureActor.value
  if (!auth.user) return null
  return {
    id: auth.user.id,
    isAdmin: auth.isAdmin,
    roles: auth.roles,
    canReceiveIssues: auth.hasPermission('RECEIVE_ISSUES'),
    isCouncilAuthority: auth.isCouncilAuthority,
    receiveRoomIds: auth.roles.flatMap((role) =>
      role.room_id && role.permissions.includes('RECEIVE_ISSUES') ? [role.room_id] : [],
    ),
  }
})
const permissions = computed(() => issue.value && casePermissions(issue.value, viewer.value))
const panel = ref<CasePanel | null>(null)
const busy = ref(false)
const actionError = ref('')
const stepTitle = ref('')
const stepDetail = ref('')
const files = ref<File[]>([])
const limits = ref<IssueImageLimits>()
const removing = ref<IssueImage>()
const progressCount = computed(
  () => images.value.filter((image) => image.kind === 'progress').length,
)
const slotsLeft = computed(() => {
  const limit = limits.value
  if (!limit) return 0
  return Math.max(
    0,
    Math.min(limit.max_per_request, Math.min(3, limit.max_progress) - progressCount.value),
  )
})
const heading = computed(() => {
  if (!issue.value) return 'รายละเอียดเรื่อง'
  const label =
    panel.value &&
    {
      accept: 'รับเรื่อง',
      countdown: 'แก้เวลานับถอยหลัง',
      escalate: 'ส่งต่อ',
      resolve: 'ปิดเรื่อง',
      reject: 'ปฏิเสธเรื่อง',
      destination: 'เปลี่ยนปลายทาง',
      approve: 'ตรวจคำขอเผยแพร่',
      remove: 'ลบรูปความคืบหน้า',
    }[panel.value]
  if (panel.value === 'approve' && label) return label
  return `${label || 'เรื่อง'} #${issue.value.id}`
})
function openPanel(next: CasePanel | null, image?: IssueImage) {
  if (busy.value) return
  removing.value = image
  actionError.value = ''
  panel.value = next
}
function canRemove(image: IssueImage) {
  return Boolean(issue.value && canDeleteProgress(issue.value, image, viewer.value))
}
function allowed(command: CaseCommand) {
  if (!issue.value || !permissions.value) return false
  if (command.kind === 'remove')
    return images.value.some((image) => image.id === command.imageId && canRemove(image))
  if (!permissions.value[command.kind]) return false
  if (command.kind === 'complete')
    return issue.value.steps?.some((step) => step.id === command.stepId && !step.is_completed)
  if (command.kind === 'step') return command.title.length > 0 && command.title.length <= 200
  if (command.kind === 'progress')
    return command.files.length > 0 && command.files.length <= slotsLeft.value
  return true
}
async function run(command: CaseCommand) {
  if (
    !issue.value ||
    busy.value ||
    cancelling.value ||
    sending.value ||
    loading.value ||
    loadError.value ||
    !allowed(command)
  )
    return
  if (import.meta.env.VITE_UI_FIXTURE === '1') {
    actionError.value = 'โหมดตรวจภาพเท่านั้น'
    return
  }
  const target = issue.value
  const previousCount = progressCount.value
  const previousSteps = target.steps?.length ?? 0
  busy.value = true
  actionError.value = ''
  try {
    await submitCaseCommand(target, command)
    if (target.id !== id.value) return
    panel.value = null
    if (command.kind === 'step') {
      stepTitle.value = ''
      stepDetail.value = ''
    }
    if (command.kind === 'progress') files.value = []
    await refreshCase()
    if (target.id === id.value && !loadError.value)
      showToast(command.kind === 'approve' ? 'เผยแพร่และปิดเรื่องแล้ว' : 'บันทึกแล้ว')
  } catch (cause) {
    if (target.id !== id.value) return
    actionError.value = errorMessage(cause, 'บันทึกไม่สำเร็จ กรุณาลองใหม่')
    await refreshCase()
    if (target.id !== id.value) return
    // สิทธิ์อาจเปลี่ยนไประหว่างที่ผู้ใช้อื่นรับหรือส่งต่อเรื่อง
    if (
      !allowed(command) ||
      target.requested_destination !== issue.value?.requested_destination ||
      target.current_level !== issue.value.current_level ||
      target.status !== issue.value.status
    ) {
      panel.value = null
    }
    if (command.kind === 'step' && (issue.value.steps?.length ?? 0) > previousSteps) {
      stepTitle.value = ''
      stepDetail.value = ''
      actionError.value = 'มีขั้นตอนใหม่ กรุณาตรวจรายการก่อนเพิ่มอีกครั้ง'
    }
    if (command.kind === 'progress' && progressCount.value > previousCount) {
      files.value = []
      actionError.value = 'จำนวนรูปเปลี่ยนไป กรุณาตรวจรูปที่บันทึกแล้วก่อนอัปโหลดอีกครั้ง'
    }
  } finally {
    if (target.id === id.value) busy.value = false
  }
}
async function refreshCase() {
  const targetId = id.value
  try {
    const latest = await getIssue(targetId, { fresh: true })
    if (targetId !== id.value) return
    if (latest.id !== targetId) throw new Error('ข้อมูลเรื่องไม่ถูกต้อง')
    issue.value = latest
    await loadImages()
  } catch (cause) {
    if (targetId !== id.value) return
    panel.value = null
    loadError.value = errorMessage(cause, 'โหลดสถานะล่าสุดไม่สำเร็จ')
  }
}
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
const commentAsName = computed(() => fixtureName.value || auth.user?.full_name || 'ของคุณ')

function closeSheet() {
  if (fromReceived.value) {
    void router.push({ name: 'received-issues', query: queueReturnQuery.value })
    return
  }
  void router.push({ name: 'my-issues', query: backQuery.value })
}

let imageRequest = 0
async function loadImages() {
  if (!issue.value) return
  const request = ++imageRequest
  imagesError.value = ''
  limits.value = undefined
  try {
    const res =
      import.meta.env.VITE_UI_FIXTURE === '1'
        ? (await import('@/v2/fixtures/issueReference')).FIXTURE_ISSUE_IMAGES
        : await getIssueImages(issue.value.id)
    if (request !== imageRequest) return
    if (!Array.isArray(res.items) || !res.limits) throw new Error('ข้อมูลรูปภาพไม่ครบ')
    images.value = res.items
    limits.value = res.limits
  } catch (cause) {
    if (request !== imageRequest) return
    imagesError.value = errorMessage(cause, 'โหลดรูปหลักฐานไม่สำเร็จ')
  }
}

async function loadBookmark() {
  if (!issue.value || import.meta.env.VITE_UI_FIXTURE === '1') return
  try {
    const target = issue.value.id
    const status = await getBookmarkStatus('issue', target)
    if (target !== id.value) return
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
  const target = id.value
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
      if (target !== id.value) return
      const found = fixture.fixtureIssue(target, fromReceived.value)
      fixtureActor.value = fixture.fixtureActor(fromReceived.value, route.query.fixture)
      fixtureNow.value = fixture.FIXTURE_QUEUE_NOW_MS
      fixtureName.value = fixture.fixtureName(fixtureActor.value.id)
      if (!found) throw new Error('ไม่พบเรื่องนี้')
      issue.value = found
    } else {
      const fresh = await getIssue(target, { fresh: true })
      if (target !== id.value) return
      if (fresh.id !== target) throw new Error('ข้อมูลเรื่องไม่ถูกต้อง')
      issue.value = fresh
      if (auth.isAuthenticated) {
        void notifications.read({ entity_type: 'issue', entity_id: id.value })
      }
    }
    void loadImages()
    void loadBookmark()
  } catch (cause) {
    if (target !== id.value) return
    if (cause instanceof Error && (cause as ApiError).status === 404) {
      await goUnavailable(router, 'issue')
      return
    }
    loadError.value = errorMessage(cause, 'โหลดเรื่องนี้ไม่สำเร็จ')
  } finally {
    if (target === id.value) loading.value = false
  }
}

function openCancel() {
  cancelReason.value = ''
  cancelOpen.value = true
}

async function confirmCancel() {
  if (!issue.value || cancelling.value || busy.value || !cancellable.value) return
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
  if (!issue.value || busy.value || sending.value || !commentBody.value.trim()) return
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

watch(
  id,
  () => {
    imageRequest++
    issue.value = null
    images.value = []
    panel.value = null
    actionError.value = ''
    busy.value = false
    files.value = []
    stepTitle.value = ''
    stepDetail.value = ''
    cancelOpen.value = false
    editComment.value = null
    deleteCommentTarget.value = null
    commentBody.value = ''
    bookmarked.value = false
    bookmarkId.value = null
    void load()
  },
  { immediate: true },
)
</script>

<template>
  <component
    :is="FixtureBackground"
    v-if="FixtureBackground"
    v-bind="fromReceived ? {} : { initialTab: 'issues' }"
  />
  <PvToast :message="toastMessage" />

  <PvSheet :model-value="true" :title="heading" @update:model-value="!$event && closeSheet()">
    <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดเรื่อง…" />
    <PvEmpty v-else-if="loadError" mode="error" :message="loadError" @retry="load" />

    <PvCaseAction
      v-else-if="issue && panel"
      :issue="issue"
      :panel="panel"
      :busy="busy"
      :error="actionError"
      :image="removing"
      @back="openPanel(null)"
      @submit="run"
    />
    <template v-else-if="issue && permissions">
      <p v-if="actionError" role="alert" class="red">{{ actionError }}</p>
      <small v-if="busy" role="status">กำลังบันทึก…</small>
      <small v-else-if="toastMessage" role="status">{{ toastMessage }}</small>
      <div class="row">
        <span class="tag" :class="issueStatusTag(issue.status)">
          {{ fromReceived ? queueStatusLabel(issue.status) : issueStatusLabel(issue.status) }}
        </span>
        <PvButton
          v-if="permissions.destination"
          variant="plain"
          class="muted grow inline-action"
          aria-label="เปลี่ยนปลายทาง"
          :disabled="busy"
          @click="openPanel('destination')"
          >{{ issueDestinationLabel(issue.requested_destination) }} <PvIcon name="edit"
        /></PvButton>
        <span v-else class="muted grow">{{
          issueDestinationLabel(issue.requested_destination)
        }}</span>
        <PvButton
          variant="ic"
          icon="save"
          :class="{ compact: fromReceived }"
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
        :can-remove="canRemove"
        :busy="busy"
        @remove="openPanel('remove', $event)"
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

      <PvNote :class="{ sp: !fromReceived }">
        <b>{{ issueLevelLabel(issue.current_level) }}</b>
        <br />
        <template v-if="issue.current_assignee_name">
          {{ issue.current_assignee_name }} ·
        </template>
        <PvButton
          v-if="permissions.countdown"
          variant="plain"
          class="inline-action"
          :disabled="busy"
          aria-label="แก้เวลานับถอยหลัง"
          @click="openPanel('countdown')"
          >{{ issueDueLabel(issue, fixtureNow) }} <PvIcon name="edit"
        /></PvButton>
        <template v-else>{{ issueDueLabel(issue, fixtureNow) }}</template>
      </PvNote>

      <PvButton
        v-if="permissions.accept"
        variant="primary"
        wide
        icon="time"
        :disabled="busy"
        data-testid="accept"
        @click="openPanel('accept')"
        >รับเรื่องและตั้งเวลา</PvButton
      >
      <div
        v-if="permissions.resolve || permissions.approve"
        class="stafflinks"
        :class="{ sp: permissions.accept }"
      >
        <PvButton
          v-if="permissions.approve"
          variant="primary"
          icon="meg"
          :disabled="busy"
          data-testid="approve"
          @click="openPanel('approve')"
          >ตรวจคำขอเผยแพร่</PvButton
        >
        <PvButton
          v-if="permissions.escalate"
          icon="right"
          :disabled="busy"
          @click="openPanel('escalate')"
          >ส่งต่อ</PvButton
        >
        <PvButton
          v-if="permissions.resolve"
          icon="tick"
          :disabled="busy"
          @click="openPanel('resolve')"
          >ปิดเรื่อง</PvButton
        >
        <PvButton
          v-if="permissions.reject"
          variant="textbtn"
          :disabled="busy"
          @click="openPanel('reject')"
          >ปฏิเสธ</PvButton
        >
      </div>
      <div v-if="editable || cancellable" class="row sp">
        <PvButton
          v-if="editable"
          icon="edit"
          data-testid="issue-edit-button"
          :disabled="busy"
          @click="router.push({ name: 'issue-edit', params: { id: issue.id }, query: backQuery })"
        >
          แก้ไขเรื่อง
        </PvButton>
        <PvButton
          v-if="cancellable"
          variant="textbtn"
          data-testid="issue-cancel-button"
          :disabled="busy"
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

      <div v-if="permissions.step || issue.steps?.length" class="opscard">
        <div class="row">
          <b class="grow">ขั้นตอนการดำเนินงาน</b>
          <span>{{ completedSteps }}/{{ issue.steps?.length ?? 0 }}</span>
        </div>
        <label
          v-for="step in issue.steps"
          :key="step.id"
          class="step"
          :class="{ workStep: fromReceived }"
        >
          <input
            type="checkbox"
            :checked="step.is_completed"
            :disabled="step.is_completed || !permissions.complete || busy"
            :title="step.is_completed ? 'เสร็จแล้ว' : 'ทำเสร็จแล้วจะย้อนกลับไม่ได้'"
            @click.prevent="run({ kind: 'complete', stepId: step.id })"
          />
          <span>
            {{ step.step_title }}
            <small v-if="step.step_detail"> · {{ step.step_detail }}</small>
          </span>
        </label>
        <form
          v-if="permissions.step"
          @submit.prevent="
            run({ kind: 'step', title: stepTitle.trim(), detail: stepDetail.trim() })
          "
        >
          <div class="row sp">
            <input
              id="stepText"
              v-model="stepTitle"
              aria-label="ขั้นตอนใหม่"
              placeholder="เพิ่มขั้นตอน"
              maxlength="200"
              :disabled="busy"
            />
            <PvButton type="submit" :disabled="busy || !stepTitle.trim()">เพิ่ม</PvButton>
          </div>
          <PvField
            v-if="stepTitle"
            v-model="stepDetail"
            label="รายละเอียดขั้นตอน (ไม่บังคับ)"
            :disabled="busy"
          />
        </form>
      </div>
      <section v-if="permissions.progress && limits" class="opscard">
        <b>รูปความคืบหน้า ({{ progressCount }}/{{ Math.min(3, limits.max_progress) }})</b>
        <PvIssueAttachments
          v-if="slotsLeft"
          v-model:files="files"
          progress
          :editable="!busy"
          :max-files="slotsLeft"
          :max-size-mb="limits.size_limit_mb"
        />
        <PvButton
          v-if="files.length"
          :disabled="busy || files.length > slotsLeft"
          @click="run({ kind: 'progress', files })"
          >{{ actionError ? 'ลองอัปโหลดอีกครั้ง' : 'อัปโหลดรูปความคืบหน้า' }}</PvButton
        >
      </section>

      <hr />
      <h3>ประวัติการดำเนินงาน</h3>
      <ol v-if="timeline.length" class="history" :class="{ personal: !fromReceived }">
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

      <form
        v-if="!closed"
        class="replybox"
        :class="{ received: fromReceived && !comments.length }"
        @submit.prevent="sendComment"
      >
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
            :disabled="busy || sending || !commentBody.trim()"
            data-testid="comment-send"
            aria-label="ส่งความคิดเห็น"
          />
        </div>
        <small class="muted">
          ตอบในชื่อ
          {{ commentAsName }}
          ·
          {{
            fromReceived
              ? 'ผู้ที่เปิดเรื่องนี้ได้เห็นชื่อจริงเสมอ'
              : 'ช่องนี้เป็นข้อความ ไม่รองรับการแนบรูป'
          }}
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
form.replybox.received {
  margin-top: 30px;
}
.workStep input[type='checkbox'] {
  margin: 3px 3px 3px 4px;
}
.inline-action {
  text-align: left;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.inline-action :deep(svg) {
  width: 14px;
  height: 14px;
  vertical-align: middle;
}
button.ic.compact {
  height: 25px;
}
#stepText {
  min-width: 0;
}
@media (max-width: 760px) {
  .stafflinks {
    gap: 5px;
  }
  .stafflinks button {
    padding: 8px 11px;
  }
}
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
.history.personal {
  margin-top: 6px;
  margin-bottom: 26px;
}
.legacy-image {
  max-width: 100%;
  border-radius: 12px;
  border: 1px solid var(--pv-line);
}
</style>
