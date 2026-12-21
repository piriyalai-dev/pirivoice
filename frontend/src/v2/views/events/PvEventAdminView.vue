<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  cancelEvent,
  deleteEvent,
  listEvents,
  publishEvent,
  restoreEvent,
} from '@/services/event'
import {
  CATEGORY_LABELS,
  EVENT_CATEGORIES,
  LIST_STATUS_LABELS,
  type Event,
  type EventCategory,
  type EventListStatus,
} from '@/types/event'
import { absoluteMediaUrl } from '@/utils/media'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvPollArt from '@/v2/icons/PvPollArt.vue'
import PvChip from '@/v2/primitives/PvChip.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { getFixtureAdminEvents } from '@/v2/fixtures/eventReference'
import {
  categoryArtVariant,
  extractEventError,
  formatEventDateParts,
  parseEventAdminStatus,
  parseEventCategoryParam,
} from './eventPresentation'

type AdminAction = 'publish' | 'cancel' | 'delete' | 'restore'

const PAGE_SIZE = 20

const route = useRoute()
const router = useRouter()
const { showToast } = usePvToast()
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const items = ref<Event[]>([])
const total = ref(0)
const offset = ref(0)
const status = ref<'loading' | 'error' | 'ready'>('loading')
const errorMsg = ref('')

const pendingAction = ref<{ action: AdminAction; event: Event } | null>(null)
const actionBusy = ref(false)
const actionError = ref('')
let requestSeq = 0

const activeStatus = computed<EventListStatus>(() => parseEventAdminStatus(route.query.status))
const activeCategory = computed<EventCategory | undefined>(() =>
  parseEventCategoryParam(route.query.category),
)

const tabEntries = computed<Array<{ key: EventListStatus; label: string }>>(() =>
  isFixture
    ? [
        { key: 'published', label: 'เผยแพร่อยู่' },
        { key: 'draft', label: 'ฉบับร่าง' },
      ]
    : [
        { key: 'published', label: LIST_STATUS_LABELS.published },
        { key: 'draft', label: LIST_STATUS_LABELS.draft },
        { key: 'cancelled', label: LIST_STATUS_LABELS.cancelled },
        { key: 'deleted', label: LIST_STATUS_LABELS.deleted },
      ],
)
const tabLabels = computed(() => tabEntries.value.map((t) => t.label))
const activeTabIndex = computed(() => {
  const idx = tabEntries.value.findIndex((t) => t.key === activeStatus.value)
  return idx >= 0 ? idx : 0
})

