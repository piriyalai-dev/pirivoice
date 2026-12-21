<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { getMyProfile, updateMyProfile } from '@/services/profile'
import { deleteMedia, uploadMedia } from '@/services/media'
import { compressImages } from '@/utils/imageCompress'
import type { ApiError } from '@/services/api'
import type { MediaImage } from '@/types/media'
import { useAuthStore } from '@/stores/auth'
import { absoluteMediaUrl } from '@/utils/media'
import { usePvToast } from '@/v2/composables/usePvToast'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvAvatar from '@/v2/icons/PvAvatar.vue'
import { buildProfilePatch, type ProfileFormValues } from './profileForm'

const EMPTY_FORM: ProfileFormValues = {
  prefix: '',
  first_name: '',
  last_name: '',
  nickname: '',
  phone_number: '',
  email: '',
}

const router = useRouter()
const authStore = useAuthStore()
const { showToast } = usePvToast()

const isLoading = ref(true)
const loadError = ref(false)
const isSpecialAccount = ref(false)
const isSaving = ref(false)
const savedOk = ref(false)
const formError = ref('')

const baseline = ref<ProfileFormValues>({ ...EMPTY_FORM })
const form = ref<ProfileFormValues>({ ...EMPTY_FORM })

const currentAvatar = ref<MediaImage | null>(null)
const avatarBusy = ref(false)
const confirmRemoveAvatarOpen = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)

const draftKey = computed(() => `pv_profile_edit_draft_${authStore.user?.id ?? 'anon'}`)

const isDirty = computed(() => {
  if (isLoading.value || loadError.value || isSpecialAccount.value) return false
  return Object.keys(buildProfilePatch(baseline.value, form.value)).length > 0
})

const avatarUrl = computed(() => {
  const av = currentAvatar.value ?? authStore.user?.avatar
  return av ? absoluteMediaUrl(av.thumb_url) : null
})

function saveDraft() {
  try {
    if (isDirty.value) {
      sessionStorage.setItem(draftKey.value, JSON.stringify(form.value))
    } else {
      sessionStorage.removeItem(draftKey.value)
    }
  } catch {
    /* ignore storage quota */
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(draftKey.value)
  } catch {
    /* ignore */
  }
}

watch(form, saveDraft, { deep: true })

async function loadProfile() {
  isLoading.value = true
  loadError.value = false
  isSpecialAccount.value = false
  formError.value = ''

  if (authStore.user?.account_type === 'special') {
    isSpecialAccount.value = true
    currentAvatar.value = authStore.user.avatar ?? null
    isLoading.value = false
    return
  }

  try {
    const p = await getMyProfile({ fresh: true })
    const loaded: ProfileFormValues = {
      prefix: p.prefix || '',
      first_name: p.first_name || '',
      last_name: p.last_name || '',
      nickname: p.nickname || '',
      phone_number: p.phone_number || '',
      email: p.email || '',
    }
    baseline.value = { ...loaded }
    form.value = { ...loaded }
    currentAvatar.value = p.avatar ?? null

    try {
      const raw = sessionStorage.getItem(draftKey.value)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProfileFormValues>
        form.value = {
          prefix: typeof parsed.prefix === 'string' ? parsed.prefix : loaded.prefix,
          first_name: typeof parsed.first_name === 'string' ? parsed.first_name : loaded.first_name,
          last_name: typeof parsed.last_name === 'string' ? parsed.last_name : loaded.last_name,
          nickname: typeof parsed.nickname === 'string' ? parsed.nickname : loaded.nickname,
          phone_number: typeof parsed.phone_number === 'string' ? parsed.phone_number : loaded.phone_number,
          email: typeof parsed.email === 'string' ? parsed.email : loaded.email,
        }
      }
    } catch {
      /* ignore invalid draft */
    }
  } catch (err: unknown) {
    if ((err as ApiError)?.status === 404) {
      isSpecialAccount.value = true
      currentAvatar.value = authStore.user?.avatar ?? null
    } else {
      loadError.value = true
    }
  } finally {
    isLoading.value = false
  }
}

