<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { listIssues, type IssueSort } from '@/services/issue'
import { useAuthStore } from '@/stores/auth'
import { useIdentity } from '@/composables/useIdentity'
import { statusShort } from '@/constants/status'
import {
  CATEGORY_OPTIONS,
  LEVEL_LABELS,
  MAIN_CATEGORIES,
  MAIN_CATEGORY_LABELS,
  categoryLabel,
  userPyramidLevel,
  type Category,
  type Issue,
  type IssueLevel,
  type IssueListResponse,
  type MainCategory,
} from '@/types/issue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvChip from '@/v2/primitives/PvChip.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'
import { useWorkMode } from '@/v2/composables/useWorkMode'
import { buildQueueDetailQuery } from './issueAccess'
import { errorMessage, issueStatusTag } from './issuePresentation'
import {
  DOING_STATUSES,
  DONE_STATUSES,
  WAITING_STATUSES,
  activeMetricForState,
  buildQueueUrlQuery,
  buildReceivedListParams,
  effectiveQueueResponsibilities,
  hasActiveQueueFilters,
  isQueueDueUrgent,
  mainCategoryOfSubcategory,
  parseQueueUrlState,
  queueDueLabel,
  queueRowSubtitle,
  queueSectionHeading,
  queueStatusLabel,
  receivedQueueScreenState,
  resolveQueueScopeLabels,
  selectablePyramidLevels,
  type QueueFilterState,
} from './receivedQueue'

const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'
const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const identity = useIdentity()
const { setManualWorkMode } = useWorkMode()

const myLevel = computed<IssueLevel | ''>(() => userPyramidLevel(authStore.roles))
const selectableLevels = computed<IssueLevel[]>(() => selectablePyramidLevels(myLevel.value))
const hasLevelChoice = computed(() => selectableLevels.value.length > 1)

const effectiveDuties = computed<Category[]>(() =>
  effectiveQueueResponsibilities(authStore.roles, authStore.responsibilities),
)
const hasResponsibilities = computed(() => effectiveDuties.value.length > 0)
const dutySummaryLabel = computed(() =>
  effectiveDuties.value.map((code) => categoryLabel(code)).join(', '),
)

function readStateFromRoute(): QueueFilterState {
  return parseQueueUrlState(route.query as Record<string, unknown>, {
    myLevel: myLevel.value,
    selectableLevels: selectableLevels.value,
    hasResponsibilities: !isFixture && hasResponsibilities.value,
  })
}

const initial = readStateFromRoute()
const statusFilter = ref(initial.statusFilter)
const dueOnly = ref(initial.dueOnly)
const q = ref(initial.q)
const searchInput = ref(initial.q)
const mainCategory = ref<MainCategory | ''>(initial.mainCategory)
const subcategory = ref<Category | ''>(initial.subcategory)
const respFilterOn = ref(initial.respFilterOn)
const levelSelections = ref<IssueLevel[]>(initial.levelSelections)
const sort = ref<IssueSort>(initial.sort)
const page = ref(initial.page)
const filterSheetOpen = ref(false)

function currentFilterState(): QueueFilterState {
  return {
    statusFilter: statusFilter.value,
    dueOnly: dueOnly.value,
    q: q.value,
    mainCategory: mainCategory.value,
    subcategory: subcategory.value,
    respFilterOn: respFilterOn.value,
    levelSelections: levelSelections.value,
    sort: sort.value,
    page: page.value,
  }
}

// ── Envelopes จาก API จริง (เก็บ envelope เพื่อรองรับ queryCache stale-while-revalidate) ──
const listEnvelope = ref<IssueListResponse | null>(null)
const openCountEnv = ref<{ total: number } | null>(null)
const waitingCountEnv = ref<{ total: number } | null>(null)
const doingCountEnv = ref<{ total: number } | null>(null)
const doneCountEnv = ref<{ total: number } | null>(null)

// ── สถานะโหมด Fixture (`VITE_UI_FIXTURE=1` เท่านั้น) ──
const fixtureItems = ref<Issue[]>([])
const fixtureRoleLabel = ref('')
const fixtureScopeBadge = ref('')
const fixtureCounts = ref({ all: 0, waiting: 0, doing: 0, due: 0, done: 0 })
const fixtureNowMs = ref<number | undefined>(undefined)

const isLoading = ref(true)
const loadError = ref('')

