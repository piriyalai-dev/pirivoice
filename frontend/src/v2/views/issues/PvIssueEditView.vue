<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { getIssue, updateIssue } from '@/services/issue'
import { useAuthStore } from '@/stores/auth'
import type { ApiError } from '@/services/api'
import {
  MAIN_CATEGORIES,
  type Category,
  type Issue,
  type MainCategory,
} from '@/types/issue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import PvToast from '@/v2/primitives/PvToast.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { canEditIssue, isIssueClosed, selectBackQuery } from './issueAccess'
import {
  buildIssuePatch,
  clearEditDraft,
  editDraftKey,
  isEditDirty,
  readEditDraft,
  valuesFromIssue,
  writeEditDraft,
  type IssueEditValues,
} from './issueEditDraft'
import { errorMessage } from './issuePresentation'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { showToast, toastMessage } = usePvToast()

const id = computed(() => Number(route.params.id))
const loading = ref(true)
const loadError = ref('')
const accessError = ref('')
const issue = ref<Issue | null>(null)
const baseline = ref<IssueEditValues | null>(null)
const values = ref<IssueEditValues | null>(null)
const restored = ref(false)
const saving = ref(false)
const savedOk = ref(false)
const formError = ref('')
const confirmLeave = ref(false)
const fixtureMode = import.meta.env.VITE_UI_FIXTURE === '1'
const draftKey = computed(() =>
  fixtureMode
    ? editDraftKey(id.value, 21)
    : auth.user
      ? editDraftKey(id.value, auth.user.id)
      : null,
)
let resumeLeave: ((leave: boolean) => void) | undefined

const dirty = computed(() =>
  Boolean(baseline.value && values.value && isEditDirty(baseline.value, values.value)),
)
const mainOptions = computed(() =>
  (Object.keys(MAIN_CATEGORIES) as MainCategory[]).map((key) => ({
    value: key,
    label: MAIN_CATEGORIES[key].label,
  })),
)
const subOptions = computed(() => {
  const main = values.value?.main
  if (!main) return []
  return Object.entries(MAIN_CATEGORIES[main].subcategories).map(([value, label]) => ({
    value,
    label,
  }))
})

function detailTarget() {
  return { name: 'issue-detail', params: { id: id.value }, query: selectBackQuery(route.query) }
}

async function load() {
  loading.value = true
  loadError.value = ''
  accessError.value = ''
  try {
    let loaded: Issue
    if (import.meta.env.VITE_UI_FIXTURE === '1') {
      const fixture = await import('@/v2/fixtures/issueReference')
      const found = fixture.fixtureIssue(id.value)
      if (!found) throw new Error('ไม่พบเรื่องนี้')
      loaded = found
    } else {
      loaded = await getIssue(id.value, { fresh: true })
    }
    issue.value = loaded
    const viewer = fixtureMode
      ? { id: 21, isAdmin: false }
      : auth.user
        ? { id: auth.user.id, isAdmin: auth.isAdmin }
        : null
    if (!canEditIssue(loaded, viewer)) {
      accessError.value = isIssueClosed(loaded)
        ? 'เรื่องนี้ปิดแล้ว — แก้ไขข้อมูลไม่ได้'
        : 'เฉพาะผู้แจ้งเรื่องหรือผู้ดูแลเท่านั้นที่แก้ไขเรื่องนี้ได้'
      return
    }
    const start = valuesFromIssue(loaded)
    baseline.value = start
    const draft = draftKey.value ? readEditDraft(draftKey.value, id.value) : null
    if (draft && isEditDirty(start, draft)) {
      values.value = draft
      restored.value = true
    } else {
      values.value = { ...start }
    }
  } catch (cause) {
    if (cause instanceof Error && (cause as ApiError).status === 404) {
      loadError.value = 'ไม่พบเรื่องนี้หรือคุณไม่มีสิทธิ์เข้าถึง'
    } else loadError.value = errorMessage(cause, 'โหลดเรื่องนี้ไม่สำเร็จ')
  } finally {
    loading.value = false
  }
}

watch(
  values,
  (next) => {
    const key = draftKey.value
    if (!key || !next || !baseline.value || savedOk.value) return
    if (isEditDirty(baseline.value, next)) writeEditDraft(key, id.value, next)
    else clearEditDraft(key)
  },
  { deep: true },
)

function changeMain(value: string) {
  if (!values.value || !Object.prototype.hasOwnProperty.call(MAIN_CATEGORIES, value)) return
  const main = value as MainCategory
  if (values.value.main === main) return
  values.value.main = main
  values.value.category = Object.keys(MAIN_CATEGORIES[main].subcategories)[0] as Category
}

function changeCategory(value: string) {
  if (!values.value) return
  const main = values.value.main
  if (Object.prototype.hasOwnProperty.call(MAIN_CATEGORIES[main].subcategories, value)) {
    values.value.category = value as Category
  }
}

