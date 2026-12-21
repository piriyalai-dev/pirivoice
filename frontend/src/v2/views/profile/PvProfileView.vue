<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getMyProfile, updateMyProfile, type MyProfile } from '@/services/profile'
import { getMyStats } from '@/services/me'
import type { ApiError } from '@/services/api'
import type { PersonalStats } from '@/types/me'
import { useAuthStore } from '@/stores/auth'
import { roleLabel as roleLabelOf } from '@/constants/roles'
import { absoluteMediaUrl } from '@/utils/media'
import { usePvToast } from '@/v2/composables/usePvToast'
import { installDiagnostics, installHint, installNow } from '@/pwa'
import { getFixtureIdentity, isFixtureMode } from '@/v2/fixtures/referenceAdapter'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvAvatar from '@/v2/icons/PvAvatar.vue'

const router = useRouter()
const authStore = useAuthStore()
const { showToast } = usePvToast()

const profile = ref<MyProfile | null>(null)
const isSpecialFallback = ref(false)
const isLoading = ref(true)
const hasError = ref(false)

const nickname = ref('')
const savingNickname = ref(false)
const nicknameError = ref('')

const stats = ref<PersonalStats | null>(null)
const statsLoading = ref(false)
const statsError = ref(false)
const installingPwa = ref(false)

const fixtureIdentity = computed(() =>
  import.meta.env.VITE_UI_FIXTURE === '1' && isFixtureMode
    ? getFixtureIdentity(null)
    : null,
)

const displayName = computed(() => {
  if (fixtureIdentity.value) return fixtureIdentity.value.displayName
  const p = profile.value
  if (p) {
    return (
      [p.prefix, p.first_name, p.last_name].filter(Boolean).join(' ').trim() ||
      p.full_name ||
      p.username
    )
  }
  const u = authStore.user
  return u?.full_name || u?.first_name || u?.username || 'ผู้ใช้งาน'
})

const subtitle = computed(() => {
  if (fixtureIdentity.value) {
    return `${fixtureIdentity.value.roleLabel} · ${fixtureIdentity.value.scopeSubtitle}`
  }
  const p = profile.value
  if (p) {
    const role = roleLabelOf(p.class_role) || 'สมาชิก'
    return `${p.room_code || role} · ${p.student_id || p.username}`
  }
  const u = authStore.user
  const pos = u?.title_position || (u?.is_admin ? 'ผู้ดูแลระบบ' : 'บัญชีบุคลากร')
  return `${pos} · ${u?.username || ''}`
})

const avatarUrl = computed(() => {
  if (fixtureIdentity.value) return null
  const av = profile.value?.avatar ?? authStore.user?.avatar
  return av ? absoluteMediaUrl(av.thumb_url) : null
})

const avatarVariant = computed(() => fixtureIdentity.value?.avatarVariant ?? null)

const infoRows = computed(() => {
  const p = profile.value
  if (!p) {
    const u = authStore.user
    if (!u) return []
    return [
      { label: 'ชื่อผู้ใช้', value: u.username },
      {
        label: 'ประเภทบัญชี',
        value:
          u.account_type === 'special' || isSpecialFallback.value
            ? 'บัญชีบุคลากร / พิเศษ'
            : 'สมาชิก',
      },
      { label: 'ตำแหน่ง', value: u.title_position || (u.is_admin ? 'ผู้ดูแลระบบ' : '-') },
    ]
  }
  return [
    { label: 'รหัสนักเรียน', value: p.student_id },
    { label: 'เลขที่', value: p.student_no ? String(p.student_no) : '-' },
    { label: 'ห้องเรียน', value: p.room_code ? `${p.room_code}${p.level ? ` (${p.level})` : ''}` : '-' },
    { label: 'เบอร์โทร', value: p.phone_number || '-' },
    { label: 'อีเมล', value: p.email || '-' },
  ]
})

