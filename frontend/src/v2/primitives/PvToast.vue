<script setup lang="ts">
defineProps<{
  message?: string | null
}>()
</script>

<template>
  <Teleport to="body">
    <div v-if="message" class="toast" role="status" aria-live="polite">
      {{ message }}
    </div>
  </Teleport>
</template>
