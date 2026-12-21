<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as monitor from '@/services/monitor'
import { usePolling } from '@/composables/usePolling'
import type { MonitorWindow } from '@/types/monitor'
import PvTabs from '@/v2/primitives/PvTabs.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
const route = useRoute(),
  router = useRouter()
const tabs = ['host', 'docker', 'apm', 'db', 'jobs'] as const
const ranges: MonitorWindow[] = ['15m', '1h', '24h', '7d', '30d']
const tab = computed(() => tabs.find((t) => t === route.query.tab) ?? 'host')
const range = computed(() => ranges.find((w) => w === route.query.range) ?? '1h')
const container = computed(() =>
  typeof route.query.container === 'string' ? route.query.container : '',
)
function setQuery(key: string, value?: string) {
  void router.replace({ query: { ...route.query, [key]: value } })
}
const core = ref(false)
async function fetchTab() {
  const w = range.value
  switch (tab.value) {
    case 'host':
      return {
        ภาพรวม: await monitor.getMonitorHealth(),
        เครื่อง: await monitor.getMonitorSnapshot(),
        ข้อมูลเครื่อง: await monitor.getMonitorHostInfo(),
        แนวโน้ม: await monitor.getMonitorHostSeries(w, core.value),
      }
    case 'docker':
      return {
        คอนเทนเนอร์: await monitor.getMonitorContainers(),
        พื้นที่: await monitor.getMonitorStorage(),
        เหตุการณ์: await monitor.getMonitorEvents(w),
      }
    case 'apm':
      return {
        ประสิทธิภาพ: await monitor.getMonitorApm(w),
        คำขอช้า: await monitor.getMonitorSlowRequests(w),
        การเข้าถึง: await monitor.getMonitorTraffic(w),
      }
    case 'db':
      return { ฐานข้อมูล: await monitor.getMonitorDb(w) }
    case 'jobs':
      return {
        การวินิจฉัย: await monitor.getMonitorDiagnostics(),
        สำรองข้อมูล: await monitor.getMonitorBackups(),
        ปลายทาง: await monitor.getMonitorProbes(),
      }
  }
}
const signature = computed(() => [tab.value, range.value, core.value].join(':'))
const poll = usePolling({
  fetcher: async () => {
    const key = signature.value
    return { key, info: await fetchTab() }
  },
})
const data = computed(() =>
  poll.data.value?.key === signature.value ? poll.data.value.info : null,
)
const metrics = computed(() => {
  const d = data.value
  if (d?.ภาพรวม) {
    const h = d.ภาพรวม
    return {
      'CPU (%)': h.cpu_pct,
      'หน่วยความจำ (%)': h.mem_pct,
      'ดิสก์ (%)': h.disk_pct,
      'API p95 (ms)': h.api_p95_ms,
    }
  }
  if (d?.ประสิทธิภาพ) {
    const p = d.ประสิทธิภาพ
    return { คำขอ: p.requests, 'p95 (ms)': p.p95_ms, '4xx': p.errors_4xx, '5xx': p.errors_5xx }
  }
  if (d?.ฐานข้อมูล) {
    const db = d.ฐานข้อมูล
    return {
      การเชื่อมต่อ: db.connections.total,
      ทำงานอยู่: db.connections.active,
      ล็อก: db.locks.length,
      คำสั่งช้า: db.long_queries.length,
    }
  }
  if (d?.สำรองข้อมูล)
    return {
      สำรองข้อมูล: d.สำรองข้อมูล.items.length,
      จุดตรวจ: d.ปลายทาง.items.length,
      แจ้งเตือน: d.การวินิจฉัย.items.length,
    }
  return {}
})
const logs = ref(false),
  drawer = ref<unknown>(),
  drawerError = ref('')