let listRequestSeq = 0
let countsRequestSeq = 0
let lastCountsSignature = ''
let searchTimer: ReturnType<typeof setTimeout> | null = null
let syncingUrl = false

const issues = computed<Issue[]>(() =>
  isFixture ? fixtureItems.value : (listEnvelope.value?.items ?? []),
)
const total = computed(() =>
  isFixture ? fixtureItems.value.length : (listEnvelope.value?.total ?? 0),
)
const totalPages = computed(() => {
  if (isFixture) return 1
  const pages = listEnvelope.value?.pages ?? Math.ceil(total.value / PAGE_SIZE)
  return Math.max(1, pages)
})

const activeMetric = computed(() =>
  activeMetricForState({ statusFilter: statusFilter.value, dueOnly: dueOnly.value }),
)
const isDoneActive = computed(() => activeMetric.value === 'done')
const sectionHeading = computed(() =>
  queueSectionHeading({ statusFilter: statusFilter.value, dueOnly: dueOnly.value }),
)

const scopeLabels = computed(() =>
  resolveQueueScopeLabels({
    roles: authStore.roles,
    isAdmin: authStore.isAdmin,
    effectiveResponsibilities: effectiveDuties.value,
    respFilterOn: respFilterOn.value,
    levelSelections: levelSelections.value,
  }),
)

const scopeBadgeLabel = computed(() =>
  isFixture ? fixtureScopeBadge.value : scopeLabels.value.queueBadgeLabel,
)
const footerRoleLabel = computed(() =>
  isFixture ? fixtureRoleLabel.value : identity.roleLabel.value,
)

const metricCounts = computed(() => {
  if (isFixture) {
    return {
      all: String(fixtureCounts.value.all),
      waiting: String(fixtureCounts.value.waiting),
      doing: String(fixtureCounts.value.doing),
      due: String(fixtureCounts.value.due),
      done: String(fixtureCounts.value.done),
    }
  }
  return {
    all: openCountEnv.value !== null ? String(openCountEnv.value.total) : '—',
    waiting: waitingCountEnv.value !== null ? String(waitingCountEnv.value.total) : '—',
    doing: doingCountEnv.value !== null ? String(doingCountEnv.value.total) : '—',
    // GET /api/issues ยังไม่มีตัวกรอง/ยอดรวมวันครบกำหนดจากเซิร์ฟเวอร์ — ห้ามคำนวณจากหน้าปัจจุบันหรือแสดง 0 ปลอม
    due: '—',
    done: doneCountEnv.value !== null ? String(doneCountEnv.value.total) : '0',
  }
})

const hasAnyFilter = computed(() =>
  hasActiveQueueFilters(currentFilterState(), {
    myLevel: myLevel.value,
    hasLevelChoice: hasLevelChoice.value,
    hasResponsibilities: !isFixture && hasResponsibilities.value,
  }),
)

const extraFilterCount = computed(() => {
  let count = 0
  if (mainCategory.value || subcategory.value) count += 1
  if (hasResponsibilities.value && !isFixture && !respFilterOn.value) count += 1
  if (
    hasLevelChoice.value &&
    myLevel.value &&
    (levelSelections.value.length !== 1 || levelSelections.value[0] !== myLevel.value)
  ) {
    count += 1
  }
  if (sort.value !== 'desc') count += 1
  if (activeMetric.value === 'custom') count += 1
  return count
})

const screenState = computed(() =>
  receivedQueueScreenState({
    isLoading: isLoading.value,
    hasError: Boolean(loadError.value),
    count: issues.value.length,
    hasAnyFilter: hasAnyFilter.value,
    isUnsupportedDue: !isFixture && dueOnly.value,
  }),
)

const currentUserId = computed<number | null>(() =>
  isFixture ? null : (authStore.user?.id ?? null),
)

const detailQuery = computed(() => buildQueueDetailQuery(route.query as Record<string, unknown>))

// ค่าที่ผูกกับ `<select aria-label="กรองหมวด">` ใน `.queueTools`
const toolbarCategoryValue = computed<string>(() => {
  if (!isFixture && respFilterOn.value && hasResponsibilities.value) return '__duty__'
  if (subcategory.value) return `sub:${subcategory.value}`
  if (mainCategory.value) return mainCategory.value
  return ''
})

