<!-- eslint-disable vue/multi-word-component-names -- ชื่อตาม route/spec -->
<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import Swal from 'sweetalert2'
import { BRAND, WARN } from '@/constants/brand'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppChip from '@/components/ui/AppChip.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import {
  listSpecialAccounts,
  getSpecialAccountMeta,
  createSpecialAccount,
  updateSpecialAccount,
  resetSpecialAccountPassword,
  deleteSpecialAccount,
} from '@/services/specialAccount'
import type {
  SpecialAccount,
  SpecialAccountMeta,
  SpecialAccountCreatePayload,
  SpecialAccountUpdatePayload,
} from '@/types/specialAccount'
import { SPECIAL_STATUS_LABELS } from '@/types/specialAccount'

const PAGE_SIZE = 20

const items = ref<SpecialAccount[]>([])
const total = ref(0)
const page = ref(1)
const q = ref('')
const statusFilter = ref('') // '' = ทั้งหมด
const roleFilter = ref('') // '' = ทั้งหมด
const isLoading = ref(true)
const hasError = ref(false)

const meta = ref<SpecialAccountMeta>({ roles: [], permissions: [] })

// ===== Modal (สร้าง/แก้ไข) =====
const modalOpen = ref(false)
const modalMode = ref<'create' | 'edit'>('create')
const editingId = ref<number | null>(null)
const saving = ref(false)

interface FormState {
  username: string
  full_name: string
  title_position: string
  email: string
  phone_number: string
  special_role: string
  special_permissions: string[]
  staff_level: string
  password: string
}

function blankForm(): FormState {
  return {
    username: '',
    full_name: '',
    title_position: '',
    email: '',
    phone_number: '',
    special_role: '',
    special_permissions: [],
    staff_level: '',
    password: '',
  }
}

const form = reactive<FormState>(blankForm())

const roleLabel = (role: string): string =>
  meta.value.roles.find((r) => r.role === role)?.label ?? role

const statusTone = (s: SpecialAccount['special_status']) =>
  s === 'active' ? 'bg-ok-tint text-ok-strong' : 'bg-danger-soft text-danger'
const statusDot = (s: SpecialAccount['special_status']) =>
  s === 'active' ? 'bg-ok-bright' : 'bg-danger'

function errorText(e: unknown): string {
  if (typeof e === 'string') return e
  if (e instanceof Error) return e.message
  return 'เกิดข้อผิดพลาดที่ไม่รู้จัก'
}

async function load() {
  isLoading.value = true
  hasError.value = false
  try {
    const res = await listSpecialAccounts({
      q: q.value || undefined,
      role: roleFilter.value || undefined,
      status: statusFilter.value || undefined,
      page: page.value,
      page_size: PAGE_SIZE,
    })
    items.value = res.items
    total.value = res.total
  } catch (e) {
    hasError.value = true
    items.value = []
    total.value = 0
    await Swal.fire({ icon: 'error', title: 'โหลดรายการไม่สำเร็จ', text: errorText(e) })
  } finally {
    isLoading.value = false
  }
}

function changeStatus(next: string) {
  if (statusFilter.value === next) return
  statusFilter.value = next
  page.value = 1
  void load()
}

function changeRole(next: string) {
  roleFilter.value = next
  page.value = 1
  void load()
}

function submitSearch() {
  page.value = 1
  void load()
}

function changePage(next: number) {
  page.value = next
  void load()
}

// ===== Create / Edit =====
function openCreate() {
  Object.assign(form, blankForm())
  form.special_role = meta.value.roles[0]?.role ?? ''
  modalMode.value = 'create'
  editingId.value = null
  modalOpen.value = true
}

function openEdit(acc: SpecialAccount) {
  Object.assign(form, {
    username: acc.username,
    full_name: acc.full_name ?? '',
    title_position: acc.title_position ?? '',
    email: acc.email ?? '',
    phone_number: acc.phone_number ?? '',
    special_role: acc.special_role,
    special_permissions: [...acc.special_permissions],
    staff_level: acc.staff_level ?? '',
    password: '',
  })
  modalMode.value = 'edit'
  editingId.value = acc.id
  modalOpen.value = true
}

function togglePermission(perm: string) {
  const idx = form.special_permissions.indexOf(perm)
  if (idx >= 0) form.special_permissions.splice(idx, 1)
  else form.special_permissions.push(perm)
}

