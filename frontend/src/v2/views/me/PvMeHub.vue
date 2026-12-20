<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { listIssues } from '@/services/issue'
import { getMyActivity } from '@/services/me'
import { listBookmarks } from '@/services/bookmark'
import { useAuthStore } from '@/stores/auth'
import { statusShort } from '@/constants/status'
import { fmtDayTime, fmtRelative } from '@/datetime'
import type { Issue } from '@/types/issue'
import { ACTIVITY_TABS, ACTIVITY_VERBS, type ActivityItem, type ActivityResponse, type ActivityType } from '@/types/me'
import { DELETED_SOURCE_LABEL, ENTITY_LABELS, bookmarkPath, type Bookmark, type BookmarkEntityType } from '@/types/bookmark'
import PvAvatar from '@/v2/icons/PvAvatar.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvChip from '@/v2/primitives/PvChip.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvIssueTickets from '@/v2/views/issues/PvIssueTickets.vue'
import { errorMessage } from '@/v2/views/issues/issuePresentation'

const props = withDefaults(defineProps<{ initialTab?: 'issues' | 'activity' | 'bookmarks' }>(), {
  initialTab: 'issues',
})
const PAGE_SIZE = 20
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const tabs = ['เรื่องที่แจ้ง', 'กิจกรรมของฉัน', 'บันทึกไว้'] as const
const tabKeys = ['issues', 'activity', 'bookmarks'] as const
const requested = typeof route.query.tab === 'string' ? route.query.tab : ''
const startTab = tabKeys.find((key) => key === requested) ?? props.initialTab
const tab = ref(Math.max(0, tabKeys.indexOf(startTab)))

const displayName = computed(() => auth.user?.full_name || auth.user?.username || 'ผู้ใช้')
const subtitle = computed(() => {
  const role = auth.roles[0]
  return [role?.room_name, role?.role ? 'นักเรียน' : ''].filter(Boolean).join(' · ') || 'บัญชีของฉัน'
})

// ── เรื่องของฉัน ──
const issues = ref<Issue[]>([])
const issuesLoading = ref(true)
const issuesError = ref('')
const issuesTotal = ref(0)
const issuesPage = ref(1)
const issuesPages = ref(1)
const statusFilter = ref(typeof route.query.status === 'string' ? route.query.status : '')
const q = ref('')
const sort = ref<'asc' | 'desc'>('desc')
const filterOpen = ref(false)
const statuses = [
  { value: '', label: 'ทั้งหมด' },
  { value: 'pending', label: statusShort('pending') },
  { value: 'in_progress', label: statusShort('in_progress') },
  { value: 'escalated', label: statusShort('escalated') },
  { value: 'resolved', label: statusShort('resolved') },
  { value: 'rejected', label: statusShort('rejected') },
  { value: 'cancelled', label: statusShort('cancelled') },
]

async function loadIssues() {
  issuesLoading.value = true
  issuesError.value = ''
  try {
    const params = {
      mine: true,
      status: statusFilter.value || undefined,
      q: q.value.trim() || undefined,
      sort: sort.value,
      limit: PAGE_SIZE,
      offset: (issuesPage.value - 1) * PAGE_SIZE,
    }
    if (import.meta.env.VITE_UI_FIXTURE === '1') {
      const fixture = await import('@/v2/fixtures/issueReference')
      const res = fixture.fixtureIssueList({ ...params, offset: (issuesPage.value - 1) * PAGE_SIZE })
      issues.value = res.items
      issuesTotal.value = res.total
      issuesPages.value = Math.max(1, res.pages)
    } else {
      const res = await listIssues(params)
      issues.value = res.items
      issuesTotal.value = res.total
      issuesPages.value = Math.max(1, res.pages)
    }
  } catch (cause) {
    issuesError.value = errorMessage(cause, 'โหลดรายการเรื่องไม่สำเร็จ')
  } finally {
    issuesLoading.value = false
  }
}

function clearIssueFilters() {
  q.value = ''
  statusFilter.value = ''
  issuesPage.value = 1
  if (route.query.status !== undefined) {
    const next = { ...route.query }
    delete next.status
    void router.replace({ query: next })
  } else void loadIssues()
}

