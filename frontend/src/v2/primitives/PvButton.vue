<script setup lang="ts">
import PvIcon, { type PvStrokeIconName } from '@/v2/icons/PvIcon.vue'

withDefaults(
  defineProps<{
    variant?: 'primary' | 'light' | 'textbtn' | 'ic' | 'act' | 'plain'
    icon?: PvStrokeIconName | null
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    wide?: boolean
    grow?: boolean
    end?: boolean
    unread?: boolean
    selected?: boolean
    red?: boolean
    ariaLabel?: string
    title?: string
  }>(),
  {
    variant: 'light',
    icon: null,
    type: 'button',
    disabled: false,
    wide: false,
    grow: false,
    end: false,
    unread: false,
    selected: false,
    red: false,
    ariaLabel: undefined,
    title: undefined,
  },
)
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    :aria-label="ariaLabel"
    :title="title"
    :class="[
      variant !== 'plain' ? variant : '',
      {
        wide,
        grow,
        end,
        unread,
        selected,
        red,
      },
    ]"
  >
    <PvIcon v-if="icon" :name="icon" />
    <slot />
  </button>
</template>
