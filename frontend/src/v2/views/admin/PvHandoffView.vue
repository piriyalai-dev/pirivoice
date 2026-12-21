<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { listOrphanedAssignments, reassignIssue } from '@/services/issue'
import { candidateLabel, reassignConfirmText, type OrphanedIssue } from '@/types/issue'
import { useSchoolAction } from './schoolOperations'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
const items = ref<OrphanedIssue[]>([]),
  issue = ref<OrphanedIssue | null>(null),
  user = ref<number>(),
  note = ref(''),
  open = ref(false)
const { busy, error, run } = useSchoolAction()
const candidate = computed(() => issue.value?.candidates.find((c) => c.user_id === user.value))
async function load() {
  items.value = (await listOrphanedAssignments()).items
}
function edit(i: OrphanedIssue) {
  issue.value = i
  user.value = undefined
  note.value = ''
  open.value = true
}
function submit() {
  void run(async () => {
    if (!open.value || !issue.value || !candidate.value) return
    await reassignIssue(issue.value.id, candidate.value.user_id, note.value.trim())
    open.value = false
    issue.value = null
    await load()
  })
}
onMounted(() => run(load))
</script>
<template>
  <PvTitleBar title="เรื่องที่ผู้รับหมดวาระ" /><PvEmpty
    v-if="error && !open"
    mode="error"
    :message="error"
    @retry="run(load)"
  /><PvEmpty v-else-if="busy && !items.length" mode="loading" message="กำลังโหลดงานค้าง" /><PvEmpty
    v-else-if="!items.length"
    message="ไม่มีงานรอส่งต่อ"
  /><PvPaper v-for="i in items" :key="i.id"
    ><h2>{{ i.title }}</h2>
    <p>ผู้รับเดิม {{ i.assignee_name }} · {{ i.assignee_old_room_code }}</p>
    <PvButton :disabled="busy || !i.candidates.length" @click="edit(i)">{{
      i.candidates.length ? 'เลือกผู้รับช่วง' : 'ยังไม่มีผู้รับช่วงที่มีสิทธิ์'
    }}</PvButton></PvPaper
  >
  <PvSheet v-model="open" title="ส่งต่องานค้าง"
    ><label
      >ผู้รับช่วง<select v-model="user">
        <option :value="undefined">เลือกผู้รับ</option>
        <option v-for="c in issue?.candidates" :key="c.user_id" :value="c.user_id">
          {{ candidateLabel(c) }}
        </option>
      </select></label
    ><label>หมายเหตุ<input v-model="note" /></label>
    <p v-if="issue && candidate">{{ reassignConfirmText(issue, candidate) }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template #footer
      ><PvButton variant="primary" :disabled="busy || !candidate" @click="submit"
        >ยืนยันส่งต่อ</PvButton
      ></template
    ></PvSheet
  >
</template>
