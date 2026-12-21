<script setup lang="ts">
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'

export interface PvRailScheduleItem {
  id: number
  day: string
  monthLabel: string
  title: string
  time: string
  location: string
}

export interface PvRailAnnouncementItem {
  id: number
  body: string
  author: string
}

export interface PvRailUpdateItem {
  id: number
  title: string
  subtitle: string
}

defineProps<{
  status: 'loading' | 'error' | 'ready'
  updateTitle: string
  plans: readonly PvRailScheduleItem[]
  announcements: readonly PvRailAnnouncementItem[]
  councilUpdate: PvRailUpdateItem | null
}>()

const emit = defineEmits<{
  viewAllPlans: []
  openPlan: [id: number]
  viewAllAnnouncements: []
  openAnnouncement: [id: number]
  openUpdate: [id: number]
}>()

function shortText(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit)}…`
}
</script>

<template>
  <section v-if="status !== 'ready'" class="paper">
    <small :role="status === 'error' ? 'alert' : 'status'">
      {{ status === 'error' ? 'โหลดข้อมูลสรุปไม่สำเร็จ' : 'กำลังโหลดข้อมูลสรุป…' }}
    </small>
  </section>
  <template v-else>
    <section class="paper">
      <div class="row">
        <h3>นัดของฉัน</h3>
        <button type="button" class="textbtn end" @click="emit('viewAllPlans')">ดูทั้งหมด</button>
      </div>
      <template v-if="plans.length > 0">
        <button
          v-for="plan in plans"
          :key="plan.id"
          type="button"
          class="slot"
          @click="emit('openPlan', plan.id)"
        >
          <span class="datebox"
            ><strong>{{ plan.day }}</strong
            >{{ plan.monthLabel }}</span
          >
          <span class="grow">
            <b>{{ plan.title }}</b>
            <small>{{ plan.time }} · {{ plan.location }}</small>
          </span>
          <PvIcon name="chev" icon-class="muted" />
        </button>
      </template>
      <small v-else class="space">ยังไม่มีนัดหมาย</small>
    </section>

    <section class="paper announce">
      <div class="row">
        <h3>ประกาศโรงเรียน</h3>
        <button type="button" class="textbtn end" @click="emit('viewAllAnnouncements')">
          ดูทั้งหมด
        </button>
      </div>
      <template v-if="announcements.length > 0">
        <PvLinkRow
          v-for="ann in announcements.slice(0, 2)"
          :key="ann.id"
          icon="meg"
          :title="shortText(ann.body, 44)"
          :subtitle="ann.author"
          @click="emit('openAnnouncement', ann.id)"
        />
      </template>
      <small v-else>ยังไม่มีประกาศใหม่</small>
    </section>

    <div class="paper">
      <h3>{{ updateTitle }}</h3>
      <PvLinkRow
        v-if="councilUpdate"
        icon="tick"
        :title="councilUpdate.title"
        :subtitle="councilUpdate.subtitle"
        @click="emit('openUpdate', councilUpdate.id)"
      />
      <small v-else>ไม่มีอัปเดต</small>
    </div>
  </template>

  <PvFooterNote variant="faint" />
</template>
