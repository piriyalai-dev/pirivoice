<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { listYears } from '@/services/year'
import { listRooms } from '@/services/student'
import { applyRollover, listRolloverRuns, previewRollover } from '@/services/rollover'
import type { AcademicYear } from '@/types/academicYear'
import type { Room } from '@/types/student'
import {
  applyBlockReason,
  applyConfirmText,
  applyResultText,
  cleanOverrides,
  overridesDirty,
  type RolloverPreview,
  type RolloverRun,
} from '@/types/rollover'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import { useSchoolAction } from './schoolOperations'
const years = ref<AcademicYear[]>([]),
  rooms = ref<Room[]>([]),
  runs = ref<RolloverRun[]>([])
const from = ref<number>(),
  to = ref<number>(),
  plan = ref<RolloverPreview | null>(null)
const overrides = ref<Record<string, string>>({}),
  reviewed = ref<Record<string, string>>({})
const { busy, error, run } = useSchoolAction()
const confirm = ref(false),
  result = ref('')
async function load() {
  const [y, r, h] = await Promise.all([
    listYears({ status: 'active' }),
    listRooms(),
    listRolloverRuns(),
  ])
  years.value = y.items
  rooms.value = r
  runs.value = h.items
  from.value = y.items.find((x) => x.is_current)?.id
  to.value = undefined
}
watch(
  [from, to],
  () => {
    plan.value = null
    overrides.value = {}
    confirm.value = false
  },
  { flush: 'sync' },
)
function preview() {
  void run(async () => {
    plan.value = null
    if (!from.value || !to.value || from.value === to.value) return
    const room_overrides = cleanOverrides(overrides.value)
    const response = await previewRollover({
      from_year_id: from.value,
      to_year_id: to.value,
      room_overrides,
    })
    if (response.from_year.id !== from.value || response.to_year.id !== to.value)
      throw Error('ปีการศึกษาในแผนไม่ตรงกับปีที่เลือก')
    plan.value = response
    reviewed.value = room_overrides
  })
}
const blocked = computed(
  () =>
    applyBlockReason(plan.value) ||
    (overridesDirty(reviewed.value, overrides.value) ? 'ตรวจแผนใหม่หลังเปลี่ยนห้อง' : ''),
)
function apply() {
  void run(async () => {
    if (!confirm.value || !plan.value || blocked.value) return
    const run_id = plan.value.run_id
    confirm.value = false
    plan.value = null
    result.value = applyResultText(await applyRollover({ run_id, room_overrides: reviewed.value }))
    await load()
  })
}
onMounted(() => run(load))
</script>
<template>
  <PvTitleBar title="เลื่อนชั้นทั้งโรงเรียน" /><PvEmpty
    v-if="error"
    mode="error"
    :message="error"
    @retry="run(load)"
  /><PvPaper
    ><fieldset :disabled="busy">
      <label
        >ปีต้นทาง<select v-model="from">
          <option v-for="y in years" :key="y.id" :value="y.id">{{ y.name }}</option>
        </select></label
      ><label
        >ปีปลายทาง<select v-model="to">
          <option :value="undefined">เลือกปี</option>
          <option v-for="y in years.filter((y) => y.id !== from)" :key="y.id" :value="y.id">
            {{ y.name }}
          </option>
        </select></label
      >
      <PvButton :disabled="busy || !to || !from || from === to" @click="preview"
        >ดูแผนการเลื่อนชั้น</PvButton
      >
      <template v-if="plan"
        ><h2>แผน #{{ plan.run_id }}</h2>
        <p>{{ applyConfirmText(plan) }}</p>
        <p v-for="w in [...plan.blockers, ...plan.warnings]" :key="w">{{ w }}</p>
        <div v-for="g in plan.by_level" :key="String(g.level)">
          <h3>{{ g.level }}</h3>
          <div v-for="r in g.rooms" :key="String(r.from_room_code)" class="line">
            {{ r.from_room_code }} → {{ r.to_room_code || 'รอเลือกห้อง' }} ·
            {{ r.student_count }} คน
          </div>
        </div>
        <label
          v-for="r in plan.unmapped.filter((r) => r.from_room_code)"
          :key="String(r.from_room_code)"
          >{{ r.from_room_code }} · {{ r.reason
          }}<select v-model="overrides[r.from_room_code!]">
            <option value="">เลือกห้อง</option>
            <option v-for="dest in rooms" :key="dest.id">{{ dest.room_code }}</option>
          </select></label
        >
        <p>{{ blocked }}</p>
        <PvButton :disabled="!!blocked || busy" @click="confirm = true"
          >ทบทวนก่อนเลื่อนชั้นจริง</PvButton
        ></template
      >
    </fieldset>
    <p role="status">{{ busy ? 'กำลังประมวลผล…' : result }}</p></PvPaper
  >
  <PvPaper
    ><h2>ประวัติการเลื่อนชั้น</h2>
    <p v-for="r in runs" :key="r.id">
      #{{ r.id }} · {{ r.from_year.name }} → {{ r.to_year.name }} · {{ r.status }}
    </p></PvPaper
  >
  <PvSheet v-model="confirm" title="ยืนยันเลื่อนชั้นทั้งโรงเรียน"
    ><p v-if="plan">{{ applyConfirmText(plan) }}</p>
    <template #footer
      ><PvButton variant="primary" :disabled="busy || !!blocked" @click="apply"
        >เลื่อนชั้นจริง</PvButton
      ></template
    ></PvSheet
  >
</template>
