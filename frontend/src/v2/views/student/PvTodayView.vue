<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { getHomeSummary } from '@/services/home'
import { reportAnnouncementRender } from '@/services/liveLogs'
import { getBoardShareUrl, listBoards, shareBoard, toggleBoardReaction } from '@/services/board'
import { createBookmark, deleteBookmark } from '@/services/bookmark'
import { BOARD_TYPE_LABELS, boardAuthorFallback, type BoardSummary } from '@/types/board'
import type { PublicAnnouncement } from '@/types/announcement'
import { voteCountLabel, type HomeSummary } from '@/types/home'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import { announcementLink, buildTodayFeed } from './todayFeed'
import { absoluteMediaUrl } from '@/utils/media'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvAvatar from '@/v2/icons/PvAvatar.vue'
import PvPixelScene from '@/v2/icons/PvPixelScene.vue'
import PvPollArt from '@/v2/icons/PvPollArt.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { usePvRightRailData } from '@/v2/composables/usePvRightRailData'
import {
  FIXTURE_ACTIVE_ANNOUNCEMENTS,
  FIXTURE_FEATURED_EVENT,
  FIXTURE_FEED_POSTS,
  FIXTURE_PIXEL_HERO,
  FIXTURE_URGENT_ANNOUNCEMENT,
  isFixtureMode,
  type FixtureAnnouncement,
  type FixtureFeedPost,
} from '@/v2/fixtures/referenceAdapter'

const emit = defineEmits<{ openPixel: [] }>()

const TODAY_TABS = ['สำหรับฉัน', 'ล่าสุด', 'ประกาศ', 'โหวต'] as const

const route = useRoute()
const router = useRouter()
const { showToast } = usePvToast()
const { setLiveRightRailData, railStatus } = usePvRightRailData()

function tabFromQuery(q: unknown): number {
  if (q === 'latest') return 1
  if (q === 'announcements') return 2
  if (q === 'votes') return 3
  return 0
}

const activeTab = computed({
  get: () => tabFromQuery(route.query.tab),
  set: (tab) => {
    const query = { ...route.query }
    const next = ['', 'latest', 'announcements', 'votes'][tab]
    if (next) query.tab = next
    else delete query.tab
    void router.replace({ query })
  },
})

const lightboxSrc = ref<string | null>(null)
const shareSheetPost = ref<{ title: string; url: string } | null>(null)
const selectedAnnouncement = ref<FixtureAnnouncement | null>(null)

const slideIndices = reactive<Record<number, number>>({})
const likedMap = reactive<Record<number, boolean>>({})
const savedSet = reactive<Record<number, boolean>>({})
const bookmarkIds = reactive<Record<number, number>>({})
const pickedVotes = reactive<Record<number, number>>({})
const castVotes = reactive<Record<number, number>>({})
let touchStartX = 0
const historyPosition = window.history.state?.position
const homeEntry = !isFixtureMode ? window.history.state?.piriToday : null
let restoreHomeY = 0
if (homeEntry?.owner === localStorage.getItem('user_id_str') && typeof homeEntry.y === 'number') {
  restoreHomeY = homeEntry.y
  if (homeEntry.slides) Object.assign(slideIndices, homeEntry.slides)
}

if (!isFixtureMode) {
  onBeforeRouteLeave((to) => {
    const state = window.history.state
    if (to.name === 'board-detail' && state?.position === historyPosition) {
      window.history.replaceState({
        ...state,
        piriToday: { owner: localStorage.getItem('user_id_str'), y: window.scrollY, slides: { ...slideIndices } },
      }, '')
    }
  })
}

