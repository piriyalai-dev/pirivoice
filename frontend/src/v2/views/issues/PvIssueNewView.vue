<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { createIssue, uploadIssueImages } from '@/services/issue'
import { useAuthStore } from '@/stores/auth'
import {
  LEVEL_LABELS,
  MAIN_CATEGORIES,
  subcategoryLabel,
  type Category,
  type Issue,
  type IssueLevel,
  type MainCategory,
} from '@/types/issue'
import { compressImage } from '@/utils/imageCompress'
import PvIcon, { type PvStrokeIconName } from '@/v2/icons/PvIcon.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import PvIssueAttachments from './PvIssueAttachments.vue'
import {
  DESTINATIONS,
  ISSUE_DESCRIPTION_LIMIT,
  ISSUE_TITLE_LIMIT,
  emptyIssueDraft,
  isSubcategory,
  parseDestination,
  readIssueDraft,
} from './issueDraft'

const categoryCards: Record<MainCategory, { icon: PvStrokeIconName; description: string }> = {
  suggestion: { icon: 'bulb', description: 'ข้อเสนอแนะ ไอเดียพัฒนาโรงเรียน และเรื่องทั่วไป' },
  wellbeing: { icon: 'heart', description: 'สุขภาพกาย ความเครียด ห้องพยาบาล และความปลอดภัย' },
  report: { icon: 'flag', description: 'ปัญหาเร่งด่วน ของชำรุด ร้องทุกข์ และร้องเรียน' },
}
const hints: Record<Category, string> = {
  academic: 'การเรียน การสอบ ห้องสมุด',
  reception: 'ห้องเรียน สิ่งอำนวยความสะดวก',
  activity: 'ชมรม กีฬา งานโรงเรียน',
  discipline: 'ระเบียบและการแต่งกาย',
  democracy: 'สิทธิและการเลือกตั้ง',
  physical_health: 'สุขภาพกาย ห้องพยาบาล',
  mental_health: 'ความเครียดหรือเรื่องที่อยากปรึกษา',
  complaint: 'ขอให้แก้ปัญหาที่เจอ เช่น พัดลมเสีย',
  grievance: 'ร้องเรียนการกระทำที่ไม่เหมาะสม',
}

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ownerId = auth.user?.id
const draftKey = ownerId == null ? null : `piri_v2_issue_draft_${ownerId}`
const baseline = ref(emptyIssueDraft(parseDestination(route.query.dest)))
const restoredDraft = draftKey ? readIssueDraft(draftKey, baseline.value.destination) : null
const draft = ref({ ...(restoredDraft ?? baseline.value) })
const steps = ['หมวดหมู่', 'รายละเอียด', 'ตรวจสอบ']
const step = ref(isSubcategory(draft.value.main, draft.value.category) ? 2 : 1)
const restored = ref(Boolean(restoredDraft))
const files = shallowRef<File[]>([])
const submitting = ref(false)
const created = shallowRef<Issue | null>(null)
const error = ref('')
const invalidField = ref<'it' | 'ib'>()
const failedUploads = shallowRef<{ file: File; message: string }[]>([])
const heading = ref<HTMLElement>()
const formPage = ref<HTMLElement>()
const confirmLeave = ref(false)
let resumeLeave: ((leave: boolean) => void) | undefined

