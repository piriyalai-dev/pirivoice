<script setup lang="ts">
import { useId } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue?: string | number
    label?: string
    id?: string
    kind?: 'text' | 'search' | 'number' | 'time' | 'date' | 'password' | 'area' | 'select'
    placeholder?: string
    maxlength?: number
    min?: number
    max?: number
    readonly?: boolean
    disabled?: boolean
    options?: ReadonlyArray<{ value: string | number; label: string }>
  }>(),
  {
    modelValue: '',
    label: undefined,
    id: undefined,
    kind: 'text',
    placeholder: undefined,
    maxlength: undefined,
    min: undefined,
    max: undefined,
    readonly: false,
    disabled: false,
    options: () => [],
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const fallbackId = `pv-f-${useId()}`
const fieldId = props.id || fallbackId

function onInput(e: Event) {
  const target = e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  emit('update:modelValue', target.value)
}
</script>

<template>
  <label v-if="label" class="label" :for="fieldId">{{ label }}</label>
  <textarea
    v-if="kind === 'area'"
    :id="fieldId"
    :value="String(modelValue ?? '')"
    :placeholder="placeholder"
    :maxlength="maxlength"
    :readonly="readonly"
    :disabled="disabled"
    @input="onInput"
  />
  <select
    v-else-if="kind === 'select'"
    :id="fieldId"
    :value="String(modelValue ?? '')"
    :disabled="disabled"
    @change="onInput"
  >
    <option v-for="opt in options" :key="String(opt.value)" :value="String(opt.value)">
      {{ opt.label }}
    </option>
  </select>
  <input
    v-else
    :id="fieldId"
    :type="kind"
    :value="String(modelValue ?? '')"
    :placeholder="placeholder"
    :maxlength="maxlength"
    :min="min"
    :max="max"
    :readonly="readonly"
    :disabled="disabled"
    @input="onInput"
  />
</template>
