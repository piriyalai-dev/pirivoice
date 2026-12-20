<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: 'default' | 'private' | 'mint'
  }>(),
  {
    tone: 'default',
  },
)
</script>

<template>
  <div
    class="note"
    :class="{
      private: tone === 'private',
      mint: tone === 'mint',
    }"
  >
    <slot />
  </div>
</template>