const room = computed(() => auth.roles.find((role) => role.room_name)?.room_name)
const levels = computed<IssueLevel[]>(() => {
  const roles = auth.roles.map(({ role }) => role ?? '')
  const councilRoles = [
    'council_member',
    'council_president',
    'teacher',
    'teacher_council',
    'admin',
  ]
  if (roles.some((role) => councilRoles.includes(role))) {
    return ['room', 'level', 'council']
  }
  return roles.includes('level_president') ? ['room', 'level'] : ['room']
})
const levelOptions = computed(() =>
  levels.value.map((value) => ({ value, label: LEVEL_LABELS[value] })),
)
const startLevel = computed(() =>
  levels.value.includes(draft.value.startLevel) ? draft.value.startLevel : 'room',
)
const categorySummary = computed(() => {
  const { main, category } = draft.value
  return main && category
    ? `${MAIN_CATEGORIES[main].label} / ${subcategoryLabel(main, category)}`
    : ''
})
const wantsPublic = computed(() => draft.value.destination !== 'normal')
const headingText = computed(() => {
  if (created.value) return 'ส่งเรื่องสำเร็จ'
  if (!wantsPublic.value) return 'แจ้งเรื่อง'
  return DESTINATIONS.find((item) => item.value === draft.value.destination)?.label
})
const recipient = computed(() => {
  if (wantsPublic.value) {
    const board = draft.value.destination === 'vote' ? 'โหวต' : 'พูดคุย'
    return `ส่งตรงให้สภาพิจารณา · หากอนุมัติ หัวข้อและรายละเอียดจะเผยแพร่บนบอร์ด${board}`
  }
  if (startLevel.value === 'council') return 'เริ่มที่สภานักเรียน · เรื่องอยู่ในระบบติดตาม'
  if (startLevel.value === 'level')
    return 'เริ่มที่ระดับชั้น อาจส่งต่อถึงสภา · เรื่องอยู่ในระบบติดตาม'
  return 'เริ่มที่หัวหน้าห้องหรือรองฝ่าย อาจส่งต่อถึงระดับชั้นและสภา · ไม่ขึ้นฟีด'
})
const privacy = 'ผู้มีสิทธิ์ดูเรื่องเห็นห้อง ข้อความและรูป · ความคิดเห็นแสดงชื่อจริง'
const dirty = computed(() => {
  if (files.value.length) return true
  if (created.value) return false
  const { title, description } = draft.value
  return (
    JSON.stringify({ ...draft.value, title: title.trim(), description: description.trim() }) !==
    JSON.stringify(baseline.value)
  )
})

function clearDraft() {
  if (!draftKey) return
  try {
    sessionStorage.removeItem(draftKey)
  } catch {
    // เบราว์เซอร์อาจปิดพื้นที่เก็บร่าง
  }
}

watch(
  draft,
  (value) => {
    if (!draftKey || auth.user?.id !== ownerId || created.value) return
    if (!dirty.value) {
      clearDraft()
      return
    }
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ v: 1, entry: baseline.value.destination, ...value }),
      )
    } catch {
      // เบราว์เซอร์อาจปิดพื้นที่เก็บร่าง
    }
  },
  { deep: true },
)

watch(
  () => route.query.dest,
  (value) => {
    if (route.name !== 'new-issue' || created.value || submitting.value) return
    const destination = parseDestination(value) ?? 'normal'
    baseline.value = emptyIssueDraft(destination)
    draft.value.destination = destination
  },
)

async function focusHeading() {
  await nextTick()
  heading.value?.focus({ preventScroll: true })
  formPage.value?.scrollIntoView?.({ block: 'start' })
}

function goStep(next: number) {
  step.value = next
  error.value = ''
  invalidField.value = undefined
  void focusHeading()
}

function pickMain(main: MainCategory) {
  if (draft.value.main === main) return
  draft.value.main = main
  draft.value.category = ''
}

function pickSubcategory(value: string) {
  if (!isSubcategory(draft.value.main, value)) return
  draft.value.category = value
  goStep(2)
}

function review() {
  const { title, description } = draft.value
  invalidField.value =
    [...title.trim()].length < 3 ? 'it' : [...description.trim()].length < 3 ? 'ib' : undefined
  if (invalidField.value) {
    error.value =
      invalidField.value === 'it'
        ? 'หัวข้อต้องมีอย่างน้อย 3 ตัวอักษร'
        : 'รายละเอียดต้องมีอย่างน้อย 3 ตัวอักษร'
    document.getElementById(invalidField.value)?.focus()
    return
  }
  goStep(3)
}

