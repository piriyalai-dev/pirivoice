<script setup lang="ts">
withDefaults(
  defineProps<{
    as?: 'div' | 'section' | 'article'
    narrow?: boolean
    announce?: boolean
    desklist?: boolean
  }>(),
  {
    as: 'div',
    narrow: false,
    announce: false,
    desklist: false,
  },
)
</script>

<template>
  <component
    :is="as"
    class="paper"
    :class="{
      narrow,
      announce,
      desklist,
    }"
  >
    <slot />
  </component>
</template>