async function load() {
  if (isFixture) {
    const all = getFixtureAdminEvents()
    items.value = all.filter((e) => e.status === activeStatus.value)
    total.value = items.value.length
    status.value = 'ready'
    errorMsg.value = ''
    return
  }

  const seq = ++requestSeq
  status.value = 'loading'
  errorMsg.value = ''
  try {
    const res = await listEvents({
      status: activeStatus.value,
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
    errorMsg.value = extractEventError(err, 'โหลดรายการจัดการกิจกรรมไม่สำเร็จ')
    status.value = 'error'
  }
}

watch(
  [() => route.query.status, () => route.query.category],
  () => {
    offset.value = 0
    void load()
  },
  { immediate: true },
)

function selectStatusByIndex(index: number) {
  const next = tabEntries.value[index]?.key ?? 'published'
  void router.replace({
    name: 'event-management',
    query: {
      ...(next !== 'published' ? { status: next } : {}),
      ...(activeCategory.value ? { category: activeCategory.value } : {}),
    },
  })
}

function selectCategory(cat?: EventCategory) {
  void router.replace({
    name: 'event-management',
    query: {
      ...(activeStatus.value !== 'published' ? { status: activeStatus.value } : {}),
      ...(cat ? { category: cat } : {}),
    },
  })
}

function coverThumb(ev: Event): string | null {
  const raw = ev.cover_image?.thumb_url ?? ev.cover_image?.url ?? ev.cover_image_url
  return raw ? absoluteMediaUrl(raw) : null
}

function openActionConfirm(action: AdminAction, ev: Event) {
  actionError.value = ''
  pendingAction.value = { action, event: ev }
}

const confirmTitle = computed(() => {
  switch (pendingAction.value?.action) {
    case 'publish':
      return 'เผยแพร่กิจกรรม'
    case 'cancel':
      return 'ยกเลิกกิจกรรม'
    case 'delete':
      return 'ลบกิจกรรม'
    case 'restore':
      return 'กู้คืนกิจกรรม'
    default:
      return ''
  }
})

const confirmBody = computed(() => {
  const ev = pendingAction.value?.event
  if (!ev) return ''
  switch (pendingAction.value?.action) {
    case 'publish':
      return `ยืนยันเผยแพร่ "${ev.title}"? ระบบจะส่งการแจ้งเตือนถึงนักเรียนและเปิดรับสมัครตามกำหนด`
    case 'cancel':
      return `ยืนยันยกเลิก "${ev.title}"? ระบบจะแจ้งเตือนผู้สมัครทุกคนและปิดรับสมัคร`
    case 'delete':
      return `ยืนยันลบ "${ev.title}"? กิจกรรมจะถูกย้ายไปถังขยะและกู้คืนได้ภายหลัง`
    case 'restore':
      return `ยืนยันกู้คืน "${ev.title}" ออกจากถังขยะ?`
    default:
      return ''
  }
})

async function executeAction() {
  if (!pendingAction.value || actionBusy.value) return
  const { action, event } = pendingAction.value
  actionBusy.value = true
  actionError.value = ''
  try {
    if (action === 'publish') {
      await publishEvent(event.id)
      showToast('เผยแพร่กิจกรรมแล้ว')
    } else if (action === 'cancel') {
      await cancelEvent(event.id)
      showToast('ยกเลิกกิจกรรมแล้ว')
    } else if (action === 'delete') {
      await deleteEvent(event.id)
      showToast('ลบกิจกรรมแล้ว')
    } else if (action === 'restore') {
      await restoreEvent(event.id)
      showToast('กู้คืนกิจกรรมแล้ว')
    }
    pendingAction.value = null
    await load()
  } catch (err) {
    actionError.value = extractEventError(err, 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    actionBusy.value = false
  }
}
</script>

<template>
  <section>
    <PvTitleBar title="จัดการกิจกรรม">
      <button
        type="button"
        class="primary"
        data-testid="create-event-btn"
        @click="router.push({ name: 'event-create' })"
      >
        <PvIcon name="plus" />เพิ่มกิจกรรม
      </button>
    </PvTitleBar>

    <PvTabs :items="tabLabels" :model-value="activeTabIndex" @update:model-value="selectStatusByIndex" />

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

    <PvEmpty v-if="status === 'loading'" mode="loading" message="กำลังโหลดรายการ…" />
    <PvEmpty v-else-if="status === 'error'" mode="error" :message="errorMsg" @retry="load" />
    <PvEmpty v-else-if="items.length === 0" mode="empty" message="ไม่มีรายการในหมวดนี้" />

    <template v-else>
      <article v-for="ev in items" :key="ev.id" class="paper">
        <div class="slot">
          <img
            v-if="coverThumb(ev)"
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
              <template v-if="!isFixture">
                · สมัคร {{ ev.registered_count }}
                <template v-if="ev.waitlisted_count > 0">
                  (สำรอง {{ ev.waitlisted_count }})
                </template>
              </template>
            </small>
          </span>
        </div>

        <p v-if="ev.description">{{ ev.description }}</p>

        <div class="stafflinks sp">
          <template v-if="ev.deleted_at">
            <button
              type="button"
              class="primary"
              :data-testid="`restore-event-${ev.id}`"
              @click="openActionConfirm('restore', ev)"
            >
              กู้คืน
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              class="light"
              :data-testid="`edit-event-${ev.id}`"
              @click="router.push({ name: 'event-edit', params: { id: ev.id } })"
            >
              <PvIcon name="edit" />แก้ไข
            </button>

            <button
              v-if="ev.status !== 'draft'"
              type="button"
              class="light"
              :data-testid="`regs-event-${ev.id}`"
              @click="router.push({ name: 'event-registrations', params: { id: ev.id } })"
            >
              <PvIcon name="people" />รายชื่อ / เช็กอิน
            </button>

            <button
              v-if="!isFixture && ev.status !== 'draft'"
              type="button"
              class="light"
              :data-testid="`scan-event-${ev.id}`"
              @click="router.push({ name: 'event-check-in', params: { id: ev.id } })"
            >
              <PvIcon name="search" />สแกน QR
            </button>

            <button
              v-if="ev.status === 'draft'"
              type="button"
              class="primary"
              :data-testid="`publish-event-${ev.id}`"
              @click="openActionConfirm('publish', ev)"
            >
              เผยแพร่
            </button>

            <button
              v-if="!isFixture && ev.status === 'published'"
              type="button"
              class="light"
              :data-testid="`cancel-event-${ev.id}`"
              @click="openActionConfirm('cancel', ev)"
            >
              ยกเลิกกิจกรรม
            </button>

            <button
              v-if="!isFixture"
              type="button"
              class="light"
              :data-testid="`delete-event-${ev.id}`"
              @click="openActionConfirm('delete', ev)"
            >
              ลบ
            </button>
          </template>
        </div>
      </article>

      <div v-if="!isFixture && total > PAGE_SIZE" class="row sp pv-pager">
        <button
          type="button"
          class="light"
          :disabled="offset === 0"
          @click="
            offset = Math.max(0, offset - PAGE_SIZE);
            load()
          "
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
          @click="
            offset = offset + PAGE_SIZE;
            load()
          "
        >
          ถัดไป
        </button>
      </div>
    </template>

    <PvSheet
      :model-value="pendingAction !== null"
      :title="confirmTitle"
      data-testid="event-action-confirm-sheet"
      @update:model-value="(open) => { if (!open && !actionBusy) pendingAction = null }"
    >
      <p>{{ confirmBody }}</p>
      <PvNote v-if="actionError" variant="private">{{ actionError }}</PvNote>
      <div class="foot">
        <button
          type="button"
          class="light"
          :disabled="actionBusy"
          @click="pendingAction = null"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          class="primary"
          :disabled="actionBusy"
          data-testid="confirm-event-action"
          @click="executeAction"
        >
          {{ actionBusy ? 'กำลังดำเนินการ…' : 'ยืนยัน' }}
        </button>
      </div>
    </PvSheet>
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
