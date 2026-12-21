<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { usePolling } from '@/composables/usePolling'
import {
  downloadImportTemplate,
  listImportJobs,
  previewImportJob,
  startImportJob,
  uploadStudentExcel,
} from '@/services/student'
import { listYears } from '@/services/year'
import type { AcademicYear } from '@/types/academicYear'
import type { ImportPreview } from '@/types/student'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import { useSchoolAction } from './schoolOperations'
const auth = useAuthStore()
const { busy, error, run } = useSchoolAction()
const jobs = usePolling({ fetcher: listImportJobs, intervalMs: 2500, immediate: false })
watch(jobs.data, (rows) => {
  if (rows?.some((j) => ['QUEUED', 'PROCESSING'].includes(j.status))) jobs.start()
  else jobs.stop()
  if (
    preview.value &&
    !rows?.some((j) => j.id === preview.value?.job_id && ['PENDING', 'FAILED'].includes(j.status))
  )
    preview.value = null
})
async function refreshJobs() {
  if (jobs.isFetching.value)
    await new Promise<void>((resolve) => {
      const stop = watch(jobs.isFetching, (loading) => {
        if (!loading) {
          stop()
          resolve()
        }
      })
    })
  await jobs.refresh()
}
const file = ref<File | null>(null)
const fileInput = ref<HTMLInputElement>()
const years = ref<AcademicYear[]>([])
const year = ref<number>()
const preview = ref<ImportPreview | null>(null)
const selected = ref<number[]>([])
const eligible = computed(
  () =>
    preview.value?.rows
      .filter((row) => !['error', 'unchanged'].includes(row.action))
      .map((row) => row.row_no) ?? [],
)
async function loadYears() {
  if (auth.hasPermission('MANAGE_SETTINGS'))
    years.value = (await listYears({ status: 'active' })).items
}
function download() {
  void run(async () => {
    const blob = await downloadImportTemplate()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'students.xlsx'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  })
}
function upload() {
  void run(async () => {
    if (!file.value || !/\.xlsx$/i.test(file.value.name)) throw Error('เลือกไฟล์ .xlsx')
    await uploadStudentExcel(file.value, '1234', year.value)
    file.value = null
    if (fileInput.value) fileInput.value.value = ''
    await refreshJobs()
  })
}
function inspect(id: number) {
  void run(async () => {
    preview.value = null
    preview.value = await previewImportJob(id)
    selected.value = eligible.value.filter(
      (n) => !preview.value?.selected_rows || preview.value.selected_rows.includes(n),
    )
  })
}
function start() {
  void run(async () => {
    const ids = selected.value.filter((n) => eligible.value.includes(n))
    if (!preview.value || !ids.length) return
    await startImportJob(preview.value.job_id, ids)
    preview.value = null
    await refreshJobs()
  })
}
onMounted(() => {
  void refreshJobs()
  void run(loadYears)
})
</script>
<template>
  <PvTitleBar title="นำเข้ารายชื่อนักเรียน" />
  <PvPaper
    ><PvButton :disabled="busy" @click="download">ดาวน์โหลดเทมเพลต Excel</PvButton>
    <label class="label"
      >ปีปลายทาง<select v-model="year" :disabled="busy">
        <option :value="undefined">ปีปัจจุบัน</option>
        <option v-for="y in years" :key="y.id" :value="y.id">{{ y.name }}</option>
      </select></label
    >
    <label class="label"
      >ไฟล์รายชื่อ (.xlsx)<input
        ref="fileInput"
        type="file"
        accept=".xlsx"
        :disabled="busy"
        @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null"
    /></label>
    <p>ระบบใช้เลขประจำตัวนักเรียนเป็นรหัสผ่านเริ่มต้น</p>
    <PvButton :disabled="!file || busy" @click="upload">อัปโหลดเพื่อตรวจรายชื่อ</PvButton></PvPaper
  >
  <PvEmpty v-if="error" mode="error" :message="error" @retry="run(loadYears)" />
  <PvEmpty
    v-if="jobs.error.value || jobs.failStreak.value"
    mode="error"
    message="อ่านสถานะคิวไม่ได้"
    @retry="jobs.refresh"
  />
  <PvEmpty v-else-if="jobs.isLoading.value" mode="loading" message="กำลังโหลดคิว" />
  <PvEmpty v-else-if="!jobs.data.value?.length" message="ยังไม่มีไฟล์ในคิว" />
  <PvPaper style="overflow-wrap: anywhere" v-for="job in jobs.data.value" :key="job.id"
    ><b>{{ job.file_name }}</b>
    <p>
      {{ job.status }} · {{ job.processed_rows }} / {{ job.total_rows }} แถว · นำเข้า
      {{ job.imported_count }} ข้าม {{ job.skipped_count }}
    </p>
    <p v-if="job.error_message">{{ job.error_message }}</p>
    <small v-for="line in job.error_logs" :key="line">{{ line }}</small
    ><PvButton
      v-if="['PENDING', 'FAILED'].includes(job.status)"
      :disabled="busy"
      @click="inspect(job.id)"
      >ตรวจแถวก่อนนำเข้า</PvButton
    ></PvPaper
  >
  <PvPaper v-if="preview"
    ><h2>ตรวจแถวของงาน #{{ preview.job_id }}</h2>
    <p v-for="w in preview.warnings" :key="w">{{ w }}</p>
    <label v-for="row in preview.rows" :key="row.row_no" class="line row"
      ><input
        v-model="selected"
        type="checkbox"
        :value="row.row_no"
        :disabled="busy || !eligible.includes(row.row_no)"
      /><span
        >{{ row.row_no }} · {{ row.full_name }} · {{ row.action
        }}<small
          >{{ row.old_room_code }} → {{ row.new_room_code }} {{ row.error }}
          {{ row.warnings.join(' · ') }}</small
        ></span
      ></label
    >
    <PvButton variant="primary" :disabled="busy || !selected.length" @click="start"
      >ยืนยันนำเข้า {{ selected.length }} แถว</PvButton
    ></PvPaper
  >
</template>
