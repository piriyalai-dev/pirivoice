<script setup lang="ts">
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'
import type { PvWorkAreaItem } from '@/v2/composables/usePvNav'
import type { PvWorkAreaKey } from '@/v2/composables/useWorkMode'

withDefaults(
  defineProps<{
    mode?: 'rail' | 'mobile-bar'
    items: readonly PvWorkAreaItem[]
    activeArea: PvWorkAreaKey | null
    scopeSubtitle: string
    queueBadgeCount?: number
    sheetOpen?: boolean
  }>(),
  {
    mode: 'rail',
    queueBadgeCount: 0,
    sheetOpen: false,
  },
)

const emit = defineEmits<{
  selectArea: [area: PvWorkAreaKey]
  exitWork: []
  'update:sheetOpen': [open: boolean]
}>()

function onPick(area: PvWorkAreaKey) {
  emit('update:sheetOpen', false)
  emit('selectArea', area)
}
</script>

<template>
  <template v-if="mode === 'rail'">
    <div class="intro">{{ scopeSubtitle }}</div>
    <nav class="nav">
      <button
        v-for="item in items"
        :key="item.key"
        type="button"
        :class="{ on: activeArea === item.key }"
        @click="emit('selectArea', item.key)"
      >
        <PvIcon :name="item.icon" />{{ item.label }}<span
          v-if="item.key === 'queue' && queueBadgeCount > 0"
          class="tag pink end"
        >{{ queueBadgeCount }}</span>
      </button>
    </nav>
    <div class="tools">
      <button type="button" class="row" @click="emit('exitWork')">
        <PvIcon name="home" />กลับหน้าวันนี้
      </button>
    </div>
    <PvFooterNote variant="faint" />
  </template>

  <template v-else>
    <div class="row staffMobile">
      <button type="button" class="light" @click="emit('update:sheetOpen', true)">
        <PvIcon name="grid" />เมนูงาน
      </button>
      <span class="muted grow">{{ scopeSubtitle }}</span>
    </div>

    <PvSheet
      :model-value="sheetOpen"
      title="พื้นที่ทำงาน"
      heading-id="dt"
      @update:model-value="emit('update:sheetOpen', $event)"
    >
      <div class="staffMenu">
        <button
          v-for="item in items"
          :key="item.key"
          type="button"
          :class="{ on: activeArea === item.key }"
          @click="onPick(item.key)"
        >
          <PvIcon :name="item.icon" />{{ item.label }}<span
            v-if="item.key === 'queue' && queueBadgeCount > 0"
            class="tag pink end"
          >{{ queueBadgeCount }}</span>
        </button>
      </div>
    </PvSheet>
  </template>
</template>
