<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { listBoards } from '@/services/board'
import { BOARD_TYPE_LABELS, type BoardListResponse, type BoardType } from '@/types/board'
import { useAuthStore } from '@/stores/auth'
import { fixtureBoard, getFixtureBoardPosts } from '@/v2/fixtures/boardReference'
import PvBoardCard from './PvBoardCard.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { errorMessage } from './boardPresentation'
import { useBoardBookmarks } from './useBoardBookmarks'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { showToast } = usePvToast()
const bookmarks = useBoardBookmarks()
const fixture = import.meta.env.VITE_UI_FIXTURE === '1'
const fixtureBoardPosts = import.meta.env.VITE_UI_FIXTURE === '1' ? getFixtureBoardPosts() : []
const filters = ['', 'post', 'vote', 'talk', 'suggestion'] as const
const labels = computed(() =>
  import.meta.env.VITE_UI_FIXTURE === '1'
    ? ['ทั้งหมด', 'ถามเพื่อน', 'ชวนคุย', 'ไอเดีย']
    : ['ทั้งหมด', ...filters.slice(1).map((type) => BOARD_TYPE_LABELS[type as BoardType])],
)
const type = computed(() => filters.find((filter) => filter === route.query.board_type) || '')
const query = computed(() =>
  typeof route.query.q === 'string' ? route.query.q.trim().slice(0, 100) : '',
)
const page = computed(() => {
  const raw = route.query.page
  return typeof raw === 'string' && /^\d+$/.test(raw) && Number(raw) <= 100_000
    ? Math.max(1, Number(raw))
    : 1
})
const pageSize = 20
const search = ref(query.value)
const searchOpen = ref(Boolean(query.value))
const result = ref<BoardListResponse | null>(null)
const loading = ref(true)
const error = ref('')
const slides = ref<Record<number, number>>({})
const lightbox = ref<string | null>(null)
let request = 0
let searchTimer: ReturnType<typeof setTimeout> | undefined
let entry = window.history.state?.position
let restoreY = 0

function readHistory() {
  const state = window.history.state?.piriBoards
  if (state?.user !== auth.user?.id || !state || typeof state.y !== 'number') return
  if (state.slides && typeof state.slides === 'object') slides.value = { ...state.slides }
  if (typeof state.search === 'string') search.value = state.search
  searchOpen.value = Boolean(state.searchOpen || search.value)
  restoreY = Math.max(0, state.y)
}
readHistory()

function storeHistory() {
  const state = window.history.state
  if (state?.position !== entry) return
  window.history.replaceState(
    {
      ...state,
      piriBoards: {
        user: auth.user?.id,
        y: window.scrollY,
        search: search.value,
        searchOpen: searchOpen.value,
        slides: { ...slides.value },
      },
    },
    '',
  )
}

async function load() {
  const token = ++request
  loading.value = true
  error.value = ''
  try {
    let data: BoardListResponse
    if (import.meta.env.VITE_UI_FIXTURE === '1') {
      const items = fixtureBoardPosts
        .map(fixtureBoard)
        .filter(
          (item) =>
            (!type.value || item.board_type === type.value) &&
            (!query.value || (item.title + ' ' + item.description).includes(query.value)),
        )
      data = { items, page: 1, pages: 1, total: items.length, page_size: pageSize }
    } else {
      data = await listBoards({
        board_type: type.value || undefined,
        q: query.value || undefined,
        limit: pageSize,
        offset: (page.value - 1) * pageSize,
      })
    }
    if (!Array.isArray(data?.items) || !Number.isFinite(data.pages))
      throw new Error('ข้อมูลบอร์ดไม่ถูกต้อง')
    if (token === request) result.value = data
  } catch (err) {
    if (token === request) error.value = errorMessage(err, 'โหลดบอร์ดไม่สำเร็จ')
  } finally {
    if (token === request) {
      loading.value = false
      await nextTick()
      if (token === request && !error.value && restoreY > 0) {
        window.scrollTo(0, restoreY)
        restoreY = 0
      }
    }
  }
}

function updateFilters(
  nextType = type.value,
  nextQuery = query.value,
  nextPage = 1,
  replace = false,
) {
  storeHistory()
  const next = {
    ...route.query,
    board_type: nextType || undefined,
    q: nextQuery || undefined,
    page: nextPage > 1 ? String(nextPage) : undefined,
  }
  void router[replace ? 'replace' : 'push']({ name: 'boards', query: next, hash: route.hash })
}

async function toggleSearch() {
  searchOpen.value = !searchOpen.value
  if (!searchOpen.value) {
    search.value = ''
    clearTimeout(searchTimer)
    if (query.value) updateFilters(type.value, '', 1, true)
    return
  }
  await nextTick()
  document.getElementById('pv-board-search')?.focus()
}

