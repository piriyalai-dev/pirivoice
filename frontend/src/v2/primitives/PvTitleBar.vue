<script setup lang="ts">
defineProps<{
  title: string
}>()
</script>

<template>
  <div class="row titlebar">
    <h1 class="grow">{{ title }}</h1>
    <slot />
  </div>
</template>
