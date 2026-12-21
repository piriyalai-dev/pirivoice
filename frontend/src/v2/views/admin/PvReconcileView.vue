<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listYears } from '@/services/year'
import { getReconciliation } from '@/services/rollover'
import { defaultReconcilePair, personName, type Reconciliation } from '@/types/rollover'
import type { AcademicYear } from '@/types/academicYear'
import { useSchoolAction } from './schoolOperations'
import PvAcademicYearsView from './PvAcademicYearsView.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
const display = ref('all')
const router = useRouter(),
  years = ref<AcademicYear[]>([]),
  from = ref<number | ''>(''),
  to = ref<number | ''>(''),
  report = ref<Reconciliation | null>(null)
const { busy, error, run } = useSchoolAction()
async function load() {
  years.value =
    import.meta.env.VITE_UI_FIXTURE === '1'
      ? [...(await import('@/v2/fixtures/academicReference')).academicYears].reverse()
      : (await listYears({ status: 'active' })).items
  const pair =
    import.meta.env.VITE_UI_FIXTURE === '1'
      ? { from: years.value[1]!.id, to: years.value[0]!.id }
      : defaultReconcilePair(years.value)
  from.value = pair.from
  to.value = pair.to
}
function compare() {
  void run(async () => {
    report.value = null
    if (!from.value || !to.value || from.value === to.value) return
    report.value =
      import.meta.env.VITE_UI_FIXTURE === '1'
        ? (await import('@/v2/fixtures/academicReference')).reconciliation
        : await getReconciliation(from.value, to.value)
  })
}
watch([from, to], () => {
  report.value = null
})
onMounted(() => run(load))
</script>
<template>
  <PvAcademicYearsView /><PvSheet
    :model-value="true"
    title="ตรวจข้อมูลซ้ำและกระทบยอด"
    @update:model-value="router.push({ name: 'academic-years' })"
  >
    <label class="label" for="from-year">ปีต้นทาง</label
    ><select id="from-year" v-model="from" :disabled="busy">
      <option v-for="y in years" :key="y.id" :value="y.id">{{ y.name }}</option>
    </select>
    <label class="label" for="to-year">ปีปลายทาง</label
    ><select id="to-year" v-model="to" :disabled="busy">
      <option v-for="y in years" :key="y.id" :value="y.id">{{ y.name }}</option>
    </select>
    <p v-if="busy">กำลังอ่านข้อมูล…</p>
    <p v-else-if="error" role="alert">
      {{ error }} <button @click="years.length ? compare() : run(load)">ลองใหม่</button>
    </p>
    <p v-else-if="years.length < 2">ต้องมีอย่างน้อยสองปีจึงจะเทียบได้</p>
    <label class="label" for="show-group">รายชื่อที่ต้องการตรวจ</label
    ><select id="show-group" v-model="display">
      <option value="all">ทั้งหมด</option>
      <option value="missing">ไม่มีในปีปลายทาง</option>
      <option value="added">เพิ่มในปีปลายทาง</option>
    </select>
    <div v-if="report">
      <section
        v-for="group in ['missing', 'added'] as const"
        :key="group"
        v-show="display === 'all' || display === group"
      >
        <h3>
          {{ group === 'missing' ? 'ไม่มีในปีปลายทาง' : 'เพิ่มในปีปลายทาง' }} ·
          {{ group === 'missing' ? report.missing_count : report.added_count }} คน
        </h3>
        <p v-for="p in report[group]" :key="String(p.user_id) + '/' + p.student_id">
          {{ personName(p) }} · {{ p.student_id }} · {{ p.room_code }}
        </p>
      </section>
    </div>
    <template #footer
      ><PvButton
        grow
        variant="primary"
        :disabled="busy || !from || !to || to === from"
        @click="compare"
        >ดูผลกระทบยอด</PvButton
      ></template
    ></PvSheet
  >
</template>
