<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Swal from 'sweetalert2'
import { REACTION_DISPLAY, REACTION_ORDER } from '@/constants/reactions'
import { toggleBoardReaction, toggleCommentReaction } from '@/services/board'
import type { ReactionResult, ReactionType } from '@/types/board'
import ReactionIcon from './ReactionIcon.vue'

/**
 * 👍 ปุ่ม Reaction สไตล์ Facebook (Optimistic UI + Reaction Tray)
 * - แตะ/คลิกปุ่มหลัก: ยังไม่เคย react → ส่ง 'like'; เคยแล้ว → ยกเลิก
 * - Hover (เดสก์ท็อป) หรือกดปุ่มเลือก / กดค้าง (มือถือ) → เปิดถาดเลือก 5 ความรู้สึก
 */
const props = withDefaults(
  defineProps<{
    targetType: 'board' | 'comment'
    boardId: number
    commentId?: number
    myReaction: ReactionType | null
    reactionCount: number
    reactionCounts?: Partial<Record<ReactionType, number>>
    compact?: boolean
    /** ถ้าส่งมา = โหมด Guest: กดแล้วพาไปหน้า login พร้อม redirect */
    guestRedirect?: string
  }>(),
  { commentId: undefined, reactionCounts: () => ({}), compact: false, guestRedirect: undefined },
)

const router = useRouter()

const emit = defineEmits<{ updated: [result: ReactionResult] }>()

const busy = ref(false)
const trayOpen = ref(false)
const rootEl = ref<HTMLElement | null>(null)
let hoverTimer: ReturnType<typeof setTimeout> | undefined
let longPressTimer: ReturnType<typeof setTimeout> | undefined
let longPressed = false

const activeMeta = computed(() =>
  props.myReaction ? REACTION_DISPLAY[props.myReaction] : null,
)

function openTray() {
  clearTimeout(hoverTimer)
  trayOpen.value = true
}

function scheduleCloseTray() {
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(() => {
    trayOpen.value = false
  }, 180)
}

function onPointerDown() {
  longPressed = false
  clearTimeout(longPressTimer)
  longPressTimer = setTimeout(() => {
    longPressed = true
    trayOpen.value = true
  }, 360)
}

function onPointerUp() {
  clearTimeout(longPressTimer)
}

function onDocClick(e: MouseEvent) {
  if (!trayOpen.value) return
  if (rootEl.value && !rootEl.value.contains(e.target as Node)) {
    trayOpen.value = false
  }
}

onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  clearTimeout(hoverTimer)
  clearTimeout(longPressTimer)
})

function buildOptimistic(nextType: ReactionType): ReactionResult {
  const prevType = props.myReaction
  const counts: Partial<Record<ReactionType, number>> = { ...props.reactionCounts }
  let total = props.reactionCount
  let nextMine: ReactionType | null = nextType

  if (prevType === nextType) {
    // ยกเลิก reaction เดิม
    counts[prevType] = Math.max(0, (counts[prevType] ?? 1) - 1)
    if (counts[prevType] === 0) delete counts[prevType]
    total = Math.max(0, total - 1)
    nextMine = null
  } else if (prevType) {
    // เปลี่ยนชนิด reaction (ยอดรวมเท่าเดิม)
    counts[prevType] = Math.max(0, (counts[prevType] ?? 1) - 1)
    if (counts[prevType] === 0) delete counts[prevType]
    counts[nextType] = (counts[nextType] ?? 0) + 1
  } else {
    // กดใหม่
    counts[nextType] = (counts[nextType] ?? 0) + 1
    total += 1
  }

  return {
    target_type: props.targetType,
    target_id: props.targetType === 'board' ? props.boardId : (props.commentId ?? 0),
    my_reaction: nextMine,
    reaction_count: total,
    reaction_counts: counts,
  }
}

