<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { DEFAULT_ISSUE_IMAGE_LIMITS } from '@/types/issue'
import { isHeicLike } from '@/utils/imageCompress'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'

const props = defineProps<{
  files: File[]
  editable?: boolean
  maxFiles?: number
  maxSizeMb?: number
  progress?: boolean
}>()
const emit = defineEmits<{ 'update:files': [files: File[]] }>()
const album = ref<HTMLInputElement>()
const camera = ref<HTMLInputElement>()
const error = ref('')
const previews = shallowRef<string[]>([])
const zoom = ref<string | null>(null)
const limit = computed(() => props.maxFiles ?? DEFAULT_ISSUE_IMAGE_LIMITS.max_report)
const size = computed(() => props.maxSizeMb ?? DEFAULT_ISSUE_IMAGE_LIMITS.size_limit_mb)

function releasePreviews() {
  for (const url of previews.value) {
    if (url) URL.revokeObjectURL(url)
  }
}
watch(
  () => props.files,
  (files) => {
    zoom.value = null
    releasePreviews()
    previews.value = files.map((file) =>
      typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '',
    )
  },
  { immediate: true },
)
onBeforeUnmount(releasePreviews)

function select(event: Event) {
  const input = event.target as HTMLInputElement
  const incoming = Array.from(input.files ?? [])
  input.value = ''
  if (!incoming.length || !props.editable) return

  const files = [...props.files]
  const problems = new Set<string>()
  for (const file of incoming) {
    if (!file.type.startsWith('image/') && !isHeicLike(file)) {
      problems.add('กรุณาเลือกไฟล์ภาพ')
    } else if (!file.size || file.size > size.value * 1024 * 1024) {
      problems.add(`เลือกไฟล์ภาพที่มีขนาดไม่เกิน ${size.value} MB`)
    } else if (files.length >= limit.value) {
      problems.add(`แนบได้สูงสุด ${limit.value} รูป`)
    } else {
      files.push(file)
    }
  }
  error.value = [...problems].join(' · ')
  if (files.length > props.files.length) emit('update:files', files)
}

function remove(index: number) {
  emit(
    'update:files',
    props.files.filter((_, position) => position !== index),
  )
  error.value = ''
}
</script>

<template>
  <template v-if="editable">
    <input
      ref="album"
      type="file"
      class="issue-image-input"
      :aria-label="progress ? 'เลือกภาพความคืบหน้า' : 'เลือกภาพหลักฐาน'"
      accept="image/*,image/heic,image/heif"
      multiple
      hidden
      @change="select"
    />
    <input
      ref="camera"
      type="file"
      class="issue-image-input"
      :aria-label="progress ? 'ถ่ายภาพความคืบหน้า' : 'ถ่ายภาพหลักฐาน'"
      accept="image/*"
      capture="environment"
      hidden
      @change="select"
    />
    <div class="issue-image-actions">
      <PvButton
        variant="plain"
        class="filebtn"
        icon="photo"
        :disabled="files.length >= limit"
        @click="album?.click()"
      >
        เพิ่มรูปภาพ
      </PvButton>
      <small class="inline">ไม่บังคับ · สูงสุด {{ limit }} รูป</small>
      <PvButton
        variant="plain"
        class="filebtn camera"
        :disabled="files.length >= limit"
        @click="camera?.click()"
      >
        ถ่ายรูป
      </PvButton>
    </div>
  </template>
  <small v-if="error" class="red" role="alert">{{ error }}</small>
  <div v-if="files.length" class="pics">
    <div v-for="(file, index) in files" :key="index" class="thumb">
      <button
        v-if="previews[index]"
        type="button"
        class="issue-image-preview"
        :aria-label="`ดูรูป${progress ? 'ความคืบหน้า' : 'หลักฐาน'} ${index + 1}`"
        @click="zoom = previews[index] ?? null"
      >
        <img
          :src="previews[index]"
          :alt="file.name"
          @error="($event.currentTarget as HTMLImageElement).hidden = true"
          @load="($event.currentTarget as HTMLImageElement).hidden = false"
        />
        <span class="issue-image-name">{{ file.name }}</span>
      </button>
      <span v-else class="issue-image-name">{{ file.name }}</span>
      <PvButton
        v-if="editable"
        variant="ic"
        icon="x"
        :aria-label="`เอารูป ${index + 1} ออก`"
        @click="remove(index)"
      />
    </div>
  </div>
  <PvLightbox :src="zoom" @close="zoom = null" />
</template>

<style scoped>
.issue-image-input[hidden] {
  display: none !important;
}
.issue-image-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 4px;
}
.camera {
  margin-inline-start: auto;
}
.issue-image-preview {
  display: block;
  width: 100%;
  height: 100%;
  text-align: start;
}
.issue-image-preview img[hidden],
.issue-image-preview img:not([hidden]) + .issue-image-name {
  display: none;
}
.issue-image-name {
  display: block;
  overflow-wrap: anywhere;
  max-height: 76px;
  overflow: hidden;
  font-size: 12px;
}
</style>
