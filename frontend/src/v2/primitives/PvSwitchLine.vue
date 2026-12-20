<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue: boolean
    title: string
    subtitle?: string
    id?: string
    disabled?: boolean
  }>(),
  {
    subtitle: '',
    id: undefined,
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [checked: boolean]
}>()

function onChange(e: Event) {
  const target = e.target as HTMLInputElement
  emit('update:modelValue', target.checked)
}
</script>

<template>
  <label class="switchline">
    <span class="grow">
      <b>{{ title }}</b>
      <small>{{ subtitle }}</small>
    </span>
    <input
      :id="id"
      type="checkbox"
      :checked="modelValue"
      :disabled="disabled"
      @change="onChange"
    />
  </label>
</template>