function changePage(delta: number) {
  const next = Math.min(issuesPages.value, Math.max(1, issuesPage.value + delta))
  if (next === issuesPage.value) return
  issuesPage.value = next
  void loadIssues()
}

function applyStatus(value: string) {
  statusFilter.value = value
  issuesPage.value = 1
  const next = { ...route.query }
  if (value) next.status = value
  else delete next.status
  if (route.query.status !== (value || undefined)) void router.replace({ query: next })
  else void loadIssues()
}

function applyFilters() {
  issuesPage.value = 1
  filterOpen.value = false
  const next = { ...route.query }
  if (statusFilter.value) next.status = statusFilter.value
  else delete next.status
  if (route.query.status !== (statusFilter.value || undefined)) void router.replace({ query: next })
  else void loadIssues()
}

watch(
  () => route.query.status,
  (value) => {
    statusFilter.value = typeof value === 'string' ? value : ''
    issuesPage.value = 1
    if (tab.value === 0) void loadIssues()
  },
)

// ── กิจกรรมของฉัน ──
const actItems = ref<ActivityItem[]>([])
const actCounts = ref<Partial<Record<ActivityType, number>>>({})
const actLoading = ref(false)
const actError = ref('')
const actType = ref<ActivityType | ''>('')
const actLoaded = ref(false)

async function loadActivity() {
  actLoading.value = true
  actError.value = ''
  try {
    let res: ActivityResponse
    if (import.meta.env.VITE_UI_FIXTURE === '1') {
      const fixture = await import('@/v2/fixtures/issueReference')
      res = fixture.FIXTURE_ACTIVITY_EMPTY
    } else {
      res = await getMyActivity({
        activity_type: actType.value || undefined,
        limit: PAGE_SIZE,
        offset: 0,
      })
    }
    actItems.value = res.items
    actCounts.value = res.counts ?? {}
    actLoaded.value = true
  } catch (cause) {
    actError.value = errorMessage(cause, 'โหลดกิจกรรมไม่สำเร็จ')
  } finally {
    actLoading.value = false
  }
}

// ── บันทึกไว้ ──
const bmItems = ref<Bookmark[]>([])
const bmLoading = ref(false)
const bmError = ref('')
const bmEntityType = ref<BookmarkEntityType | ''>('')
const bmLoaded = ref(false)

async function loadBookmarks() {
  bmLoading.value = true
  bmError.value = ''
  try {
    if (import.meta.env.VITE_UI_FIXTURE === '1') {
      const fixture = await import('@/v2/fixtures/issueReference')
      bmItems.value = fixture.FIXTURE_BOOKMARKS_EMPTY.items
    } else {
      const res = await listBookmarks({
        entity_type: bmEntityType.value || undefined,
        limit: PAGE_SIZE,
        offset: 0,
      })
      bmItems.value = res.items
    }
    bmLoaded.value = true
  } catch (cause) {
    bmError.value = errorMessage(cause, 'โหลดรายการที่บันทึกไว้ไม่สำเร็จ')
  } finally {
    bmLoading.value = false
  }
}

async function switchTab(index: number) {
  tab.value = index
  await nextTick()
  if (index === 0 && !issues.value.length && !issuesLoading.value) void loadIssues()
  if (index === 1 && !actLoaded.value && !actLoading.value) void loadActivity()
  if (index === 2 && !bmLoaded.value && !bmLoading.value) void loadBookmarks()
}

function pickActivityType(type: ActivityType | '') {
  actType.value = type
  void loadActivity()
}

function activityMeta(item: ActivityItem): string | null {
  if (item.meta === null) return null
  return item.activity_type === 'issue_created' ? statusShort(item.meta) : `เลือก “${item.meta}”`
}

onMounted(() => {
  if (tab.value === 0) void loadIssues()
  else if (tab.value === 1) void loadActivity()
  else void loadBookmarks()
})
</script>