async function selectReaction(type: ReactionType) {
  if (props.guestRedirect) {
    trayOpen.value = false
    await router.push({ name: 'login', query: { redirect: props.guestRedirect } })
    return
  }
  if (busy.value) return
  trayOpen.value = false
  busy.value = true

  const rollback: ReactionResult = {
    target_type: props.targetType,
    target_id: props.targetType === 'board' ? props.boardId : (props.commentId ?? 0),
    my_reaction: props.myReaction,
    reaction_count: props.reactionCount,
    reaction_counts: { ...props.reactionCounts },
  }

  emit('updated', buildOptimistic(type))

  try {
    const res =
      props.targetType === 'board'
        ? await toggleBoardReaction(props.boardId, type)
        : await toggleCommentReaction(props.boardId, props.commentId!, type)
    emit('updated', res)
  } catch (e: unknown) {
    emit('updated', rollback)
    Swal.fire({
      icon: 'error',
      title: 'บันทึกความรู้สึกไม่สำเร็จ',
      text: e instanceof Error ? e.message : 'เกิดข้อผิดพลาด กรุณาลองใหม่',
    })
  } finally {
    busy.value = false
  }
}

function handlePrimaryClick() {
  if (longPressed) {
    longPressed = false
    return
  }
  const typeToSend: ReactionType = props.myReaction ?? 'like'
  void selectReaction(typeToSend)
}
</script>

<template>
  <div
    ref="rootEl"
    class="relative inline-flex items-center"
    :class="compact ? '' : 'w-full justify-center'"
    @mouseenter="openTray"
    @mouseleave="scheduleCloseTray"
  >
    <!-- ถาดเลือก 5 ความรู้สึก (ลอยเหนือปุ่ม) -->
    <div
      v-if="trayOpen"
      role="group"
      aria-label="เลือกความรู้สึก"
      class="absolute bottom-full left-0 z-30 mb-1.5 flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-1.5 shadow-lg"
      @mouseenter="openTray"
      @mouseleave="scheduleCloseTray"
    >
      <button
        v-for="t in REACTION_ORDER"
        :key="t"
        type="button"
        :data-testid="`react-option-${t}`"
        :title="REACTION_DISPLAY[t].label"
        :aria-label="REACTION_DISPLAY[t].label"
        class="inline-flex h-9 w-9 items-center justify-center rounded-full transition-transform hover:scale-125 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
        :class="myReaction === t ? 'bg-canvas ring-1 ring-line' : ''"
        @click.stop="selectReaction(t)"
      >
        <ReactionIcon :type="t" size="lg" />
      </button>
    </div>

    <!-- ปุ่มหลัก (กด 1 ครั้ง = ถูกใจ/ยกเลิก) -->
    <button
      type="button"
      :disabled="busy"
      :data-testid="targetType === 'board' ? 'board-react-btn' : `comment-react-btn-${commentId}`"
      :aria-pressed="Boolean(myReaction)"
      class="inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none disabled:opacity-50"
      :class="[
        compact
          ? 'min-h-11 px-2 text-xs hover:text-brand'
          : 'min-h-11 w-full px-3 py-2 text-sm hover:bg-canvas',
        activeMeta ? activeMeta.activeColorClass : 'text-ink-2',
      ]"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @click="handlePrimaryClick"
    >
      <ReactionIcon v-if="myReaction" :type="myReaction" :size="compact ? 'sm' : 'md'" />
      <i v-else class="bi bi-hand-thumbs-up" :class="compact ? 'text-xs' : 'text-base'" aria-hidden="true" />
      <span>{{ activeMeta ? activeMeta.label : 'ถูกใจ' }}</span>
    </button>

    <!-- ปุ่มเปิดถาดสำหรับมือถือ/คีย์บอร์ด (compact ไม่ต้องรก — ใช้กดค้างหรือ hover ได้) -->
    <button
      v-if="!compact"
      type="button"
      aria-label="เลือกความรู้สึกอื่น"
      :aria-expanded="trayOpen"
      class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-1.5 text-ink-3 hover:bg-canvas hover:text-ink-1 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
      @click.stop="trayOpen = !trayOpen"
    >
      <i class="bi bi-chevron-up text-[10px]" aria-hidden="true" />
    </button>
  </div>
</template>