async function loadProfile() {
  if (isFixtureMode) {
    isLoading.value = false
    nickname.value = fixtureIdentity.value?.displayName ?? 'เมฆ'
    return
  }

  isLoading.value = true
  hasError.value = false
  isSpecialFallback.value = false

  if (authStore.user?.account_type === 'special') {
    isSpecialFallback.value = true
    isLoading.value = false
    return
  }

  try {
    const res = await getMyProfile()
    profile.value = res
    nickname.value = res.nickname || res.first_name || res.username || ''
  } catch (err: unknown) {
    if ((err as ApiError)?.status === 404) {
      isSpecialFallback.value = true
      profile.value = null
    } else {
      hasError.value = true
    }
  } finally {
    isLoading.value = false
  }
}

async function loadStats() {
  if (isFixtureMode) return
  statsLoading.value = true
  statsError.value = false
  try {
    stats.value = await getMyStats()
  } catch {
    statsError.value = true
  } finally {
    statsLoading.value = false
  }
}

async function saveNickname() {
  nicknameError.value = ''
  const next = nickname.value.trim()
  if (!next) {
    nicknameError.value = 'กรุณากรอกชื่อเล่น'
    return
  }
  if (isFixtureMode) {
    showToast('อัปเดตชื่อเล่นจำลองแล้ว')
    return
  }
  if (isSpecialFallback.value) return

  savingNickname.value = true
  try {
    const updated = await updateMyProfile({ nickname: next })
    profile.value = updated
    await authStore.loadMe().catch(() => {})
    showToast('บันทึกชื่อเล่นแล้ว')
  } catch (e: unknown) {
    nicknameError.value = e instanceof Error ? e.message : 'ไม่สามารถบันทึกชื่อเล่นได้'
  } finally {
    savingNickname.value = false
  }
}

async function onInstallPwa() {
  if (installingPwa.value) return
  installingPwa.value = true
  try {
    const outcome = await installNow()
    if (outcome === 'accepted') {
      showToast('ติดตั้ง PIRIvoice เรียบร้อยแล้ว')
    }
  } finally {
    installingPwa.value = false
  }
}

function onLogout() {
  authStore.logout()
  void router.replace({ name: 'login' })
}

function closeSheet() {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push({ name: 'home' })
  }
}

onMounted(() => {
  void loadProfile()
  void loadStats()
})
</script>