let sequence = 0
async function loadDrawer() {
  const seq = ++sequence
  drawer.value = null
  drawerError.value = ''
  if (!container.value) return
  try {
    const response = logs.value
      ? await monitor.getMonitorContainerLogs(container.value)
      : await monitor.getMonitorContainerInspect(container.value)
    if (seq === sequence) drawer.value = response
  } catch (e) {
    if (seq === sequence) drawerError.value = String(e)
  }
}
watch([container, logs], loadDrawer, { immediate: true })
watch(signature, () => poll.refresh())
watch(poll.isFetching, (fetching) => {
  if (!fetching && poll.data.value && !data.value && !poll.failStreak.value) void poll.refresh()
})
onMounted(() => poll.start())
</script>
<template>
  <PvTitleBar title="สถานะเซิร์ฟเวอร์" /><PvTabs
    :items="['เครื่อง', 'Docker', 'APM', 'ฐานข้อมูล', 'งานระบบ']"
    :model-value="tabs.indexOf(tab)"
    @update:model-value="setQuery('tab', tabs[$event])"
  /><PvPaper
    ><label
      >ช่วงเวลา<select
        :value="range"
        @change="setQuery('range', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="w in ranges" :key="w">{{ w }}</option>
      </select></label
    ><label v-if="tab === 'host'"><input v-model="core" type="checkbox" />แยก CPU รายแกน</label
    ><PvButton @click="poll.isPaused.value ? poll.resume() : poll.pause()">{{
      poll.isPaused.value ? 'อ่านต่อ' : 'พักการอ่าน'
    }}</PvButton></PvPaper
  >
  <PvEmpty
    v-if="poll.error.value || poll.failStreak.value"
    mode="error"
    message="โหลดสถานะล่าสุดไม่สำเร็จ"
    @retry="poll.refresh"
  /><PvEmpty v-else-if="!data" mode="loading" message="กำลังอ่านสถานะ…" />
  <div v-if="data" class="metricrow">
    <div v-for="(v, k) in metrics" :key="k" class="metric">
      <small>{{ k }}</small
      ><strong>{{ v ?? '—' }}</strong>
    </div>
  </div>
  <PvPaper v-if="data?.ภาพรวม"
    ><h2>{{ data.ภาพรวม.status }} · {{ data.ภาพรวม.updated_at }}</h2>
    <p v-if="data.ภาพรวม.stale || !data.ภาพรวม.data_available">ข้อมูลอาจล่าช้าหรือยังไม่พร้อม</p>
    <p v-for="i in data.ภาพรวม.issues" :key="i">{{ i }}</p></PvPaper
  >
  <PvPaper v-if="data?.สำรองข้อมูล"
    ><h2>ผลตรวจล่าสุด</h2>
    <p v-for="p in data.ปลายทาง.items" :key="p.target">
      {{ p.target }} · {{ p.status ?? '—' }} · {{ p.latency_ms ?? '—' }} ms {{ p.error }}
    </p>
    <p v-for="b in data.สำรองข้อมูล.items" :key="b.id">
      {{ b.ts }} · {{ b.job }} · {{ b.status }}
    </p></PvPaper
  >
  <PvPaper v-if="data?.คอนเทนเนอร์"
    ><button
      v-for="c in data.คอนเทนเนอร์.items"
      :key="c.id"
      class="line row wide"
      @click="setQuery('container', c.id)"
    >
      {{ c.name }} · {{ c.state }} · CPU {{ c.cpu_pct ?? '—' }}% · RAM {{ c.mem_pct ?? '—' }}%
    </button></PvPaper
  >
  <PvPaper v-for="(value, label) in data" :key="label"
    ><details>
      <summary>{{ label }} · รายละเอียด</summary>
      <dl>
        <div v-for="(field, name) in value" :key="name">
          <dt>{{ name }}</dt>
          <dd v-if="typeof field === 'object' && field !== null">
            <details>
              <summary>ดูรายละเอียด</summary>
              <pre>{{ JSON.stringify(field, null, 2) }}</pre>
            </details>
          </dd>
          <dd v-else>{{ field ?? '—' }}</dd>
        </div>
      </dl>
    </details></PvPaper
  >
  <PvSheet
    :model-value="!!container"
    title="รายละเอียดคอนเทนเนอร์"
    @update:model-value="setQuery('container')"
    ><PvTabs
      :items="['Inspect', 'Logs']"
      :model-value="Number(logs)"
      @update:model-value="logs = !!$event"
    /><PvEmpty v-if="drawerError" mode="error" :message="drawerError" @retry="loadDrawer" />
    <p v-else-if="!drawer">กำลังโหลด…</p>
    <pre v-else>{{ JSON.stringify(drawer, null, 2) }}</pre>
  </PvSheet>
</template>
<style scoped>
pre,
dd {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
dl > div {
  padding: 0.4rem 0;
}
dt {
  font-weight: 600;
}
</style>
