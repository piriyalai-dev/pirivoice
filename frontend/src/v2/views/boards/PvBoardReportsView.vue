<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { fmtDayTime } from '@/datetime'
import { listReports, resolveReport } from '@/services/board'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import {
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  REPORT_STATUS_LABELS,
  type ReportItem,
  type ReportReason,
  type ReportStatus,
} from '@/types/board'
import { usePvToast } from '@/v2/composables/usePvToast'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvTag from '@/v2/primitives/PvTag.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'

const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'
const router = useRouter()
const authStore = useAuthStore()
const notificationsStore = useNotificationsStore()
const { showToast } = usePvToast()

const activeTab = ref(0) // 0 = รอตรวจ, 1 = ตรวจแล้ว
const reviewedStatus = ref<'' | 'resolved' | 'dismissed'>('')
const reasonFilter = ref<'' | ReportReason>('')
const searchQuery = ref('')
const page = ref(1)
const pageSize = 15

const reports = ref<ReportItem[]>([])
const fixtureItems = ref<ReportItem[]>([])
const total = ref(0)
const isLoading = ref(true)
const error = ref('')
const actingId = ref<number | null>(null)

// Sheet ยืนยันการซ่อนเนื้อหา / ยกคำรายงาน (ไม่ใช้ Swal)
const confirmSheetOpen = ref(false)
const pendingReport = ref<ReportItem | null>(null)
const pendingAction = ref<'hide' | 'dismiss'>('hide')
const resolutionNote = ref('')

const canModerate = computed(() => isFixture || authStore.isCouncilAuthority)

const effectiveStatus = computed<'' | ReportStatus>(() => {
  if (activeTab.value === 0) return 'open'
  return reviewedStatus.value
})

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

const visibleReports = computed(() => {
  if (activeTab.value === 0) return reports.value
  // แท็บ "ตรวจแล้ว" ซ่อน open เมื่อเลือก "ทั้งหมดที่ตรวจแล้ว"
  if (!reviewedStatus.value) {
    return reports.value.filter((r) => r.status !== 'open')
  }
  return reports.value
})

