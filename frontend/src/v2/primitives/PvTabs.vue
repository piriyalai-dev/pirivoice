<script setup lang="ts">
defineProps<{
  items: readonly string[]
  modelValue: number
}>()

const emit = defineEmits<{
  'update:modelValue': [index: number]
}>()
</script>

<template>
  <div class="tabs">
    <button
      v-for="(label, idx) in items"
      :key="`${idx}-${label}`"
      type="button"
      :class="{ on: modelValue === idx }"
      :aria-pressed="modelValue === idx"
      @click="emit('update:modelValue', idx)"
    >
      {{ label }}
    </button>
  </div>
</template>