<template>
  <PvPaper class="row me-head">
      <PvAvatar :name="displayName" :variant="0" />
      <div class="grow">
        <h2>{{ displayName }}</h2>
        <small>{{ subtitle }}</small>
      </div>
      <PvButton variant="ic" icon="me" aria-label="บัญชีของฉัน" @click="router.push('/app/profile')" />
      <PvButton variant="ic" icon="grid" aria-label="เมนูอื่น" @click="router.push('/app/more')" />
    </PvPaper>

    <PvTabs :items="tabs" :model-value="tab" @update:model-value="switchTab" />

    <!-- เรื่องที่แจ้ง -->
    <template v-if="tab === 0">
      <PvPaper>
        <div class="row">
          <h3 class="grow">เรื่องของฉัน</h3>
          <PvButton variant="textbtn" data-testid="issue-filter-open" @click="filterOpen = true">
            {{ statusFilter || q ? 'ตัวกรอง · ใช้งานอยู่' : 'ตัวกรอง' }}
          </PvButton>
          <PvButton variant="textbtn" icon="plus" @click="router.push({ name: 'new-issue' })"
            >แจ้งเรื่อง</PvButton
          >
        </div>
        <PvNote v-if="statusFilter || q" class="sp">
          กรองอยู่: {{ statusFilter ? statusShort(statusFilter) : '' }}{{ statusFilter && q ? ' · ' : '' }}{{ q }}
        </PvNote>
        <PvIssueTickets
          :issues="issues"
          :loading="issuesLoading"
          :error="issuesError"
          :empty-text="statusFilter || q ? 'ไม่พบเรื่องในเงื่อนไขที่เลือก' : 'คุณยังไม่ได้ส่งเรื่อง'"
          empty-detail=""
          :back-query="statusFilter ? { status: statusFilter } : {}"
          @retry="loadIssues"
        />
        <div v-if="!issuesLoading && !issuesError && (statusFilter || q)" class="row">
          <PvButton variant="textbtn" @click="clearIssueFilters">ล้างตัวกรอง</PvButton>
        </div>
        <div v-if="issuesPages > 1 && !issuesLoading" class="row me-pages">
          <PvButton variant="light" :disabled="issuesPage <= 1" @click="changePage(-1)">ก่อนหน้า</PvButton>
          <span class="muted grow">หน้า {{ issuesPage }} / {{ issuesPages }} · {{ issuesTotal }} เรื่อง</span>
          <PvButton variant="light" :disabled="issuesPage >= issuesPages" @click="changePage(1)">ถัดไป</PvButton>
        </div>
      </PvPaper>
      <PvPaper>
        <RouterLink class="linkrow" :to="{ name: 'my-activity', query: { tab: 'activity' } }">
          <span class="badge"><PvIcon name="cal" /></span>
          <span class="grow"><b>กิจกรรมของฉัน</b><small>นัดหมายและการสมัคร</small></span>
          <PvIcon name="chev" icon-class="muted" />
        </RouterLink>
        <RouterLink class="linkrow" :to="{ name: 'my-activity', query: { tab: 'bookmarks' } }">
          <span class="badge"><PvIcon name="save" /></span>
          <span class="grow"><b>บันทึกไว้</b><small>เรื่องและโพสต์ที่เก็บไว้ดูทีหลัง</small></span>
          <PvIcon name="chev" icon-class="muted" />
        </RouterLink>
      </PvPaper>
    </template>

    <!-- กิจกรรม -->
    <template v-else-if="tab === 1">
      <PvPaper>
        <div class="me-filters">
          <PvChip
            v-for="item in ACTIVITY_TABS"
            :key="item.value || 'all'"
            :active="actType === item.value"
            @click="pickActivityType(item.value)"
          >
            {{ item.label }}
            <template v-if="item.value && (actCounts[item.value] ?? 0) > 0">
              · {{ actCounts[item.value] }}
            </template>
          </PvChip>
        </div>
        <PvEmpty v-if="actLoading" mode="loading" message="กำลังโหลดกิจกรรม…" />
        <PvEmpty v-else-if="actError" mode="error" :message="actError" @retry="loadActivity" />
        <PvEmpty
          v-else-if="!actItems.length"
          :message="actType ? 'ไม่มีกิจกรรมประเภทนี้' : 'ยังไม่มีกิจกรรม'"
        />
        <template v-else>
          <component
            :is="item.is_deleted_source ? 'div' : RouterLink"
            v-for="item in actItems"
            :key="`${item.activity_type}-${item.src_id}`"
            class="ticketLine"
            :to="
              item.is_deleted_source
                ? undefined
                : bookmarkPath(item.entity_type, item.entity_id)
            "
          >
            <span class="badge"><PvIcon :name="item.entity_type === 'issue' ? 'meg' : 'chat'" /></span>
            <span class="grow">
              <b>{{ item.title }}</b>
              <small>
                {{ ACTIVITY_VERBS[item.activity_type] }}
                <template v-if="activityMeta(item)"> · {{ activityMeta(item) }}</template>
                <template v-if="item.is_deleted_source"> · {{ DELETED_SOURCE_LABEL }}</template>
              </small>
            </span>
            <small>{{ fmtDayTime(item.created_at) }}</small>
          </component>
        </template>
      </PvPaper>
    </template>

    <!-- บันทึกไว้ -->
    <template v-else>
      <PvEmpty v-if="bmLoading" mode="loading" message="กำลังโหลดรายการที่บันทึกไว้…" />
      <PvEmpty v-else-if="bmError" mode="error" :message="bmError" @retry="loadBookmarks" />
      <PvEmpty v-else-if="!bmItems.length" message="ยังไม่มีเรื่องที่บันทึกไว้" />
      <PvPaper v-else>
        <component
          :is="item.is_deleted_source ? 'div' : RouterLink"
          v-for="item in bmItems"
          :key="item.id"
          class="ticketLine"
          :to="item.is_deleted_source ? undefined : bookmarkPath(item.entity_type, item.entity_id)"
        >
          <span class="badge">
            <PvIcon :name="item.entity_type === 'issue' ? 'meg' : 'chat'" />
          </span>
          <span class="grow">
            <b>{{ item.title }}</b>
            <small>
              {{ ENTITY_LABELS[item.entity_type] }}
              <template v-if="item.is_deleted_source"> · {{ DELETED_SOURCE_LABEL }}</template>
            </small>
          </span>
          <small>{{ fmtRelative(item.created_at) }}</small>
        </component>
      </PvPaper>
    </template>

    <PvSheet v-model="filterOpen" title="กรองเรื่องของฉัน">
      <PvField v-model="q" label="ค้นหา" kind="search" placeholder="ค้นหาเรื่องของฉัน" />
      <PvField
        v-model="sort"
        label="เรียงลำดับ"
        kind="select"
        :options="[
          { value: 'desc', label: 'ใหม่สุดก่อน' },
          { value: 'asc', label: 'เก่าสุดก่อน' },
        ]"
      />
      <div class="me-filters">
        <PvChip
          v-for="item in statuses"
          :key="item.value || 'all'"
          :active="statusFilter === item.value"
          @click="applyStatus(item.value)"
        >
          {{ item.label }}
        </PvChip>
      </div>
      <template #footer>
        <PvButton @click="clearIssueFilters(); filterOpen = false">ล้างตัวกรอง</PvButton>
        <PvButton variant="primary" @click="applyFilters">ดูผลลัพธ์</PvButton>
      </template>
  </PvSheet>
</template>

<style scoped>
.me-head {
  align-items: center;
  gap: 12px;
}
.me-head h2 {
  font-size: 16px;
  margin: 0;
}
.me-head .grow {
  min-width: 0;
}
.me-head .portrait {
  width: 48px;
  height: 48px;
  border-radius: 50%;
}
.me-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 0;
}
.me-search {
  gap: 8px;
  align-items: center;
  padding-bottom: 8px;
}
.me-search :deep(input),
.me-search select {
  flex: 1;
  min-width: 0;
}
.me-pages {
  align-items: center;
  gap: 8px;
  padding-top: 8px;
}
.ticketLine {
  text-decoration: none;
  color: inherit;
  text-align: left;
}
.badge {
  display: grid;
  place-items: center;
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--pv-pale);
  color: var(--pv-red);
}
</style>
