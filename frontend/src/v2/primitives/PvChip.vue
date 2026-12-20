<script setup lang="ts">
import PvIcon, { type PvStrokeIconName } from '@/v2/icons/PvIcon.vue'

withDefaults(
  defineProps<{
    active?: boolean
    icon?: PvStrokeIconName | null
  }>(),
  {
    active: false,
    icon: null,
  },
)
</script>

<template>
  <button type="button" class="chip" :class="{ active }" :aria-pressed="active">
    <PvIcon v-if="icon" :name="icon" />
    <slot />
  </button>
</template>
