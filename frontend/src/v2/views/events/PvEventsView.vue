<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { listPublicEvents } from '@/services/event'
import { useAuthStore } from '@/stores/auth'
import {
  CATEGORY_LABELS,
  EVENT_CATEGORIES,
  closingLabel,
  eventPath,
  registrationChip,
  seatsLabel,
  type EventCategory,
  type EventScope,
  type PublicEvent,
} from '@/types/event'
import { absoluteMediaUrl } from '@/utils/media'
import PvPollArt from '@/v2/icons/PvPollArt.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvChip from '@/v2/primitives/PvChip.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import { getFixtureEvents } from '@/v2/fixtures/eventReference'
import {
  categoryArtVariant,
  extractEventError,
  formatEventDateParts,
  parseEventCategoryParam,
  parseEventScope,
} from './eventPresentation'

const PAGE_SIZE = 20

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const items = ref<PublicEvent[]>([])
const total = ref(0)
const offset = ref(0)
const status = ref<'loading' | 'error' | 'ready'>('loading')
const errorMsg = ref('')
let requestSeq = 0

const canManage = computed(() => !isFixture && auth.hasPermission('MANAGE_EVENTS'))

const scope = computed<EventScope>(() => parseEventScope(route.query.scope))
const fixtureTab = computed<'upcoming' | 'mine'>(() =>
  route.query.tab === 'mine' ? 'mine' : 'upcoming',
)
const activeCategory = computed<EventCategory | undefined>(() =>
  parseEventCategoryParam(route.query.category),
)

const tabEntries = computed<Array<{ key: string; label: string }>>(() =>
  isFixture
    ? [
        { key: 'upcoming', label: 'กำลังจะมาถึง' },
        { key: 'mine', label: 'ของฉัน' },
      ]
    : [
        { key: 'upcoming', label: 'กำลังจะมาถึง' },
        { key: 'past', label: 'ผ่านไปแล้ว' },
        { key: 'all', label: 'ทั้งหมด' },
      ],
)

const tabLabels = computed(() => tabEntries.value.map((t) => t.label))
const activeTabIndex = computed(() => {
  const key = isFixture ? fixtureTab.value : scope.value
  const idx = tabEntries.value.findIndex((t) => t.key === key)
  return idx >= 0 ? idx : 0
})

async function load() {
  if (isFixture) {
    const all = getFixtureEvents()
    items.value =
      fixtureTab.value === 'mine'
        ? all.filter((e) => e.my_registration_status !== null)
        : all
    total.value = items.value.length
    status.value = 'ready'
    errorMsg.value = ''
    return
  }

  const seq = ++requestSeq
  status.value = 'loading'
  errorMsg.value = ''
  try {
    const res = await listPublicEvents({
      scope: scope.value,
      category: activeCategory.value,
      limit: PAGE_SIZE,
      offset: offset.value,
    })
    if (seq !== requestSeq) return
    items.value = res.items
    total.value = res.total
    status.value = 'ready'
  } catch (err) {
    if (seq !== requestSeq) return
    errorMsg.value = extractEventError(err, 'โหลดรายการกิจกรรมไม่สำเร็จ')
    status.value = 'error'
  }
}

watch(
  [() => route.query.scope, () => route.query.category, () => route.query.tab],
  () => {
    offset.value = 0
    void load()
  },
  { immediate: true },
)

function selectTabByIndex(index: number) {
  const key = tabEntries.value[index]?.key ?? 'upcoming'
  if (isFixture) {
    void router.replace({
      name: 'events',
      query: key === 'mine' ? { tab: 'mine' } : {},
    })
    return
  }
  const nextScope = parseEventScope(key)
  void router.replace({
    name: 'events',
    query: {
      ...(nextScope !== 'upcoming' ? { scope: nextScope } : {}),
      ...(activeCategory.value ? { category: activeCategory.value } : {}),
    },
  })
}

function selectCategory(cat?: EventCategory) {
  void router.replace({
    name: 'events',
    query: {
      ...(scope.value !== 'upcoming' ? { scope: scope.value } : {}),
      ...(cat ? { category: cat } : {}),
    },
  })
}

function goPage(nextOffset: number) {
  offset.value = Math.max(0, nextOffset)
  void load()
}

function coverThumb(ev: PublicEvent): string | null {
  const raw = ev.cover_image?.thumb_url ?? ev.cover_image?.url ?? ev.cover_image_url
  return raw ? absoluteMediaUrl(raw) : null
}