// สถานะข้อมูลจริงเมื่อไม่ได้รันโหมด VITE_UI_FIXTURE=1
const isLoading = ref(!isFixtureMode)
const hasError = ref(false)
const liveSummary = ref<HomeSummary | null>(null)
const liveBoards = ref<BoardSummary[] | null>(null)
let fetchSeq = 0
const liveFeed = computed(() =>
  liveSummary.value && liveBoards.value
    ? buildTodayFeed(liveSummary.value, liveBoards.value)
    : null,
)
const highlight = computed(() => liveFeed.value?.highlight)
const selectedLink = computed(() => announcementLink(selectedAnnouncement.value?.link))

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const

function formatBangkokParts(iso: string): { day: string; monthLabel: string; time: string } {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) {
    return { day: '-', monthLabel: '', time: '' }
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hourCycle: 'h23',
    day: '2-digit',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(dt)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const monthIdx = Math.max(0, Math.min(11, Number(get('month')) - 1))
  return {
    day: String(Number(get('day')) || get('day')),
    monthLabel: THAI_MONTHS_SHORT[monthIdx] ?? '',
    time: `${get('hour')}.${get('minute')}`,
  }
}

function shortText(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit)}…`
}

async function loadRealToday() {
  if (isFixtureMode) return
  isLoading.value = true
  hasError.value = false
  railStatus.value = 'loading'
  const seq = ++fetchSeq
  try {
    const [summary, boardPage] = await Promise.all([getHomeSummary(), listBoards({ limit: 20 })])
    if (seq !== fetchSeq) return
    if (
      !Array.isArray(summary?.announcements) ||
      !Array.isArray(summary.closing_soon_events) ||
      !Array.isArray(summary.unvoted_boards) ||
      !Array.isArray(boardPage?.items)
    )
      throw new Error('ข้อมูลหน้าวันนี้ไม่ครบ')
    const feed = buildTodayFeed(summary, boardPage.items)
    liveSummary.value = summary
    liveBoards.value = boardPage.items
    for (const b of boardPage.items) {
      likedMap[b.id] = Boolean(b.my_reaction)
    }

    const registeredPlans = feed.plans.map((e) => {
      const p = formatBangkokParts(e.event_date)
      return {
        id: e.id,
        day: p.day,
        monthLabel: p.monthLabel,
        title: e.title,
        time: p.time,
        location: e.location || 'โรงเรียนพิริยาลัยจังหวัดแพร่',
      }
    })

    const normalAnns = feed.announcements
      .filter((a) => a.priority !== 'urgent')
      .map((a) => ({
        id: a.id,
        body: a.message,
        author: 'โรงเรียน',
      }))

    const latestTalk = feed.boardList.find((b) => !b.is_anonymous && b.board_type === 'talk')
    setLiveRightRailData({
      plans: registeredPlans,
      announcements: normalAnns,
      councilUpdate: latestTalk
        ? {
            id: latestTalk.id,
            title: shortText(latestTalk.title, 40),
            subtitle: BOARD_TYPE_LABELS[latestTalk.board_type],
          }
        : null,
    })
    railStatus.value = 'ready'
  } catch {
    if (seq !== fetchSeq) return
    hasError.value = true
    railStatus.value = 'error'
    liveSummary.value = null
    liveBoards.value = null
  } finally {
    if (seq === fetchSeq) {
      isLoading.value = false
      if (!hasError.value && restoreHomeY > 0) {
        await nextTick()
        if (seq === fetchSeq) window.scrollTo(0, restoreHomeY)
        restoreHomeY = 0
      }
    }
  }
}

onMounted(() => {
  if (!isFixtureMode) {
    void loadRealToday()
  }
})

onBeforeUnmount(() => {
  fetchSeq++
  railStatus.value = 'loading'
  setLiveRightRailData({ plans: [], announcements: [], councilUpdate: null })
})

function mapAnnouncement(a: PublicAnnouncement): FixtureAnnouncement {
  const link = announcementLink(a.link)
  return {
    id: a.id,
    body: a.message,
    prio: a.priority === 'urgent' ? 2 : a.priority === 'high' ? 1 : 0,
    prioLabel: a.priority === 'urgent' ? 'ด่วนมาก' : a.priority === 'high' ? 'สำคัญ' : 'ปกติ',
    author: 'โรงเรียน',
    hasEventLink: link?.kind === 'internal' && link.entity === 'events',
    link: a.link,
    imageUrl: a.image ? absoluteMediaUrl(a.image.url) : undefined,
  }
}

const announcementsList = computed<FixtureAnnouncement[]>(() => {
  if (import.meta.env.VITE_UI_FIXTURE === '1') {
    return route.query.fixture === 'urgent'
      ? [FIXTURE_URGENT_ANNOUNCEMENT, ...FIXTURE_ACTIVE_ANNOUNCEMENTS]
      : [...FIXTURE_ACTIVE_ANNOUNCEMENTS]
  }
  return liveFeed.value ? liveFeed.value.announcements.map(mapAnnouncement) : []
})

watch(
  [() => route.query.announcement, announcementsList],
  ([id, items]) => {
    if (typeof id === 'string')
      selectedAnnouncement.value = items.find((a) => String(a.id) === id) ?? null
  },
  { immediate: true },
)

function closeAnnouncement(open: boolean) {
  if (open) return
  selectedAnnouncement.value = null
  if (route.query.announcement) {
    const query = { ...route.query }
    delete query.announcement
    void router.replace({ query })
  }
}

const topUrgentAnnouncement = computed(() => announcementsList.value.find((a) => a.prio === 2))

const pixelHero = computed(() =>
  import.meta.env.VITE_UI_FIXTURE === '1' && route.query.fixture !== 'no-pixel'
    ? FIXTURE_PIXEL_HERO
    : null,
)

if (import.meta.env.VITE_SYSTEM_LIVE_LOGS === 'true' && !isFixtureMode) {
  watch(
    () => activeTab.value === 2 && !isLoading.value && !hasError.value && visibleAnnouncements.value.length > 0,
    (rendered) => {
      if (rendered) reportAnnouncementRender(localStorage.getItem('access_token'))
    },
    { flush: 'post' },
  )
}

const normalizedPosts = computed<FixtureFeedPost[]>(() => {
  if (import.meta.env.VITE_UI_FIXTURE === '1' && isFixtureMode) {
    return [...FIXTURE_FEED_POSTS]
  }
  if (!liveFeed.value) return []
  return liveFeed.value.visibleBoards.map((b) => {
    const coverSrc = b.cover_image ? absoluteMediaUrl(b.cover_image.url) : b.cover_image_url
    const p = formatBangkokParts(b.created_at)
    return {
      id: b.id,
      avatarVariant: 0,
      isOfficial: false,
      name: b.is_anonymous ? 'ไม่แสดงชื่อ' : b.author_name || boardAuthorFallback(b.board_type),
      meta: `${p.day} ${p.monthLabel} ${p.time}`,
      type: BOARD_TYPE_LABELS[b.board_type],
      title: b.title,
      body: b.description,
      likes: Math.max(0, (b.reaction_count ?? 0) - (b.my_reaction ? 1 : 0)),
      pics: coverSrc ? [coverSrc] : [],
      closedComments: false,
      commentCount: b.comment_count,
      firstReply: null,
      poll: null,
    }
  })
})

const visiblePosts = computed<FixtureFeedPost[]>(() => {
  if (activeTab.value === 2) return []
  if (activeTab.value === 3) {
    return normalizedPosts.value.filter((p) => Boolean(p.poll) || p.type === 'โหวต')
  }
  return normalizedPosts.value
})

const featuredEvent = import.meta.env.VITE_UI_FIXTURE === '1' ? FIXTURE_FEATURED_EVENT : null

const topNormalAnnouncement = computed(() => {
  if (isFixtureMode) return announcementsList.value[0]
  return null
})

const visibleAnnouncements = computed(() => {
  if (!isFixtureMode) return announcementsList.value
  return announcementsList.value.filter(
    (a) => a.id !== (topUrgentAnnouncement.value ?? topNormalAnnouncement.value)?.id,
  )
})

const tabEvents = computed(() => {
  if (!liveFeed.value) return []
  const lead = highlight.value?.kind === 'event' ? [highlight.value.item] : []
  return [...lead, ...liveFeed.value.events]
})

const tabPolls = computed(() => {
  if (!liveFeed.value) return []
  const lead = highlight.value?.kind === 'poll' ? [highlight.value.item] : []
  return [...lead, ...liveFeed.value.extraPolls]
})

const hasPersonalItems = computed(
  () => activeTab.value === 0 && Boolean(tabEvents.value.length || tabPolls.value.length),
)
const hasPollItems = computed(
  () => activeTab.value === 3 && Boolean(tabPolls.value.length),
)

function slideIndexOf(postId: number): number {
  return slideIndices[postId] ?? 0
}

function stepSlide(post: FixtureFeedPost, delta: number) {
  const cur = slideIndexOf(post.id)
  slideIndices[post.id] = Math.min(post.pics.length - 1, Math.max(0, cur + delta))
}

function onTouchStart(e: TouchEvent) {
  touchStartX = e.touches[0]?.clientX ?? 0
}

function onTouchEnd(post: FixtureFeedPost, e: TouchEvent) {
  const endX = e.changedTouches[0]?.clientX ?? touchStartX
  if (Math.abs(endX - touchStartX) > 40) {
    stepSlide(post, endX < touchStartX ? 1 : -1)
  }
}

function isLiked(postId: number): boolean {
  return Boolean(likedMap[postId])
}

function displayLikes(post: FixtureFeedPost): number | string {
  const total = post.likes + (isLiked(post.id) ? 1 : 0)
  return total || ''
}

async function toggleLike(postId: number) {
  const prev = Boolean(likedMap[postId])
  likedMap[postId] = !prev
  if (!isFixtureMode) {
    try {
      const res = await toggleBoardReaction(postId, 'love')
      likedMap[postId] = Boolean(res.my_reaction)
    } catch {
      likedMap[postId] = prev
      showToast('ไม่สามารถบันทึกการถูกใจได้')
    }
  }
}

function isSaved(postId: number): boolean {
  return Boolean(savedSet[postId])
}

async function toggleSave(postId: number) {
  const next = !savedSet[postId]
  savedSet[postId] = next
  if (isFixtureMode) {
    showToast(next ? 'เก็บไว้ใน ของฉัน → บันทึกไว้' : 'นำออกจากรายการแล้ว')
    return
  }
  try {
    if (next) {
      const bm = await createBookmark('board', postId)
      bookmarkIds[postId] = bm.id
      showToast('เก็บไว้ใน ของฉัน → บันทึกไว้')
    } else {
      const bmId = bookmarkIds[postId]
      if (bmId !== undefined) {
        await deleteBookmark(bmId)
        delete bookmarkIds[postId]
      }
      showToast('นำออกจากรายการแล้ว')
    }
  } catch {
    savedSet[postId] = !next
    showToast('ไม่สามารถบันทึกรายการได้')
  }
}

function totalPollVotes(post: FixtureFeedPost): number {
  if (!post.poll) return 0
  const base = post.poll.counts.reduce((a, b) => a + b, 0)
  return base + (castVotes[post.id] != null ? 1 : 0)
}

function pollPercent(post: FixtureFeedPost, choiceIdx: number): number {
  if (!post.poll) return 0
  const total = totalPollVotes(post)
  if (!total) return 0
  const count = (post.poll.counts[choiceIdx] ?? 0) + (castVotes[post.id] === choiceIdx ? 1 : 0)
  return Math.round((count / total) * 100)
}

function confirmVote(post: FixtureFeedPost) {
  const picked = pickedVotes[post.id]
  if (picked == null || castVotes[post.id] != null) return
  castVotes[post.id] = picked
  showToast('บันทึกคะแนนแล้ว')
}

function openPostDetail(postId: number) {
  if (isFixtureMode) return
  void router.push(`/app/boards/${postId}`)
}

function openEvent(eventId: number) {
  if (isFixtureMode) return
  void router.push(`/app/events/${eventId}`)
}

function openPixel() {
  emit('openPixel')
}

async function sharePost(post: FixtureFeedPost) {
  const url = isFixtureMode ? '' : getBoardShareUrl(post.id)
  shareSheetPost.value = { title: post.title, url }
  if (!isFixtureMode) {
    void shareBoard(post.id).catch(() => {})
  }
}
</script>

<template>
  <!-- โหมดใช้งานจริง: แสดงการ์ด Pixel Stand ด้านบนสุดให้ทุกคนเสมอโดยไม่ให้รายการอื่นมาแทรก -->
  <button
    v-if="!isFixtureMode"
    type="button"
    class="linkrow paper announce"
    data-testid="today-pixel-card"
    style="padding: 15px"
    @click="openPixel"
  >
    <span class="badge"><PvIcon name="grid" /></span>
    <span class="grow">
      <b>ระบบแปรอักษร (Pixel Stand)</b>
      <small>กดตรงนี้เพื่อเข้าสู่ระบบพิกเซล</small>
    </span>
    <PvIcon name="out" />
  </button>

  <button
    v-else-if="!isLoading && !hasError && topUrgentAnnouncement"
    type="button"
    class="linkrow paper announce urgent"
    style="padding: 15px"
    @click="selectedAnnouncement = topUrgentAnnouncement"
  >
    <span class="badge"><PvIcon name="meg" /></span>
    <span class="grow">
      <b>{{ shortText(topUrgentAnnouncement.body, 110) }}</b>
      <small
        >{{ topUrgentAnnouncement.author }} · {{ topUrgentAnnouncement.prioLabel }}
        {{ topUrgentAnnouncement.hasEventLink ? '· ดูกิจกรรม' : '' }}</small
      >
    </span>
    <PvIcon name="chev" />
  </button>

  <button v-else-if="pixelHero" type="button" class="hero" @click="openPixel">
    <PvPixelScene canvas-id="campus" />
    <small>{{ pixelHero.dateLabel }}</small>
    <h2>{{ pixelHero.title }}</h2>
    <p>{{ pixelHero.subtitle }}</p>
    <span class="go">{{ pixelHero.ctaLabel }} <PvIcon name="out" /></span>
  </button>

  <button
    v-else-if="!isLoading && !hasError && topNormalAnnouncement"
    type="button"
    class="linkrow paper announce"
    style="padding: 15px"
    @click="selectedAnnouncement = topNormalAnnouncement"
  >
    <span class="badge"><PvIcon name="meg" /></span>
    <span class="grow">
      <b>{{ shortText(topNormalAnnouncement.body, 190) }}</b>
      <small
        >{{ topNormalAnnouncement.author }} · {{ topNormalAnnouncement.prioLabel }}
        {{ topNormalAnnouncement.hasEventLink ? '· ดูกิจกรรม' : '' }}</small
      >
    </span>
    <PvIcon name="chev" />
  </button>

  <PvTabs v-model="activeTab" :items="TODAY_TABS" />

  <!-- สถานะโหลด / Error แยกชัดเจนจากสถานะว่าง (ไม่ใช้ ?? [] กลืน Error) -->
  <PvEmpty v-if="isLoading" mode="loading" message="กำลังโหลดข้อมูลวันนี้…" />

  <PvEmpty
    v-else-if="hasError"
    mode="error"
    message="โหลดข้อมูลหน้าวันนี้ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"
    @retry="loadRealToday"
  />

  <!-- แท็บประกาศ -->
  <template v-else-if="activeTab === 2">
    <template v-if="announcementsList.length > 0">
      <button
        v-for="ann in visibleAnnouncements"
        :key="ann.id"
        type="button"
        class="linkrow paper announce"
        :class="{ urgent: ann.prio === 2 }"
        style="padding: 15px"
        @click="selectedAnnouncement = ann"
      >
        <span class="badge"><PvIcon name="meg" /></span>
        <span class="grow">
          <b>{{ shortText(ann.body, ann.prio === 2 ? 110 : 190) }}</b>
          <small
            >{{ ann.author }} · {{ ann.prioLabel }}
            {{ ann.hasEventLink ? '· ดูกิจกรรม' : '' }}</small
          >
        </span>
        <PvIcon name="chev" />
      </button>
    </template>
    <PvEmpty v-else message="ไม่มีประกาศที่ใช้งานอยู่" />
  </template>

  <!-- แท็บสำหรับฉัน / ล่าสุด / โหวต -->
  <template v-else>
    <PvLinkRow
      v-for="event in activeTab === 0 ? tabEvents : []"
      :key="`event-${event.id}`"
      class="paper"
      icon="cal"
      :title="event.title"
      :subtitle="
        event.my_registration_status ? event.location || 'กิจกรรม' : 'กิจกรรมใกล้ปิดรับสมัคร'
      "
      @click="openEvent(event.id)"
    />
    <PvLinkRow
      v-for="poll in activeTab === 0 || activeTab === 3 ? tabPolls : []"
      :key="`poll-${poll.id}`"
      class="paper"
      icon="vote"
      :title="poll.title"
      :subtitle="voteCountLabel(poll.vote_count)"
      @click="openPostDetail(poll.id)"
    />
    <PvEmpty
      v-if="!visiblePosts.length && !hasPersonalItems && !hasPollItems"
      message="ยังไม่มีรายการในหมวดนี้"
    />

    <template v-for="post in visiblePosts" :key="post.id">
      <article class="paper post">
        <div class="row face">
          <PvAvatar
            :variant="post.avatarVariant"
            :name="post.name"
            :official="post.isOfficial && post.avatarVariant === 9"
          />
          <div class="grow">
            <b class="who"
              >{{ post.name }}{{ post.isOfficial ? ' ' : ''
              }}<PvIcon v-if="post.isOfficial" name="check"
            /></b>
            <small>{{ post.meta }} · {{ post.type }}</small>
          </div>
          <button
            type="button"
            class="ic"
            aria-label="ตัวเลือกโพสต์"
            title="ตัวเลือกโพสต์"
            @click="openPostDetail(post.id)"
          >
            <PvIcon name="more" />
          </button>
        </div>

        <div
          v-if="post.pics.length > 0"
          class="gallery"
          :data-id="post.id"
          @touchstart="onTouchStart($event)"
          @touchend="onTouchEnd(post, $event)"
        >
          <button
            type="button"
            class="big"
            @click="lightboxSrc = post.pics[slideIndexOf(post.id)] ?? null"
          >
            <img
              :alt="`รูปประกอบโพสต์ ${slideIndexOf(post.id) + 1}`"
              :src="post.pics[slideIndexOf(post.id)]"
            />
          </button>
          <template v-if="post.pics.length > 1">
            <span class="counter">{{ slideIndexOf(post.id) + 1 }} / {{ post.pics.length }}</span>
            <button
              v-if="slideIndexOf(post.id) > 0"
              type="button"
              class="ic prev"
              aria-label="ภาพก่อนหน้า"
              title="ภาพก่อนหน้า"
              @click="stepSlide(post, -1)"
            >
              <PvIcon name="back" />
            </button>
            <button
              v-if="slideIndexOf(post.id) < post.pics.length - 1"
              type="button"
              class="ic"
              aria-label="ภาพถัดไป"
              title="ภาพถัดไป"
              @click="stepSlide(post, 1)"
            >
              <PvIcon name="chev" />
            </button>
            <div class="pips">
              <i
                v-for="(_, k) in post.pics"
                :key="k"
                :class="{ sel: k === slideIndexOf(post.id) }"
              ></i>
            </div>
          </template>
        </div>

        <div v-if="post.pics.length > 0" class="actions">
          <button
            type="button"
            class="act"
            :class="{ selected: isLiked(post.id) }"
            aria-label="ถูกใจโพสต์"
            @click="toggleLike(post.id)"
          >
            <PvIcon name="heart" />{{ displayLikes(post) }}
          </button>
          <button
            v-if="!post.closedComments"
            type="button"
            class="act"
            aria-label="ความคิดเห็น"
            @click="openPostDetail(post.id)"
          >
            <PvIcon name="chat" />{{ post.commentCount || '' }}
          </button>
          <button type="button" class="act" aria-label="แชร์" @click="sharePost(post)">
            <PvIcon name="send" />
          </button>
          <button
            type="button"
            class="act end"
            :class="{ selected: isSaved(post.id) }"
            aria-label="บันทึก"
            :aria-pressed="isSaved(post.id)"
            @click="toggleSave(post.id)"
          >
            <PvIcon name="save" />
          </button>
        </div>

        <button type="button" class="title" @click="openPostDetail(post.id)">
          {{ post.title }}
        </button>
        <p>{{ shortText(post.body, 230) }}</p>
        <button
          v-if="post.body.length > 230"
          type="button"
          class="textbtn"
          @click="openPostDetail(post.id)"
        >
          อ่านต่อ
        </button>

        <button
          v-if="!isFixtureMode && post.type === BOARD_TYPE_LABELS.vote"
          type="button"
          class="light sp"
          @click="openPostDetail(post.id)"
        >
          ดูรายละเอียดโหวต
        </button>

        <div v-if="post.poll" class="poll">
          <template v-if="castVotes[post.id] == null">
            <button
              v-for="(choice, k) in post.poll.choices"
              :key="k"
              type="button"
              class="opt"
              :class="{ sel: pickedVotes[post.id] === k }"
              @click="pickedVotes[post.id] = k"
            >
              <PvPollArt v-if="post.poll.withArt" :variant="k" />{{ choice }}<i class="circle"></i>
            </button>
          </template>
          <template v-else>
            <div
              v-for="(choice, k) in post.poll.choices"
              :key="k"
              class="opt"
              :class="{ sel: castVotes[post.id] === k }"
            >
              <span class="bar" :style="{ width: `${pollPercent(post, k)}%` }"></span>
              <PvPollArt v-if="post.poll.withArt" :variant="k" />{{ choice }}
              <PvIcon v-if="castVotes[post.id] === k" name="tick" />
              <b class="end">{{ pollPercent(post, k) }}%</b>
            </div>
          </template>
          <div class="row">
            <small class="grow">{{ totalPollVotes(post) }} เสียง {{ post.poll.closingNote }}</small>
            <button
              v-if="castVotes[post.id] == null"
              type="button"
              class="primary"
              :disabled="pickedVotes[post.id] == null"
              @click="confirmVote(post)"
            >
              ยืนยันโหวต
            </button>
            <b v-else class="good">โหวตแล้ว</b>
          </div>
        </div>

        <button v-if="post.firstReply" type="button" class="reply" @click="openPostDetail(post.id)">
          <PvAvatar :variant="post.firstReply.avatarVariant" :name="post.firstReply.author" />
          <span
            ><b>{{ post.firstReply.author }}</b
            >{{ shortText(post.firstReply.body, 95) }}{{ post.firstReply.hasPhoto ? ' ' : ''
            }}<PvIcon v-if="post.firstReply.hasPhoto" name="photo"
          /></span>
        </button>

        <div v-if="post.pics.length === 0" class="actions border">
          <button
            type="button"
            class="act"
            :class="{ selected: isLiked(post.id) }"
            aria-label="ถูกใจโพสต์"
            @click="toggleLike(post.id)"
          >
            <PvIcon name="heart" />{{ displayLikes(post) }}
          </button>
          <button
            v-if="!post.closedComments"
            type="button"
            class="act"
            aria-label="ความคิดเห็น"
            @click="openPostDetail(post.id)"
          >
            <PvIcon name="chat" />{{ post.commentCount || '' }}
          </button>
          <button type="button" class="act" aria-label="แชร์" @click="sharePost(post)">
            <PvIcon name="send" />
          </button>
          <button
            type="button"
            class="act end"
            :class="{ selected: isSaved(post.id) }"
            aria-label="บันทึก"
            :aria-pressed="isSaved(post.id)"
            @click="toggleSave(post.id)"
          >
            <PvIcon name="save" />
          </button>
        </div>
      </article>

      <div v-if="activeTab < 2 && featuredEvent && post.id === 2" class="paper">
        <small>กิจกรรม · {{ featuredEvent.registered ? 'สมัครแล้ว' : 'เปิดรับสมัคร' }}</small>
        <button type="button" class="slot" @click="openEvent(featuredEvent.id)">
          <PvPollArt :variant="featuredEvent.artVariant" big />
          <span class="grow">
            <b
              >{{ featuredEvent.day }} {{ featuredEvent.monthLabel }} · {{ featuredEvent.title }}</b
            >
            <small>{{ featuredEvent.time }} · {{ featuredEvent.location }}</small>
          </span>
        </button>
      </div>
    </template>
  </template>

  <div class="mob">
    <PvFooterNote variant="faint" />
  </div>

  <PvLightbox :src="lightboxSrc" @close="lightboxSrc = null" />

  <PvSheet
    :model-value="Boolean(shareSheetPost)"
    title="แชร์ในโรงเรียน"
    @update:model-value="
      (open) => {
        if (!open) shareSheetPost = null
      }
    "
  >
    <template v-if="shareSheetPost">
      <PvNote>
        {{
          shareSheetPost.url
            ? 'คัดลอกลิงก์ด้านล่างเพื่อแชร์ให้เพื่อนในโรงเรียน'
            : 'ต้นแบบไม่ได้สร้างลิงก์สาธารณะ คุณคัดลอกหัวข้อเพื่อค้นหาในโรงเรียนได้'
        }}
      </PvNote>
      <input
        readonly
        aria-label="หัวข้อโพสต์"
        :value="shareSheetPost.url || shareSheetPost.title"
      />
    </template>
  </PvSheet>

  <PvSheet
    :model-value="Boolean(selectedAnnouncement)"
    title="ประกาศโรงเรียน"
    @update:model-value="closeAnnouncement"
  >
    <template v-if="selectedAnnouncement">
      <span
        class="tag"
        :class="
          selectedAnnouncement.prio === 2
            ? 'pink'
            : selectedAnnouncement.prio === 1
              ? 'yellow'
              : 'grey'
        "
      >
        {{ selectedAnnouncement.prioLabel }}
      </span>
      <p class="detailtext space">{{ selectedAnnouncement.body }}</p>
      <button
        v-if="selectedAnnouncement.imageUrl"
        type="button"
        class="big"
        @click="lightboxSrc = selectedAnnouncement.imageUrl"
      >
        <img :src="selectedAnnouncement.imageUrl" alt="รูปประกาศ" />
      </button>
      <small>{{ selectedAnnouncement.author }}{{ ' ' }}<PvIcon name="check" /></small>
      <RouterLink
        v-if="selectedLink?.kind === 'internal'"
        :to="selectedLink.href"
        class="primary wide sp"
      >
        {{ selectedLink.entity === 'events' ? 'เปิดกิจกรรม' : 'เปิดโพสต์' }} <PvIcon name="right" />
      </RouterLink>
      <a
        v-else-if="selectedLink"
        :href="selectedLink.href"
        target="_blank"
        rel="noopener noreferrer"
        class="primary wide sp"
      >
        เปิดลิงก์ <PvIcon name="out" />
      </a>
    </template>
  </PvSheet>
</template>
