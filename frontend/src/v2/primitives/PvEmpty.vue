<script setup lang="ts">
withDefaults(
  defineProps<{
    message: string
    mode?: 'empty' | 'error' | 'loading'
    retryLabel?: string
  }>(),
  {
    mode: 'empty',
    retryLabel: 'ลองใหม่',
  },
)

const emit = defineEmits<{
  retry: []
}>()
</script>

<template>
  <div class="paper empty" :role="mode === 'error' ? 'alert' : 'status'">
    <p>{{ message }}</p>
    <button
      v-if="mode === 'error'"
      type="button"
      class="light"
      style="margin: 10px auto 0"
      @click="emit('retry')"
    >
      {{ retryLabel }}
    </button>
  </div>
</template>
