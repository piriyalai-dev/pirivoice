<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import PvTopBar from '@/v2/shell/PvTopBar.vue'
import PvStudentNav from '@/v2/shell/PvStudentNav.vue'
import PvWorkNav from '@/v2/shell/PvWorkNav.vue'
import PvRightRail from '@/v2/shell/PvRightRail.vue'
import PvCreateSheet from '@/v2/shell/PvCreateSheet.vue'
import PvSearchSheet from '@/v2/shell/PvSearchSheet.vue'
import PvPixelInfoSheet from '@/v2/shell/PvPixelInfoSheet.vue'
import PvSchoolTools from '@/v2/shell/PvSchoolTools.vue'
import PvInstallBanner from '@/v2/shell/PvInstallBanner.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvToast from '@/v2/primitives/PvToast.vue'
import { usePvNav } from '@/v2/composables/usePvNav'
import { syncBodyWorkClass, type PvWorkAreaKey } from '@/v2/composables/useWorkMode'
import { usePvToast } from '@/v2/composables/usePvToast'
import { usePvRightRailData } from '@/v2/composables/usePvRightRailData'
import { getFixtureIdentity, isFixtureMode } from '@/v2/fixtures/referenceAdapter'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const notificationsStore = useNotificationsStore()
const nav = usePvNav()
const { toastMessage } = usePvToast()
const railData = usePvRightRailData()

const createSheetOpen = ref(route.hash === '#create')
const staffSheetOpen = ref(route.hash === '#staff-menu')
const toolsSheetOpen = ref(false)
const searchSheetOpen = ref(route.hash === '#search')
const pixelSheetOpen = ref(false)
const showRailTools = !isFixtureMode
const railPlans = computed(() =>
  import.meta.env.VITE_UI_FIXTURE === '1' && route.query.fixture === 'no-pixel'
    ? railData.plans.value.filter((plan) => plan.id !== 0)
    : railData.plans.value,
)
const activeStudentTab = computed(() =>
  import.meta.env.VITE_UI_FIXTURE === '1' && route.name === 'board-detail'
    ? 'today'
    : nav.activeStudentTab.value,
)
const isFullscreen = computed(
  () =>
    route.meta.fullscreen === true ||
    route.name === 'new-issue' ||
    route.name === 'sso-logout',
)

const fixtureIdentity = computed(() =>
  import.meta.env.VITE_UI_FIXTURE === '1' && isFixtureMode
    ? getFixtureIdentity(
        nav.activeWorkArea.value,
        typeof route.query.fixture === 'string' ? route.query.fixture : undefined,
      )
    : null,
)

const isWorkMode = computed(() => nav.activeWorkArea.value !== null)

const workAreas = computed(() =>
  fixtureIdentity.value ? fixtureIdentity.value.workAreas : nav.permittedWorkAreas.value,
)

const currentWorkAreaLabel = computed(() => {
  const area = nav.activeWorkArea.value
  if (!area) return null
  return (
    workAreas.value.find((w) => w.key === area)?.label ??
    nav.allWorkAreas.find((w) => w.key === area)?.label ??
    null
  )
})

const hasWorkAccess = computed(() =>
  fixtureIdentity.value ? fixtureIdentity.value.hasWorkAccess : nav.hasWorkAccess.value,
)

const unreadCount = computed(() =>
  fixtureIdentity.value ? fixtureIdentity.value.unreadCount : nav.unreadTotal.value,
)

const queueBadgeCount = computed(() =>
  fixtureIdentity.value
    ? fixtureIdentity.value.queueUnassignedCount
    : (notificationsStore.counts.issue_received ?? 0),
)

const roleLabel = computed(() =>
  fixtureIdentity.value ? fixtureIdentity.value.roleLabel : nav.identity.roleLabel.value,
)

const displayName = computed(() =>
  fixtureIdentity.value ? fixtureIdentity.value.displayName : nav.identity.displayName.value,
)

const scopeSubtitle = computed(() =>
  fixtureIdentity.value ? fixtureIdentity.value.scopeSubtitle : nav.workScopeSubtitle.value,
)

const avatarUrl = computed(() => (fixtureIdentity.value ? null : nav.identity.avatarUrl.value))
const avatarVariant = computed(() =>
  fixtureIdentity.value ? fixtureIdentity.value.avatarVariant : null,
)

watch(
  isWorkMode,
  (work) => {
    syncBodyWorkClass(work)
  },
  { immediate: true },
)

watch(
  () => route.hash,
  (hash) => {
    if (hash === '#create') {
      createSheetOpen.value = true
    } else if (hash === '#search') {
      searchSheetOpen.value = true
    } else if (hash === '#staff-menu') {
      staffSheetOpen.value = true
    }
  },
)

onMounted(() => {
  if (!isFixtureMode && authStore.isAuthenticated) {
    if (!authStore.user) {
      void authStore.loadMe().catch(() => {})
    }
    notificationsStore.startStream()
    notificationsStore.startPolling()
  }
})

onBeforeUnmount(() => {
  syncBodyWorkClass(false)
  if (!isFixtureMode) {
    notificationsStore.stopStream()
    notificationsStore.stopPolling()
  }
})