async function submitForm() {
  if (!form.username.trim() || !form.full_name.trim() || !form.special_role) {
    await Swal.fire({ icon: 'warning', title: 'ข้อมูลไม่ครบ', text: 'ระบุชื่อผู้ใช้ ชื่อ-นามสกุล และบทบาท' })
    return
  }
  saving.value = true
  try {
    if (modalMode.value === 'create') {
      const payload: SpecialAccountCreatePayload = {
        username: form.username.trim(),
        full_name: form.full_name.trim(),
        title_position: form.title_position.trim() || null,
        email: form.email.trim() || null,
        phone_number: form.phone_number.trim() || null,
        special_role: form.special_role,
        special_permissions: [...form.special_permissions],
        staff_level: form.staff_level.trim() || null,
        password: form.password || null,
      }
      const res = await createSpecialAccount(payload)
      modalOpen.value = false
      await showTemporaryPassword(res.temporary_password)
    } else if (editingId.value !== null) {
      const payload: SpecialAccountUpdatePayload = {
        full_name: form.full_name.trim() || null,
        title_position: form.title_position.trim() || null,
        email: form.email.trim() || null,
        phone_number: form.phone_number.trim() || null,
        special_role: form.special_role,
        special_permissions: [...form.special_permissions],
        staff_level: form.staff_level.trim() || null,
      }
      await updateSpecialAccount(editingId.value, payload)
      modalOpen.value = false
      await Swal.fire({ icon: 'success', title: 'บันทึกแล้ว', timer: 1200, showConfirmButton: false })
    }
    await load()
  } catch (e) {
    await Swal.fire({ icon: 'error', title: 'บันทึกไม่สำเร็จ', text: errorText(e) })
  } finally {
    saving.value = false
  }
}

async function showTemporaryPassword(pwd: string | null) {
  if (!pwd) {
    await Swal.fire({ icon: 'success', title: 'สร้างบัญชีแล้ว', text: 'ระบุรหัสผ่านเองแล้ว', timer: 1500, showConfirmButton: false })
    return
  }
  // แสดงรหัสชั่วคราวครั้งเดียว + ปุ่มคัดลอก
  await Swal.fire({
    icon: 'success',
    title: 'สร้างบัญชีแล้ว',
    html:
      '<p class="mb-2 text-ink-2">รหัสผ่านชั่วคราว (แสดงครั้งเดียว)</p>' +
      `<code style="font-size:1.25rem;letter-spacing:.05em;background:#F7F7F8;padding:.25rem .75rem;border-radius:.5rem">${pwd}</code>`,
    confirmButtonText: 'คัดลอก',
    confirmButtonColor: BRAND,
    showCancelButton: true,
    cancelButtonText: 'ปิด',
    preConfirm: async () => {
      try {
        await navigator.clipboard.writeText(pwd)
      } catch {
        /* บางบริบทไม่มี clipboard API — ผู้ใช้คัดลอกเองได้ */
      }
    },
  })
}

// ===== Actions =====
async function toggleStatus(acc: SpecialAccount) {
  const next = acc.special_status === 'active' ? 'suspended' : 'active'
  const actionLabel = next === 'suspended' ? 'ระงับ' : 'เปิดใช้งาน'
  const res = await Swal.fire({
    icon: 'question',
    title: `${actionLabel}บัญชี "${acc.full_name || acc.username}"?`,
    showCancelButton: true,
    confirmButtonText: actionLabel,
    confirmButtonColor: next === 'suspended' ? WARN : BRAND,
    cancelButtonText: 'ยกเลิก',
  })
  if (!res.isConfirmed) return
  try {
    await updateSpecialAccount(acc.id, { special_status: next })
    await Swal.fire({ icon: 'success', title: `${actionLabel}แล้ว`, timer: 1200, showConfirmButton: false })
    await load()
  } catch (e) {
    await Swal.fire({ icon: 'error', title: 'ทำรายการไม่สำเร็จ', text: errorText(e) })
  }
}

async function resetPassword(acc: SpecialAccount) {
  const res = await Swal.fire({
    icon: 'question',
    title: `รีเซ็ตรหัสผ่านของ "${acc.full_name || acc.username}"?`,
    text: 'บัญชีจะถูกบังคับให้เปลี่ยนรหัสผ่านเมื่อเข้าสู่ระบบครั้งถัดไป',
    showCancelButton: true,
    confirmButtonText: 'รีเซ็ตรหัสผ่าน',
    confirmButtonColor: WARN,
    cancelButtonText: 'ยกเลิก',
  })
  if (!res.isConfirmed) return
  try {
    const result = await resetSpecialAccountPassword(acc.id)
    await showTemporaryPassword(result.temporary_password)
  } catch (e) {
    await Swal.fire({ icon: 'error', title: 'รีเซ็ตไม่สำเร็จ', text: errorText(e) })
  }
}