function changeDestination(value: string) {
  const destination = parseDestination(value)
  if (destination) draft.value.destination = destination
}

function changeLevel(value: string) {
  const level = levels.value.find((item) => item === value)
  if (level) draft.value.startLevel = level
}

function message(cause: unknown, fallback: string) {
  return cause instanceof Error ? cause.message : fallback
}

async function submit() {
  if (submitting.value || (!created.value && step.value !== 3)) return
  const { main, category, title, description, anonymous, destination } = draft.value
  if (!main || !category || !isSubcategory(main, category)) return
  submitting.value = true
  error.value = ''
  try {
    if (!created.value) {
      created.value = await createIssue({
        main_category: main,
        category,
        title: title.trim(),
        description: description.trim(),
        requested_destination: destination,
        is_anonymous: anonymous,
        ...(destination === 'normal' && startLevel.value !== 'room'
          ? { start_level: startLevel.value }
          : {}),
      })
      clearDraft()
      void focusHeading()
    }

    const issueId = created.value.id
    const failures: typeof failedUploads.value = []
    for (const file of files.value) {
      try {
        const prepared = await compressImage(file)
        await uploadIssueImages(issueId, [prepared], 'report')
        files.value = files.value.filter((pending) => pending !== file)
      } catch (cause) {
        failures.push({ file, message: message(cause, 'แนบรูปไม่สำเร็จ') })
      }
    }
    failedUploads.value = failures
  } catch (cause) {
    error.value = message(cause, 'ส่งเรื่องไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    submitting.value = false
  }
}

function startAnother() {
  created.value = null
  baseline.value = emptyIssueDraft(parseDestination(route.query.dest))
  draft.value = { ...baseline.value }
  restored.value = false
  goStep(1)
}

function closePage() {
  const previous = window.history.state?.back
  if (
    typeof previous === 'string' &&
    previous.startsWith('/') &&
    !previous.startsWith('//') &&
    router.resolve(previous).name !== 'new-issue'
  ) {
    router.back()
    return
  }
  void router.replace({ name: 'my-issues' })
}

function finishLeave(leave: boolean) {
  confirmLeave.value = false
  if (leave) clearDraft()
  resumeLeave?.(leave)
  resumeLeave = undefined
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (!dirty.value && !submitting.value) return
  event.preventDefault()
  event.returnValue = ''
}

onBeforeRouteLeave((to) => {
  if (to.name === 'login' || !auth.isAuthenticated) return true
  if (submitting.value) return false
  if (!dirty.value) return true
  resumeLeave?.(false)
  confirmLeave.value = true
  return new Promise<boolean>((resolve) => {
    resumeLeave = resolve
  })
})

onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload)
  resumeLeave?.(false)
})
</script>

