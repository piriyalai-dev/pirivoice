<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fmtDayTime } from '@/datetime'
import { listReports } from '@/services/board'
import { getDashboardSummary, getDashboardTraffic } from '@/services/dashboard'
import { getSyncedAt } from '@/services/queryCache'
import { useAuthStore } from '@/stores/auth'
import type { DashboardSummary, DashboardTraffic } from '@/types/dashboard'
import { LEVEL_ORDER } from '@/types/issue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'
import PvSystemHealthStrip from '@/v2/views/admin/system/PvSystemHealthStrip.vue'

const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const data = ref<DashboardSummary | null>(null)
const traffic = ref<DashboardTraffic | null>(null)
const openReportsCount = ref<number | null>(null)
const isLoading = ref(true)
const isLoadingTraffic = ref(false)
const error = ref('')
const trafficError = ref('')

const canViewDashboard = computed(
  () => isFixture || authStore.isAdmin || authStore.hasPermission('VIEW_DASHBOARD'),
)

const lastUpdated = computed(() => {
  if (isFixture) return null
  const at = getSyncedAt('/api/dashboard/summary')
  return at === null ? null : fmtDayTime(new Date(at).toISOString())
})

const scopeDescription = computed(() => {
  if (!data.value) return ''
  if (data.value.scope === 'level') {
    const label = data.value.scope_label ? `ชั้น ${data.value.scope_label}` : 'ระดับชั้นที่ดูแล'
    return `เฉพาะเรื่องในขอบเขตงานของฉัน · ${label}`
  }
  return 'ภาพรวมโรงเรียน · ข้อมูลรวม ไม่แสดงเนื้อหาส่วนตัว'
})

const scopeLevelsParam = computed(() =>
  data.value?.scope === 'all' ? LEVEL_ORDER.join(',') : undefined,
)

function barWidth(value: number, total: number): string {
  if (!total || !value) return '0%'
  const pct = Math.round((value / total) * 100)
  return `${Math.max(4, Math.min(100, pct))}%`
}

function fmtNum(n: number): string {
  return n.toLocaleString('en-US')
}

function fmtShortDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  return d.toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short' })
}

const openIssuesTotal = computed(() => {
  if (!data.value) return 0
  return data.value.pending + data.value.in_progress + data.value.escalated
})

const statusBars = computed(() => {
  if (!data.value) return []
  return [
    { key: 'pending', label: 'รอรับเรื่อง', count: data.value.pending },
    { key: 'in_progress', label: 'กำลังดำเนินการ', count: data.value.in_progress },
    { key: 'escalated', label: 'ส่งต่อระดับถัดไป', count: data.value.escalated },
    { key: 'overdue', label: 'เกินกำหนดเวลา', count: data.value.overdue },
  ]
})

const statusBarDenominator = computed(() =>
  Math.max(1, openIssuesTotal.value, data.value?.overdue ?? 0),
)

const topSubcategories = computed(() => {
  if (!data.value) return []
  const items: Array<{ label: string; categoryLabel: string; count: number }> = []
  for (const cat of data.value.main_categories) {
    for (const sub of cat.subcategories) {
      if (sub.count > 0) {
        items.push({ label: sub.label, categoryLabel: cat.label, count: sub.count })
      }
    }
  }
  return items.sort((a, b) => b.count - a.count).slice(0, 6)
})

const maxTrendCount = computed(() =>
  Math.max(1, ...(data.value?.trend ?? []).map((point) => point.count)),
)

const maxTrafficActionCount = computed(() =>
  Math.max(1, ...(traffic.value?.action_breakdown ?? []).map((a) => a.count)),
)

function goToQueue(status?: string) {
  const query: Record<string, string> = {}
  if (status) query.status = status
  if (scopeLevelsParam.value) query.levels = scopeLevelsParam.value
  void router.push({ name: 'received-issues', query })
}

async function loadTraffic() {
  if (isFixture || !data.value || data.value.scope !== 'all') return
  isLoadingTraffic.value = true
  trafficError.value = ''
  try {
    traffic.value = await getDashboardTraffic()
  } catch (e) {
    trafficError.value = e instanceof Error ? e.message : 'โหลดสถิติการใช้งานไม่สำเร็จ'
  } finally {
    isLoadingTraffic.value = false
  }
}

