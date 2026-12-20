<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import Swal from 'sweetalert2'
import { BRAND } from '@/constants/brand'
import { addComment, reportComment, hideComment } from '@/services/board'
import { uploadMedia } from '@/services/media'
import { compressImages } from '@/utils/imageCompress'
import { DEFAULT_MEDIA_LIMITS } from '@/types/media'
import {
  REPORT_REASON_LABELS,
  type BoardComment,
  type ReactionResult,
  type ReactionType,
  type ReportReason,
} from '@/types/board'
import { fmtDayTime } from '@/datetime'
import { avatarCharOf } from '@/utils/avatar'
import { useAuthStore } from '@/stores/auth'
import ImagePicker from '@/components/media/ImagePicker.vue'
import MediaThumb from '@/components/media/MediaThumb.vue'
import ReactionPickerButton from '@/components/boards/ReactionPickerButton.vue'
import ReactionSummaryBadges from '@/components/boards/ReactionSummaryBadges.vue'

/**
 * 💬 คอมเมนต์ 1 อัน + รีพลายซ้อน (recursive — อ้างอิงตัวเองด้วยชื่อไฟล์)
 * - แสดง avatar/ชื่อ/เวลา/ข้อความ + ปุ่ม "ตอบกลับ"
 * - reply → เปิดช่องพิมพ์ใต้คอมเมนต์ → addComment(parent_id) → emit refresh ให้ parent โหลดใหม่
 * - 🚩 "แจ้ง" (ทุกคน ยกเว้นคอมเมนต์ตัวเอง) → reportComment — สภานักเรียนตรวจสอบ
 * - 🛡️ "ซ่อน" (สภา/แอดมิน) → hideComment (backend ซ่อนทั้ง subtree + ลด counter) → refresh
 * ความลึกถูกจำกัดฝั่ง backend แล้ว (MAX_DISPLAY_DEPTH) — recursive ปลอดภัย
 */
const props = defineProps<{ boardId: number; comment: BoardComment; guestRedirect?: string }>()

const emit = defineEmits<{ refresh: [] }>()

const router = useRouter()
const authStore = useAuthStore()
const replying = ref(false)
const replyBody = ref('')
/** 🖼️ รูปที่เลือกไว้กับรีพลายนี้ — อัปหลังคอมเมนต์เกิดแล้ว (ต้องมี id) */
const replyFiles = ref<File[]>([])
const posting = ref(false)
const acting = ref(false) // กันกดซ้ำระหว่าง report/hide ทำงาน

const isOwn = computed(
  () => props.comment.user_id != null && props.comment.user_id === authStore.user?.id,
)

// สถานะ reaction ของคอมเมนต์นี้ (sync จาก props เมื่อ reload, อัปเดตทันทีเมื่อ optimistic)
const myReaction = ref<ReactionType | null>(props.comment.my_reaction ?? null)
const reactionCount = ref<number>(props.comment.reaction_count ?? 0)
const reactionCounts = ref<Partial<Record<ReactionType, number>>>(
  props.comment.reaction_counts ?? {},
)

watch(
  () => props.comment,
  (c) => {
    myReaction.value = c.my_reaction ?? null
    reactionCount.value = c.reaction_count ?? 0
    reactionCounts.value = c.reaction_counts ?? {}
  },
)

function onReactionUpdated(res: ReactionResult) {
  myReaction.value = res.my_reaction
  reactionCount.value = res.reaction_count
  reactionCounts.value = res.reaction_counts
}

const avatarLabel = computed(() =>
  avatarCharOf(props.comment.commenter_first_name || props.comment.commenter_name, '?'),
)

// 🕐 `fmtDayTime` (จาก `@/datetime`) — ปีซ้ำกับหัวกระทู้ที่อยู่เหนือขึ้นไป จึงไม่ต้องโชว์ซ้ำ
//    ⚠️ ฟังก์ชันที่เคยอยู่ในไฟล์นี้ชื่อ `fmtTime` ซึ่ง **สื่อผิด** — มันมีทั้งวันและเวลา