const mainCategoryOptions: ReadonlyArray<{ value: MainCategory; label: string }> = [
  { value: 'suggestion', label: MAIN_CATEGORY_LABELS.suggestion },
  { value: 'wellbeing', label: MAIN_CATEGORY_LABELS.wellbeing },
  { value: 'report', label: MAIN_CATEGORY_LABELS.report },
]

const availableSubcategories = computed(() => {
  if (!mainCategory.value) return CATEGORY_OPTIONS
  const info = MAIN_CATEGORIES[mainCategory.value]
  if (!info) return []
  return Object.entries(info.subcategories).map(([value, label]) => ({
    value: value as Category,
    label,
    main: mainCategory.value as MainCategory,
  }))
})

const granularStatuses = [
  { value: 'not_resolved', label: 'ยังไม่เสร็จ' },
  { value: '', label: 'ทุกสถานะ' },
  { value: 'pending', label: statusShort('pending') },
  { value: 'in_progress', label: statusShort('in_progress') },
  { value: 'escalated', label: statusShort('escalated') },
  { value: 'resolved', label: statusShort('resolved') },
  { value: 'rejected', label: statusShort('rejected') },
  { value: 'cancelled', label: statusShort('cancelled') },
] as const

function countsScopeSignature(state: QueueFilterState): string {
  return JSON.stringify({
    q: state.q.trim(),
    main: state.respFilterOn ? '' : state.mainCategory,
    sub: state.respFilterOn ? '' : state.subcategory,
    resp: state.respFilterOn ? effectiveDuties.value.join(',') : '',
    levels: hasLevelChoice.value ? state.levelSelections.join(',') : '',
  })
}

async function syncStateToUrl(): Promise<void> {
  const nextQuery = buildQueueUrlQuery(
    currentFilterState(),
    route.query as Record<string, unknown>,
    {
      myLevel: myLevel.value,
      hasResponsibilities: !isFixture && hasResponsibilities.value,
    },
  )
  syncingUrl = true
  try {
    await router.replace({ query: nextQuery })
  } finally {
    syncingUrl = false
  }
}

async function loadFixture(): Promise<void> {
  if (import.meta.env.VITE_UI_FIXTURE !== '1') return
  isLoading.value = true
  loadError.value = ''
  try {
    const mod = await import('@/v2/fixtures/receivedQueueReference')
    const rawVariant = typeof route.query.fixture === 'string' ? route.query.fixture : undefined
    const snap = mod.resolveFixtureQueueSnapshot(rawVariant, currentFilterState())
    fixtureNowMs.value = mod.FIXTURE_QUEUE_NOW_MS
    fixtureRoleLabel.value = snap.roleLabel
    fixtureScopeBadge.value = snap.scopeBadgeLabel
    fixtureCounts.value = snap.counts
    fixtureItems.value = snap.items
  } finally {
    isLoading.value = false
  }
}