function statusSummary(ev: PublicEvent): string {
  if (ev.status === 'cancelled') return 'ยกเลิกกิจกรรมแล้ว'
  const chip = registrationChip(ev.my_registration_status)
  if (chip) return chip
  if (!ev.is_registration_open) return 'ปิดรับสมัครแล้ว'
  if (ev.seats_remaining === 0) return 'เต็มแล้ว · เปิดคิวสำรอง'
  return seatsLabel(ev.seats_remaining) ?? 'ไม่จำกัดจำนวน'
}

function openDetail(ev: PublicEvent) {
  void router.push(eventPath(ev.id))
}
</script>

<template>
  <section>
    <PvTitleBar title="กิจกรรม">
      <button
        v-if="canManage"
        type="button"
        class="light"
        data-testid="manage-events-btn"
        @click="router.push({ name: 'event-management' })"
      >
        <PvIcon name="tune" />จัดการ
      </button>
    </PvTitleBar>

    <PvTabs :items="tabLabels" :model-value="activeTabIndex" @update:model-value="selectTabByIndex" />

    <div v-if="!isFixture" class="row wrap pv-cat-row" role="group" aria-label="หมวดกิจกรรม">
      <PvChip :active="!activeCategory" @click="selectCategory(undefined)">ทุกหมวด</PvChip>
      <PvChip
        v-for="cat in EVENT_CATEGORIES"
        :key="cat"
        :active="activeCategory === cat"
        @click="selectCategory(cat)"
      >
        {{ CATEGORY_LABELS[cat] }}
      </PvChip>
    </div>

    <PvEmpty v-if="status === 'loading'" mode="loading" message="กำลังโหลดกิจกรรม…" />
    <PvEmpty v-else-if="status === 'error'" mode="error" :message="errorMsg" @retry="load" />
    <PvEmpty
      v-else-if="items.length === 0"
      mode="empty"
      :message="
        isFixture && fixtureTab === 'mine'
          ? 'ยังไม่มีนัดของคุณ'
          : 'ยังไม่มีกิจกรรมในหมวดนี้'
      "
    />

    <template v-else>
      <article v-for="ev in items" :key="ev.id" class="paper">
        <button type="button" class="slot" @click="openDetail(ev)">
          <span v-if="isFixture && ev.id === 0" class="datebox">
            <strong>{{ formatEventDateParts(ev.event_date).day }}</strong
            >{{ formatEventDateParts(ev.event_date).monthLabel }}
          </span>
          <img
            v-else-if="coverThumb(ev)"
            :src="coverThumb(ev)!"
            :alt="ev.title"
            class="artbig pv-cover-img"
          />
          <PvPollArt v-else :variant="categoryArtVariant(ev.category)" big />
          <span class="grow">
            <b>
              {{ formatEventDateParts(ev.event_date).day }}
              {{ formatEventDateParts(ev.event_date).monthLabel }} · {{ ev.title }}
            </b>
            <small>
              {{ formatEventDateParts(ev.event_date).time }} · {{ ev.location || 'ไม่ระบุสถานที่' }}
            </small>
          </span>
        </button>
        <p v-if="ev.description">{{ ev.description }}</p>
        <div class="row sp">
          <span class="grow muted">
            {{ statusSummary(ev) }}
            <template v-if="ev.status !== 'cancelled' && ev.is_registration_open && !isFixture">
              · {{ closingLabel(ev.closes_at) }}
            </template>
          </span>
          <button
            type="button"
            class="light"
            :data-testid="`open-event-${ev.id}`"
            @click="openDetail(ev)"
          >
            {{ ev.my_registration_status ? 'ดูนัดหมาย' : 'รายละเอียด'
            }}<PvIcon name="right" />
          </button>
        </div>
      </article>

      <div v-if="!isFixture && total > PAGE_SIZE" class="row sp pv-pager">
        <button
          type="button"
          class="light"
          :disabled="offset === 0"
          @click="goPage(offset - PAGE_SIZE)"
        >
          ก่อนหน้า
        </button>
        <span class="muted">
          {{ offset + 1 }}–{{ Math.min(offset + items.length, total) }} จาก {{ total }}
        </span>
        <button
          type="button"
          class="light"
          :disabled="offset + PAGE_SIZE >= total"
          @click="goPage(offset + PAGE_SIZE)"
        >
          ถัดไป
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.pv-cat-row {
  margin-bottom: 12px;
  gap: 6px;
}

.pv-cover-img {
  object-fit: cover;
}

.pv-pager {
  margin-top: 12px;
}
</style>
