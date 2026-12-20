<script setup lang="ts">
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvAvatar from '@/v2/icons/PvAvatar.vue'

withDefaults(
  defineProps<{
    workAreaLabel?: string | null
    hasWorkAccess: boolean
    unreadCount: number
    roleLabel: string
    displayName: string
    avatarUrl?: string | null
    avatarVariant?: 0 | 1 | 2 | 3 | 4 | 9 | null
  }>(),
  {
    workAreaLabel: null,
    avatarUrl: null,
    avatarVariant: null,
  },
)

const emit = defineEmits<{
  goHome: []
  openSearch: []
  toggleWork: []
  openTools: []
  openNotifications: []
  openAccount: []
}>()
</script>

<template>
  <header id="head">
    <div class="frame top">
      <button type="button" class="brand" @click="emit('goHome')">
        <PvIcon name="logo" /><span><i>PIRI</i>voice</span>
      </button>

      <div v-if="workAreaLabel" class="desk row">
        <PvIcon name="job" /><b>พื้นที่ทำงาน</b><span class="muted">/　{{ workAreaLabel }}</span>
      </div>
      <button v-else type="button" class="finder" @click="emit('openSearch')">
        <PvIcon name="search" />ค้นหาโพสต์ กิจกรรม และประกาศ
      </button>

      <div class="row profile">
        <button
          v-if="!workAreaLabel"
          type="button"
          class="ic mob optional"
          aria-label="ค้นหา"
          title="ค้นหา"
          @click="emit('openSearch')"
        >
          <PvIcon name="search" />
        </button>

        <button
          v-if="hasWorkAccess"
          type="button"
          class="ic"
          :class="{ red: !workAreaLabel }"
          :aria-label="workAreaLabel ? 'กลับหน้าวันนี้' : 'พื้นที่ทำงาน'"
          :title="workAreaLabel ? 'กลับหน้าวันนี้' : 'พื้นที่ทำงาน'"
          @click="emit('toggleWork')"
        >
          <PvIcon :name="workAreaLabel ? 'home' : 'job'" />
        </button>
        <button
          v-else
          type="button"
          class="ic mob"
          aria-label="ระบบโรงเรียน"
          title="ระบบโรงเรียน"
          @click="emit('openTools')"
        >
          <PvIcon name="grid" />
        </button>

        <button
          type="button"
          class="ic"
          :class="{ unread: unreadCount > 0 }"
          aria-label="แจ้งเตือน"
          title="แจ้งเตือน"
          @click="emit('openNotifications')"
        >
          <PvIcon name="bell" />
        </button>

        <button
          type="button"
          class="role"
          aria-label="บัญชีของฉัน"
          title="บัญชีของฉัน"
          @click="emit('openAccount')"
        >
          <PvAvatar :src="avatarUrl" :name="displayName" :variant="avatarVariant" />{{
            roleLabel
          }}<PvIcon name="down" />
        </button>
      </div>
    </div>
  </header>
</template>
