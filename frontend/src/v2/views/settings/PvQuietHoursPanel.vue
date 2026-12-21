<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getQuietHours, updateQuietHours } from '@/services/settings'
import { useAuthStore } from '@/stores/auth'
import {
  QUIET_HOURS_DEFAULT_END,
  QUIET_HOURS_DEFAULT_START,
  QUIET_HOURS_PRESETS,
} from '@/types/quietHours'
import PvChip from '@/v2/primitives/PvChip.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSwitchLine from '@/v2/primitives/PvSwitchLine.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { FIXTURE_QUIET_HOURS } from '@/v2/fixtures/notificationsReference'

const auth = useAuthStore()
const { showToast } = usePvToast()
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

const enabled = ref(false)
const start = ref(QUIET_HOURS_DEFAULT_START)
const end = ref(QUIET_HOURS_DEFAULT_END)
const updatedAt = ref<string | null>(null)
const loading = ref(!isFixture)
const loadError = ref('')
const saving = ref(false)
const saveError = ref('')

const canEdit = isFixture || auth.hasPermission('MANAGE_SETTINGS')

async function load() {
  if (isFixture) {
    enabled.value = FIXTURE_QUIET_HOURS.enabled
    start.value = FIXTURE_QUIET_HOURS.start
    end.value = FIXTURE_QUIET_HOURS.end
    updatedAt.value = FIXTURE_QUIET_HOURS.updated_at
    loading.value = false
    return
  }

  loading.value = true
  loadError.value = ''
  try {
    const qh = await getQuietHours()
    enabled.value = qh.enabled
    start.value = qh.start || QUIET_HOURS_DEFAULT_START
    end.value = qh.end || QUIET_HOURS_DEFAULT_END
    updatedAt.value = qh.updated_at
  } catch {
    loadError.value = 'โหลดช่วงเวลาไม่ส่งการแจ้งเตือนไม่สำเร็จ'
  } finally {
    loading.value = false
  }
}

onMounted(() => void load())

function applyPreset(s: string, e: string) {
  start.value = s
  end.value = e
}

async function save() {
  if (!canEdit || saving.value) return
  saveError.value = ''
  if (!start.value || !end.value) {
    saveError.value = 'กรุณาระบุเวลาเริ่มต้นและสิ้นสุด'
    return
  }
  if (enabled.value && start.value === end.value) {
    saveError.value = 'เวลาเริ่มและเวลาสิ้นสุดต้องไม่ตรงกัน'
    return
  }

  if (isFixture) {
    showToast('บันทึกแล้ว')
    return
  }

  saving.value = true
  try {
    const saved = await updateQuietHours({
      enabled: enabled.value,
      start: start.value,
      end: end.value,
    })
    enabled.value = saved.enabled
    start.value = saved.start
    end.value = saved.end
    updatedAt.value = saved.updated_at
    showToast('บันทึกช่วงเงียบแล้ว')
  } catch (err) {
    const rec = err as { response?: { data?: { detail?: unknown } }; message?: unknown }
    const detail = rec?.response?.data?.detail
    saveError.value =
      typeof detail === 'string' && detail.trim()
        ? detail
        : 'บันทึกช่วงเงียบไม่สำเร็จ กรุณาลองใหม่'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="paper narrow">
    <div v-if="loading" role="status">
      <p class="muted">กำลังโหลดตั้งค่าช่วงเงียบ…</p>
    </div>

    <div v-else-if="loadError" role="alert">
      <PvNote variant="private">{{ loadError }}</PvNote>
      <button type="button" class="light space" @click="load">ลองใหม่</button>
    </div>

    <template v-else>
      <PvSwitchLine
        id="quiet"
        v-model="enabled"
        title="ช่วงเวลาไม่ส่งการแจ้งเตือน"
        subtitle="ระดับโรงเรียน · รองรับช่วงข้ามคืน"
        :disabled="!canEdit || saving"
      />

      <div class="row pv-qh-times">
        <div class="grow">
          <PvField
            id="qFrom"
            v-model="start"
            label="เริ่มเวลา"
            kind="time"
            :disabled="!canEdit || saving"
          />
        </div>
        <div class="grow">
          <PvField
            id="qTo"
            v-model="end"
            label="สิ้นสุด"
            kind="time"
            :disabled="!canEdit || saving"
          />
        </div>
      </div>

      <div v-if="!isFixture && canEdit" class="row wrap pv-qh-presets">
        <PvChip
          v-for="p in QUIET_HOURS_PRESETS"
          :key="p.label"
          :active="start === p.start && end === p.end"
          @click="applyPreset(p.start, p.end)"
        >
          {{ p.label }}
        </PvChip>
      </div>

      <PvNote>
        {{
          isFixture
            ? 'ตัวอย่างนี้แสดงค่าที่ตั้งไว้ในหน้าตั้งค่าของนักเรียน ไม่มีการส่งการแจ้งเตือนจริง'
            : updatedAt
              ? 'ช่วงเงียบมีผลเฉพาะการแจ้งเตือน Push ระดับโรงเรียน (เวลาไทย) รายการในกระดิ่งยังเปิดดูได้'
              : 'โรงเรียนยังไม่เคยตั้งค่าช่วงเงียบ (แสดงค่าเริ่มต้น 22:00–06:00)'
        }}
      </PvNote>

      <PvNote v-if="saveError" variant="private">{{ saveError }}</PvNote>

      <button
        v-if="canEdit"
        type="button"
        class="primary"
        :disabled="saving"
        data-testid="save-quiet-hours-btn"
        @click="save"
      >
        {{ saving ? 'กำลังบันทึก…' : 'บันทึกช่วงเงียบ' }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.pv-qh-times {
  gap: 12px;
}

.pv-qh-presets {
  gap: 6px;
  margin-top: 10px;
}
</style>