async function loadCounts(
  state: QueueFilterState,
  alreadyLoadedStatus?: string,
  alreadyEnv?: IssueListResponse,
): Promise<void> {
  const sig = countsScopeSignature(state)
  const cSeq = ++countsRequestSeq

  if (hasLevelChoice.value && state.levelSelections.length === 0) {
    openCountEnv.value = { total: 0 }
    waitingCountEnv.value = { total: 0 }
    doingCountEnv.value = { total: 0 }
    doneCountEnv.value = { total: 0 }
    lastCountsSignature = sig
    return
  }

  if (alreadyLoadedStatus === 'not_resolved' && alreadyEnv) openCountEnv.value = alreadyEnv
  else if (alreadyLoadedStatus === WAITING_STATUSES && alreadyEnv)
    waitingCountEnv.value = alreadyEnv
  else if (alreadyLoadedStatus === DOING_STATUSES && alreadyEnv) doingCountEnv.value = alreadyEnv
  else if (alreadyLoadedStatus === DONE_STATUSES && alreadyEnv) doneCountEnv.value = alreadyEnv

  // ถ้าขอบเขตตัวกรองเดิมโหลดยอดครบแล้ว (เช่น เปลี่ยนหน้าหรือสลับแท็บสถานะ) ไม่ต้องยิงนับซ้ำ
  if (
    sig === lastCountsSignature &&
    openCountEnv.value !== null &&
    waitingCountEnv.value !== null &&
    doingCountEnv.value !== null &&
    doneCountEnv.value !== null
  ) {
    return
  }

  const fetchBucket = async (statusKey: string): Promise<{ total: number } | null> => {
    if (statusKey === alreadyLoadedStatus && alreadyEnv) return alreadyEnv
    try {
      return await listIssues(
        buildReceivedListParams(state, {
          hasLevelChoice: hasLevelChoice.value,
          effectiveResponsibilities: effectiveDuties.value,
          pageSize: PAGE_SIZE,
          statusOverride: statusKey,
          limitOverride: 1,
          offsetOverride: 0,
        }),
      )
    } catch {
      return null
    }
  }

  // ถ้ายอดยังไม่เสร็จรวมเป็น 0 อยู่แล้ว ยอดรอรับและกำลังทำเป็น 0 แน่นอนตามเซตย่อยของสถานะ
  if (alreadyLoadedStatus === 'not_resolved' && alreadyEnv && alreadyEnv.total === 0) {
    waitingCountEnv.value = { total: 0 }
    doingCountEnv.value = { total: 0 }
    const doneRes = await fetchBucket(DONE_STATUSES)
    if (cSeq !== countsRequestSeq) return
    if (doneRes) doneCountEnv.value = doneRes
    lastCountsSignature = sig
    return
  }

  const [openRes, waitingRes, doingRes, doneRes] = await Promise.all([
    fetchBucket('not_resolved'),
    fetchBucket(WAITING_STATUSES),
    fetchBucket(DOING_STATUSES),
    fetchBucket(DONE_STATUSES),
  ])
  if (cSeq !== countsRequestSeq) return

  if (openRes) openCountEnv.value = openRes
  if (waitingRes) waitingCountEnv.value = waitingRes
  if (doingRes) doingCountEnv.value = doingRes
  if (doneRes) doneCountEnv.value = doneRes
  if (openRes && waitingRes && doingRes && doneRes) {
    lastCountsSignature = sig
  }
}

async function loadLive(): Promise<void> {
  const state = currentFilterState()
  const seq = ++listRequestSeq

  if (state.dueOnly) {
    isLoading.value = false
    loadError.value = ''
    void loadCounts(state)
    return
  }

  if (hasLevelChoice.value && state.levelSelections.length === 0) {
    isLoading.value = false
    loadError.value = ''
    listEnvelope.value = { items: [], total: 0, page: 1, page_size: PAGE_SIZE, pages: 0 }
    void loadCounts(state)
    return
  }

  isLoading.value = true
  loadError.value = ''
  try {
    const res = await listIssues(
      buildReceivedListParams(state, {
        hasLevelChoice: hasLevelChoice.value,
        effectiveResponsibilities: effectiveDuties.value,
        pageSize: PAGE_SIZE,
      }),
    )
    if (seq !== listRequestSeq) return
    listEnvelope.value = res
    void loadCounts(state, state.statusFilter, res)
  } catch (cause) {
    if (seq !== listRequestSeq) return
    loadError.value = errorMessage(cause, 'โหลดรายการเรื่องที่รับผิดชอบไม่สำเร็จ')
  } finally {
    if (seq === listRequestSeq) {
      isLoading.value = false
    }
  }
}

function reloadAll(forceCounts = false): void {
  if (forceCounts) lastCountsSignature = ''
  if (isFixture) {
    void loadFixture()
    return
  }
  void loadLive()
}

