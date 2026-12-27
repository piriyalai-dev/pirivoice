<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { BOARD_MAX_IMAGES, DEFAULT_MEDIA_LIMITS } from '@/types/media'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvLightbox from './PvLightbox.vue'

const props = withDefaults(
  defineProps<{
    modelValue?: File | null
    files?: File[]
    multiple?: boolean
    maxFiles?: number
    compact?: boolean
    disabled?: boolean
  }>(),
  {
    modelValue: null,
    files: () => [],
    multiple: false,
    maxFiles: BOARD_MAX_IMAGES,
    compact: false,
    disabled: false,
  },
)
const emit = defineEmits<{
  'update:modelValue': [file: File | null]
  'update:files': [files: File[]]
}>()
const input = ref<HTMLInputElement | null>(null)
const preview = ref('')
const previewMap = ref(new Map<File, string>())
const zoom = ref<string | null>(null)
const error = ref('')
const types = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const size = DEFAULT_MEDIA_LIMITS.size_limit_mb

const listFiles = computed(() => (props.multiple ? props.files : props.modelValue ? [props.modelValue] : []))

watch(
  () => props.modelValue,
  (file) => {
    if (props.multiple) return
    if (preview.value) URL.revokeObjectURL(preview.value)
    preview.value =
      file && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
  },
  { immediate: true },
)

watch(
  () => props.files,
  (next) => {
    if (!props.multiple) return
    const keep = new Set(next)
    for (const [file, url] of previewMap.value.entries()) {
      if (!keep.has(file)) {
        URL.revokeObjectURL(url)
        previewMap.value.delete(file)
      }
    }
    if (typeof URL.createObjectURL === 'function') {
      for (const file of next) {
        if (!previewMap.value.has(file)) {
          previewMap.value.set(file, URL.createObjectURL(file))
        }
      }
    }
  },
  { immediate: true, deep: false },
)

onBeforeUnmount(() => {
  if (preview.value) URL.revokeObjectURL(preview.value)
  for (const url of previewMap.value.values()) URL.revokeObjectURL(url)
  previewMap.value.clear()
})

function previewFor(file: File): string {
  return props.multiple ? (previewMap.value.get(file) ?? '') : preview.value
}

function select(event: Event) {
  const target = event.target as HTMLInputElement
  const selected = Array.from(target.files ?? [])
  target.value = ''
  if (!selected.length) return

  if (!props.multiple) {
    const file = selected[0]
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
    return
  }

  if (selected.length > 1) {
    selected.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
    )
  }

  const valid: File[] = []
  let invalidType = false
  let invalidSize = false
  for (const file of selected) {
    if (!types.includes(file.type)) {
      invalidType = true
      continue
    }
    if (file.size === 0 || file.size > size * 1024 * 1024) {
      invalidSize = true
      continue
    }
    valid.push(file)
  }

  const remaining = Math.max(0, props.maxFiles - props.files.length)
  const accepted = valid.slice(0, remaining)
  const overflow = valid.length > remaining

  if (overflow) {
    error.value = `แนบรูปได้สูงสุด ${props.maxFiles} รูป`
  } else if (invalidType) {
    error.value = 'บางไฟล์ไม่ใช่รูป JPG, PNG, GIF หรือ WebP'
  } else if (invalidSize) {
    error.value = `บางไฟล์มีขนาดเกิน ${size} MB`
  } else {
    error.value = ''
  }

  if (accepted.length) {
    emit('update:files', [...props.files, ...accepted])
  }
}

function removeAt(index: number) {
  if (!props.multiple) {
    emit('update:modelValue', null)
    return
  }
  const next = props.files.slice()
  next.splice(index, 1)
  error.value = ''
  emit('update:files', next)
}
</script>

<template>
  <div>
    <input
      ref="input"
      type="file"
      class="pv-file-input"
      hidden
      :multiple="multiple"
      :accept="types.join(',')"
      aria-label="แนบรูปภาพ"
      :disabled="disabled || (multiple && files.length >= maxFiles)"
      @change="select"
    />
    <div class="row pv-picker-bar">
      <button
        type="button"
        class="filebtn"
        aria-label="เลือกรูป"
        :disabled="disabled || (multiple && files.length >= maxFiles)"
        @click="input?.click()"
      >
        <PvIcon name="photo" />{{ compact ? '' : multiple ? 'เพิ่มรูปภาพ' : 'เพิ่มรูปภาพ' }}
      </button>
      <small v-if="multiple && listFiles.length" class="pv-picker-count">
        {{ listFiles.length }} / {{ maxFiles }} รูป
      </small>
    </div>
    <div v-if="listFiles.length" class="pics">
      <div v-for="(file, i) in listFiles" :key="`${file.name}-${file.size}-${i}`" class="thumb">
        <button
          v-if="previewFor(file)"
          type="button"
          aria-label="ดูรูปที่เลือก"
          @click="zoom = previewFor(file)"
        >
          <img :src="previewFor(file)" :alt="`รูปที่เลือก ${i + 1}`" />
        </button>
        <span v-else>{{ file.name }}</span>
        <button
          type="button"
          class="ic"
          aria-label="เอารูปออก"
          :disabled="disabled"
          @click="removeAt(i)"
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
.pv-picker-bar {
  align-items: center;
  gap: 10px;
}
.pv-picker-count {
  color: var(--pv-muted, #6b7280);
  font-variant-numeric: tabular-nums;
}
</style>