<template>
  <main ref="formPage" class="issue-page">
    <form
      class="sheet issue-form"
      aria-labelledby="issue-heading"
      @submit.prevent="step === 2 && !created ? review() : submit()"
    >
      <div class="row sheethead">
        <h1 id="issue-heading" ref="heading" class="grow" tabindex="-1">{{ headingText }}</h1>
        <PvButton
          variant="ic"
          icon="x"
          aria-label="ปิด"
          :disabled="submitting"
          @click="closePage"
        />
      </div>

      <template v-if="created">
        <PvNote tone="mint" role="status">ส่งเรื่อง #{{ created.id }} แล้ว</PvNote>
        <h2 class="space">{{ created.title }}</h2>
        <p v-if="submitting" role="status">กำลังแนบรูปหลักฐาน…</p>
        <template v-else-if="failedUploads.length">
          <PvNote tone="private" role="alert"
            >เรื่องถูกส่งแล้ว ยังมี {{ failedUploads.length }} รูปที่แนบไม่สำเร็จ</PvNote
          >
          <ul>
            <li v-for="({ file, message: failure }, index) in failedUploads" :key="index">
              {{ file.name }} · {{ failure }}
            </li>
          </ul>
        </template>
        <div class="foot row">
          <PvButton
            v-if="failedUploads.length"
            variant="primary"
            type="submit"
            :disabled="submitting"
          >
            ลองแนบรูปที่เหลืออีกครั้ง
          </PvButton>
          <PvButton v-else-if="!submitting" @click="startAnother">แจ้งเรื่องใหม่</PvButton>
          <PvButton
            data-testid="goto-created-issue"
            :disabled="submitting"
            @click="router.push({ name: 'issue-detail', params: { id: created.id } })"
          >
            ดูเรื่องนี้
          </PvButton>
        </div>
        <PvButton
          variant="textbtn"
          :disabled="submitting"
          @click="router.push({ name: 'my-issues' })"
        >
          ติดตามในเรื่องของฉัน
        </PvButton>
      </template>

      <template v-else>
        <div class="stepper" aria-label="ขั้นตอนการแจ้งเรื่อง">
          <span
            v-for="(label, index) in steps"
            :key="label"
            :class="{ on: step >= index + 1 }"
            :aria-current="step === index + 1 ? 'step' : undefined"
            >{{ index + 1 }} {{ label }}</span
          >
        </div>
        <PvNote v-if="restored" role="status">กู้ร่างแล้ว หากเคยแนบรูปให้เลือกรูปอีกครั้ง</PvNote>

        <template v-if="step === 1">
          <h2>เกี่ยวกับเรื่องอะไร?</h2>
          <small>เลือกหนึ่งหมวด แล้วเลือกหัวข้อที่ใกล้ที่สุด</small>
          <template v-for="(info, key) in MAIN_CATEGORIES" :key="key">
            <button
              type="button"
              class="choice"
              :class="{ chosen: draft.main === key }"
              :aria-expanded="draft.main === key"
              @click="pickMain(key)"
            >
              <span class="badge"><PvIcon :name="categoryCards[key].icon" /></span>
              <span class="grow"
                ><b>{{ info.label }}</b
                ><small>{{ categoryCards[key].description }}</small></span
              >
              <PvIcon :name="draft.main === key ? 'down' : 'chev'" />
            </button>
            <div v-if="draft.main === key" class="subchoices">
              <button
                v-for="(label, code) in info.subcategories"
                :key="code"
                type="button"
                class="subpick"
                :class="{ red: draft.category === code }"
                @click="pickSubcategory(code)"
              >
                <span class="grow"
                  ><b>{{ label }}</b
                  ><small>{{ hints[code as Category] }}</small></span
                >
                <PvIcon name="chev" />
              </button>
            </div>
          </template>
          <PvNote :tone="wantsPublic ? 'private' : 'default'">{{ recipient }}</PvNote>
        </template>

        <template v-else-if="step === 2">
          <div class="row">
            <b class="grow">{{ categorySummary }}</b>
            <PvButton variant="textbtn" @click="goStep(1)">เปลี่ยน</PvButton>
          </div>
          <PvNote :tone="wantsPublic ? 'private' : 'default'">{{ recipient }}</PvNote>
          <PvField
            id="it"
            v-model="draft.title"
            label="หัวข้อ"
            :maxlength="ISSUE_TITLE_LIMIT"
            placeholder="สรุปสั้น ๆ อย่างน้อย 3 ตัวอักษร"
          />
          <PvField
            id="ib"
            v-model="draft.description"
            label="รายละเอียด"
            kind="area"
            :maxlength="ISSUE_DESCRIPTION_LIMIT"
            placeholder="เกิดอะไรขึ้น ที่ไหน และอยากให้ช่วยอย่างไร"
          />
          <PvIssueAttachments v-model:files="files" editable />
          <PvSwitchLine
            id="ia"
            v-model="draft.anonymous"
            title="ซ่อนชื่อผู้แจ้ง"
            :subtitle="privacy"
          />
          <PvField
            v-if="!wantsPublic && levels.length > 1"
            id="issue-level"
            :model-value="startLevel"
            label="ระดับเริ่มต้นของเรื่อง"
            kind="select"
            :options="levelOptions"
            @update:model-value="changeLevel"
          />
          <p v-if="error" class="red" role="alert">{{ error }}</p>
          <div class="foot row">
            <PvButton @click="goStep(1)">ย้อนกลับ</PvButton>
            <PvButton variant="primary" type="submit" grow>ตรวจสอบก่อนส่ง</PvButton>
          </div>
        </template>

        <template v-else>
          <div class="row">
            <span class="grow muted">{{ categorySummary }}</span>
            <PvButton variant="textbtn" icon="edit" :disabled="submitting" @click="goStep(2)"
              >แก้ไข</PvButton
            >
          </div>
          <h2>{{ draft.title.trim() }}</h2>
          <p class="detailtext space">{{ draft.description.trim() }}</p>
          <PvIssueAttachments :files="files" />
          <p class="muted sp">
            {{
              draft.anonymous
                ? 'ซ่อนชื่อผู้แจ้ง'
                : auth.user?.full_name
                  ? `แสดงชื่อ ${auth.user.full_name}`
                  : 'แสดงชื่อผู้แจ้ง'
            }}
            <template v-if="room"> · {{ room }}</template>
          </p>
          <PvField
            id="dest"
            :model-value="draft.destination"
            label="วิธีดำเนินการ"
            kind="select"
            :options="DESTINATIONS"
            :disabled="submitting"
            @update:model-value="changeDestination"
          />
          <PvNote :tone="wantsPublic ? 'private' : 'default'">
            <PvIcon :name="wantsPublic ? 'people' : 'lock'" icon-class="ficon" />{{ recipient }}
          </PvNote>
          <small
            >{{ privacy
            }}<template v-if="wantsPublic"> · รูปหลักฐานอยู่ในเรื่องเดิม</template></small
          >
          <p v-if="error" class="red" role="alert">{{ error }}</p>
          <div class="foot row">
            <PvButton :disabled="submitting" @click="goStep(2)">ย้อนกลับ</PvButton>
            <PvButton variant="primary" type="submit" grow :disabled="submitting">
              {{ submitting ? 'กำลังส่ง…' : wantsPublic ? 'ส่งคำขอให้สภา' : 'ส่งเรื่อง' }}
            </PvButton>
          </div>
        </template>
      </template>
    </form>
    <PvSheet
      :model-value="confirmLeave"
      :title="created ? 'ยังมีรูปที่แนบไม่สำเร็จ' : 'ยังไม่ได้ส่งเรื่อง'"
      @update:model-value="finishLeave(false)"
    >
      <p>
        {{
          created
            ? 'เรื่องถูกส่งแล้ว รูปที่ยังไม่ได้แนบจะหายเมื่อออกจากหน้านี้'
            : 'ร่างและรูปที่เลือกจะหายเมื่อออกจากหน้านี้'
        }}
      </p>
      <template #footer>
        <PvButton @click="finishLeave(true)">ออกจากหน้านี้</PvButton>
        <PvButton variant="primary" @click="finishLeave(false)">อยู่ต่อ</PvButton>
      </template>
    </PvSheet>
  </main>
</template>

<style scoped>
.issue-page {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  padding-block: 5dvh;
}
.issue-form {
  width: min(530px, 94vw);
  margin: auto;
  background: white;
  border-radius: 23px;
  overflow-wrap: anywhere;
}
.issue-form h1 {
  font-size: 18px;
  line-height: 1.48;
}
.issue-form h1:focus {
  outline: none;
}
.issue-form .foot {
  padding-bottom: max(5px, env(safe-area-inset-bottom));
}
@media (max-width: 760px) {
  .issue-page {
    padding-block: 0;
  }
  .issue-form {
    width: 100%;
    margin: 0;
    flex: 1;
    border-radius: 0;
  }
}
</style>