function selectMetric(metric: 'all' | 'waiting' | 'doing' | 'due'): void {
  if (metric === 'due') {
    if (dueOnly.value) return
    dueOnly.value = true
  } else {
    const nextStatus =
      metric === 'all' ? 'not_resolved' : metric === 'waiting' ? WAITING_STATUSES : DOING_STATUSES
    if (!dueOnly.value && statusFilter.value === nextStatus) return
    dueOnly.value = false
    statusFilter.value = nextStatus
  }
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function toggleDone(): void {
  dueOnly.value = false
  statusFilter.value = isDoneActive.value ? 'not_resolved' : DONE_STATUSES
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function applyGranularStatus(nextStatus: string): void {
  dueOnly.value = false
  statusFilter.value = nextStatus
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function onSearchInput(event: Event): void {
  const val = (event.target as HTMLInputElement).value
  searchInput.value = val
  if (isFixture) {
    q.value = val
    void loadFixture()
    return
  }
  if (searchTimer !== null) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchTimer = null
    if (q.value === searchInput.value) return
    q.value = searchInput.value
    page.value = 1
    void syncStateToUrl()
    reloadAll()
  }, SEARCH_DEBOUNCE_MS)
}

function flushSearchNow(): void {
  if (searchTimer !== null) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
  if (q.value === searchInput.value) return
  q.value = searchInput.value
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function onToolbarCategoryChange(event: Event): void {
  const raw = (event.target as HTMLSelectElement).value
  if (raw === '__duty__') {
    respFilterOn.value = true
    mainCategory.value = ''
    subcategory.value = ''
  } else if (raw === '') {
    respFilterOn.value = false
    mainCategory.value = ''
    subcategory.value = ''
  } else if (raw.startsWith('sub:')) {
    const sub = raw.slice(4) as Category
    respFilterOn.value = false
    subcategory.value = sub
    mainCategory.value = mainCategoryOfSubcategory(sub)
  } else {
    respFilterOn.value = false
    mainCategory.value = raw as MainCategory
    subcategory.value = ''
  }
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function onToggleResponsibility(on: boolean): void {
  if (respFilterOn.value === on) return
  respFilterOn.value = on
  mainCategory.value = ''
  subcategory.value = ''
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function onSheetMainCategoryChange(event: Event): void {
  const nextMain = (event.target as HTMLSelectElement).value as MainCategory | ''
  respFilterOn.value = false
  mainCategory.value = nextMain
  if (subcategory.value && mainCategoryOfSubcategory(subcategory.value) !== nextMain) {
    subcategory.value = ''
  }
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function onSheetSubcategoryChange(event: Event): void {
  const nextSub = (event.target as HTMLSelectElement).value as Category | ''
  respFilterOn.value = false
  subcategory.value = nextSub
  if (nextSub && !mainCategory.value) {
    mainCategory.value = mainCategoryOfSubcategory(nextSub)
  }
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function togglePyramidLevel(lv: IssueLevel): void {
  levelSelections.value = levelSelections.value.includes(lv)
    ? levelSelections.value.filter((item) => item !== lv)
    : [...levelSelections.value, lv]
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function onSortChange(event: Event): void {
  const nextSort = (event.target as HTMLSelectElement).value === 'asc' ? 'asc' : 'desc'
  if (sort.value === nextSort) return
  sort.value = nextSort
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function changePage(nextPage: number): void {
  const bounded = Math.min(totalPages.value, Math.max(1, nextPage))
  if (bounded === page.value) return
  page.value = bounded
  void syncStateToUrl()
  reloadAll()
}

function clearFilters(): void {
  if (searchTimer !== null) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
  dueOnly.value = false
  statusFilter.value = 'not_resolved'
  q.value = ''
  searchInput.value = ''
  mainCategory.value = ''
  subcategory.value = ''
  respFilterOn.value = !isFixture && hasResponsibilities.value
  levelSelections.value = myLevel.value ? [myLevel.value] : []
  sort.value = 'desc'
  page.value = 1
  void syncStateToUrl()
  reloadAll()
}

function openPlaybooks(): void {
  setManualWorkMode(true)
  void router.push({ name: 'playbooks' })
}

// เมื่อข้อมูลผู้ใช้ (`authStore.roles`) เพิ่งโหลดเสร็จหลัง mount หรือ URL เปลี่ยนจาก back/forward
watch([myLevel, hasResponsibilities], () => {
  if (syncingUrl) return
  const next = readStateFromRoute()
  statusFilter.value = next.statusFilter
  dueOnly.value = next.dueOnly
  q.value = next.q
  searchInput.value = next.q
  mainCategory.value = next.mainCategory
  subcategory.value = next.subcategory
  respFilterOn.value = next.respFilterOn
  levelSelections.value = next.levelSelections
  sort.value = next.sort
  page.value = next.page
  reloadAll(true)
})

watch(
  () => route.query,
  () => {
    if (syncingUrl) return
    const next = readStateFromRoute()
    statusFilter.value = next.statusFilter
    dueOnly.value = next.dueOnly
    q.value = next.q
    searchInput.value = next.q
    mainCategory.value = next.mainCategory
    subcategory.value = next.subcategory
    respFilterOn.value = next.respFilterOn
    levelSelections.value = next.levelSelections
    sort.value = next.sort
    page.value = next.page
    reloadAll()
  },
)

onMounted(() => {
  reloadAll(true)
})

onBeforeUnmount(() => {
  if (searchTimer !== null) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
})
</script>

<template>
  <PvTitleBar title="เรื่องที่รับผิดชอบ">
    <button type="button" class="light" data-testid="queue-playbooks-link" @click="openPlaybooks">
      <PvIcon name="book" />คู่มือ
    </button>
  </PvTitleBar>

  <span class="scope inline desk" data-testid="queue-scope-badge">
    <PvIcon name="shield" /> {{ scopeBadgeLabel }}
  </span>

  <div class="metricrow">
    <button
      type="button"
      class="metric"
      :class="{ on: activeMetric === 'all' }"
      :aria-pressed="activeMetric === 'all'"
      data-testid="metric-all"
      @click="selectMetric('all')"
    >
      <small>ทั้งหมด</small>
      <strong>{{ metricCounts.all }}</strong>
      <span class="badge"><PvIcon name="job" /></span>
    </button>

    <button
      type="button"
      class="metric"
      :class="{ on: activeMetric === 'waiting' }"
      :aria-pressed="activeMetric === 'waiting'"
      data-testid="metric-waiting"
      @click="selectMetric('waiting')"
    >
      <small>รอรับ</small>
      <strong>{{ metricCounts.waiting }}</strong>
      <span class="badge sand"><PvIcon name="time" /></span>
    </button>

    <button
      type="button"
      class="metric"
      :class="{ on: activeMetric === 'doing' }"
      :aria-pressed="activeMetric === 'doing'"
      data-testid="metric-doing"
      @click="selectMetric('doing')"
    >
      <small>กำลังทำ</small>
      <strong>{{ metricCounts.doing }}</strong>
      <span class="badge mint"><PvIcon name="edit" /></span>
    </button>

    <button
      type="button"
      class="metric"
      :class="{ on: activeMetric === 'due' }"
      :aria-pressed="activeMetric === 'due'"
      data-testid="metric-due"
      @click="selectMetric('due')"
    >
      <small>ใกล้ครบ / เกิน</small>
      <strong>{{ metricCounts.due }}</strong>
      <span class="badge rose"><PvIcon name="flag" /></span>
    </button>
  </div>

  <div class="row">
    <h3 class="grow">{{ sectionHeading }}</h3>
    <button
      v-if="!isFixture"
      type="button"
      class="textbtn"
      data-testid="queue-filter-open"
      @click="filterSheetOpen = true"
    >
      {{ extraFilterCount > 0 ? `ตัวกรอง (${extraFilterCount})` : 'ตัวกรอง' }}
    </button>
    <button type="button" class="textbtn" data-testid="toggle-done" @click="toggleDone">
      {{ isDoneActive ? 'ดูทั้งหมด' : `จบแล้ว (${metricCounts.done})` }}
    </button>
  </div>

  <div class="paper desklist">
    <div class="queueTools">
      <input
        :value="searchInput"
        type="search"
        aria-label="ค้นหาในคิว"
        placeholder="ค้นหาหัวข้อ เลขเรื่อง หรือห้อง"
        maxlength="100"
        data-testid="queue-search"
        @input="onSearchInput"
        @keydown.enter.prevent="flushSearchNow"
      />
      <select
        :value="toolbarCategoryValue"
        aria-label="กรองหมวด"
        data-testid="queue-category-select"
        @change="onToolbarCategoryChange"
      >
        <option v-if="!isFixture && hasResponsibilities" value="__duty__">
          เฉพาะหน้าที่ ({{ dutySummaryLabel }})
        </option>
        <option value="">ทุกหมวด</option>
        <option v-for="mc in mainCategoryOptions" :key="mc.value" :value="mc.value">
          {{ mc.label }}
        </option>
        <template v-if="!isFixture">
          <optgroup
            v-for="mc in mainCategoryOptions"
            :key="`group-${mc.value}`"
            :label="`หมวดย่อย · ${mc.label}`"
          >
            <option
              v-for="(subLabel, subCode) in MAIN_CATEGORIES[mc.value].subcategories"
              :key="subCode"
              :value="`sub:${subCode}`"
            >
              {{ subLabel }}
            </option>
          </optgroup>
        </template>
      </select>
    </div>

    <div id="queueRows">
      <PvEmpty
        v-if="screenState === 'loading'"
        mode="loading"
        message="กำลังโหลดรายการเรื่องที่รับผิดชอบ…"
        data-testid="queue-loading"
      />

      <PvEmpty
        v-else-if="screenState === 'error'"
        mode="error"
        :message="loadError"
        data-testid="queue-error"
        @retry="reloadAll(true)"
      />

      <div
        v-else-if="screenState === 'unsupported-due'"
        class="empty"
        role="status"
        data-testid="queue-due-unsupported"
      >
        <p>รายการคิวยังไม่รองรับการกรองตามวันครบกำหนดจากเซิร์ฟเวอร์</p>
        <small>
          API รายการคิวรวมยังไม่มีพารามิเตอร์กรองวันครบกำหนด — กรุณาเลือก “กำลังทำ”
          เพื่อเปิดดูเวลานับถอยหลังในรายละเอียดแต่ละเรื่อง
        </small>
        <div class="sp">
          <PvButton variant="light" data-testid="queue-switch-doing" @click="selectMetric('doing')">
            ดูเรื่องที่กำลังทำ
          </PvButton>
        </div>
      </div>

      <div
        v-else-if="screenState === 'empty-filtered'"
        class="empty"
        role="status"
        data-testid="queue-empty-filtered"
      >
        <p>ไม่มีเรื่องตรงกับตัวกรอง</p>
        <template v-if="!isFixture">
          <small>ลองลดตัวกรองหรือคำค้นหา หรือกลับไปดูเรื่องที่ยังไม่เสร็จทั้งหมด</small>
          <div class="sp">
            <PvButton variant="light" data-testid="queue-clear-filters" @click="clearFilters">
              ล้างตัวกรอง
            </PvButton>
          </div>
        </template>
      </div>

      <div
        v-else-if="screenState === 'empty'"
        class="empty"
        role="status"
        data-testid="queue-empty"
      >
        <p>
          {{
            isDoneActive ? 'ยังไม่มีเรื่องที่จบแล้วในขอบเขตนี้' : 'ไม่มีเรื่องค้างอยู่ที่ระดับนี้'
          }}
        </p>
        <small v-if="!isFixture"> เมื่อมีเรื่องส่งมาถึงขอบเขตที่คุณรับผิดชอบ จะแสดงที่นี่ </small>
      </div>

      <template v-else>
        <div class="tr hd" data-testid="queue-table-header">
          <span>เรื่อง / ห้อง</span>
          <span>ผู้รับผิดชอบ</span>
          <span>สถานะ</span>
          <span>เวลา</span>
          <span></span>
        </div>

        <RouterLink
          v-for="item in issues"
          :key="item.id"
          class="tr"
          :data-testid="`queue-row-${item.id}`"
          :data-own-issue="
            currentUserId !== null && item.reporter_id === currentUserId ? 'true' : undefined
          "
          :to="{ name: 'issue-detail', params: { id: item.id }, query: detailQuery }"
        >
          <span>
            <b>{{ item.title }}</b>
            <small>{{ queueRowSubtitle(item, currentUserId) }}</small>
          </span>
          <span class="owner">{{ item.current_assignee_name || '—' }}</span>
          <span class="status">
            <span class="tag" :class="issueStatusTag(item.status)">
              {{ queueStatusLabel(item.status) }}
            </span>
          </span>
          <small class="due" :class="{ red: isQueueDueUrgent(item, fixtureNowMs) }">
            {{ queueDueLabel(item, fixtureNowMs) }}
          </small>
          <PvIcon name="chev" icon-class="muted" />
        </RouterLink>
      </template>
    </div>

    <div
      v-if="!isFixture && screenState === 'ready' && totalPages > 1"
      class="row queuePages"
      data-testid="queue-pagination"
    >
      <PvButton
        variant="light"
        :disabled="page <= 1"
        data-testid="queue-page-prev"
        @click="changePage(page - 1)"
      >
        ก่อนหน้า
      </PvButton>
      <span class="muted grow">หน้า {{ page }} / {{ totalPages }} · {{ total }} เรื่อง</span>
      <PvButton
        variant="light"
        :disabled="page >= totalPages"
        data-testid="queue-page-next"
        @click="changePage(page + 1)"
      >
        ถัดไป
      </PvButton>
    </div>
  </div>

  <small>เมื่อส่งต่อ เรื่องจะย้ายไปยังคิวระดับถัดไป ผู้แจ้งยังติดตามได้จาก “ของฉัน”</small>

  <PvFooterNote variant="work" :role-label="footerRoleLabel" />

  <PvSheet v-if="!isFixture" v-model="filterSheetOpen" title="ตัวกรองเรื่องที่รับผิดชอบ">
    <PvSwitchLine
      v-if="hasResponsibilities"
      :model-value="respFilterOn"
      title="กรองเฉพาะเรื่องในหน้าที่ของฉัน"
      :subtitle="`หมวดที่รับผิดชอบ: ${dutySummaryLabel}`"
      data-testid="toggle-responsibility"
      @update:model-value="onToggleResponsibility"
    />

    <label class="label" for="queue-filter-main">หมวดหลัก</label>
    <select
      id="queue-filter-main"
      :value="mainCategory"
      :disabled="respFilterOn && hasResponsibilities"
      data-testid="filter-main-category"
      @change="onSheetMainCategoryChange"
    >
      <option value="">
        {{ respFilterOn && hasResponsibilities ? 'กรองตามหน้าที่อยู่' : 'ทุกหมวดหลัก' }}
      </option>
      <option v-for="mc in mainCategoryOptions" :key="mc.value" :value="mc.value">
        {{ mc.label }}
      </option>
    </select>

    <label class="label" for="queue-filter-sub">หมวดย่อย</label>
    <select
      id="queue-filter-sub"
      :value="subcategory"
      :disabled="respFilterOn && hasResponsibilities"
      data-testid="filter-subcategory"
      @change="onSheetSubcategoryChange"
    >
      <option value="">
        {{ respFilterOn && hasResponsibilities ? 'ใช้หมวดตามหน้าที่ด้านบน' : 'ทุกหมวดย่อย' }}
      </option>
      <option v-for="sc in availableSubcategories" :key="sc.value" :value="sc.value">
        {{ sc.label }}
      </option>
    </select>

    <div v-if="hasLevelChoice" class="sp" data-testid="filter-pyramid-levels">
      <span class="label">ระดับตามพีระมิด</span>
      <label v-for="lv in selectableLevels" :key="lv" class="step">
        <input
          type="checkbox"
          :checked="levelSelections.includes(lv)"
          :data-testid="`level-checkbox-${lv}`"
          @change="togglePyramidLevel(lv)"
        />
        <span>
          {{ LEVEL_LABELS[lv] }}
          <small v-if="lv === myLevel">ระดับปัจจุบันของฉัน</small>
        </span>
      </label>
      <small v-if="levelSelections.length === 0" class="red">
        ยังไม่ได้เลือกระดับ — ต้องเลือกอย่างน้อย 1 ระดับจึงจะเห็นรายการ
      </small>
      <small v-else>
        บทบาทระดับสูงสามารถมองลงดูเรื่องในระดับต่ำกว่าภายในขอบเขตห้อง/ชั้นของตนได้
      </small>
    </div>

    <div class="sp">
      <span class="label">สถานะเรื่อง</span>
      <div class="pillrow">
        <PvChip
          v-for="st in granularStatuses"
          :key="st.value || 'all'"
          :active="!dueOnly && statusFilter === st.value"
          :data-testid="`status-chip-${st.value || 'all'}`"
          @click="applyGranularStatus(st.value)"
        >
          {{ st.label }}
        </PvChip>
      </div>
    </div>

    <label class="label" for="queue-filter-sort">การเรียงลำดับ</label>
    <select id="queue-filter-sort" :value="sort" data-testid="filter-sort" @change="onSortChange">
      <option value="desc">ใหม่สุดก่อน</option>
      <option value="asc">เก่าสุดก่อน</option>
    </select>

    <template #footer>
      <PvButton data-testid="sheet-clear-filters" @click="clearFilters">ล้างตัวกรอง</PvButton>
      <PvButton variant="primary" class="grow" @click="filterSheetOpen = false">
        ดูผลลัพธ์
      </PvButton>
    </template>
  </PvSheet>
</template>

<style scoped>
a.tr:hover {
  background: #fff9f9;
}

#queueRows :deep(.paper.empty) {
  border: 0;
  margin: 0;
  box-shadow: none;
  border-radius: 0 0 19px 19px;
}

.queuePages {
  padding: 12px 18px;
  border-top: 1px solid var(--pv-line);
}
</style>
