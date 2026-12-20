<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import Swal from 'sweetalert2'
import { getBoardShareUrl, listBoards, shareBoard } from '@/services/board'
import {
  BOARD_TYPE_LABELS,
  boardAuthorFallback,
  boardTypeIcon,
  type BoardSummary,
  type BoardType,
  type ReactionResult,
} from '@/types/board'
import { useAuthStore } from '@/stores/auth'
import { avatarCharOf } from '@/utils/avatar'
import PaginationBar from '@/components/PaginationBar.vue'
import ReactionPickerButton from '@/components/boards/ReactionPickerButton.vue'
import ReactionSummaryBadges from '@/components/boards/ReactionSummaryBadges.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppChip from '@/components/ui/AppChip.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import { fmtRelative } from '@/datetime'
import { absoluteMediaUrl } from '@/utils/media'

/**
 * 📋 PIRI Boards — ฟีดบอร์ดสาธารณะสไตล์ Facebook (แนวตั้งคอลัมน์เดียว max-w-2xl)
 */
const authStore = useAuthStore()
const boards = ref<BoardSummary[]>([])
const lastPage = ref<{ total: number } | null>(null)
const total = computed(() => lastPage.value?.total ?? 0)
const isLoading = ref(true)
const error = ref('')
const typeFilter = ref<'' | BoardType>('')
const q = ref('')
const page = ref(1)
const pageSize = 12

const TYPE_FILTERS: Array<{ value: '' | BoardType; label: string }> = [
  { value: '', label: 'ทั้งหมด' },
  { value: 'vote', label: 'โหวต' },
  { value: 'talk', label: 'พูดคุย' },
  { value: 'suggestion', label: 'ข้อเสนอแนะ' },
]

const isFiltered = ref(false)

const myAvatarChar = computed(() => avatarCharOf(authStore.user?.full_name, 'ส'))

onMounted(load)

let timer: ReturnType<typeof setTimeout> | undefined
watch(q, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    load()
  }, 300)
})

function switchType(t: '' | BoardType) {
  typeFilter.value = t
  page.value = 1
  load()
}

function onPageChange(n: number) {
  page.value = n
  load()
}

function clearFilters() {
  q.value = ''
  typeFilter.value = ''
  page.value = 1
  load()
}

async function load() {
  isLoading.value = true
  error.value = ''
  try {
    const res = await listBoards({
      board_type: typeFilter.value || undefined,
      q: q.value.trim() || undefined,
      limit: pageSize,
      offset: (page.value - 1) * pageSize,
    })
    boards.value = res.items
    lastPage.value = res
    isFiltered.value = Boolean(typeFilter.value || q.value.trim())
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ'
  } finally {
    isLoading.value = false
  }
}

function onBoardReactionUpdated(boardId: number, res: ReactionResult) {
  const target = boards.value.find((item) => item.id === boardId)
  if (!target) return
  target.my_reaction = res.my_reaction
  target.reaction_count = res.reaction_count
  target.reaction_counts = res.reaction_counts
}

