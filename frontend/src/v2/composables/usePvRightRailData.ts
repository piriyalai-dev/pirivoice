import { computed, ref } from 'vue'
import {
  FIXTURE_ACTIVE_ANNOUNCEMENTS,
  FIXTURE_COUNCIL_UPDATE,
  FIXTURE_MY_PLANS,
  isFixtureMode,
} from '@/v2/fixtures/referenceAdapter'
import type {
  PvRailAnnouncementItem,
  PvRailScheduleItem,
  PvRailUpdateItem,
} from '@/v2/shell/PvRightRail.vue'

const railStatus = ref<'loading' | 'error' | 'ready'>('loading')
const livePlans = ref<PvRailScheduleItem[]>([])
const liveAnnouncements = ref<PvRailAnnouncementItem[]>([])
const liveCouncilUpdate = ref<PvRailUpdateItem | null>(null)

export function usePvRightRailData() {
  const plans = computed<readonly PvRailScheduleItem[]>(() =>
    import.meta.env.VITE_UI_FIXTURE === '1' && isFixtureMode ? FIXTURE_MY_PLANS : livePlans.value,
  )

  const announcements = computed<readonly PvRailAnnouncementItem[]>(() =>
    import.meta.env.VITE_UI_FIXTURE === '1' && isFixtureMode
      ? FIXTURE_ACTIVE_ANNOUNCEMENTS.filter((a) => a.prio === 0 || a.prio === 1).map((a) => ({
          id: a.id,
          body: a.body,
          author: a.author,
        }))
      : liveAnnouncements.value,
  )

  const councilUpdate = computed<PvRailUpdateItem | null>(() =>
    import.meta.env.VITE_UI_FIXTURE === '1' && isFixtureMode
      ? {
          id: FIXTURE_COUNCIL_UPDATE.postId,
          title: FIXTURE_COUNCIL_UPDATE.title,
          subtitle: FIXTURE_COUNCIL_UPDATE.subtitle,
        }
      : liveCouncilUpdate.value,
  )

  function setLiveRightRailData(next: {
    plans: PvRailScheduleItem[]
    announcements: PvRailAnnouncementItem[]
    councilUpdate: PvRailUpdateItem | null
  }) {
    livePlans.value = next.plans
    liveAnnouncements.value = next.announcements
    liveCouncilUpdate.value = next.councilUpdate
  }

  return {
    railStatus,
    plans,
    announcements,
    councilUpdate,
    setLiveRightRailData,
  }
}
