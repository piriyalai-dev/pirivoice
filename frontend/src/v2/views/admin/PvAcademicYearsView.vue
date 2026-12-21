<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { canOpenSchoolPage } from './schoolOperations'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
const auth = useAuthStore()
import { deleteYear, listYears, restoreYear, setCurrentYear } from '@/services/year'
import type { AcademicYear } from '@/types/academicYear'
import { deleteBlockReason } from '@/types/academicYear'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvTag from '@/v2/primitives/PvTag.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'

const years = ref<AcademicYear[]>([])
const tab = ref(0)
const loading = ref(true)
const error = ref('')
const busy = ref<number | null>(null)
let requestSeq = 0

const statuses = ['active', 'deleted'] as const
const currentYear = computed(() => years.value.find((year) => year.is_current) ?? null)
const checklist = [
  ['ตั้งปีและภาคเรียน', 'academic-terms'],
  ['นำเข้ารายชื่อ', 'import-students'],
  ['ตรวจข้อมูลซ้ำและกระทบยอด', 'year-reconciliation'],
  ['ทบทวนการเลื่อนชั้นและย้ายห้อง', 'promote-students'],
  ['ส่งต่องานค้างและตรวจสิทธิ์', 'orphaned-assignments'],
  ['ตรวจบันทึกก่อนเปิดภาคเรียน', 'audit-logs'],
] as const

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason || 'โหลดข้อมูลไม่สำเร็จ')
}

async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = ''
  try {
    if (import.meta.env.VITE_UI_FIXTURE === '1') {
      const fixture = await import('@/v2/fixtures/academicReference')
      if (seq !== requestSeq) return
      years.value = tab.value === 0 ? fixture.academicYears : []
    } else {
      const result = await listYears({ status: statuses[tab.value] })
      while (result.items.length < result.total && seq === requestSeq) {
        const page = await listYears({ status: statuses[tab.value], offset: result.items.length })
        if (!page.items.length) break
        result.items.push(...page.items)
      }
      if (seq !== requestSeq) return
      years.value = result.items
    }
  } catch (reason) {
    if (seq === requestSeq) error.value = messageOf(reason)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

function changeTab(index: number) {
  tab.value = index
  void load()
}

async function act(id: number, operation: () => Promise<AcademicYear>) {
  if (busy.value !== null) return
  busy.value = id
  error.value = ''
  try {
    await operation()
    await load()
  } catch (reason) {
    error.value = messageOf(reason)
  } finally {
    busy.value = null
  }
}

function makeCurrent(year: AcademicYear) {
  if (!window.confirm(`ใช้ปี ${year.year_be} เป็นปีปัจจุบัน? สมาชิกที่สร้างใหม่จะอยู่ปีนี้`)) return
  void act(year.id, () => setCurrentYear(year.id))
}

function remove(year: AcademicYear) {
  const reason = deleteBlockReason(year)
  if (reason) {
    error.value = reason
    return
  }
  if (window.confirm(`ลบ ${year.name} แบบกู้คืนได้หรือไม่?`))
    void act(year.id, () => deleteYear(year.id))
}

function restore(year: AcademicYear) {
  if (window.confirm(`กู้คืน ${year.name} หรือไม่?`)) void act(year.id, () => restoreYear(year.id))
}

onMounted(() => void load())
</script>

<template>
  <section>
    <PvTitleBar title="ปีการศึกษา" />

    <PvPaper v-if="currentYear && !loading && !error" class="year-current">
      <div class="row">
        <h2 class="grow">{{ currentYear.name }}</h2>
        <PvTag tone="mint">ใช้งานอยู่</PvTag>
      </div>
      <p>
        สมาชิก {{ currentYear.member_count }} คน ·
        {{ currentYear.start_date || 'ยังไม่ระบุวันเริ่ม' }} –
        {{ currentYear.end_date || 'ยังไม่ระบุวันสิ้นสุด' }}
      </p>
      <PvLinkRow
        v-if="canOpenSchoolPage('student-moves', auth)"
        icon="people"
        title="การย้ายห้อง"
        subtitle="เลือกห้องและรายชื่อนักเรียน"
        @click="$router.push({ name: 'student-moves' })"
      />
      <PvLinkRow
        v-if="canOpenSchoolPage('orphaned-assignments', auth)"
        icon="job"
        title="เรื่องที่ผู้รับหมดวาระ"
        subtitle="ตรวจงานที่รอผู้รับช่วง"
        @click="$router.push({ name: 'orphaned-assignments' })"
      />
    </PvPaper>

    <PvPaper>
      <h2>เตรียมเปิดปี {{ currentYear ? currentYear.year_be + 1 : 'การศึกษา' }}</h2>
      <small>ตรวจรายชื่อและสิทธิ์ก่อนเปลี่ยนปีปัจจุบัน</small>
      <button
        v-for="(step, index) in checklist.filter((s) => canOpenSchoolPage(s[1], auth))"
        :key="step[1]"
        class="line row wide"
        @click="$router.push({ name: step[1] })"
      >
        <span class="badge">{{ index + 1 }}</span
        ><span class="grow">{{ step[0] }}</span
        ><PvIcon name="chev" />
      </button>
    </PvPaper>

    <RouterLink class="light" :to="{ name: 'academic-year-new' }">เพิ่มปีการศึกษา</RouterLink>
    <PvTabs :items="['ปีที่ใช้งาน', 'ถังขยะ']" :model-value="tab" @update:model-value="changeTab" />
    <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดปีการศึกษา…" />
    <PvEmpty v-else-if="error" mode="error" :message="error" @retry="load" />
    <PvEmpty v-else-if="years.length === 0" message="ยังไม่มีปีการศึกษาตามตัวกรองนี้" />
    <PvPaper v-else>
      <div v-for="year in years" :key="year.id" class="line row" style="flex-wrap: wrap">
        <div class="grow">
          <b>{{ year.name }}</b
          ><small>สมาชิก {{ year.member_count }} คน</small>
        </div>
        <PvTag v-if="year.is_current" tone="mint">ปัจจุบัน</PvTag>
        <template v-if="year.deleted_at">
          <PvButton :disabled="busy !== null" @click="restore(year)">กู้คืน</PvButton>
        </template>
        <template v-else>
          <RouterLink :to="{ name: 'academic-year-edit', params: { id: year.id } }"
            >แก้ไข</RouterLink
          >
          <PvButton v-if="!year.is_current" :disabled="busy !== null" @click="makeCurrent(year)"
            >ใช้ปีนี้</PvButton
          >
          <PvButton :disabled="busy !== null" @click="remove(year)">ลบ</PvButton>
        </template>
      </div>
    </PvPaper>
  </section>
</template>