async function save() {
  if (!issue.value || !baseline.value || !values.value || saving.value) return
  const current = values.value
  if ([...current.title.trim()].length < 3) {
    formError.value = 'หัวข้อต้องมีอย่างน้อย 3 ตัวอักษร'
    return
  }
  if ([...current.description.trim()].length < 3) {
    formError.value = 'รายละเอียดต้องมีอย่างน้อย 3 ตัวอักษร'
    return
  }
  formError.value = ''
  const patch = buildIssuePatch(baseline.value, current)
  if (!Object.keys(patch).length) {
    savedOk.value = true
    if (draftKey.value) clearEditDraft(draftKey.value)
    await router.push(detailTarget())
    return
  }
  saving.value = true
  try {
    await updateIssue(issue.value.id, patch)
    savedOk.value = true
    if (draftKey.value) clearEditDraft(draftKey.value)
    showToast('บันทึกการแก้ไขแล้ว')
    await router.push(detailTarget())
  } catch (cause) {
    formError.value = errorMessage(cause, 'บันทึกการแก้ไขไม่สำเร็จ')
  } finally {
    saving.value = false
  }
}

function goBack() {
  void router.push(detailTarget())
}

function finishLeave(leave: boolean) {
  confirmLeave.value = false
  if (leave && draftKey.value) clearEditDraft(draftKey.value)
  resumeLeave?.(leave)
  resumeLeave = undefined
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (!dirty.value || savedOk.value) return
  event.preventDefault()
  event.returnValue = ''
}

onBeforeRouteLeave((to) => {
  if (savedOk.value || !dirty.value || to.name === 'login') return true
  resumeLeave?.(false)
  confirmLeave.value = true
  return new Promise<boolean>((resolve) => {
    resumeLeave = resolve
  })
})

onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  void load()
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload)
  resumeLeave?.(false)
})
</script>

<template>
  <PvToast :message="toastMessage" />
  <div class="edit-wrap">
    <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดเรื่อง…" />
    <PvEmpty v-else-if="loadError" mode="error" :message="loadError" @retry="load" />
    <PvPaper v-else-if="accessError">
      <PvEmpty mode="error" :message="accessError" />
      <div class="row">
        <PvButton variant="primary" @click="goBack">กลับไปหน้าเรื่อง</PvButton>
      </div>
    </PvPaper>

    <form v-else-if="values && issue" class="paper edit-form" @submit.prevent="save">
      <div class="row">
        <h1 class="grow">แก้ไขเรื่อง #{{ issue.id }}</h1>
        <PvButton variant="ic" icon="x" aria-label="ปิด" @click="goBack" />
      </div>
      <PvNote v-if="restored" role="status" tone="private">
        กู้ร่างที่ยังไม่ได้บันทึกไว้แล้ว — ตรวจข้อความก่อนกดบันทึก
      </PvNote>
      <PvField
        :model-value="values.main"
        label="หมวดหลัก"
        kind="select"
        :options="mainOptions"
        :disabled="saving"
        @update:model-value="changeMain"
      />
      <PvField
        :model-value="values.category"
        label="หมวดหมู่"
        kind="select"
        :options="subOptions"
        :disabled="saving"
        @update:model-value="changeCategory"
      />
      <PvField
        id="edit-title"
        v-model="values.title"
        label="หัวข้อ"
        :maxlength="200"
        :disabled="saving"
      />
      <PvField
        id="edit-description"
        v-model="values.description"
        label="รายละเอียด"
        kind="area"
        :maxlength="5000"
        :disabled="saving"
      />
      <PvSwitchLine
        id="edit-anonymous"
        v-model="values.anonymous"
        title="ซ่อนชื่อผู้แจ้ง"
        subtitle="ซ่อนชื่อผู้แจ้งเท่านั้น ความคิดเห็นยังแสดงชื่อจริงเสมอ"
      />
      <p v-if="formError" class="red" role="alert">{{ formError }}</p>
      <div class="row">
        <PvButton :disabled="saving" @click="goBack">ยกเลิก</PvButton>
        <PvButton variant="primary" type="submit" grow :disabled="saving">
          {{ saving ? 'กำลังบันทึก…' : 'บันทึกการแก้ไข' }}
        </PvButton>
      </div>
    </form>
  </div>

  <PvSheet v-model="confirmLeave" title="ยังไม่ได้บันทึก">
    <p>ข้อมูลที่แก้ไว้จะหายเมื่อออกจากหน้านี้</p>
    <template #footer>
      <PvButton @click="finishLeave(true)">ออกจากหน้านี้</PvButton>
      <PvButton variant="primary" @click="finishLeave(false)">อยู่ต่อ</PvButton>
    </template>
  </PvSheet>
</template>

<style scoped>
.edit-wrap {
  width: min(680px, 100%);
  margin-inline: auto;
}
.edit-form {
  display: grid;
  gap: 12px;
}
.edit-form h1 {
  font-size: 19px;
  margin: 0;
}
</style>
