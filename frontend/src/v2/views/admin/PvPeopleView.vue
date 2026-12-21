<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { roleLabel } from '@/constants/roles'
import { listRooms, listStudents } from '@/services/student'
import { listYears } from '@/services/year'
import { listSpecialAccounts, getSpecialAccountMeta } from '@/services/specialAccount'
import { clearQueryCache } from '@/services/queryCache'
import type { AcademicYear } from '@/types/academicYear'
import type { Room } from '@/types/student'
import type { SpecialAccountMeta } from '@/types/specialAccount'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import { manageScope, message, type Member } from './people'
import PvMemberEditor from './PvMemberEditor.vue'

const auth = useAuthStore(),
  route = useRoute(),
  router = useRouter()
const names = ['students', 'users', 'special-accounts']
const tab = computed(() => names.indexOf(String(route.name)))
const staff = computed(() => tab.value === 2)
const scope = computed(() =>
  manageScope(auth.isAdmin, auth.hasPermission('MANAGE_STUDENTS'), auth.roles),
)
const allowed = computed(() => (staff.value ? auth.isAdmin : scope.value.mode !== 'none'))
const rooms = ref<Room[]>([]),
  years = ref<AcademicYear[]>([]),
  meta = ref<SpecialAccountMeta>({ roles: [], permissions: [] })
const rows = ref<Member[]>([]),
  editor = ref<{ row?: Member }>()
const search = ref(''),
  room = ref<number>(),
  year = ref<number | 'all'>(),
  role = ref(''),
  status = ref('')
const filters = ref(false),
  page = ref(1),
  pages = ref(1),
  loading = ref(false),
  error = ref(''),
  notice = ref(''),
  secret = ref(''),
  demoNote = ref('')
const yearText = computed(
  () =>
    years.value.find((y) => y.id === year.value)?.year_be ||
    (year.value === 'all' ? 'ทุกปี' : 'ปีปัจจุบัน'),
)
const visible = computed(() =>
  rows.value.filter((r) => 'username' in r || tab.value === 0 || r.class_role !== 'student'),
)
let request = 0,
  timer: ReturnType<typeof setTimeout>