async function handleShare(b: BoardSummary) {
  const shareUrl = getBoardShareUrl(b.id)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title: b.title, url: shareUrl })
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl)
      Swal.fire({
        icon: 'success',
        title: 'คัดลอกลิงก์แล้ว',
        timer: 1200,
        showConfirmButton: false,
      })
    }
    const res = await shareBoard(b.id)
    b.share_count = res.share_count
  } catch (e) {
    // ผู้ใช้กดยกเลิก Web Share API เอง ไม่ต้องแจ้ง error
    if (e instanceof DOMException && e.name === 'AbortError') return
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-4 pb-6">
    <!-- กล่องสร้างโพสต์สไตล์ Facebook (เดสก์ท็อป + แท็บเล็ต; มือถือมี FAB ด้วย) -->
    <AppCard :padded="false" class="p-3.5 sm:p-4">
      <div class="flex items-center gap-3">
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand"
        >
          {{ myAvatarChar }}
        </div>
        <RouterLink
          data-testid="open-suggestion"
          :to="{ name: 'board-new' }"
          class="flex min-h-11 flex-1 items-center rounded-full border border-line bg-canvas px-4 text-sm text-ink-3 transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
        >
          มีไอเดียหรือเรื่องอยากเสนอสภานักเรียนไหม?
        </RouterLink>
      </div>
    </AppCard>

    <!-- ตัวกรองประเภท + ค้นหา -->
    <div class="space-y-3">
      <div class="chip-row">
        <AppChip
          v-for="t in TYPE_FILTERS"
          :key="t.value"
          :label="t.label"
          :active="typeFilter === t.value"
          @click="switchType(t.value)"
        />
      </div>

      <div class="flex items-center gap-3">
        <div class="relative min-w-0 flex-1">
          <i
            class="bi bi-search absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-3"
            aria-hidden="true"
          />
          <input
            v-model="q"
            type="search"
            aria-label="ค้นหาบอร์ด"
            placeholder="ค้นหาบอร์ด..."
            class="w-full rounded-full border border-line bg-surface py-2 pr-4 pl-9 text-sm text-ink-1 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
          />
        </div>
        <span class="shrink-0 text-xs text-ink-3 tabular-nums">
          {{ total.toLocaleString('en-US') }} บอร์ด
        </span>
      </div>
    </div>

    <!-- โหลด: skeleton ฟีด -->
    <div v-if="isLoading" class="space-y-4">
      <AppCard v-for="n in 3" :key="n" class="animate-pulse space-y-3">
        <div class="flex items-center gap-3">
          <div class="h-10 w-10 rounded-full bg-canvas" />
          <div class="space-y-1.5">
            <div class="h-4 w-32 rounded bg-canvas" />
            <div class="h-3 w-20 rounded bg-canvas" />
          </div>
        </div>
        <div class="h-5 w-3/4 rounded bg-canvas" />
        <div class="h-4 w-full rounded bg-canvas" />
        <div class="h-44 w-full rounded-control bg-canvas" />
      </AppCard>
    </div>

    <!-- ผิดพลาด -->
    <AppCard v-else-if="error" :padded="false" class="py-4">
      <AppEmptyState icon="bi-wifi-off" title="โหลดบอร์ดไม่สำเร็จ" :description="error">
        <AppButton variant="secondary" @click="load">
          <template #icon><i class="bi bi-arrow-clockwise" aria-hidden="true" /></template>
          ลองใหม่
        </AppButton>
      </AppEmptyState>
    </AppCard>

    <!-- ว่าง -->
    <AppCard v-else-if="!boards.length" :padded="false" class="py-4">
      <AppEmptyState
        icon="bi-columns-gap"
        :title="isFiltered ? 'ไม่พบบอร์ดที่ตรงกับเงื่อนไข' : 'ยังไม่มีบอร์ดในระบบ'"
        :description="
          isFiltered
            ? 'ลองล้างคำค้นหรือเลือกประเภทอื่น'
            : 'เมื่อสภานักเรียนอนุมัติเรื่องที่ขอเปิดโหวต/พูดคุย บอร์ดจะมาแสดงที่นี่'
        "
      >
        <AppButton v-if="isFiltered" variant="secondary" @click="clearFilters">
          <template #icon><i class="bi bi-x-circle" aria-hidden="true" /></template>
          ล้างตัวกรอง
        </AppButton>
      </AppEmptyState>
    </AppCard>

    <!-- ฟีดโพสต์สไตล์ Facebook -->
    <div v-else class="space-y-4">
      <AppCard
        v-for="b in boards"
        :key="b.id"
        :padded="false"
        class="overflow-visible"
        data-testid="board-feed-card"
      >
        <!-- Post Header -->
        <div class="flex items-start justify-between gap-3 px-4 pt-4">
          <div class="flex min-w-0 items-center gap-2.5">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand"
            >
              {{
                b.is_anonymous
                  ? '?'
                  : avatarCharOf(b.author_name || boardAuthorFallback(b.board_type))
              }}
            </div>
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-ink-1">
                {{
                  b.is_anonymous ? 'ไม่ระบุชื่อ' : b.author_name || boardAuthorFallback(b.board_type)
                }}
              </p>
              <div class="flex items-center gap-1.5 text-xs text-ink-3">
                <span>{{ fmtRelative(b.created_at) }}</span>
                <span aria-hidden="true">·</span>
                <span class="inline-flex items-center gap-1 font-medium text-ink-2">
                  <i :class="boardTypeIcon(b.board_type)" aria-hidden="true" />
                  {{ BOARD_TYPE_LABELS[b.board_type] }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Post Body (ลิงก์เข้าหน้ารายละเอียด — ไม่ซ้อนปุ่มใน <a>) -->
        <RouterLink
          :to="{ name: 'board-detail', params: { id: b.id } }"
          class="block px-4 pt-3 pb-2 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
        >
          <h3 class="text-base leading-snug font-bold text-ink-1 break-words">{{ b.title }}</h3>
          <p class="mt-1 line-clamp-3 text-sm leading-relaxed whitespace-pre-line text-ink-2">
            {{ b.description }}
          </p>
          <div v-if="b.tags.length" class="mt-2.5 flex flex-wrap gap-1.5">
            <span
              v-for="tag in b.tags.slice(0, 4)"
              :key="tag"
              class="rounded-full bg-canvas px-2.5 py-0.5 text-[11px] text-ink-2"
            >
              #{{ tag }}
            </span>
          </div>
          <img
            v-if="b.cover_image"
            :src="absoluteMediaUrl(b.cover_image.thumb_url)"
            alt=""
            class="mt-3 max-h-96 w-full rounded-control border border-line object-cover"
            loading="lazy"
          />
        </RouterLink>

        <!-- Engagement Summary Row -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-ink-3"
        >
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1 tabular-nums">
              <i class="bi bi-eye" aria-hidden="true" />
              การดู {{ b.view_count.toLocaleString('en-US') }} ครั้ง
            </span>
            <ReactionSummaryBadges
              :reaction-count="b.reaction_count ?? 0"
              :reaction-counts="b.reaction_counts"
            />
          </div>
          <div class="flex items-center gap-3 tabular-nums">
            <span v-if="b.board_type === 'vote'">
              {{ b.total_votes.toLocaleString('en-US') }} โหวต
            </span>
            <span v-else-if="b.comment_count > 0">
              {{ b.comment_count.toLocaleString('en-US') }} ความคิดเห็น
            </span>
            <span v-if="(b.share_count ?? 0) > 0">
              แชร์ {{ (b.share_count ?? 0).toLocaleString('en-US') }} ครั้ง
            </span>
          </div>
        </div>

        <!-- Action Bar (ถูกใจ · ความคิดเห็น/โหวต · แชร์) -->
        <div class="mx-4 grid grid-cols-3 border-t border-line py-1">
          <ReactionPickerButton
            target-type="board"
            :board-id="b.id"
            :my-reaction="b.my_reaction ?? null"
            :reaction-count="b.reaction_count ?? 0"
            :reaction-counts="b.reaction_counts"
            @updated="(res) => onBoardReactionUpdated(b.id, res)"
          />
          <RouterLink
            :to="{ name: 'board-detail', params: { id: b.id } }"
            class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-2 transition-colors hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
          >
            <i
              :class="b.board_type === 'vote' ? 'bi bi-bar-chart' : 'bi bi-chat-left'"
              aria-hidden="true"
            />
            <span>{{ b.board_type === 'vote' ? 'โหวต' : 'แสดงความเห็น' }}</span>
          </RouterLink>
          <button
            type="button"
            class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-2 transition-colors hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
            @click="handleShare(b)"
          >
            <i class="bi bi-share" aria-hidden="true" />
            <span>แชร์</span>
          </button>
        </div>
      </AppCard>
    </div>

    <PaginationBar
      :total="total"
      :page="page"
      :page-size="pageSize"
      :loading="isLoading"
      @page-change="onPageChange"
    />
  </div>
</template>