<template>
  <PvSheet
    :model-value="true"
    title="บัญชีของฉัน"
    @update:model-value="(open) => { if (!open) closeSheet() }"
  >
    <PvEmpty v-if="isLoading" mode="loading" message="กำลังโหลดข้อมูลบัญชี..." />
    <PvEmpty v-else-if="hasError" mode="error" message="ไม่สามารถโหลดโปรไฟล์ได้ในขณะนี้" @retry="loadProfile" />

    <template v-else>
      <div class="row pv-account-head">
        <PvAvatar
          :name="displayName"
          :src="avatarUrl"
          :variant="avatarVariant"
        />
        <div class="grow">
          <h2>{{ displayName }}</h2>
          <small class="muted">{{ subtitle }}</small>
        </div>
      </div>

      <template v-if="!isSpecialFallback">
        <PvField
          id="nickname"
          v-model="nickname"
          :label="isFixtureMode ? 'ชื่อเล่นในโปรไฟล์ตัวอย่าง' : 'ชื่อเล่น'"
          :maxlength="28"
          :disabled="savingNickname"
        />
        <PvNote v-if="nicknameError" class="pv-nick-err">{{ nicknameError }}</PvNote>
        <PvButton
          variant="light"
          wide
          class="space"
          :disabled="savingNickname"
          @click="saveNickname"
        >
          {{ savingNickname ? 'กำลังบันทึก...' : 'บันทึกชื่อเล่น' }}
        </PvButton>
        <PvNote>การแก้ชื่อเล่นไม่มีผลต่อชื่อผู้แจ้งและชื่อที่แสดงในความคิดเห็น</PvNote>
      </template>

      <PvLinkRow
        icon="tune"
        title="ตั้งค่าการแจ้งเตือน"
        subtitle="เลือกกลุ่มแจ้งเตือน"
        @click="router.push({ name: 'settings' })"
      />
      <PvLinkRow
        icon="lock"
        title="บัญชีและรหัสผ่าน"
        subtitle="เปลี่ยนรหัสผ่านเข้าสู่ระบบ"
        @click="router.push({ name: 'profile-password' })"
      />
      <PvLinkRow
        v-if="!isFixtureMode"
        icon="edit"
        title="แก้ไขโปรไฟล์และรูปประจำตัว"
        subtitle="ข้อมูลติดต่อและรูปโปรไฟล์"
        @click="router.push({ name: 'profile-edit' })"
      />
      <PvLinkRow
        v-if="!isFixtureMode"
        icon="time"
        title="กิจกรรมของฉัน"
        subtitle="เรื่องที่แจ้ง โหวต และที่บันทึกไว้"
        @click="router.push({ name: 'my-activity' })"
      />

      <template v-if="!isFixtureMode">
        <div class="pv-section-block">
          <p class="label">ข้อมูลบัญชี</p>
          <div class="paper pv-info-box">
            <div v-for="row in infoRows" :key="row.label" class="line row">
              <span class="muted grow">{{ row.label }}</span>
              <b>{{ row.value }}</b>
            </div>
          </div>
        </div>

        <div class="pv-section-block">
          <p class="label">สถิติของฉัน</p>
          <PvEmpty v-if="statsLoading" mode="loading" message="กำลังโหลดสถิติ..." />
          <PvEmpty v-else-if="statsError" mode="error" message="ไม่สามารถโหลดสถิติได้" @retry="loadStats" />
          <div v-else-if="stats" class="metricrow pv-mini-metrics">
            <div class="metric">
              <b>{{ stats.total_reported }}</b>
              <small>เรื่องที่แจ้ง</small>
            </div>
            <div class="metric">
              <b>{{ stats.resolved_count }}</b>
              <small>แก้ไขแล้ว</small>
            </div>
            <div class="metric">
              <b>{{ stats.in_progress_count }}</b>
              <small>กำลังดำเนินการ</small>
            </div>
            <div class="metric">
              <b>{{ stats.votes_cast }}</b>
              <small>ร่วมโหวต</small>
            </div>
          </div>
        </div>

        <div class="pv-section-block">
          <div class="row pv-pwa-head">
            <p class="label grow">การติดตั้งแอป (PWA)</p>
            <PvButton
              v-if="installDiagnostics.promptReady && !installDiagnostics.standalone"
              variant="ic"
              icon="download"
              aria-label="ติดตั้งแอปลงเครื่อง"
              title="ติดตั้งแอปลงเครื่อง"
              data-testid="profile-install-pwa-btn"
              :disabled="installingPwa"
              @click="onInstallPwa"
            />
          </div>
          <PvNote>{{ installHint }}</PvNote>
        </div>

        <PvButton
          variant="primary"
          icon="out"
          wide
          class="pv-logout-btn"
          data-testid="profile-logout-btn"
          @click="onLogout"
        >
          ออกจากระบบ
        </PvButton>
      </template>
    </template>
  </PvSheet>
</template>

<style scoped>
.pv-account-head {
  gap: 12px;
  margin-bottom: 10px;
}
.pv-account-head h2 {
  margin: 0;
  font-size: 18px;
}
.pv-nick-err {
  margin-top: 8px;
  border-color: var(--pv-red);
  color: var(--pv-red);
}
.pv-section-block {
  margin-top: 14px;
}
.pv-info-box {
  padding: 4px 14px;
}
.pv-mini-metrics {
  grid-template-columns: repeat(2, 1fr);
}
.pv-pwa-head {
  align-items: center;
  margin-bottom: 4px;
}
.pv-pwa-head .label {
  margin: 0;
}
.pv-logout-btn {
  margin-top: 16px;
}
</style>
