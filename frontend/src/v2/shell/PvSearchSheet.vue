<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listBoards } from '@/services/board'
import { listPublicEvents } from '@/services/event'
import { getHomeSummary } from '@/services/home'
import type { PublicAnnouncement } from '@/types/announcement'
import type { PublicEvent } from '@/types/event'
import { BOARD_TYPE_LABELS, type BoardSummary } from '@/types/board'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import { uniqueById } from '@/v2/views/student/todayFeed'
import {
  FIXTURE_ACTIVE_ANNOUNCEMENTS,
  FIXTURE_FEATURED_EVENT,
  FIXTURE_FEED_POSTS,
  FIXTURE_MY_PLANS,
} from '@/v2/fixtures/referenceAdapter'

const open = defineModel<boolean>({ required: true })
const router = useRouter()
const query = ref('')
const announcements = ref<PublicAnnouncement[]>([])
const events = ref<PublicEvent[]>([])
const boards = ref<BoardSummary[]>([])
const catalogStatus = ref<'loading' | 'ready' | 'error'>('loading')
const boardsStatus = ref<'loading' | 'ready' | 'error'>('loading')
const retryKey = ref(0)
const term = computed(() => query.value.trim())
const loading = computed(
  () =>
    import.meta.env.VITE_UI_FIXTURE !== '1' &&
    (catalogStatus.value === 'loading' || boardsStatus.value === 'loading'),
)
const failed = computed(() => catalogStatus.value === 'error' || boardsStatus.value === 'error')

watch(
  [open, retryKey],
  async ([isOpen], _, onCleanup) => {
    if (!isOpen || import.meta.env.VITE_UI_FIXTURE === '1') return
    let active = true
    onCleanup(() => {
      active = false
    })
    catalogStatus.value = 'loading'
    try {
      const [home, eventPage] = await Promise.all([
        getHomeSummary(),
        listPublicEvents({ limit: 200 }),
      ])
      if (!active) return
      announcements.value = uniqueById(home.announcements)
      events.value = uniqueById(eventPage.items)
      catalogStatus.value = 'ready'
    } catch {
      if (active) catalogStatus.value = 'error'
    }
  },
  { immediate: true },
)

watch(
  [open, term, retryKey],
  ([isOpen, q], _, onCleanup) => {
    if (!isOpen || import.meta.env.VITE_UI_FIXTURE === '1') return
    let active = true
    boardsStatus.value = 'loading'
    const timer = setTimeout(
      async () => {
        try {
          const page = await listBoards({ limit: 20, ...(q && { q }) })
          if (!active) return
          boards.value = uniqueById(page.items)
          boardsStatus.value = 'ready'
        } catch {
          if (active) boardsStatus.value = 'error'
        }
      },
      q ? 300 : 0,
    )
    onCleanup(() => {
      active = false
      clearTimeout(timer)
    })
  },
  { immediate: true },
)

const results = computed(() => {
  const q = term.value.toLocaleLowerCase('th')
  const matches = (s: string) => s.toLocaleLowerCase('th').includes(q)
  if (import.meta.env.VITE_UI_FIXTURE === '1') {
    return [
      ...FIXTURE_ACTIVE_ANNOUNCEMENTS.filter((a) => matches(a.body)).map((a) => ({
        kind: 'meg' as const,
        id: a.id,
        title: a.body,
        subtitle: 'ประกาศ',
      })),
      ...[...FIXTURE_MY_PLANS, FIXTURE_FEATURED_EVENT]
        .filter((e) => matches(`${e.title} ${e.location}`))
        .map((e) => ({
          kind: 'cal' as const,
          id: e.id,
          title: e.title,
          subtitle: e.location,
        })),
      ...FIXTURE_FEED_POSTS.filter((b) => matches(`${b.title} ${b.body} ${b.type}`)).map((b) => ({
        kind: 'chat' as const,
        id: b.id,
        title: b.title,
        subtitle: b.type,
      })),
    ]
  }
  return [
    ...announcements.value
      .filter((a) => matches(a.message))
      .map((a) => ({
        kind: 'meg' as const,
        id: a.id,
        title: a.message,
        subtitle: 'ประกาศ',
      })),
    ...events.value
      .filter((e) => matches(`${e.title} ${e.location ?? ''} ${e.description ?? ''}`))
      .map((e) => ({
        kind: 'cal' as const,
        id: e.id,
        title: e.title,
        subtitle: e.location ?? 'กิจกรรม',
      })),
    ...boards.value.map((b) => ({
      kind: 'chat' as const,
      id: b.id,
      title: b.title,
      subtitle: BOARD_TYPE_LABELS[b.board_type],
    })),
  ]
})

function select(result: (typeof results.value)[number]) {
  open.value = false
  if (result.kind === 'meg') {
    void router.push({
      name: 'home',
      query: { ...router.currentRoute.value.query, announcement: result.id },
    })
  } else {
    void router.push({
      name: result.kind === 'cal' ? 'event-detail' : 'board-detail',
      params: { id: result.id },
    })
  }
}
</script>

<template>
  <PvSheet v-model="open" title="ค้นหาในโรงเรียน">
    <input
      id="query"
      v-model="query"
      type="search"
      maxlength="100"
      placeholder="ค้นหาโพสต์ กิจกรรม และประกาศ"
      aria-label="คำค้น"
      autofocus
    />
    <div id="results">
      <PvEmpty
        v-if="failed"
        mode="error"
        message="ค้นหาไม่สำเร็จ กรุณาลองใหม่"
        @retry="retryKey++"
      />
      <PvEmpty v-else-if="loading" mode="loading" message="กำลังค้นหา…" />
      <template v-else>
        <PvLinkRow
          v-for="result in results"
          :key="`${result.kind}-${result.id}`"
          :icon="result.kind"
          :title="result.title"
          :subtitle="result.subtitle"
          @click="select(result)"
        />
        <PvEmpty v-if="!loading && !results.length" message="ไม่พบข้อมูล ลองเปลี่ยนคำค้น" />
      </template>
    </div>
  </PvSheet>
</template>
