<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import { changes } from './people'
import { useAuthStore } from '@/stores/auth'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { createYear, getYear, updateYear } from '@/services/year'
import {
  EMPTY_YEAR_FORM,
  toYearFormValues,
  yearFormError,
  yearFormToPayload,
  type YearFormValues,
} from '@/types/academicYear'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'

const route = useRoute()
const router = useRouter()
const isEdit = computed(() => typeof route.params.id === 'string')
const form = reactive<YearFormValues>({ ...EMPTY_YEAR_FORM })
const baseline = ref(JSON.stringify(EMPTY_YEAR_FORM))
const loading = ref(isEdit.value)
const submitting = ref(false)
const savedOk = ref(false)
const error = ref('')
const validation = computed(() =>
  isEdit.value && !form.name.trim() ? 'ระบุชื่อปีการศึกษา' : yearFormError(form),
)
const auth = useAuthStore()
const draftKey = 'year-form:' + auth.user?.id + ':' + (route.params.id || 'new')
const ready = ref(false)
const dirty = computed(
  () =>
    JSON.stringify(yearFormToPayload(form)) !==
    JSON.stringify(yearFormToPayload(JSON.parse(baseline.value))),
)
watch(form, () => {
  if (ready.value && !savedOk.value) {
    if (dirty.value) sessionStorage.setItem(draftKey, JSON.stringify(form))
    else sessionStorage.removeItem(draftKey)
  }
})

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason || 'บันทึกไม่สำเร็จ')
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    if (isEdit.value) {
      if (!/^\d+$/.test(String(route.params.id))) throw Error('รหัสปีไม่ถูกต้อง')
      const result = await getYear(Number(route.params.id))
      if (result.deleted_at) throw Error('ปีการศึกษานี้ถูกลบแล้ว')
      Object.assign(form, toYearFormValues(result))
      baseline.value = JSON.stringify(form)
    }
    ready.value = true
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || 'null')
      for (const k of Object.keys(form) as (keyof YearFormValues)[])
        if (typeof draft?.[k] === 'string') form[k] = draft[k]
    } catch {
      /* invalid draft */
    }
  } catch (reason) {
    error.value = messageOf(reason)
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (submitting.value || validation.value) return
  submitting.value = true
  error.value = ''
  try {
    const payload = yearFormToPayload(form)
    if (isEdit.value) {
      const patch = changes(yearFormToPayload(JSON.parse(baseline.value)), payload)
      if (Object.keys(patch).length) await updateYear(Number(route.params.id), patch)
    } else await createYear(payload)
    savedOk.value = true
    sessionStorage.removeItem(draftKey)
    baseline.value = JSON.stringify(form)
    await router.push({ name: 'academic-years' })
  } catch (reason) {
    error.value = messageOf(reason)
  } finally {
    submitting.value = false
  }
}

function onUnload(event: BeforeUnloadEvent) {
  if (!savedOk.value && dirty.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}

function allowLeave() {
  if (submitting.value && !savedOk.value) return false
  if (
    !savedOk.value &&
    dirty.value &&
    !window.confirm('มีข้อมูลที่ยังไม่ได้บันทึก ออกจากหน้านี้หรือไม่?')
  )
    return false
  return true
}
onBeforeRouteLeave(allowLeave)
onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || allowLeave())

onMounted(() => {
  window.addEventListener('beforeunload', onUnload)
  void load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))
</script>

<template>
  <section>
    <PvTitleBar :title="isEdit ? 'แก้ไขปีการศึกษา' : 'เพิ่มปีการศึกษา'" />
    <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดข้อมูลปี…" />
    <PvEmpty v-else-if="error && !dirty" mode="error" :message="error" @retry="load" />
    <PvPaper v-else>
      <form @submit.prevent="submit">
        <fieldset :disabled="submitting">
          <PvNote tone="mint">ปีการศึกษาใช้ พ.ศ. และวันที่เป็นปี ค.ศ. ตามค่าที่ API กำหนด</PvNote>
          <PvField
            v-model="form.year_be"
            label="ปีการศึกษา (พ.ศ.)"
            kind="number"
            :min="2400"
            :max="2700"
            required
          />
          <PvField
            v-model="form.name"
            label="ชื่อที่แสดง (ไม่บังคับ)"
            :maxlength="50"
            placeholder="ปีการศึกษา 2570"
          />
          <div class="twocol">
            <PvField v-model="form.start_date" label="วันเริ่มต้น" kind="date" />
            <PvField v-model="form.end_date" label="วันสิ้นสุด" kind="date" />
          </div>
          <PvNote v-if="validation" tone="private">{{ validation }}</PvNote>
          <PvNote v-if="error" tone="private">{{ error }}</PvNote>
          <div class="foot row">
            <PvButton type="button" @click="router.push({ name: 'academic-years' })"
              >ยกเลิก</PvButton
            >
            <PvButton
              variant="primary"
              type="submit"
              :disabled="submitting || Boolean(validation)"
              >{{ submitting ? 'กำลังบันทึก…' : 'บันทึก' }}</PvButton
            >
          </div>
        </fieldset>
      </form>
    </PvPaper>
  </section>
</template>