async function removeAccount(acc: SpecialAccount) {
  const res = await Swal.fire({
    icon: 'warning',
    title: `ลบบัญชี "${acc.full_name || acc.username}"?`,
    text: 'บัญชีจะถูกระงับถาวร (ไม่สามารถเข้าสู่ระบบได้อีก)',
    showCancelButton: true,
    confirmButtonText: 'ลบบัญชี',
    confirmButtonColor: BRAND,
    cancelButtonText: 'ยกเลิก',
  })
  if (!res.isConfirmed) return
  try {
    await deleteSpecialAccount(acc.id)
    await Swal.fire({ icon: 'success', title: 'ลบบัญชีแล้ว', timer: 1200, showConfirmButton: false })
    await load()
  } catch (e) {
    await Swal.fire({ icon: 'error', title: 'ลบไม่สำเร็จ', text: errorText(e) })
  }
}

const screenEmpty = computed(() => !isLoading.value && !hasError.value && items.value.length === 0)

onMounted(async () => {
  try {
    meta.value = await getSpecialAccountMeta()
  } catch {
    /* meta โหลดพลาด → ยังโหลด list ได้ แต่ filter role/checkbox ว่าง */
  }
  await load()
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- Toolbar -->
    <div class="flex items-center justify-between gap-3">
      <div class="relative flex-1 max-w-sm">
        <i class="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true"></i>
        <input
          v-model="q"
          type="search"
          placeholder="ค้นชื่อ / username / ตำแหน่ง"
          class="h-11 w-full rounded-control border border-line bg-surface pl-9 pr-3 text-sm text-ink-1 placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
          @keyup.enter="submitSearch"
          @change="submitSearch"
        />
      </div>
      <AppButton variant="primary" @click="openCreate">
        <template #icon><i class="bi bi-plus-lg" aria-hidden="true" /></template>
        เพิ่มบัญชีพิเศษ
      </AppButton>
    </div>

    <!-- Filters -->
    <div class="flex flex-wrap items-center gap-2">
      <AppChip
        label="ทั้งหมด"
        :active="statusFilter === ''"
        @click="changeStatus('')"
      />
      <AppChip
        label="ใช้งาน"
        :active="statusFilter === 'active'"
        @click="changeStatus('active')"
      />
      <AppChip
        label="ระงับ"
        :active="statusFilter === 'suspended'"
        @click="changeStatus('suspended')"
      />

      <select
        :value="roleFilter"
        class="ml-1 h-11 rounded-control border border-line bg-surface px-3 text-sm text-ink-1 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
        @change="changeRole(($event.target as HTMLSelectElement).value)"
      >
        <option value="">ทุกบทบาท</option>
        <option v-for="r in meta.roles" :key="r.role" :value="r.role">{{ r.label }}</option>
      </select>
    </div>

    <!-- List -->
    <AppCard :padded="false">
      <div v-if="isLoading" class="px-4 py-12 text-center">
        <i class="bi bi-arrow-repeat animate-spin text-3xl text-brand" aria-hidden="true"></i>
      </div>

      <AppEmptyState
        v-else-if="hasError"
        icon="bi-exclamation-triangle"
        title="โหลดรายการไม่สำเร็จ"
        description="ลองโหลดใหม่ หรือตรวจการเชื่อมต่อ"
      >
        <AppButton variant="secondary" @click="load">ลองใหม่</AppButton>
      </AppEmptyState>

      <AppEmptyState
        v-else-if="screenEmpty"
        icon="bi-person-badge"
        title="ยังไม่มีบัญชีพิเศษ"
        description="เพิ่มบัญชีครู / ผู้ดูแล / บุคลากร ที่ไม่ผูกกับระบบนักเรียน"
      >
        <AppButton variant="primary" @click="openCreate">เพิ่มบัญชีพิเศษ</AppButton>
      </AppEmptyState>

      <ul v-else class="divide-y divide-line">
        <li
          v-for="acc in items"
          :key="acc.id"
          class="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="truncate font-semibold text-ink-1">{{ acc.full_name || acc.username }}</span>
              <span
                class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                :class="statusTone(acc.special_status)"
              >
                <span class="h-1.5 w-1.5 rounded-full" :class="statusDot(acc.special_status)" aria-hidden="true" />
                {{ SPECIAL_STATUS_LABELS[acc.special_status] }}
              </span>
            </div>
            <p class="mt-0.5 truncate text-[13px] text-ink-2">
              {{ acc.username }} · {{ roleLabel(acc.special_role) }}
              <span v-if="acc.title_position"> · {{ acc.title_position }}</span>
            </p>
            <p v-if="acc.special_permissions.length" class="mt-0.5 text-xs text-ink-3">
              สิทธิ์เสริม: {{ acc.special_permissions.join(', ') }}
            </p>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-1">
            <AppButton variant="secondary" size="sm" @click="openEdit(acc)">แก้ไข</AppButton>
            <AppButton
              :variant="acc.special_status === 'active' ? 'text' : 'secondary'"
              size="sm"
              @click="toggleStatus(acc)"
            >
              {{ acc.special_status === 'active' ? 'ระงับ' : 'เปิดใช้งาน' }}
            </AppButton>
            <AppButton variant="text" size="sm" @click="resetPassword(acc)">รีเซ็ตรหัส</AppButton>
            <AppButton variant="danger" size="sm" @click="removeAccount(acc)">ลบ</AppButton>
          </div>
        </li>
      </ul>
    </AppCard>

    <PaginationBar
      :total="total"
      :page="page"
      :page-size="PAGE_SIZE"
      :loading="isLoading"
      @page-change="changePage"
    />

    <!-- Modal สร้าง/แก้ไข -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="modalOpen"
          class="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 backdrop-blur-sm sm:items-center sm:p-4"
          @click.self="modalOpen = false"
        >
          <div class="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-sheet bg-surface p-5 sm:rounded-card">
            <h2 class="text-title-m font-bold text-ink-1">
              {{ modalMode === 'create' ? 'เพิ่มบัญชีพิเศษ' : 'แก้ไขบัญชีพิเศษ' }}
            </h2>

            <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label class="flex flex-col gap-1 text-sm text-ink-2 sm:col-span-2">
                ชื่อผู้ใช้ *
                <input
                  v-model="form.username"
                  :disabled="modalMode === 'edit'"
                  class="h-11 rounded-control border border-line bg-canvas px-3 text-sm text-ink-1 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-50"
                />
              </label>
              <label class="flex flex-col gap-1 text-sm text-ink-2 sm:col-span-2">
                ชื่อ-นามสกุล *
                <input
                  v-model="form.full_name"
                  class="h-11 rounded-control border border-line bg-canvas px-3 text-sm text-ink-1 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </label>
              <label class="flex flex-col gap-1 text-sm text-ink-2">
                ตำแหน่ง
                <input
                  v-model="form.title_position"
                  placeholder="เช่น ครูที่ปรึกษาสภา"
                  class="h-11 rounded-control border border-line bg-canvas px-3 text-sm text-ink-1 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </label>
              <label class="flex flex-col gap-1 text-sm text-ink-2">
                บทบาท *
                <select
                  v-model="form.special_role"
                  class="h-11 rounded-control border border-line bg-canvas px-3 text-sm text-ink-1 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                >
                  <option v-for="r in meta.roles" :key="r.role" :value="r.role">{{ r.label }}</option>
                </select>
              </label>
              <label class="flex flex-col gap-1 text-sm text-ink-2">
                อีเมล
                <input
                  v-model="form.email"
                  type="email"
                  class="h-11 rounded-control border border-line bg-canvas px-3 text-sm text-ink-1 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </label>
              <label class="flex flex-col gap-1 text-sm text-ink-2">
                เบอร์โทร
                <input
                  v-model="form.phone_number"
                  class="h-11 rounded-control border border-line bg-canvas px-3 text-sm text-ink-1 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </label>
              <label v-if="modalMode === 'create'" class="flex flex-col gap-1 text-sm text-ink-2 sm:col-span-2">
                รหัสผ่าน (ว่าง = สุ่มรหัสชั่วคราวให้)
                <input
                  v-model="form.password"
                  type="text"
                  class="h-11 rounded-control border border-line bg-canvas px-3 text-sm text-ink-1 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </label>
            </div>

            <div class="mt-4">
              <p class="text-sm text-ink-2">สิทธิ์เสริมรายบุคคล</p>
              <div class="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                <label
                  v-for="p in meta.permissions"
                  :key="p.permission"
                  class="flex items-center gap-2 rounded-control px-2 py-1.5 text-[13px] text-ink-1 hover:bg-canvas"
                >
                  <input
                    type="checkbox"
                    :checked="form.special_permissions.includes(p.permission)"
                    class="h-4 w-4 accent-brand"
                    @change="togglePermission(p.permission)"
                  />
                  {{ p.label }}
                </label>
              </div>
            </div>

            <div class="mt-5 flex justify-end gap-2">
              <AppButton variant="secondary" :disabled="saving" @click="modalOpen = false">ยกเลิก</AppButton>
              <AppButton variant="primary" :loading="saving" @click="submitForm">
                {{ modalMode === 'create' ? 'สร้างบัญชี' : 'บันทึก' }}
              </AppButton>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
