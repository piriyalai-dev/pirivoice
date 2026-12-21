<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/services/api'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvTag from '@/v2/primitives/PvTag.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvPixelScene from '@/v2/icons/PvPixelScene.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'

interface SystemStats {
  total_issues: number
  resolved_issues: number
  routed_issues: number
  resolved_rate_percent: number
  avg_resolve_hours: number
  active_talk_threads: number
  active_votes: number
}

interface StatTrendPoint {
  date: string
  count: number
}

interface ResolvedCase {
  id: string
  title: string
  category: string
  reporter_mask: string
  resolved_at: string
  solution_summary: string
  department_in_charge: string
  impact_score: number
  duration_hours?: number
}

type AnnouncementPriority = 'normal' | 'high' | 'urgent'

interface PublicAnnouncement {
  id: string
  message: string
  priority: AnnouncementPriority
  link?: string
}

const router = useRouter()
const isStaging = import.meta.env.VITE_APP_ENV === 'staging'

const stats = ref<SystemStats | null>(null)
const trend = ref<StatTrendPoint[]>([])
const cases = ref<ResolvedCase[]>([])
const announcements = ref<PublicAnnouncement[]>([])

const statsLoading = ref(true)
const trendLoading = ref(true)
const casesLoading = ref(true)
const annLoading = ref(true)

const statsError = ref(false)
const trendError = ref(false)
const casesError = ref(false)
const annError = ref(false)

function safeLink(raw?: string): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (trimmed.startsWith('/')) {
    return trimmed.includes('\\') || trimmed.startsWith('//') ? null : trimmed
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return null
}

function isExternalLink(href: string): boolean {
  return /^https?:\/\//i.test(href)
}

function formatThaiDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  })
}

