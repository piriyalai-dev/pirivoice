<script setup lang="ts">
export type PvTagTone = 'mint' | 'grey' | 'blue' | 'yellow' | 'pink' | 'purple'

withDefaults(
  defineProps<{
    tone?: PvTagTone
    end?: boolean
  }>(),
  {
    tone: 'mint',
    end: false,
  },
)
</script>

<template>
  <span class="tag" :class="[tone !== 'mint' ? tone : '', { end }]">
    <slot />
  </span>
</template>
