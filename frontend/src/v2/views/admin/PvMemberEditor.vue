<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { roleLabel } from '@/constants/roles'
import { CATEGORY_OPTIONS, RESPONSIBLE_ROLES, categoryLabel } from '@/types/issue'
import type { Room, StudentHistory } from '@/types/student'
import type { SpecialAccountMeta } from '@/types/specialAccount'
import {
  addStudent,
  updateStudent,
  resetStudentPassword,
  getStudentHistory,
} from '@/services/student'
import {
  createSpecialAccount,
  updateSpecialAccount,
  deleteSpecialAccount,
  resetSpecialAccountPassword,
} from '@/services/specialAccount'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import {
  formFor,
  changes,
  studentPatch,
  staffFields,
  studentFields,
  message,
  type Member,
  type Form,
  type manageScope,
} from './people'

const props = defineProps<{
  row?: Member
  staff: boolean
  scope: ReturnType<typeof manageScope>
  rooms: Room[]
  meta: SpecialAccountMeta
  year: string
}>()
const emit = defineEmits<{ close: []; saved: [password?: string] }>()
const auth = useAuthStore()
const account = computed(() => (props.row && 'username' in props.row ? props.row : null))
const self = computed(() => account.value?.id === auth.user?.id && !!account.value)
const before = formFor(props.row)
const f = ref(formFor(props.row))
const busy = ref(false),
  error = ref(''),
  history = ref<StudentHistory>(),
  reading = ref(false),
  historyError = ref('')