async function submitReply() {
  const body = replyBody.value.trim()
  if (!body) return
  posting.value = true
  try {
    const created = await addComment(props.boardId, body, props.comment.id)
    replyBody.value = ''
    replying.value = false

    // 🖼️ รีพลายเกิดแล้ว ⇒ อัปรูปที่เลือกไว้ (ถ้ามี)
    //    ⚠️ อัปไม่สำเร็จ = รีพลายยังอยู่ (ผู้ใช้ลบ/แนบใหม่ไม่ได้ในเฟสนี้ — แจ้งให้รู้)
    if (replyFiles.value.length) {
      try {
        const prepared = await compressImages(replyFiles.value)
        await uploadMedia('board_comment', created.id, prepared)
      } catch (e) {
        await Swal.fire({
          icon: 'warning',
          title: 'ตอบกลับแล้ว แต่แนบรูปไม่สำเร็จ',
          text: e instanceof Error ? e.message : 'เกิดข้อผิดพลาด',
          confirmButtonColor: BRAND,
        })
      }
      replyFiles.value = []
    }

    Swal.fire({ icon: 'success', title: 'ตอบกลับแล้ว', timer: 1000, showConfirmButton: false })
    emit('refresh')
  } catch (e) {
    Swal.fire({
      icon: 'error',
      title: 'ตอบกลับไม่สำเร็จ',
      text: e instanceof Error ? e.message : String(e),
    })
  } finally {
    posting.value = false
  }
}

// 🚩 แจ้งความไม่เหมาะสม (2 ขั้น: เลือกเหตุผล → รายละเอียดเสริม) — ทุกคนยกเว้นคอมเมนต์ตัวเอง
async function handleReport() {
  if (props.guestRedirect) {
    await router.push({ name: 'login', query: { redirect: props.guestRedirect } })
    return
  }
  if (acting.value || isOwn.value) return
  const { value: reason } = await Swal.fire({
    title: 'แจ้งความไม่เหมาะสม',
    text: 'คอมเมนต์นี้ผิดกฎ/ไม่เหมาะสมอย่างไร?',
    icon: 'question',
    input: 'select',
    inputOptions: REPORT_REASON_LABELS,
    inputPlaceholder: 'เลือกเหตุผล',
    showCancelButton: true,
    confirmButtonText: 'ถัดไป',
    cancelButtonText: 'ยกเลิก',
  })
  if (!reason) return

  const { value: detail, isConfirmed } = await Swal.fire({
    title: 'รายละเอียดเพิ่มเติม',
    input: 'textarea',
    inputPlaceholder: 'อธิบายเพิ่มเติม (ไม่บังคับ)',
    inputAttributes: { maxlength: '500' },
    showCancelButton: true,
    confirmButtonText: 'ส่งรายงาน',
    cancelButtonText: 'ยกเลิก',
  })
  if (!isConfirmed) return

  acting.value = true
  try {
    await reportComment(props.boardId, props.comment.id, {
      reason: reason as ReportReason,
      detail: detail ? String(detail).trim() : undefined,
    })
    Swal.fire({
      icon: 'success',
      title: 'แจ้งแล้ว',
      text: 'สภานักเรียนจะตรวจสอบให้เร็วที่สุด',
      timer: 1600,
      showConfirmButton: false,
    })
  } catch (e) {
    Swal.fire({
      icon: 'error',
      title: 'แจ้งไม่สำเร็จ',
      text: e instanceof Error ? e.message : String(e),
    })
  } finally {
    acting.value = false
  }
}

function onReplyClick() {
  if (props.guestRedirect) {
    void router.push({ name: 'login', query: { redirect: props.guestRedirect } })
    return
  }
  replying.value = !replying.value
}

// 🛡️ ซ่อนคอมเมนต์ (สภา/แอดมิน) — ต้องระบุเหตุผล
async function handleHide() {
  if (acting.value) return
  const { value } = await Swal.fire({
    title: 'ซ่อนคอมเมนต์นี้?',
    text: 'คอมเมนต์ + รีพลายทั้งหมดจะถูกซ่อน (ผู้แจ้ง/คนอื่นมองไม่เห็น)',
    icon: 'warning',
    input: 'text',
    inputPlaceholder: 'เหตุผลที่ซ่อน (จำเป็น)',
    inputAttributes: { maxlength: '200' },
    showCancelButton: true,
    confirmButtonText: 'ซ่อนคอมเมนต์',
    confirmButtonColor: BRAND,
    cancelButtonText: 'ยกเลิก',
  })
  if (!value || !String(value).trim()) {
    if (value !== undefined)
      Swal.fire({ icon: 'warning', title: 'ต้องระบุเหตุผล', text: 'กรุณากรอกเหตุผลที่ซ่อน' })
    return
  }
  acting.value = true
  try {
    await hideComment(props.boardId, props.comment.id, String(value).trim())
    Swal.fire({ icon: 'success', title: 'ซ่อนคอมเมนต์แล้ว', timer: 1200, showConfirmButton: false })
    emit('refresh')
  } catch (e) {
    Swal.fire({
      icon: 'error',
      title: 'ซ่อนไม่สำเร็จ',
      text: e instanceof Error ? e.message : String(e),
    })
  } finally {
    acting.value = false
  }
}
</script>