function onToggleWork() {
  if (isWorkMode.value) {
    void nav.exitWorkMode()
  } else {
    void nav.enterWorkMode()
  }
}

function onSelectWorkArea(area: PvWorkAreaKey) {
  if (isFixtureMode) {
    const item = workAreas.value.find((w) => w.key === area)
    if (item) void router.push(item.to)
    return
  }
  void nav.goToWorkArea(area)
}

function onCreateAction(
  action: 'post' | 'issue-normal' | 'issue-talk' | 'issue-vote' | 'announcement',
) {
  if (action === 'post') {
    void router.push('/app/boards/new')
  } else if (action === 'issue-normal') {
    void router.push('/app/issues/new')
  } else if (action === 'issue-talk') {
    void router.push({ path: '/app/issues/new', query: { dest: 'talk' } })
  } else if (action === 'issue-vote') {
    void router.push({ path: '/app/issues/new', query: { dest: 'vote' } })
  } else if (action === 'announcement') {
    void router.push('/app/announcements')
  }
}

function openSearchSheet() {
  toolsSheetOpen.value = false
  searchSheetOpen.value = true
}

function openPixelSheet() {
  toolsSheetOpen.value = false
  pixelSheetOpen.value = true
}

function connectPixel() {
  pixelSheetOpen.value = false
  void router.push({ name: 'sso-pixel' })
}

function openAnnouncement(id: number) {
  void router.push({ name: 'home', query: { ...route.query, announcement: id } })
}
</script>

<template>
  <RouterView v-if="isFullscreen" />
  <template v-else>
    <PvTopBar
      :work-area-label="currentWorkAreaLabel"
      :has-work-access="hasWorkAccess"
      :unread-count="unreadCount"
      :role-label="roleLabel"
      :display-name="displayName"
      :avatar-url="avatarUrl"
      :avatar-variant="avatarVariant"
      @go-home="router.push('/app/home')"
      @open-search="openSearchSheet"
      @toggle-work="onToggleWork"
      @open-tools="toolsSheetOpen = true"
      @open-notifications="router.push('/app/notifications')"
      @open-account="router.push('/app/profile')"
    />

    <div class="frame body">
      <aside id="left" class="left sticky">
        <PvWorkNav
          v-if="isWorkMode"
          mode="rail"
          :items="workAreas"
          :active-area="nav.activeWorkArea.value"
          :scope-subtitle="scopeSubtitle"
          :queue-badge-count="queueBadgeCount"
          @select-area="onSelectWorkArea"
          @exit-work="nav.exitWorkMode"
        />
        <PvStudentNav
          v-else
          :items="nav.studentItems"
          :active-key="activeStudentTab"
          :has-work-access="hasWorkAccess"
          @navigate="router.push($event)"
          @open-create="createSheetOpen = true"
          @enter-work="nav.enterWorkMode"
          @open-pixel="openPixelSheet"
          @new-issue="router.push('/app/issues/new')"
          @open-settings="router.push('/app/settings')"
        />
      </aside>

      <main id="main">
        <PvWorkNav
          v-if="isWorkMode"
          mode="mobile-bar"
          v-model:sheet-open="staffSheetOpen"
          :items="workAreas"
          :active-area="nav.activeWorkArea.value"
          :scope-subtitle="scopeSubtitle"
          :queue-badge-count="queueBadgeCount"
          @select-area="onSelectWorkArea"
        />
        <RouterView v-on="route.name === 'home' ? { openPixel: openPixelSheet } : {}" />
      </main>

      <aside id="side" class="side sticky">
        <PvRightRail
          v-if="!isWorkMode"
          :status="isFixtureMode ? 'ready' : railData.railStatus.value"
          :update-title="isFixtureMode ? 'อัปเดตจากสภา' : 'อัปเดตจากบอร์ด'"
          :plans="railPlans"
          :announcements="railData.announcements.value"
          :council-update="railData.councilUpdate.value"
          @view-all-plans="router.push('/app/events')"
          @open-plan="
            $event === 0
              ? openPixelSheet()
              : router.push({ name: 'event-detail', params: { id: $event } })
          "
          @view-all-announcements="
            router.push({ path: '/app/home', query: { tab: 'announcements' } })
          "
          @open-announcement="openAnnouncement"
          @open-update="router.push(`/app/boards/${$event}`)"
        />
        <PvSchoolTools v-if="!isWorkMode && showRailTools" @open-pixel="openPixelSheet" />
      </aside>
    </div>

    <PvCreateSheet
      v-model="createSheetOpen"
      :can-manage-announcements="nav.canManageAnnouncements.value"
      @select-action="onCreateAction"
    />

    <PvSheet v-model="toolsSheetOpen" title="ทางลัด" heading-id="dt">
      <PvSchoolTools @open-pixel="openPixelSheet" />
      <PvLinkRow icon="search" title="ค้นหา" @click="openSearchSheet" />
    </PvSheet>

    <PvSearchSheet v-model="searchSheetOpen" />
    <PvPixelInfoSheet v-model="pixelSheetOpen" @connect="connectPixel" />
    <PvInstallBanner />
    <PvToast :message="toastMessage" />
  </template>
</template>