const actions = {
  save: 'บันทึก',
  reset: 'รีเซ็ตรหัสผ่าน',
  toggle: account.value?.special_status === 'active' ? 'ระงับบัญชี' : 'เปิดใช้งาน',
  remove: 'ลบบัญชี',
}
const action = ref<keyof typeof actions>()
const patch = computed(() =>
  props.staff ? changes(staffFields(before), staffFields(f.value)) : studentPatch(before, f.value),
)
const dirty = computed(() =>
  props.row
    ? Object.keys(patch.value).length > 0
    : JSON.stringify(f.value) !== JSON.stringify(before),
)
const key = ['pv-member', auth.user?.id, props.staff, props.row?.id ?? 'new'].join(':')
function clearDraft() {
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* storage disabled */
  }
}
try {
  const draft = JSON.parse(sessionStorage.getItem(key) || 'null')
  if (draft && draft.base === JSON.stringify(before))
    Object.assign(f.value, draft.fields, { password: '' })
  else clearDraft()
} catch {
  clearDraft()
}
watch(
  f,
  () => {
    if (!dirty.value) return clearDraft()
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ base: JSON.stringify(before), fields: { ...f.value, password: '' } }),
      )
    } catch {
      /* storage disabled */
    }
  },
  { deep: true },
)
function leave() {
  return !busy.value && (!dirty.value || window.confirm('ออกจากแบบฟอร์มที่ยังไม่ได้บันทึกหรือไม่'))
}
onBeforeRouteLeave(leave)
onBeforeRouteUpdate(leave)
function unload(e: BeforeUnloadEvent) {
  if (dirty.value || busy.value) e.preventDefault()
}
window.addEventListener('beforeunload', unload)
onUnmounted(() => window.removeEventListener('beforeunload', unload))
function cancel() {
  if (leave()) {
    clearDraft()
    emit('close')
  }
}
async function readHistory() {
  if (!props.row || props.staff || reading.value || import.meta.env.VITE_UI_FIXTURE === '1') return
  reading.value = true
  historyError.value = ''
  try {
    history.value = await getStudentHistory(props.row.id)
  } catch (e) {
    historyError.value = message(e)
  } finally {
    reading.value = false
  }
}
if (props.year === 'ทุกปี') void readHistory()
const selectedYear = computed(() =>
  props.row
    ? (history.value?.years.find((y) => y.student_row_id === props.row?.id)?.year_be ?? props.year)
    : 'ปีปัจจุบัน',
)
function describe(v: Form) {
  return props.staff
    ? [
        v.username,
        v.full_name,
        v.title_position,
        v.email,
        v.phone_number,
        v.staff_level,
        roleLabel(v.special_role),
        ...v.special_permissions.map(
          (p) => props.meta.permissions.find((x) => x.permission === p)?.label || p,
        ),
      ]
        .filter(Boolean)
        .join(' · ')
    : [
        v.username,
        v.prefix,
        v.first_name,
        v.last_name,
        v.nickname,
        v.room_code || 'ไม่มีห้อง',
        v.student_no,
        selectedYear.value,
        roleLabel(v.class_role),
        ...studentFields(v).responsibilities.map(categoryLabel),
      ]
        .filter(Boolean)
        .join(' · ')
}
const validRole = computed(() =>
  props.staff
    ? props.meta.roles.some((r) => r.role === f.value.special_role)
    : props.scope.codes.some((c) => c === f.value.class_role),
)
function review() {
  const v = f.value
  if (
    !v.username.trim() ||
    !(props.staff ? v.full_name.trim() : v.first_name.trim() && v.last_name.trim()) ||
    !validRole.value
  ) {
    error.value = 'กรอกข้อมูลและเลือกบทบาทให้ครบ'
    return
  }
  error.value = ''
  action.value = 'save'
}
async function submit() {
  const op = action.value,
    row = props.row,
    v = f.value
  if (!op || busy.value || import.meta.env.VITE_UI_FIXTURE === '1') return
  if (
    props.staff
      ? !auth.isAdmin
      : !auth.hasPermission('MANAGE_STUDENTS') || props.scope.mode === 'none'
  )
    return
  if (op === 'save' && (!validRole.value || !dirty.value)) return
  busy.value = true
  error.value = ''
  try {
    let password: string | null = null
    const credentials = { username: v.username.trim(), password: v.password || undefined }
    if (props.staff) {
      const a = account.value
      if (!a && op === 'save')
        password = (await createSpecialAccount({ ...credentials, ...staffFields(v) }))
          .temporary_password
      else if (!a) return
      else if (op === 'reset')
        password = (await resetSpecialAccountPassword(a.id)).temporary_password
      else if (op === 'save') {
        const data = changes(staffFields(before), staffFields(v))
        if (self.value && (data.special_role || data.special_permissions)) return
        await updateSpecialAccount(a.id, data)
      } else if (self.value) return
      else if (op === 'toggle')
        await updateSpecialAccount(a.id, {
          special_status: a.special_status === 'active' ? 'suspended' : 'active',
        })
      else await deleteSpecialAccount(a.id)
    } else if (row && 'student_id' in row) {
      if (!props.scope.codes.some((c) => c === row.class_role)) return
      if (op === 'reset') password = (await resetStudentPassword(row.id)).temporary_password
      else if (op === 'save') await updateStudent(row.id, studentPatch(before, v))
      else return
    } else if (!row && op === 'save') {
      if (
        props.scope.grade &&
        !props.rooms.some((r) => r.room_code === v.room_code && r.level === props.scope.grade)
      )
        return
      await addStudent({ ...credentials, ...studentFields(v), room_code: v.room_code || null })
    } else return
    clearDraft()
    emit('saved', password || undefined)
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div>
    <PvTitleBar :title="action ? 'ทบทวนก่อนยืนยัน' : row ? 'แก้ไขสมาชิก' : 'เพิ่มสมาชิก'" />
    <PvPaper narrow>
      <div v-if="error" role="alert" class="note">{{ error }}</div>
      <template v-if="action">
        <h2>{{ actions[action] }}</h2>
        <p>ก่อน · {{ row ? describe(before) : 'ยังไม่มีบัญชี' }}</p>
        <p>
          หลัง ·
          {{
            action === 'save'
              ? describe(f)
              : action === 'reset'
                ? 'ต้องใช้รหัสชั่วคราวและเปลี่ยนเมื่อเข้าสู่ระบบ'
                : actions[action]
          }}
        </p>
        <div class="note">
          การเปลี่ยนสิทธิ์อาจทำให้ผู้รับเดิมเข้าถึงเคสไม่ได้ ตรวจงานค้างและส่งต่อให้ผู้รับใหม่
        </div>
        <div class="buttons">
          <button
            class="light"
            :disabled="busy"
            @click="
              () => {
                action = undefined
                error = ''
              }
            "
          >
            ย้อนกลับ</button
          ><button class="primary" :disabled="busy" @click="submit">
            {{ busy ? 'กำลังบันทึก…' : 'ยืนยัน' }}
          </button>
        </div>
      </template>
      <form v-else @submit.prevent="review">
        <label
          >{{ staff ? 'ชื่อผู้ใช้' : 'รหัสนักเรียน'
          }}<input v-model="f.username" required :readonly="staff && !!row"
        /></label>
        <template v-if="staff">
          <label>ชื่อเต็ม<input v-model="f.full_name" required /></label>
          <label>ตำแหน่ง<input v-model="f.title_position" /></label>
          <label>อีเมล<input v-model="f.email" type="email" /></label>
          <label>โทรศัพท์<input v-model="f.phone_number" type="tel" /></label>
          <label>ระดับชั้นที่ดูแล<input v-model="f.staff_level" placeholder="ม.4" /></label>
          <label
            >บทบาท<select v-model="f.special_role" required :disabled="self">
              <option value="">เลือกบทบาท</option>
              <option v-for="r in meta.roles" :key="r.role" :value="r.role">
                {{ r.label }}{{ r.is_admin ? ' (ผู้ดูแลระบบ)' : '' }}
              </option>
            </select></label
          >
          <details>
            <summary>สิทธิ์เสริม ({{ f.special_permissions.length }})</summary>
            <label v-for="p in meta.permissions" :key="p.permission" class="row"
              ><input
                v-model="f.special_permissions"
                type="checkbox"
                :value="p.permission"
                :disabled="self"
              />{{ p.label }}</label
            >
          </details>
        </template>
        <template v-else>
          <label>คำนำหน้า<input v-model="f.prefix" /></label>
          <label>ชื่อ<input v-model="f.first_name" required /></label>
          <label>นามสกุล<input v-model="f.last_name" required /></label>
          <label>ชื่อเล่น<input v-model="f.nickname" /></label>
          <template v-if="row">
            <small
              >{{ f.room_code || 'ไม่มีห้อง' }} · {{ selectedYear }} ·
              การแก้รหัสนักเรียนไม่เปลี่ยนชื่อเข้าสู่ระบบ</small
            >
            <label
              >เลขที่<input
                v-model="f.student_no"
                type="number"
                min="1"
                :required="!!before.student_no"
            /></label>
          </template>
          <label v-else
            >ห้อง · ปีปัจจุบัน<select v-model="f.room_code" :required="!!scope.grade">
              <option value="">ไม่ระบุ</option>
              <option v-for="r in rooms" :key="r.id" :value="r.room_code">{{ r.room_name }}</option>
            </select></label
          >
          <label
            >บทบาท<select v-model="f.class_role" required>
              <option v-for="c in scope.codes" :key="c" :value="c">{{ roleLabel(c) }}</option>
            </select></label
          >
          <template v-if="RESPONSIBLE_ROLES.includes(f.class_role)">
            <label v-for="c in CATEGORY_OPTIONS" :key="c.value" class="row"
              ><input v-model="f.responsibilities" type="checkbox" :value="c.value" />{{
                c.label
              }}</label
            >
          </template>
        </template>
        <label v-if="!row"
          >รหัสผ่านชั่วคราว
          {{ staff ? '(ว่างเพื่อสุ่ม)' : '(ถ้าเว้นว่าง ให้รีเซ็ตหลังเพิ่มเพื่อรับรหัส)'
          }}<input v-model="f.password" autocomplete="new-password" type="password" minlength="4"
        /></label>
        <div class="buttons">
          <button type="button" class="light" @click="cancel">ยกเลิก</button
          ><button class="primary" :disabled="!dirty || selectedYear === 'ทุกปี'">ตรวจสอบ</button>
        </div>
        <div v-if="row" class="buttons">
          <button type="button" class="light" :disabled="dirty" @click="action = 'reset'">
            รีเซ็ตรหัสผ่าน
          </button>
          <template v-if="account && !self">
            <button type="button" class="light" :disabled="dirty" @click="action = 'toggle'">
              {{ actions.toggle }}
            </button>
            <button type="button" class="light" :disabled="dirty" @click="action = 'remove'">
              ลบบัญชี
            </button>
          </template>
          <button
            v-if="!staff"
            type="button"
            class="light"
            :disabled="reading"
            @click="readHistory"
          >
            {{ reading ? 'กำลังโหลด…' : historyError ? 'ลองอีกครั้ง' : 'ดูประวัติ' }}
          </button>
        </div>
        <p v-if="historyError" role="alert">{{ historyError }}</p>
        <section v-if="history">
          <h2>ประวัติรายคน</h2>
          <p v-for="y in history.years" :key="y.student_row_id">
            {{ y.year_be }} · {{ y.room_code || 'ไม่มีห้อง' }} · {{ roleLabel(y.class_role) }} ·
            {{ y.status }}
          </p>
          <p v-for="m in history.moves" :key="m.id">
            {{ m.moved_at }} · {{ m.from_room_code }} → {{ m.to_room_code || 'ไม่มีห้อง' }}
            {{ m.note }}
          </p>
        </section>
      </form>
    </PvPaper>
  </div>
</template>
<style scoped>
form {
  display: grid;
  gap: 14px;
}
.buttons {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
input[type='checkbox'] {
  width: 20px;
  height: 20px;
}
p {
  overflow-wrap: anywhere;
}
</style>
