<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import {
  getStudentHistory,
  listRooms,
  listStudents,
  bulkMoveStudents,
  unassignStudents,
} from '@/services/student'
import {
  historyYearLabel,
  moveLabel,
  type StudentHistory,
  isCurrentMember,
  moveResultText,
  unassignResultText,
  moveConfirmText,
  unassignConfirmText,
  type Student,
  type Room,
} from '@/types/student'
import { manageScope, message } from './people'
import { useSchoolAction } from './schoolOperations'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
const auth = useAuthStore()
const scope = computed(() =>
  manageScope(auth.isAdmin, auth.hasPermission('MANAGE_STUDENTS'), auth.roles),
)
const rooms = ref<Room[]>([]),
  students = ref<Student[]>([]),
  source = ref<number>(),
  target = ref(''),
  note = ref(''),
  selected = ref<number[]>([])
const { busy, error, run } = useSchoolAction()
const loading = ref(true),
  loadError = ref(''),
  review = ref(false),
  outcome = ref('')
let revision = 0
async function load() {
  const version = ++revision
  loading.value = true
  loadError.value = ''
  selected.value = []
  review.value = false
  try {
    const [roomList, list] = await Promise.all([
      listRooms(),
      listStudents({ room_id: source.value }),
    ])
    if (version !== revision) return
    rooms.value = roomList.filter(
      (r) => scope.value.mode === 'school' || r.level === scope.value.grade,
    )
    students.value = list.filter(
      (s) =>
        isCurrentMember(s) &&
        (scope.value.mode === 'school' || rooms.value.some((r) => r.id === s.room_id)),
    )
  } catch (e) {
    if (version === revision) loadError.value = message(e)
  } finally {
    if (version === revision) loading.value = false
  }
}
const history = ref<StudentHistory>()
function showHistory(id: number) {
  void run(async () => {
    history.value = await getStudentHistory(id)
  })
}
const confirmation = computed(() =>
  target.value
    ? moveConfirmText(selected.value.length, target.value, note.value)
    : unassignConfirmText(selected.value.length),
)
function submit() {
  void run(async () => {
    if (!review.value || !selected.value.length) return
    const payload = { student_ids: selected.value.slice(), note: note.value.trim() || undefined }
    if (target.value && !rooms.value.some((r) => r.room_code === target.value)) return
    outcome.value = target.value
      ? moveResultText(await bulkMoveStudents({ ...payload, to_room_code: target.value }))
      : unassignResultText(await unassignStudents(payload))
    review.value = false
    await load()
  })
}
watch(source, load)
onMounted(load)
</script>
<template>
  <PvTitleBar title="ย้ายห้องนักเรียน" /><PvPaper
    ><label
      >ห้องต้นทาง<select v-model="source" :disabled="busy">
        <option :value="undefined">ทุกห้องในขอบเขต</option>
        <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.room_name }}</option>
      </select></label
    >
    <PvEmpty v-if="loadError" mode="error" :message="loadError" @retry="load" /><PvEmpty
      v-else-if="loading"
      mode="loading"
      message="กำลังโหลดรายชื่อ"
    /><template v-else>
      <p v-if="outcome" role="status">{{ outcome }}</p>
      <p v-if="!students.length">ไม่มีนักเรียนในห้องนี้</p>
      <PvButton v-if="source" @click="selected = students.map((s) => s.id)">เลือกทั้งห้อง</PvButton>
      <div v-for="s in students" :key="s.id" class="line row">
        <label class="grow row"
          ><input v-model="selected" type="checkbox" :value="s.id" />{{ s.student_id }} ·
          {{ s.first_name }} {{ s.last_name }} · {{ s.room_code }}</label
        ><button :disabled="busy" @click="showHistory(s.id)">ประวัติ</button>
      </div>
      <label
        >ปลายทาง<select v-model="target">
          <option value="">ถอดออกจากห้อง</option>
          <option v-for="r in rooms" :key="r.id" :value="r.room_code">{{ r.room_name }}</option>
        </select></label
      ><label>หมายเหตุ<input v-model="note" /></label>
      <PvButton :disabled="busy || !selected.length" @click="review = true"
        >ทบทวน {{ selected.length }} คน</PvButton
      ></template
    ></PvPaper
  >
  <p v-if="error && !review" role="alert">{{ error }}</p>
  <PvSheet
    :model-value="!!history"
    title="ประวัตินักเรียน"
    @update:model-value="history = undefined"
    ><p>{{ history?.full_name }}</p>
    <p v-for="y in history?.years" :key="y.student_row_id">{{ historyYearLabel(y) }}</p>
    <p v-for="m in history?.moves" :key="m.id">{{ moveLabel(m) }} · {{ m.note }}</p></PvSheet
  ><PvSheet v-model="review" title="ยืนยันการเปลี่ยนห้อง"
    ><p>{{ confirmation }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template #footer
      ><PvButton variant="primary" :disabled="busy" @click="submit">ยืนยัน</PvButton></template
    ></PvSheet
  >
</template>