function formatDuration(hours?: number): string {
  if (hours == null || !Number.isFinite(hours)) return '—'
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} นาที`
  if (hours < 24) return `${Math.round(hours)} ชม.`
  return `${Math.round(hours / 24)} วัน`
}

const maxTrendCount = computed(() =>
  Math.max(1, ...trend.value.map((p) => p.count || 0)),
)

async function fetchStats() {
  statsLoading.value = true
  statsError.value = false
  try {
    stats.value = (await api.get('/api/v1/public/stats')) as SystemStats
  } catch {
    statsError.value = true
    stats.value = null
  } finally {
    statsLoading.value = false
  }
}

async function fetchTrend() {
  trendLoading.value = true
  trendError.value = false
  try {
    const res = (await api.get('/api/v1/public/stats/trend', {
      params: { days: 14 },
    })) as StatTrendPoint[]
    trend.value = Array.isArray(res) ? res : []
  } catch {
    trendError.value = true
    trend.value = []
  } finally {
    trendLoading.value = false
  }
}

async function fetchCases() {
  casesLoading.value = true
  casesError.value = false
  try {
    const res = (await api.get('/api/v1/public/resolved-cases', {
      params: { limit: 5 },
    })) as ResolvedCase[]
    cases.value = Array.isArray(res) ? res : []
  } catch {
    casesError.value = true
    cases.value = []
  } finally {
    casesLoading.value = false
  }
}

async function fetchAnnouncements() {
  annLoading.value = true
  annError.value = false
  try {
    const res = (await api.get('/api/v1/public/announcements')) as PublicAnnouncement[]
    announcements.value = Array.isArray(res) ? res : []
  } catch {
    annError.value = true
    announcements.value = []
  } finally {
    annLoading.value = false
  }
}

function loadAll() {
  void fetchStats()
  void fetchTrend()
  void fetchCases()
  void fetchAnnouncements()
}

function scrollToStats() {
  document.getElementById('public-stats')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

onMounted(loadAll)
</script>

<template>
  <div class="pv-landing">
    <div v-if="isStaging" class="pv-staging-bar" role="status">
      สภาพแวดล้อมทดสอบ (Staging) — ข้อมูลในระบบนี้ใช้สำหรับการทดสอบเท่านั้น
    </div>

    <header class="topbar">
      <div class="frame topin">
        <a href="#top" class="brandmark" aria-label="PIRIvoice หน้าหลัก">
          <PvIcon name="logo" />
          <span>PIRIvoice</span>
        </a>
        <span class="grow" />
        <a href="/docs/" class="textbtn">คู่มือ</a>
        <PvButton variant="primary" icon="right" @click="router.push({ name: 'login' })">
          เข้าสู่ระบบ
        </PvButton>
      </div>
    </header>

    <main id="top" class="pv-landing-main">
      <PvPaper class="pv-landing-hero">
        <div class="hero">
          <PvPixelScene />
          <small>สภานักเรียน โรงเรียนพิริยาลัยจังหวัดแพร่</small>
          <h1>เสียงจากชาวพิริยาลัย</h1>
          <p class="pv-landing-lead">
            ระบบรับฟังความคิดเห็น แจ้งปัญหา และติดตามการทำงานของสภานักเรียนอย่างโปร่งใส
          </p>
          <div class="row pv-hero-actions">
            <PvButton variant="primary" icon="right" @click="router.push({ name: 'login' })">
              เข้าสู่ระบบ
            </PvButton>
            <PvButton variant="light" @click="scrollToStats">ดูสถิติสาธารณะ</PvButton>
          </div>
        </div>
      </PvPaper>

      <section aria-labelledby="public-ann-heading">
        <div class="titlebar">
          <h2 id="public-ann-heading">ประกาศโรงเรียน</h2>
        </div>
        <PvEmpty v-if="annLoading" mode="loading" message="กำลังโหลดประกาศ..." />
        <PvEmpty v-else-if="annError" mode="error" message="ไม่สามารถโหลดประกาศได้" @retry="fetchAnnouncements" />
        <PvEmpty v-else-if="announcements.length === 0" message="ยังไม่มีประกาศสาธารณะ" />
        <PvPaper v-else>
          <div v-for="ann in announcements" :key="ann.id" class="line row">
            <PvTag
              :tone="ann.priority === 'urgent' ? 'pink' : ann.priority === 'high' ? 'yellow' : 'grey'"
            >
              {{ ann.priority === 'urgent' ? 'ด่วน' : ann.priority === 'high' ? 'สำคัญ' : 'ประกาศ' }}
            </PvTag>
            <span class="grow">{{ ann.message }}</span>
            <a
              v-if="safeLink(ann.link)"
              :href="safeLink(ann.link)!"
              :target="isExternalLink(safeLink(ann.link)!) ? '_blank' : undefined"
              :rel="isExternalLink(safeLink(ann.link)!) ? 'noopener noreferrer' : undefined"
              class="textbtn"
            >
              เปิดดู
            </a>
          </div>
        </PvPaper>
      </section>

      <section id="public-stats" aria-labelledby="public-stats-heading">
        <div class="titlebar">
          <h2 id="public-stats-heading">ภาพรวมการแก้ไขปัญหา</h2>
        </div>
        <PvEmpty v-if="statsLoading" mode="loading" message="กำลังโหลดสถิติสาธารณะ..." />
        <PvEmpty v-else-if="statsError" mode="error" message="ไม่สามารถโหลดสถิติได้" @retry="fetchStats" />
        <PvNote v-else-if="!stats">ยังไม่มีข้อมูลสถิติ</PvNote>
        <template v-else>
          <div class="metricrow">
            <div class="metric">
              <b>{{ stats.total_issues }}</b>
              <small>เรื่องทั้งหมด</small>
            </div>
            <div class="metric">
              <b>{{ stats.resolved_issues }}</b>
              <small>แก้ไขสำเร็จ</small>
            </div>
            <div class="metric">
              <b>{{ Math.round(stats.resolved_rate_percent) }}%</b>
              <small>อัตราแก้ไขสำเร็จ</small>
            </div>
            <div class="metric">
              <b>{{ Math.round(stats.avg_resolve_hours) }} ชม.</b>
              <small>เวลาแก้ไขเฉลี่ย</small>
            </div>
          </div>
          <PvPaper class="pv-sub-metrics">
            <div class="row">
              <span class="muted grow">กระทู้พูดคุยที่เปิดอยู่</span>
              <b>{{ stats.active_talk_threads }} กระทู้</b>
            </div>
            <div class="line row">
              <span class="muted grow">โหวตที่เปิดลงคะแนน</span>
              <b>{{ stats.active_votes }} รายการ</b>
            </div>
          </PvPaper>
        </template>
      </section>

      <section aria-labelledby="public-trend-heading">
        <div class="titlebar">
          <h2 id="public-trend-heading">แนวโน้ม 14 วันล่าสุด</h2>
        </div>
        <PvEmpty v-if="trendLoading" mode="loading" message="กำลังโหลดแนวโน้ม..." />
        <PvEmpty v-else-if="trendError" mode="error" message="ไม่สามารถโหลดแนวโน้มได้" @retry="fetchTrend" />
        <PvEmpty v-else-if="trend.length === 0" message="ยังไม่มีข้อมูลแนวโน้ม" />
        <PvPaper v-else>
          <div v-for="pt in trend" :key="pt.date" class="barline">
            <span class="pv-bar-label">{{ formatThaiDate(pt.date) }}</span>
            <span class="bar">
              <span :style="{ width: `${Math.round((pt.count / maxTrendCount) * 100)}%` }" />
            </span>
            <span class="pv-bar-val">{{ pt.count }}</span>
          </div>
        </PvPaper>
      </section>

      <section aria-labelledby="public-cases-heading">
        <div class="titlebar">
          <h2 id="public-cases-heading">ตัวอย่างเรื่องที่แก้ไขแล้ว</h2>
        </div>
        <PvEmpty v-if="casesLoading" mode="loading" message="กำลังโหลดเรื่องที่แก้ไขแล้ว..." />
        <PvEmpty v-else-if="casesError" mode="error" message="ไม่สามารถโหลดรายการได้" @retry="fetchCases" />
        <PvEmpty v-else-if="cases.length === 0" message="ยังไม่มีรายการที่เผยแพร่" />
        <PvPaper v-else>
          <div v-for="c in cases" :key="c.id" class="line">
            <div class="row">
              <PvTag tone="mint">{{ c.category }}</PvTag>
              <span class="muted grow">{{ c.department_in_charge }}</span>
              <small class="muted">{{ formatDuration(c.duration_hours) }}</small>
            </div>
            <p class="pv-case-title"><b>{{ c.title }}</b></p>
            <p v-if="c.solution_summary" class="muted pv-case-summary">{{ c.solution_summary }}</p>
            <small class="muted">
              ผู้แจ้ง {{ c.reporter_mask }} · เสร็จสิ้น {{ formatThaiDate(c.resolved_at) }}
            </small>
          </div>
        </PvPaper>
      </section>

      <PvFooterNote />
    </main>
  </div>
</template>

<style scoped>
.brandmark {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 800;
  font-size: 18px;
  color: var(--pv-ink);
  text-decoration: none;
}
.brandmark :deep(svg) {
  width: 28px;
  height: 28px;
  flex: none;
}
.pv-landing {
  min-height: 100vh;
}
.pv-staging-bar {
  background: var(--pv-red);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  padding: 8px 16px;
  text-align: center;
}
.pv-landing-main {
  margin: 0 auto;
  max-width: 720px;
  padding: 16px 14px 40px;
  display: grid;
  gap: 18px;
}
.pv-landing-hero .hero {
  margin: 0;
}
.pv-landing-lead {
  color: var(--pv-dim);
  margin: 6px auto 14px;
  max-width: 460px;
}
.pv-hero-actions {
  justify-content: center;
  flex-wrap: wrap;
}
.pv-sub-metrics {
  margin-top: 10px;
}
.pv-bar-label {
  width: 84px;
  font-size: 13px;
  color: var(--pv-dim);
  flex-shrink: 0;
}
.pv-bar-val {
  width: 32px;
  text-align: right;
  font-weight: 700;
  font-size: 13px;
}
.pv-case-title {
  margin: 6px 0 2px;
}
.pv-case-summary {
  margin: 0 0 4px;
}
</style>