async function loadDashboard() {
  if (!canViewDashboard.value) {
    isLoading.value = false
    return
  }

  if (import.meta.env.VITE_UI_FIXTURE === '1') {
    const variant = typeof route.query.fixture === 'string' ? route.query.fixture : null
    const { getFixtureDashboardSummary } = await import('@/v2/fixtures/dashboardReference')
    data.value = getFixtureDashboardSummary(variant)
    openReportsCount.value = data.value?.scope === 'all' ? 2 : 0
    isLoading.value = false
    error.value = ''
    return
  }

  isLoading.value = true
  error.value = ''
  try {
    const summary = await getDashboardSummary()
    data.value = summary
    if (summary.scope === 'all') {
      const tasks: Promise<unknown>[] = [loadTraffic()]
      if (authStore.isCouncilAuthority) {
        tasks.push(
          listReports({ status: 'open', limit: 1 })
            .then((res) => {
              openReportsCount.value = res.total
            })
            .catch(() => {
              openReportsCount.value = null
            }),
        )
      }
      await Promise.all(tasks)
    } else {
      traffic.value = null
      openReportsCount.value = null
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'ไม่สามารถโหลดข้อมูลภาพรวมได้'
  } finally {
    isLoading.value = false
  }
}

watch(
  () => route.query.fixture,
  () => {
    if (isFixture) void loadDashboard()
  },
)

onMounted(() => {
  void loadDashboard()
})
</script>

<template>
  <div>
    <PvTitleBar title="ภาพรวม">
      <button
        v-if="canViewDashboard && !isFixture"
        type="button"
        class="light"
        :disabled="isLoading"
        data-testid="dashboard-refresh-btn"
        @click="loadDashboard"
      >
        <PvIcon name="time" />รีเฟรช
      </button>
    </PvTitleBar>
    <PvSystemHealthStrip v-if="authStore.isAdmin && !isFixture" />

    <PvEmpty
      v-if="!canViewDashboard"
      message="ไม่มีสิทธิ์เข้าถึงหน้าภาพรวม · เปิดให้เฉพาะผู้ที่มีสิทธิ์ VIEW_DASHBOARD หรือผู้ดูแลระบบ"
    />

    <PvPaper v-else-if="isLoading" class="stack">
      <p class="muted" data-testid="dashboard-loading">กำลังโหลดข้อมูลภาพรวม...</p>
    </PvPaper>

    <PvEmpty
      v-else-if="error"
      mode="error"
      :message="`โหลดภาพรวมไม่สำเร็จ · ${error}`"
      retry-label="ลองอีกครั้ง"
      @retry="loadDashboard"
    />

    <PvEmpty
      v-else-if="data && data.scope === 'none'"
      message="ยังไม่ได้กำหนดระดับชั้นที่ดูแล · บัญชีของคุณยังไม่มีระดับชั้นที่รับผิดชอบ จึงยังไม่แสดงสถิติรายระดับชั้น"
    />

    <template v-else-if="data">
      <p class="muted" data-testid="dashboard-scope-text">
        {{ scopeDescription }}
        <template v-if="lastUpdated"> · อัปเดตล่าสุด {{ lastUpdated }}</template>
      </p>

      <div class="metricrow" data-testid="dashboard-metrics">
        <button type="button" class="metric" data-testid="metric-total" @click="goToQueue('all')">
          <small>เรื่องทั้งหมด</small>
          <strong>{{ fmtNum(data.total_issues) }}</strong>
          <span class="badge"><PvIcon name="job" /></span>
        </button>

        <button
          type="button"
          class="metric"
          data-testid="metric-pending"
          @click="goToQueue('pending')"
        >
          <small>รอรับเรื่อง</small>
          <strong>{{ fmtNum(data.pending) }}</strong>
          <span class="badge sand"><PvIcon name="time" /></span>
        </button>

        <button
          type="button"
          class="metric"
          data-testid="metric-in-progress"
          @click="goToQueue('in_progress')"
        >
          <small>กำลังดำเนินการ</small>
          <strong>{{ fmtNum(data.in_progress) }}</strong>
          <span class="badge"><PvIcon name="edit" /></span>
        </button>

        <button
          type="button"
          class="metric"
          data-testid="metric-resolved"
          @click="goToQueue('resolved')"
        >
          <small>แก้ไขแล้ว</small>
          <strong>{{ fmtNum(data.resolved) }}</strong>
          <span class="badge mint"><PvIcon name="tick" /></span>
        </button>
      </div>

      <div class="statsgrid">
        <PvPaper as="section" data-testid="dashboard-categories-card">
          <h3>แยกตามหมวดหลัก</h3>
          <template v-for="cat in data.main_categories" :key="cat.code">
            <div class="row sp">
              <span class="grow">{{ cat.label }}</span>
              <b>{{ fmtNum(cat.total) }}</b>
            </div>
            <div class="barline">
              <div :style="{ width: barWidth(cat.total, data.total_issues) }"></div>
            </div>
          </template>
          <p v-if="!data.main_categories.length" class="muted">ยังไม่มีข้อมูลหมวดเรื่อง</p>
        </PvPaper>

        <PvPaper as="section" data-testid="dashboard-status-card">
          <h3>สถานะงานคงค้าง</h3>
          <template v-for="bar in statusBars" :key="bar.key">
            <div class="row sp">
              <span class="grow">{{ bar.label }}</span>
              <b>{{ fmtNum(bar.count) }}</b>
            </div>
            <div class="barline">
              <div :style="{ width: barWidth(bar.count, statusBarDenominator) }"></div>
            </div>
          </template>
        </PvPaper>
      </div>

      <PvPaper as="section" class="sp" data-testid="dashboard-next-actions">
        <h3>สิ่งที่ต้องดูต่อ</h3>
        <PvLinkRow
          v-if="
            isFixture || authStore.hasPermission('RECEIVE_ISSUES') || authStore.isCouncilAuthority
          "
          icon="job"
          :title="`${fmtNum(data.pending)} เรื่องรอรับในคิว`"
          subtitle="ดูเรื่องที่รับผิดชอบและตั้งเวลานับถอยหลัง"
          data-testid="next-link-queue"
          @click="goToQueue('pending')"
        />
        <PvLinkRow
          v-if="isFixture ? data.scope === 'all' : authStore.isCouncilAuthority"
          icon="flag"
          :title="
            openReportsCount !== null
              ? `${fmtNum(openReportsCount)} รายงานรอตรวจ`
              : 'คิวรายงานความไม่เหมาะสม'
          "
          subtitle="ตรวจสอบก่อนซ่อนเนื้อหา"
          data-testid="next-link-moderation"
          @click="router.push({ name: 'board-reports' })"
        />
        <PvLinkRow
          v-if="isFixture ? data.scope === 'all' : authStore.hasPermission('MANAGE_ANNOUNCEMENTS')"
          icon="meg"
          title="จัดการประกาศโรงเรียน"
          subtitle="ตรวจลำดับ ความสำคัญ และความถูกต้องของประกาศ"
          data-testid="next-link-announcements"
          @click="router.push({ name: 'announcements' })"
        />
        <PvLinkRow
          v-if="
            isFixture
              ? data.scope === 'all'
              : authStore.hasPermission('MANAGE_STUDENTS') || authStore.isAdmin
          "
          icon="shield"
          title="ตรวจสิทธิ์และสมาชิก"
          subtitle="สมาชิก ห้องเรียน และผู้รับช่วงงานเมื่อเปลี่ยนวาระ"
          data-testid="next-link-students"
          @click="router.push({ name: 'students' })"
        />
      </PvPaper>

      <template v-if="data.scope === 'all' && !isFixture">
        <div class="statsgrid sp">
          <PvPaper as="section" data-testid="dashboard-trend-card">
            <h3>แนวโน้มการแจ้งเรื่อง (7 วัน)</h3>
            <template v-if="data.trend.length">
              <template v-for="point in data.trend" :key="point.date">
                <div class="row sp">
                  <span class="grow">{{ fmtShortDay(point.date) }}</span>
                  <b>{{ fmtNum(point.count) }}</b>
                </div>
                <div class="barline">
                  <div :style="{ width: barWidth(point.count, maxTrendCount) }"></div>
                </div>
              </template>
            </template>
            <p v-else class="muted">ยังไม่มีข้อมูลแนวโน้มใน 7 วันที่ผ่านมา</p>
          </PvPaper>

          <PvPaper as="section" data-testid="dashboard-subcategories-card">
            <h3>หมวดย่อยที่พบมากที่สุด</h3>
            <template v-if="topSubcategories.length">
              <template v-for="sub in topSubcategories" :key="`${sub.categoryLabel}-${sub.label}`">
                <div class="row sp">
                  <span class="grow">{{ sub.label }}</span>
                  <b>{{ fmtNum(sub.count) }}</b>
                </div>
                <div class="barline">
                  <div :style="{ width: barWidth(sub.count, data.total_issues) }"></div>
                </div>
              </template>
            </template>
            <p v-else class="muted">ยังไม่มีข้อมูลหมวดย่อย</p>
          </PvPaper>
        </div>

        <PvPaper as="section" class="sp" data-testid="dashboard-traffic-card">
          <div class="row sp">
            <h3 class="grow">สถิติการเข้าใช้งาน (30 วัน)</h3>
            <button v-if="trafficError" type="button" class="textbtn" @click="loadTraffic">
              ลองใหม่
            </button>
          </div>
          <p v-if="isLoadingTraffic" class="muted">กำลังโหลดสถิติการใช้งาน...</p>
          <p v-else-if="trafficError" class="muted">{{ trafficError }}</p>
          <template v-else-if="traffic">
            <p class="muted">
              เข้าสู่ระบบ {{ fmtNum(traffic.total_logins) }} ครั้ง · ผู้ใช้งานไม่ซ้ำ
              {{ fmtNum(traffic.unique_users) }} คน · ไม่สำเร็จ
              {{ fmtNum(traffic.failed_logins) }} ครั้ง
            </p>
            <template v-for="act in traffic.action_breakdown.slice(0, 6)" :key="act.action">
              <div class="row sp">
                <span class="grow">{{ act.label }}</span>
                <b>{{ fmtNum(act.count) }}</b>
              </div>
              <div class="barline">
                <div :style="{ width: barWidth(act.count, maxTrafficActionCount) }"></div>
              </div>
            </template>
          </template>
        </PvPaper>
      </template>

      <PvFooterNote
        variant="work"
        :role-label="data.scope === 'level' ? 'ครูประจำระดับ' : 'ประธานสภา'"
      />
    </template>
  </div>
</template>