function loadFixtureList() {
  const q = searchQuery.value.trim().toLowerCase()
  const filtered = fixtureItems.value.filter((r) => {
    if (activeTab.value === 0 && r.status !== 'open') return false
    if (activeTab.value === 1) {
      if (r.status === 'open') return false
      if (reviewedStatus.value && r.status !== reviewedStatus.value) return false
    }
    if (reasonFilter.value && r.reason !== reasonFilter.value) return false
    if (q) {
      const hay = `${r.board_title} ${r.comment_body}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
  total.value = filtered.length
  const start = (page.value - 1) * pageSize
  reports.value = filtered.slice(start, start + pageSize)
  isLoading.value = false
  error.value = ''
}

async function loadReports() {
  if (!canModerate.value) {
    isLoading.value = false
    return
  }

  if (import.meta.env.VITE_UI_FIXTURE === '1') {
    if (!fixtureItems.value.length) {
      const { getFixtureReports } = await import('@/v2/fixtures/dashboardReference')
      fixtureItems.value = getFixtureReports()
    }
    loadFixtureList()
    return
  }

  isLoading.value = true
  error.value = ''
  try {
    const res = await listReports({
      status: effectiveStatus.value || undefined,
      reason: reasonFilter.value || undefined,
      q: searchQuery.value.trim() || undefined,
      limit: pageSize,
      offset: (page.value - 1) * pageSize,
    })
    reports.value = res.items
    total.value = res.total
    void notificationsStore.read({ group_type: 'report' })
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'โหลดรายงานไม่สำเร็จ'
  } finally {
    isLoading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void loadReports()
  }, 300)
})

function onTabChange(idx: number) {
  activeTab.value = idx
  page.value = 1
  void loadReports()
}

function onFilterChange() {
  page.value = 1
  void loadReports()
}

function openBoard(boardId: number) {
  void router.push({ name: 'board-detail', params: { id: boardId } })
}

function openConfirmSheet(report: ReportItem, action: 'hide' | 'dismiss') {
  if (actingId.value !== null) return
  pendingReport.value = report
  pendingAction.value = action
  resolutionNote.value = ''
  confirmSheetOpen.value = true
}

function closeConfirmSheet() {
  if (actingId.value !== null) return
  confirmSheetOpen.value = false
  pendingReport.value = null
  resolutionNote.value = ''
}

async function submitResolve() {
  const report = pendingReport.value
  if (!report || actingId.value !== null) return

  const action = pendingAction.value
  const note = resolutionNote.value.trim() || undefined
  actingId.value = report.id

  try {
    if (isFixture) {
      fixtureItems.value = fixtureItems.value.map((item) =>
        item.id === report.id
          ? {
              ...item,
              status: action === 'hide' ? 'resolved' : 'dismissed',
              resolution_note: note ?? null,
            }
          : item,
      )
      confirmSheetOpen.value = false
      pendingReport.value = null
      loadFixtureList()
      showToast(action === 'hide' ? 'ซ่อนเนื้อหาที่ถูกรายงานแล้ว' : 'ยกคำรายงานแล้ว')
      return
    }

    await resolveReport(report.id, action, note)
    confirmSheetOpen.value = false
    pendingReport.value = null
    showToast(action === 'hide' ? 'ซ่อนคอมเมนต์ที่ถูกรายงานแล้ว' : 'ยกคำรายงานแล้ว')
    await loadReports()
  } catch (e) {
    showToast(e instanceof Error ? e.message : 'ดำเนินการไม่สำเร็จ')
  } finally {
    actingId.value = null
  }
}

onMounted(() => {
  void loadReports()
})
</script>

<template>
  <div>
    <PvTitleBar title="รายงานเนื้อหา" />

    <PvEmpty
      v-if="!canModerate"
      message="เฉพาะสภานักเรียนและผู้ดูแลระบบ · หน้าตรวจสอบรายงานความไม่เหมาะสมเปิดให้เฉพาะสภานักเรียน ครูสภา และผู้ดูแลระบบ"
    />

    <template v-else>
      <PvTabs
        :items="['รอตรวจ', 'ตรวจแล้ว']"
        :model-value="activeTab"
        @update:model-value="onTabChange"
      />

      <div class="queueTools" data-testid="moderation-filters">
        <input
          v-model="searchQuery"
          type="search"
          aria-label="ค้นหารายงาน"
          placeholder="ค้นหาชื่อบอร์ดหรือเนื้อหาคอมเมนต์"
          data-testid="moderation-search"
        />
        <select
          v-model="reasonFilter"
          aria-label="กรองเหตุผล"
          data-testid="moderation-reason-select"
          @change="onFilterChange"
        >
          <option value="">ทุกสาเหตุ</option>
          <option v-for="r in REPORT_REASONS" :key="r" :value="r">
            {{ REPORT_REASON_LABELS[r] }}
          </option>
        </select>
        <select
          v-if="activeTab === 1"
          v-model="reviewedStatus"
          aria-label="กรองผลตรวจ"
          data-testid="moderation-status-select"
          @change="onFilterChange"
        >
          <option value="">ผลตรวจทั้งหมด</option>
          <option value="resolved">ซ่อนแล้ว</option>
          <option value="dismissed">ไม่ดำเนินการ</option>
        </select>
      </div>

      <PvPaper v-if="isLoading">
        <p class="muted" data-testid="moderation-loading">กำลังโหลดคิวรายงาน...</p>
      </PvPaper>

      <PvEmpty
        v-else-if="error"
        mode="error"
        :message="`โหลดรายงานไม่สำเร็จ · ${error}`"
        retry-label="ลองอีกครั้ง"
        @retry="loadReports"
      />

      <PvEmpty
        v-else-if="!visibleReports.length"
        :message="
          activeTab === 0
            ? 'ไม่มีรายการรอตรวจ · ยังไม่มีรายงานความไม่เหมาะสมที่รอสภาตรวจสอบ'
            : 'ไม่พบรายงานในเงื่อนไขนี้ · ลองเปลี่ยนสาเหตุหรือคำค้นหา'
        "
      />

      <template v-else>
        <PvPaper
          v-for="r in visibleReports"
          :key="r.id"
          :data-testid="`report-card-${r.id}`"
        >
          <div class="row">
            <PvTag tone="pink">{{ REPORT_REASON_LABELS[r.reason] }}</PvTag>
            <small>ความคิดเห็น · #{{ r.id }}</small>
          </div>

          <h3 class="sp">
            <button type="button" class="textbtn" @click="openBoard(r.board_id)">
              {{ r.board_title }}
            </button>
          </h3>

          <p class="detailtext">“{{ r.comment_body }}”</p>

          <small class="muted">
            แจ้งโดย {{ r.reporter_name || 'ไม่ระบุชื่อ' }} · {{ fmtDayTime(r.created_at) }}
            <template v-if="r.detail"> · {{ r.detail }}</template>
          </small>

          <div class="stafflinks sp">
            <template v-if="r.status === 'open'">
              <button
                type="button"
                class="light"
                :disabled="actingId === r.id"
                :data-testid="`hide-report-${r.id}`"
                @click="openConfirmSheet(r, 'hide')"
              >
                <PvIcon name="shield" />ซ่อนเนื้อหา
              </button>
              <button
                type="button"
                class="textbtn"
                :disabled="actingId === r.id"
                :data-testid="`dismiss-report-${r.id}`"
                @click="openConfirmSheet(r, 'dismiss')"
              >
                ยกคำรายงาน
              </button>
            </template>
            <small v-else data-testid="report-resolved-label">
              {{ REPORT_STATUS_LABELS[r.status] }}
              <template v-if="r.resolution_note"> · {{ r.resolution_note }}</template>
            </small>
          </div>
        </PvPaper>

        <div v-if="totalPages > 1" class="row sp" data-testid="moderation-pagination">
          <button
            type="button"
            class="light"
            :disabled="page <= 1 || isLoading"
            @click="page -= 1; loadReports()"
          >
            ก่อนหน้า
          </button>
          <span class="grow muted">หน้า {{ page }} / {{ totalPages }} ({{ total }} รายการ)</span>
          <button
            type="button"
            class="light"
            :disabled="page >= totalPages || isLoading"
            @click="page += 1; loadReports()"
          >
            ถัดไป
          </button>
        </div>
      </template>

      <PvSheet
        :model-value="confirmSheetOpen"
        :title="
          pendingAction === 'hide' ? 'ซ่อนเนื้อหาที่ถูกรายงาน?' : 'ยกคำรายงานนี้?'
        "
        @update:model-value="(val) => { if (!val) closeConfirmSheet() }"
      >
        <PvNote v-if="pendingAction === 'hide'">
          คอมเมนต์และข้อความตอบกลับย่อยทั้งหมดจะถูกซ่อนทันที และปิดรายงานที่จุดเดียวกันทั้งหมด
        </PvNote>
        <PvNote v-else>
          ปิดรายงานนี้รายการเดียวโดยไม่ซ่อนคอมเมนต์จากบอร์ด
        </PvNote>

        <PvField
          id="moderation-note-input"
          v-model="resolutionNote"
          label="หมายเหตุการตรวจ (ไม่บังคับ)"
          :maxlength="500"
          placeholder="ระบุเหตุผลสั้นๆ เพื่อบันทึกในประวัติ"
        />

        <template #footer>
          <button
            type="button"
            class="light"
            :disabled="actingId !== null"
            @click="closeConfirmSheet"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            class="primary"
            :disabled="actingId !== null"
            data-testid="moderation-confirm-submit"
            @click="submitResolve"
          >
            {{
              actingId !== null
                ? 'กำลังบันทึก...'
                : pendingAction === 'hide'
                  ? 'ยืนยันซ่อนเนื้อหา'
                  : 'ยืนยันยกคำรายงาน'
            }}
          </button>
        </template>
      </PvSheet>

      <PvFooterNote variant="work" role-label="ครู / สภานักเรียน" />
    </template>
  </div>
</template>