function searchFor(value: string) {
  search.value = value
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => updateFilters(type.value, value.trim(), 1, true), 300)
}

watch(query, (value) => {
  search.value = value
  if (value) searchOpen.value = true
})
watch(
  [type, query, page],
  () => {
    if (route.name !== 'boards' && !fixture) return
    clearTimeout(searchTimer)
    if (entry !== window.history.state?.position) {
      entry = window.history.state?.position
      slides.value = {}
      restoreY = 0
      readHistory()
    }
    void load()
    if (search.value.trim() !== query.value) searchFor(search.value)
  },
  { immediate: true },
)

watch(
  () => auth.user?.id,
  () => {
    if (import.meta.env.VITE_UI_FIXTURE !== '1' && auth.isAuthenticated) void bookmarks.load()
  },
  { immediate: true },
)

onBeforeRouteLeave(() => {
  clearTimeout(searchTimer)
  storeHistory()
})
onBeforeUnmount(() => {
  ++request
  clearTimeout(searchTimer)
})

function storeSlide(id: number, index: number) {
  slides.value[id] = index
  storeHistory()
}

function open(id: number, section?: 'comments') {
  storeHistory()
  void router.push({
    name: 'board-detail',
    params: { id },
    hash: section ? '#comments' : '',
    state: { piriBoardSlide: slides.value[id] ?? 0 },
  })
}

async function save(id: number) {
  try {
    const saved = await bookmarks.toggle(id)
    if (saved !== undefined)
      showToast(saved ? 'เก็บไว้ใน ของฉัน → บันทึกไว้' : 'นำออกจากรายการแล้ว')
  } catch (err) {
    showToast(errorMessage(err, 'บันทึกโพสต์ไม่สำเร็จ'))
  }
}
</script>

<template>
  <PvTitleBar title="พูดคุย">
    <PvButton
      icon="search"
      variant="ic"
      aria-label="ค้นหาในบอร์ด"
      :aria-expanded="searchOpen"
      aria-controls="pv-board-search"
      @click="toggleSearch"
    />
    <PvButton icon="edit" variant="primary" @click="router.push({ name: 'board-new' })"
      >เขียนโพสต์</PvButton
    >
  </PvTitleBar>
  <PvField
    v-if="searchOpen"
    :model-value="search"
    kind="search"
    id="pv-board-search"
    label="ค้นหาโพสต์"
    :maxlength="100"
    placeholder="ค้นหาหัวข้อหรือข้อความ"
    @update:model-value="searchFor"
  />
  <PvTabs
    :items="labels"
    :model-value="filters.indexOf(type)"
    @update:model-value="updateFilters(filters[$event] ?? '')"
  />
  <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดบอร์ด…" />
  <PvEmpty v-else-if="error" mode="error" :message="error" @retry="load" />
  <PvEmpty v-else-if="!result?.items.length" message="ยังไม่มีรายการในหมวดนี้" />
  <template v-else>
    <PvBoardCard
      v-for="board in result.items"
      :key="board.id"
      :board="board"
      :authenticated="auth.isAuthenticated"
      :fixture="fixture ? fixtureBoardPosts.find((post) => post.id === board.id) : undefined"
      :can-comment="board.board_type !== 'vote'"
      :slide="slides[board.id] ?? 0"
      :saved="bookmarks.ids.has(board.id)"
      :saving="bookmarks.loading.value || bookmarks.pending.has(board.id)"
      @update:slide="storeSlide(board.id, $event)"
      @open="open(board.id, $event)"
      @zoom="lightbox = $event"
      @save="save(board.id)"
    >
      <button
        v-if="board.board_type === 'vote'"
        type="button"
        class="light sp"
        @click="open(board.id)"
      >
        ดูรายละเอียดโหวต
      </button>
    </PvBoardCard>
    <nav
      v-if="result.pages > 1 || page > 1"
      class="row pv-board-pagination"
      aria-label="หน้ารายการบอร์ด"
    >
      <PvButton icon="back" :disabled="page <= 1" @click="updateFilters(type, query, page - 1)"
        >ก่อนหน้า</PvButton
      >
      <small>หน้า {{ page }} / {{ result.pages }}</small>
      <PvButton
        icon="chev"
        :disabled="page >= result.pages"
        @click="updateFilters(type, query, page + 1)"
        >ถัดไป</PvButton
      >
    </nav>
  </template>
  <PvFooterNote v-if="fixture" variant="faint" />
  <PvLightbox :src="lightbox" @close="lightbox = null" />
</template>

<style scoped>
.pv-board-pagination {
  justify-content: space-between;
  margin-block: 16px;
}
</style>
