<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { getAuditLogOptions, listAuditLogs } from '@/services/audit'
import type { AuditLogOptions, AuditLogFilters, AuditLogItem } from '@/types/audit'
import { fmtDateTimeSec } from '@/datetime'
import { useSchoolAction } from './schoolOperations'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
const showFilters = ref(false)
const options = ref<AuditLogOptions>(),
  items = ref<AuditLogItem[]>([]),
  cursor = ref<string | null>(null)
const draft = ref<AuditLogFilters>({}),
  filters = ref<AuditLogFilters>({}),
  detail = ref<AuditLogItem | null>(null)
const fields = {
  service_name: 'บริการ',
  action: 'การกระทำ',
  entity_type: 'ประเภทข้อมูล',
  status: 'สถานะ',
} as const
const keys = {
  service_name: 'service_names',
  action: 'actions',
  entity_type: 'entity_types',
  status: 'statuses',
} as const
const { busy, error, run } = useSchoolAction()
const failedMore = ref(false)
async function load(more = false) {
  failedMore.value = more
  if (!more) {
    cursor.value = null
    items.value = []
    filters.value = { ...draft.value }
  }
  if (!options.value)
    options.value =
      import.meta.env.VITE_UI_FIXTURE === '1'
        ? (await import('@/v2/fixtures/academicReference')).auditOptions
        : await getAuditLogOptions()
  const page =
    import.meta.env.VITE_UI_FIXTURE === '1'
      ? (await import('@/v2/fixtures/academicReference')).auditPage
      : await listAuditLogs({
          ...filters.value,
          cursor: more ? (cursor.value ?? undefined) : undefined,
        })
  items.value = more ? [...items.value, ...page.items] : page.items
  cursor.value = page.has_more ? page.next_cursor : null
}
onMounted(() => run(() => load()))
</script>
<template>
  <PvTitleBar title="บันทึกการทำงาน"
    ><PvButton
      icon="tune"
      aria-label="ตัวกรอง"
      variant="plain"
      @click="showFilters = !showFilters" /></PvTitleBar
  ><PvPaper
    ><section v-if="showFilters">
      <form @submit.prevent="run(() => load())">
        <fieldset :disabled="busy">
          <label>คำค้น<input v-model.trim="draft.q" /></label>
          <label v-for="(label, key) in fields" :key="key"
            >{{ label
            }}<select v-model="draft[key]">
              <option value="">ทั้งหมด</option>
              <option v-for="o in options?.[keys[key]]" :key="o">{{ o }}</option>
            </select></label
          >
          <label>รหัสข้อมูล<input v-model.trim="draft.entity_id" /></label
          ><label>ตั้งแต่<input v-model="draft.date_from" type="date" /></label
          ><label>ถึง<input v-model="draft.date_to" type="date" /></label
          ><PvButton type="submit">ค้นหา</PvButton>
        </fieldset>
      </form>
    </section>
    <PvEmpty
      v-if="error"
      mode="error"
      :message="error"
      @retry="run(() => load(failedMore))"
    /><PvEmpty v-else-if="busy" mode="loading" message="กำลังอ่านบันทึก…" /><PvEmpty
      v-else-if="!items.length"
      message="ไม่พบบันทึกตามตัวกรอง"
    />
    <button v-for="i in items" :key="i.id" class="line row wide" @click="detail = i">
      <span class="badge"><PvIcon name="time" /></span
      ><span class="grow"
        ><b>{{ i.action }}</b
        ><small
          >{{ i.actor_name || i.actor_identifier }} · {{ fmtDateTimeSec(i.created_at) }} ·
          {{ i.status }}</small
        ></span
      >
    </button>
    <PvButton v-if="cursor" :disabled="busy" @click="run(() => load(true))"
      >โหลดเพิ่มเติม</PvButton
    ></PvPaper
  >
  <PvSheet :model-value="!!detail" title="รายละเอียดบันทึก" @update:model-value="detail = null"
    ><template v-if="detail"
      ><p>
        {{ detail.service_name }} · {{ detail.action }} · {{ detail.entity_type }} #{{
          detail.entity_id
        }}
      </p>
      <p>{{ detail.endpoint_or_command }} · {{ detail.trace_id }}</p>
      <p>{{ detail.error_detail }}</p>
      <h3>ก่อนเปลี่ยน</h3>
      <pre>{{ JSON.stringify(detail.old_values, null, 2) }}</pre>
      <h3>หลังเปลี่ยน</h3>
      <pre>{{ JSON.stringify(detail.new_values, null, 2) }}</pre>
    </template></PvSheet
  >
</template>
<style scoped>
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