async function onAvatarFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const uid = authStore.user?.id
  if (!file || !uid || avatarBusy.value) return

  avatarBusy.value = true
  formError.value = ''
  try {
    const prepared = await compressImages([file])
    const res = await uploadMedia('user', uid, prepared)
    currentAvatar.value = res.items[0] ?? null
    await authStore.loadMe().catch(() => {})
    showToast('เปลี่ยนรูปโปรไฟล์แล้ว')
  } catch (err: unknown) {
    formError.value = err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปโปรไฟล์ได้'
  } finally {
    avatarBusy.value = false
  }
}

async function confirmRemoveAvatar() {
  const uid = authStore.user?.id
  const av = currentAvatar.value
  confirmRemoveAvatarOpen.value = false
  if (!uid || !av || avatarBusy.value) return

  avatarBusy.value = true
  formError.value = ''
  try {
    await deleteMedia('user', uid, av.id)
    currentAvatar.value = null
    await authStore.loadMe().catch(() => {})
    showToast('ลบรูปโปรไฟล์แล้ว')
  } catch (err: unknown) {
    formError.value = err instanceof Error ? err.message : 'ไม่สามารถลบรูปโปรไฟล์ได้'
  } finally {
    avatarBusy.value = false
  }
}

async function saveProfile() {
  formError.value = ''
  if (!form.value.first_name.trim() || !form.value.last_name.trim()) {
    formError.value = 'กรุณากรอกชื่อและนามสกุลให้ครบถ้วน'
    return
  }

  const patch = buildProfilePatch(baseline.value, form.value)
  if (Object.keys(patch).length === 0) {
    savedOk.value = true
    clearDraft()
    await router.push({ name: 'profile' })
    return
  }

  isSaving.value = true
  try {
    await updateMyProfile(patch)
    await authStore.loadMe().catch(() => {})
    savedOk.value = true
    clearDraft()
    showToast('บันทึกโปรไฟล์แล้ว')
    await router.push({ name: 'profile' })
  } catch (err: unknown) {
    formError.value = err instanceof Error ? err.message : 'ไม่สามารถบันทึกโปรไฟล์ได้'
  } finally {
    isSaving.value = false
  }
}

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (isDirty.value && !savedOk.value) {
    e.preventDefault()
    e.returnValue = ''
  }
}

