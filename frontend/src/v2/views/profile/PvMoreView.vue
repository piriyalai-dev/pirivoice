<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { usePvNav } from '@/v2/composables/usePvNav'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvAvatar from '@/v2/icons/PvAvatar.vue'
import PvSchoolTools from '@/v2/shell/PvSchoolTools.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'

const router = useRouter()
const authStore = useAuthStore()
const nav = usePvNav()

const displayName = computed(() => nav.identity.displayName.value || 'ผู้ใช้งาน')
const roleLabel = computed(() => nav.identity.roleLabel.value || 'สมาชิก')
const avatarUrl = computed(() => nav.identity.avatarUrl.value)

function onLogout() {
  authStore.logout()
  void router.replace({ name: 'login' })
}
</script>

<template>
  <section class="pv-more-view">
    <PvTitleBar title="เมนูเพิ่มเติม" />

    <PvPaper>
      <button type="button" class="linkrow" @click="router.push({ name: 'profile' })">
        <PvAvatar :name="displayName" :src="avatarUrl" />
        <span class="grow">
          <b>{{ displayName }}</b>
          <small>{{ roleLabel }}</small>
        </span>
      </button>
    </PvPaper>

    <PvPaper v-if="nav.hasWorkAccess.value">
      <PvLinkRow
        icon="job"
        title="พื้นที่ทำงานสภา / เจ้าหน้าที่"
        subtitle="เข้าสู่คิวงานและเครื่องมือจัดการ"
        badge-tone="rose"
        @click="nav.enterWorkMode()"
      />
    </PvPaper>

    <PvSchoolTools @open-pixel="router.push({ name: 'sso-pixel' })" />

    <PvPaper>
      <PvLinkRow
        icon="me"
        title="โปรไฟล์และบัญชี"
        subtitle="ดูข้อมูลส่วนตัวและสถิติของฉัน"
        @click="router.push({ name: 'profile' })"
      />
      <PvLinkRow
        icon="time"
        title="กิจกรรมของฉัน"
        subtitle="เรื่องที่แจ้ง โหวต ความคิดเห็น และที่บันทึกไว้"
        @click="router.push({ name: 'my-activity' })"
      />
      <PvLinkRow
        icon="book"
        title="คู่มือการทำงาน"
        subtitle="ดูคู่มือสภานักเรียน 6 เล่ม"
        @click="router.push({ name: 'playbooks' })"
      />
      <PvLinkRow
        icon="tune"
        title="ตั้งค่าการแจ้งเตือน"
        subtitle="เลือกกลุ่มแจ้งเตือนและช่วงเงียบ"
        @click="router.push({ name: 'settings' })"
      />
      <PvLinkRow
        icon="book"
        title="คู่มือการใช้งานระบบ"
        subtitle="เปิดเอกสารแนะนำ PIRIvoice"
        href="/docs/"
        :external="true"
      />
    </PvPaper>

    <PvButton variant="light" icon="out" red wide @click="onLogout">
      ออกจากระบบ
    </PvButton>

    <PvFooterNote />
  </section>
</template>

<style scoped>
.pv-more-view {
  display: grid;
  gap: 12px;
}
</style>
