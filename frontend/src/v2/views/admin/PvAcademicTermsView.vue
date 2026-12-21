<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { listYears } from '@/services/year'
import { changes } from './people'
import {
  createTerm,
  deleteTerm,
  listTerms,
  restoreTerm,
  setCurrentTerm,
  updateTerm,
} from '@/services/settings'
import type { AcademicTerm } from '@/types/academicTerm'
import type { AcademicYear } from '@/types/academicYear'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'

const terms = ref<AcademicTerm[]>([])
const years = ref<AcademicYear[]>([])
const tab = ref(0)
const open = ref(false)
const editing = ref<AcademicTerm | null>(null)
const form = ref({ name: '', start_date: '', end_date: '', academic_year_id: '' })
const loading = ref(true)
const error = ref('')
const submitting = ref(false)
let sequence = 0

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason || 'ทำรายการไม่สำเร็จ')
}
const yearNames = computed(() => new Map(years.value.map((year) => [year.id, year.name])))
function yearLabel(term: AcademicTerm) {
  return term.academic_year_id
    ? (yearNames.value.get(term.academic_year_id) ?? `ปี #${term.academic_year_id}`)
    : 'ไม่ผูกปี'
}
function resetForm(term?: AcademicTerm) {
  editing.value = term ?? null
  form.value = term
    ? {
        name: term.name,
        start_date: term.start_date,
        end_date: term.end_date,
        academic_year_id: String(term.academic_year_id ?? ''),
      }
    : { name: '', start_date: '', end_date: '', academic_year_id: '' }
  open.value = true
}
async function load() {
  const version = ++sequence
  loading.value = true
  error.value = ''
  try {
    const [termPage, yearPage] = await Promise.all([
      listTerms({ status: tab.value === 1 ? 'deleted' : 'active' }),
      listYears({ status: 'active' }),
    ])
    while (termPage.items.length < termPage.total && version === sequence) {
      const more = await listTerms({
        status: tab.value === 1 ? 'deleted' : 'active',
        offset: termPage.items.length,
      })
      if (!more.items.length) break
      termPage.items.push(...more.items)
    }
    if (version === sequence) {
      terms.value = termPage.items
      years.value = yearPage.items
    }
  } catch (reason) {
    if (version === sequence) error.value = messageOf(reason)
  } finally {
    if (version === sequence) loading.value = false
  }
}
async function submit() {
  if (
    submitting.value ||
    form.value.end_date < form.value.start_date ||
    !form.value.name.trim() ||
    !form.value.start_date ||
    !form.value.end_date
  )
    return
  submitting.value = true
  error.value = ''
  try {
    const payload = {
      name: form.value.name.trim(),
      start_date: form.value.start_date,
      end_date: form.value.end_date,
      academic_year_id: form.value.academic_year_id ? Number(form.value.academic_year_id) : null,
    }
    if (editing.value) {
      const patch = changes(editing.value, payload)
      if (Object.keys(patch).length) await updateTerm(editing.value.id, patch)
    } else await createTerm(payload)
    open.value = false
    await load()
  } catch (reason) {
    error.value = messageOf(reason)
  } finally {
    submitting.value = false
  }
}
async function action(id: number, fn: () => Promise<AcademicTerm>) {
  const term = terms.value.find((t) => t.id === id)
  if (!term || !window.confirm('ยืนยันเปลี่ยนสถานะ ' + term.name + '?')) return
  if (submitting.value) return
  submitting.value = true
  try {
    await fn()
    await load()
  } catch (reason) {
    error.value = messageOf(reason)
  } finally {
    submitting.value = false
  }
}
onMounted(() => void load())
</script>

<template>
  <section>
    <PvTitleBar title="ภาคเรียน"
      ><PvButton variant="primary" @click="resetForm()">เพิ่มภาคเรียน</PvButton></PvTitleBar
    >
    <PvTabs
      :items="['ใช้งานอยู่', 'ถังขยะ']"
      :model-value="tab"
      @update:model-value="
        (v) => {
          tab = v
          void load()
        }
      "
    />
    <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดภาคเรียน…" />
    <PvEmpty v-else-if="error && !open" mode="error" :message="error" @retry="load" />
    <PvEmpty v-else-if="!terms.length" message="ยังไม่มีภาคเรียน" />
    <PvPaper v-else>
      <div v-for="term in terms" :key="term.id" class="line row" style="flex-wrap: wrap">
        <div class="grow">
          <b>{{ term.name }}</b
          ><small>{{ term.start_date }} – {{ term.end_date }} · {{ yearLabel(term) }}</small>
        </div>
        <span v-if="term.is_current" class="tag mint">ใช้งานอยู่</span>
        <PvButton
          v-if="!term.deleted_at && !term.is_current"
          @click="action(term.id, () => setCurrentTerm(term.id))"
          >ใช้ภาคนี้</PvButton
        >
        <PvButton v-if="!term.deleted_at" @click="resetForm(term)">แก้ไข</PvButton>
        <PvButton v-if="!term.deleted_at" @click="action(term.id, () => deleteTerm(term.id))"
          >ลบ</PvButton
        >
        <PvButton v-else @click="action(term.id, () => restoreTerm(term.id))">กู้คืน</PvButton>
      </div>
    </PvPaper>
    <PvSheet v-model="open" :title="editing ? 'แก้ไขภาคเรียน' : 'เพิ่มภาคเรียน'">
      <form @submit.prevent="submit">
        <PvField
          v-model="form.name"
          label="ชื่อภาคเรียน"
          :maxlength="50"
          placeholder="ภาคเรียนที่ 1/2570"
        />
        <PvField v-model="form.start_date" label="วันเริ่มต้น" kind="date" />
        <PvField v-model="form.end_date" label="วันสิ้นสุด" kind="date" />
        <PvField
          v-model="form.academic_year_id"
          label="ผูกกับปีการศึกษา"
          kind="select"
          :options="[
            { value: '', label: 'ไม่ผูกปี' },
            ...years.map((y) => ({ value: y.id, label: y.name })),
          ]"
        />
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="foot row">
          <PvButton type="button" @click="open = false">ยกเลิก</PvButton
          ><PvButton
            variant="primary"
            type="submit"
            :disabled="submitting || form.end_date < form.start_date"
            >บันทึก</PvButton
          >
        </div>
      </form>
    </PvSheet>
  </section>
</template>