onBeforeRouteLeave(() => {
  if (savedOk.value || !isDirty.value) return true
  return window.confirm('คุณมีการแก้ไขที่ยังไม่ได้บันทึก ต้องการออกจากหน้านี้หรือไม่?')
})

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
  void loadProfile()
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<template>
  <section class="pv-profile-edit">
    <PvTitleBar title="แก้ไขโปรไฟล์">
      <PvButton variant="light" icon="back" @click="router.push({ name: 'profile' })">
        บัญชีของฉัน
      </PvButton>
    </PvTitleBar>

    <PvEmpty v-if="isLoading" mode="loading" message="กำลังโหลดข้อมูลโปรไฟล์..." />
    <PvEmpty v-else-if="loadError" mode="error" message="ไม่สามารถโหลดข้อมูลโปรไฟล์ได้" @retry="loadProfile" />

    <template v-else>
      <PvNote v-if="formError" role="alert" class="pv-err-note">{{ formError }}</PvNote>

      <PvPaper>
        <p class="label">รูปโปรไฟล์ (ไม่บังคับ)</p>
        <div class="row pv-avatar-row">
          <PvAvatar
            :name="authStore.displayName || 'ผู้ใช้'"
            :src="avatarUrl"
          />
          <div class="grow">
            <p class="muted pv-avatar-hint">
              {{ currentAvatar ? 'เลือกรูปใหม่เพื่อแทนที่รูปเดิม' : 'ยังไม่มีรูปประจำตัว' }}
            </p>
            <div class="row pv-avatar-actions">
              <input
                ref="fileInputRef"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="pv-hidden-file"
                @change="onAvatarFileChange"
              />
              <PvButton
                variant="light"
                icon="photo"
                :disabled="avatarBusy"
                @click="fileInputRef?.click()"
              >
                {{ avatarBusy ? 'กำลังอัปโหลด...' : currentAvatar ? 'เปลี่ยนรูป' : 'อัปโหลดรูป' }}
              </PvButton>
              <PvButton
                v-if="currentAvatar"
                variant="textbtn"
                red
                :disabled="avatarBusy"
                @click="confirmRemoveAvatarOpen = true"
              >
                ลบรูป
              </PvButton>
            </div>
          </div>
        </div>
      </PvPaper>

      <PvNote v-if="isSpecialAccount">
        บัญชีบุคลากร / พิเศษ ไม่สามารถแก้ไขชื่อ-สกุลผ่านหน้านี้ได้ หากต้องการเปลี่ยนข้อมูลกรุณาติดต่อผู้ดูแลระบบ
      </PvNote>

      <PvPaper v-else>
        <form class="pv-edit-form" @submit.prevent="saveProfile">
          <PvField
            id="profile-prefix"
            v-model="form.prefix"
            label="คำนำหน้า"
            placeholder="เช่น นาย / นางสาว"
            :disabled="isSaving"
          />
          <PvField
            id="profile-first-name"
            v-model="form.first_name"
            label="ชื่อจริง"
            placeholder="กรอกชื่อจริง"
            :disabled="isSaving"
          />
          <PvField
            id="profile-last-name"
            v-model="form.last_name"
            label="นามสกุล"
            placeholder="กรอกนามสกุล"
            :disabled="isSaving"
          />
          <PvField
            id="profile-nickname"
            v-model="form.nickname"
            label="ชื่อเล่น"
            :maxlength="28"
            :disabled="isSaving"
          />
          <PvField
            id="profile-phone"
            v-model="form.phone_number"
            label="เบอร์โทรศัพท์"
            placeholder="08xxxxxxxx"
            :disabled="isSaving"
          />
          <PvField
            id="profile-email"
            v-model="form.email"
            label="อีเมล"
            placeholder="name@example.com"
            :disabled="isSaving"
          />

          <div class="row pv-form-actions">
            <PvButton variant="light" @click="router.push({ name: 'profile' })">
              ยกเลิก
            </PvButton>
            <PvButton type="submit" variant="primary" grow :disabled="isSaving">
              {{ isSaving ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง' }}
            </PvButton>
          </div>
        </form>
      </PvPaper>
    </template>

    <PvSheet v-model="confirmRemoveAvatarOpen" title="ลบรูปโปรไฟล์">
      <PvNote>รูปโปรไฟล์จะถูกลบออกทันที และระบบจะแสดงตัวอักษรย่อแทน</PvNote>
      <div class="row pv-sheet-actions">
        <PvButton variant="light" grow @click="confirmRemoveAvatarOpen = false">ยกเลิก</PvButton>
        <PvButton variant="primary" grow @click="confirmRemoveAvatar">ยืนยันลบรูป</PvButton>
      </div>
    </PvSheet>
  </section>
</template>

<style scoped>
.pv-profile-edit {
  display: grid;
  gap: 12px;
}
.pv-err-note {
  border-color: var(--pv-red);
  color: var(--pv-red);
}
.pv-avatar-row {
  gap: 14px;
  margin-top: 6px;
}
.pv-avatar-hint {
  margin: 0 0 8px;
}
.pv-avatar-actions {
  gap: 8px;
  flex-wrap: wrap;
}
.pv-hidden-file {
  display: none;
}
.pv-edit-form {
  display: grid;
  gap: 10px;
}
.pv-form-actions,
.pv-sheet-actions {
  margin-top: 10px;
  gap: 8px;
}
</style>
