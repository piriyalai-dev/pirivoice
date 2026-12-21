<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { DEFAULT_MEDIA_LIMITS } from '@/types/media'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvLightbox from './PvLightbox.vue'

const props = withDefaults(
  defineProps<{ modelValue: File | null; compact?: boolean; disabled?: boolean }>(),
  { compact: false, disabled: false },
)
const emit = defineEmits<{ 'update:modelValue': [file: File | null] }>()
const input = ref<HTMLInputElement | null>(null)
const preview = ref('')
const zoom = ref<string | null>(null)
const error = ref('')
const types = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const size = DEFAULT_MEDIA_LIMITS.size_limit_mb

watch(
  () => props.modelValue,
  (file) => {
    if (preview.value) URL.revokeObjectURL(preview.value)
    preview.value =
      file && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  if (preview.value) URL.revokeObjectURL(preview.value)
})

function select(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  if (!types.includes(file.type)) {
    error.value = 'กรุณาเลือกรูป JPG, PNG, GIF หรือ WebP'
    return
  }
  if (file.size === 0 || file.size > size * 1024 * 1024) {
    error.value = `กรุณาเลือกไฟล์ภาพขนาดไม่เกิน ${size} MB`
    return
  }
  error.value = ''
  emit('update:modelValue', file)
}
</script>

<template>
  <div>
    <input
      ref="input"
      type="file"
      class="pv-file-input"
      hidden
      :accept="types.join(',')"
      aria-label="แนบรูปภาพ"
      :disabled="disabled"
      @change="select"
    />
    <button
      type="button"
      class="filebtn"
      aria-label="เลือกรูป"
      :disabled="disabled"
      @click="input?.click()"
    >
      <PvIcon name="photo" />{{ compact ? '' : 'เพิ่มรูปภาพ' }}
    </button>
    <div v-if="modelValue" class="pics">
      <div class="thumb">
        <button v-if="preview" type="button" aria-label="ดูรูปที่เลือก" @click="zoom = preview">
          <img :src="preview" alt="รูปที่เลือก" />
        </button>
        <span v-else>{{ modelValue.name }}</span>
        <button
          type="button"
          class="ic"
          aria-label="เอารูปออก"
          :disabled="disabled"
          @click="emit('update:modelValue', null)"
        >
          <PvIcon name="x" />
        </button>
      </div>
    </div>
    <small v-if="error" class="red" role="alert">{{ error }}</small>
    <PvLightbox :src="zoom" @close="zoom = null" />
  </div>
</template>

<style scoped>
.pv-file-input[hidden] {
  display: none !important;
}
</style>
