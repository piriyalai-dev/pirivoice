<script setup lang="ts">
import { computed, ref } from 'vue'
import { DESTINATION_LABELS, type Issue, type IssueImage } from '@/types/issue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import { actionLabels, validDays, validChoices, type CaseCommand, type CasePanel } from './casework'
import { issueLevelLabel } from './issuePresentation'

const props = defineProps<{
  issue: Issue
  panel: CasePanel
  busy: boolean
  error: string
  image?: IssueImage
}>()
const emit = defineEmits<{ back: []; submit: [command: CaseCommand] }>()
const days = ref(
  String(props.panel === 'accept' ? 3 : (props.issue.countdown?.estimated_days ?? 3)),
)
const reason = ref('')
const destination = ref<string>(props.issue.requested_destination ?? 'normal')
const options = Object.entries(DESTINATION_LABELS).map(([value, label]) => ({ value, label }))
const allowComments = ref(props.issue.requested_destination !== 'vote')
const choiceText = ref('')
const choices = computed(() =>
  choiceText.value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean),
)
const nextLevel = computed(() => (props.issue.current_level === 'room' ? 'level' : 'council'))
const command = computed<CaseCommand | null>(() => {
  const kind = props.panel
  switch (kind) {
    case 'accept':
    case 'countdown':
      return validDays(Number(days.value)) ? { kind, days: Number(days.value) } : null
    case 'resolve':
    case 'reject':
    case 'escalate':
      if (kind === 'reject' && !reason.value.trim()) return null
      return { kind, reason: reason.value.trim() }
    case 'destination': {
      const value = destination.value
      if (
        value === props.issue.requested_destination ||
        (value !== 'normal' && value !== 'talk' && value !== 'vote')
      )
        return null
      return { kind, destination: value }
    }
    case 'approve':
      if (props.issue.requested_destination === 'vote' && !validChoices(choices.value)) return null
      return { kind, choices: choices.value, comments: allowComments.value }
    case 'remove':
      return props.image ? { kind, imageId: props.image.id } : null
    default:
      return null
  }
})
</script>

<template>
  <template v-if="panel === 'accept' || panel === 'countdown'">
    <b>{{ issue.title }}</b>
    <PvField
      id="days"
      v-model="days"
      kind="number"
      label="กำหนดเวลาดำเนินงาน (วัน)"
      :min="1"
      :max="365"
      :disabled="busy"
    />
    <small :class="{ red: !command }">1–365 วัน · ผู้แจ้งจะเห็นผู้รับผิดชอบและเวลา</small>
  </template>
  <template v-else-if="panel === 'approve'">
    <PvNote tone="private"
      >เผยแพร่หัวข้อและรายละเอียดเดิม ไม่คัดลอกรูปแนบ ปิดเรื่องทันที (resolved)</PvNote
    >
    <PvNote v-if="issue.image_url" tone="private"
      >เรื่องนี้มีรูปปกเดิม ระบบจะใช้รูปนั้นเป็นปกบอร์ด</PvNote
    >
    <PvField id="publicTitle" label="หัวข้อสาธารณะ" :model-value="issue.title" readonly />
    <PvField
      id="publicText"
      label="ข้อความสาธารณะ"
      kind="area"
      :model-value="issue.description"
      readonly
    />
    <PvField
      v-if="issue.requested_destination === 'vote'"
      id="choices"
      v-model="choiceText"
      kind="area"
      label="ตัวเลือกโหวต 2–10 ข้อ บรรทัดละหนึ่งตัวเลือก"
      :disabled="busy"
    />
    <small v-if="choiceText && !command" class="red" role="alert"
      >ระบุ 2–10 ตัวเลือกที่ไม่ซ้ำกัน</small
    >
    <PvSwitchLine
      id="allowCm"
      v-model="allowComments"
      title="เปิดให้แสดงความคิดเห็น"
      subtitle="แสดงชื่อผู้ตอบ"
      :disabled="busy"
    />
  </template>
  <template v-else-if="panel === 'destination'">
    <PvField
      id="destination"
      v-model="destination"
      kind="select"
      label="ปลายทาง"
      :options="options"
      :disabled="busy"
    />
    <PvNote
      v-if="command && (destination === 'normal' ? 'room' : 'council') !== issue.current_level"
    >
      ส่งให้{{ destination === 'normal' ? 'หัวหน้าห้องและรองฝ่าย' : 'สภานักเรียน' }}รอรับใหม่
      ผู้รับและเวลานับถอยหลังเดิมจะถูกล้าง
    </PvNote>
  </template>
  <p v-else-if="panel === 'remove'">ลบรูปความคืบหน้านี้ออกจากเรื่องหรือไม่?</p>
  <template v-else>
    <b v-if="panel === 'escalate'">ส่งต่อให้{{ issueLevelLabel(nextLevel) }}รับเรื่อง</b>
    <PvField
      id="reason"
      v-model="reason"
      kind="area"
      :disabled="busy"
      :label="
        panel === 'reject'
          ? 'เหตุผลที่ปฏิเสธ (จำเป็น)'
          : panel === 'resolve'
            ? 'ผลการดำเนินงาน (ไม่บังคับ)'
            : 'เหตุผลในการส่งต่อ (ไม่บังคับ)'
      "
    />
  </template>
  <p v-if="error" role="alert" class="red">{{ error }}</p>
  <div class="foot row">
    <PvButton :disabled="busy" @click="emit('back')">ย้อนกลับ</PvButton>
    <PvButton
      variant="primary"
      grow
      :disabled="busy || !command"
      @click="command && emit('submit', command)"
    >
      {{ busy ? 'กำลังบันทึก…' : actionLabels[panel] }}
    </PvButton>
  </div>
</template>