async function load(refresh = false): Promise<void> {
  clearTimeout(timer)
  const id = ++request
  loading.value = true
  rows.value = []
  error.value = ''
  try {
    if (refresh) await auth.loadMe()
    if (id !== request || !allowed.value) return
    const q = search.value.trim()
    if (!staff.value && year.value === 'all' && !q) {
      error.value = 'กรอกคำค้นก่อนค้นข้ามปี'
      return
    }
    if (import.meta.env.DEV && import.meta.env.VITE_UI_FIXTURE === '1') {
      const demo = await import('@/v2/fixtures/peopleReference')
      if (id !== request) return
      demoNote.value = demo.peopleNote
      rows.value = staff.value
        ? []
        : demo
            .peopleReference()
            .filter((r) =>
              [r.first_name, r.room_name, roleLabel(r.class_role)].join(' ').includes(q),
            )
      return
    }
    if (staff.value) {
      const [data, options] = await Promise.all([
        listSpecialAccounts({ q, role: role.value, status: status.value, page: page.value }),
        getSpecialAccountMeta(),
      ])
      if (id !== request) return
      meta.value = options
      pages.value = Math.max(1, data.pages)
      if (page.value > pages.value) {
        page.value = pages.value
        return load()
      }
      rows.value = data.items
    } else {
      const [data, allRooms, academic] = await Promise.all([
        listStudents({
          room_id: room.value,
          role: role.value || undefined,
          search: q || undefined,
          ...(year.value === 'all' ? { all_years: true } : { year_id: year.value }),
        }),
        listRooms(),
        auth.hasPermission('MANAGE_SETTINGS') ? listYears({ status: 'active', limit: 200 }) : null,
      ])
      if (id !== request) return
      rooms.value = allRooms.filter((r) => !scope.value.grade || r.level === scope.value.grade)
      years.value = academic?.items ?? []
      rows.value = data
    }
  } catch (e) {
    if (id === request) error.value = message(e)
  } finally {
    if (id === request) loading.value = false
  }
}
watch(
  [tab, allowed, () => auth.user?.id],
  () => {
    editor.value = undefined
    secret.value = notice.value = search.value = role.value = status.value = ''
    filters.value = false
    room.value = year.value = undefined
    page.value = pages.value = 1
    void load()
  },
  { immediate: true },
)
function filter(delay = 0) {
  page.value = 1
  request++
  loading.value = true
  rows.value = []
  clearTimeout(timer)
  timer = setTimeout(() => load(), delay)
}
function saved(password?: string) {
  editor.value = undefined
  secret.value = password || ''
  notice.value = 'บันทึกแล้ว'
  clearQueryCache()
  void load(true)
}
onUnmounted(() => {
  request++
  clearTimeout(timer)
})
</script>
<template>
  <div>
    <div v-if="secret" class="paper" role="status">
      รหัสผ่านชั่วคราว แสดงครั้งเดียว <strong>{{ secret }}</strong>
      <button class="light" @click="secret = ''">ปิด</button>
    </div>
    <div v-else-if="!allowed" class="note">ไม่มีสิทธิ์จัดการสมาชิกในขอบเขตนี้</div>
    <PvMemberEditor
      v-else-if="editor"
      :row="editor.row"
      :staff="staff"
      :rooms="rooms"
      :meta="meta"
      :scope="scope"
      :year="String(yearText)"
      @close="editor = undefined"
      @saved="saved"
    />
    <template v-else>
      <PvTitleBar title="สมาชิกและสิทธิ์"
        ><button class="primary" :disabled="loading || !!error" @click="editor = {}">
          <PvIcon name="plus" />เพิ่มสมาชิก
        </button></PvTitleBar
      >
      <div v-if="notice" role="status">{{ notice }}</div>
      <div class="note">
        <template v-if="demoNote">{{ demoNote }}</template
        ><button
          v-else
          type="button"
          class="row"
          :aria-expanded="filters"
          @click="filters = !filters"
        >
          <PvIcon name="tune" />{{
            staff
              ? 'กรองบทบาทและสถานะ'
              : 'กรองห้อง ปีการศึกษา และบทบาท · ' + (scope.grade || 'ทั้งโรงเรียน')
          }}
        </button>
      </div>
      <PvTabs
        :items="
          auth.isAdmin ? ['นักเรียน', 'เจ้าหน้าที่', 'บัญชีพิเศษ'] : ['นักเรียน', 'เจ้าหน้าที่']
        "
        :model-value="tab"
        @update:model-value="router.push({ name: names[$event] })"
      />
      <PvPaper>
        <div v-if="filters" class="filters">
          <template v-if="!staff">
            <label
              >ห้อง<select v-model="room" @change="filter()">
                <option :value="undefined">ทุกห้อง</option>
                <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.room_name }}</option>
              </select></label
            >
            <label
              >ปีการศึกษา<select v-model="year" @change="filter()">
                <option :value="undefined">ปีปัจจุบัน</option>
                <option v-for="y in years" :key="y.id" :value="y.id">{{ y.year_be }}</option>
                <option value="all">ค้นข้ามปี</option>
              </select></label
            >
          </template>
          <label v-else
            >สถานะ<select v-model="status" @change="filter()">
              <option value="">ทั้งหมด</option>
              <option value="active">ใช้งาน</option>
              <option value="suspended">ระงับ</option>
            </select></label
          >
          <label
            >บทบาท<select v-model="role" @change="filter()">
              <option value="">ทั้งหมด</option>
              <option
                v-for="r in staff
                  ? meta.roles
                  : scope.codes
                      .filter((c) => !tab || c !== 'student')
                      .map((c) => ({ role: c, label: roleLabel(c) }))"
                :key="r.role"
                :value="r.role"
              >
                {{ r.label }}
              </option>
            </select></label
          >
        </div>
        <input
          v-model="search"
          type="search"
          aria-label="ค้นหาสมาชิก"
          placeholder="ชื่อ ห้อง หรือบทบาท"
          @input="filter(300)"
          @keydown.enter="load()"
        />
        <div id="memberList">
          <p v-if="loading" role="status">กำลังโหลด…</p>
          <div v-else-if="error" role="alert">
            {{ error }} <button class="light" @click="load(!!notice)">ลองอีกครั้ง</button>
          </div>
          <p v-else-if="!visible.length">ไม่พบสมาชิก</p>
          <PvLinkRow
            v-for="r in visible"
            v-else
            :key="r.id"
            icon="me"
            :title="
              'username' in r
                ? r.full_name || r.username
                : [r.first_name, r.last_name].filter(Boolean).join(' ') || r.student_id
            "
            :subtitle="
              'username' in r
                ? r.username +
                  ' · ' +
                  roleLabel(r.special_role) +
                  (r.special_status === 'suspended' ? ' · ระงับ' : '')
                : (r.room_name || r.room_code || 'ไม่มีห้อง') +
                  ' · ' +
                  (r.class_role === 'vice_reception' ? 'รองฝ่ายปฏิคม' : roleLabel(r.class_role)) +
                  (r.status === 'active' ? '' : ' · ' + r.status)
            "
            @click="editor = { row: r }"
          />
        </div>
        <div v-if="staff && pages > 1" class="row">
          <button
            :disabled="page <= 1 || loading"
            @click="
              () => {
                page--
                load()
              }
            "
          >
            ก่อนหน้า</button
          >{{ page }} / {{ pages
          }}<button
            :disabled="page >= pages || loading"
            @click="
              () => {
                page++
                load()
              }
            "
          >
            ถัดไป
          </button>
        </div>
      </PvPaper>
      <button v-if="!staff" class="light" @click="router.push({ name: 'import-students' })">
        <PvIcon name="book" />ดูขั้นตอนนำเข้ารายชื่อ
      </button>
      <button v-if="!staff" class="light" @click="router.push({name:'student-moves'})">ย้ายห้องนักเรียน</button>
    </template>
  </div>
</template>
<style scoped>
.filters {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  margin-bottom: 12px;
}
</style>