<template>
  <div data-testid="comment-node" class="pl-3 sm:pl-4 border-l-2 border-stone-100">
    <!-- ตัวคอมเมนต์ (Facebook Bubble) -->
    <div class="flex gap-2.5">
      <div
        class="w-8 h-8 rounded-full bg-brand/10 text-brand flex items-center justify-center font-bold text-xs shrink-0 mt-0.5"
      >
        {{ avatarLabel }}
      </div>
      <div class="min-w-0 flex-1">
        <div class="relative inline-block max-w-full rounded-2xl bg-canvas px-3.5 py-2.5">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-sm font-semibold text-ink-1">{{
              comment.commenter_name || 'ไม่ระบุชื่อ'
            }}</span>
            <span v-if="comment.is_edited" class="text-[11px] text-ink-3">· แก้ไขแล้ว</span>
          </div>
          <p class="text-sm text-ink-1 mt-0.5 whitespace-pre-wrap break-words leading-relaxed">
            {{ comment.body }}
          </p>
          <div
            v-if="reactionCount > 0"
            class="mt-1.5 flex justify-end"
          >
            <ReactionSummaryBadges
              :reaction-count="reactionCount"
              :reaction-counts="reactionCounts"
              size="sm"
            />
          </div>
        </div>
        <!-- 🖼️ รูปที่แนบมากับคอมเมนต์ (สูงสุด 1) — แตะเพื่อขยาย -->
        <MediaThumb
          v-if="comment.image"
          :image="comment.image"
          alt="รูปในคอมเมนต์"
          aspect="aspect-[4/3]"
          class="mt-2 max-w-[220px]"
        />
        <!-- action: เวลา / ถูกใจ / ตอบกลับ / แจ้ง / ซ่อน -->
        <div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0 text-xs">
          <span class="text-ink-3 pr-1">{{ fmtDayTime(comment.created_at) }}</span>
          <ReactionPickerButton
            compact
            target-type="comment"
            :board-id="boardId"
            :comment-id="comment.id"
            :my-reaction="myReaction"
            :reaction-count="reactionCount"
            :reaction-counts="reactionCounts"
            :guest-redirect="guestRedirect"
            @updated="onReactionUpdated"
          />
          <button
            type="button"
            data-testid="reply-btn"
            @click="onReplyClick"
            class="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 font-medium text-ink-3 hover:text-brand"
          >
            <i class="bi bi-reply"></i> ตอบกลับ
          </button>
          <button
            v-if="!isOwn"
            type="button"
            data-testid="report-btn"
            @click="handleReport"
            :disabled="acting"
            class="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 font-medium text-ink-3 hover:text-brand disabled:opacity-40"
          >
            <i class="bi bi-flag"></i> แจ้ง
          </button>
          <button
            v-if="authStore.isCouncilAuthority"
            type="button"
            data-testid="hide-btn"
            @click="handleHide"
            :disabled="acting"
            class="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 font-medium text-ink-3 hover:text-brand disabled:opacity-40"
          >
            <i class="bi bi-eye-slash"></i> ซ่อน
          </button>
        </div>

        <!-- ช่องตอบกลับ -->
        <div v-if="replying" class="mt-2 space-y-2">
          <div class="flex gap-2">
            <input
              v-model="replyBody"
              type="text"
              placeholder="พิมพ์คำตอบ..."
              maxlength="1000"
              class="flex-1 px-3 py-2 border border-stone-300 rounded-xl text-sm"
              @keyup.enter="submitReply"
            />
            <button
              type="button"
              :disabled="posting || !replyBody.trim()"
              @click="submitReply"
              class="inline-flex items-center px-3.5 min-h-11 py-2 bg-brand text-white rounded-xl text-sm hover:bg-brand-strong disabled:opacity-50"
            >
              {{ posting ? '...' : 'ตอบ' }}
            </button>
          </div>
          <!-- 🖼️ แนบรูปกับรีพลาย (ไม่บังคับ · สูงสุด 1) -->
          <ImagePicker
            v-model:files="replyFiles"
            :max-count="DEFAULT_MEDIA_LIMITS.max_per_owner"
            :size-limit-mb="DEFAULT_MEDIA_LIMITS.size_limit_mb"
            :disabled="posting"
            hint="รูปนี้จะถูกมองเห็นโดยผู้ใช้ที่เข้าสู่ระบบทุกคน"
          />
        </div>
      </div>
    </div>

    <!-- รีพลายซ้อน (recursive — self-reference ด้วยชื่อไฟล์) -->
    <div v-if="comment.replies.length" class="mt-3 space-y-3">
      <CommentThread
        v-for="r in comment.replies"
        :key="r.id"
        :board-id="boardId"
        :comment="r"
        :guest-redirect="guestRedirect"
        @refresh="emit('refresh')"
      />
    </div>
  </div>
</template>
