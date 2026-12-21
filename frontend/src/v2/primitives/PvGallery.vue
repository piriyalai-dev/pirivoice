<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PvIcon from '@/v2/icons/PvIcon.vue'

const props = withDefaults(
  defineProps<{
    photos: readonly { thumb: string; full: string }[]
    modelValue: number
    eager?: boolean
  }>(),
  { eager: false },
)
const emit = defineEmits<{
  'update:modelValue': [index: number]
  zoom: [url: string]
}>()
const failed = ref(new Set<string>())
const available = computed(() => props.photos.filter((photo) => !failed.value.has(photo.thumb)))
const index = computed(() => Math.min(Math.max(0, props.modelValue), available.value.length - 1))
const photo = computed(() => available.value[index.value])
let touchX: number | undefined
let touchY: number | undefined
let lastSwipe = 0
watch(
  () => props.photos,
  () => {
    failed.value = new Set()
  },
)

function slide(delta: number) {
  emit('update:modelValue', Math.max(0, Math.min(available.value.length - 1, index.value + delta)))
}

function startSwipe(event: TouchEvent) {
  if (event.touches.length !== 1) return
  touchX = event.touches[0]?.clientX
  touchY = event.touches[0]?.clientY
}

function endSwipe(event: TouchEvent) {
  const point = event.changedTouches[0]
  if (!point || touchX === undefined || touchY === undefined || available.value.length < 2) return
  const distance = point.clientX - touchX
  if (Math.abs(distance) > 40 && Math.abs(distance) > Math.abs(point.clientY - touchY)) {
    lastSwipe = Date.now()
    slide(distance < 0 ? 1 : -1)
  }
  touchX = touchY = undefined
}

function zoom() {
  if (photo.value && Date.now() - lastSwipe > 350) emit('zoom', photo.value.full)
}
</script>

<template>
  <div
    v-if="photo"
    class="gallery"
    @touchstart.passive="startSwipe"
    @touchend.passive="endSwipe"
    @keydown.left.prevent="slide(-1)"
    @keydown.right.prevent="slide(1)"
  >
    <button type="button" class="big" @click="zoom">
      <img
        :key="photo.thumb"
        :src="photo.thumb"
        :alt="`รูปประกอบโพสต์ ${index + 1}`"
        :loading="eager ? 'eager' : 'lazy'"
        @error="failed.add(photo.thumb)"
      />
    </button>
    <template v-if="available.length > 1">
      <span class="counter" aria-live="polite">{{ index + 1 }} / {{ available.length }}</span>
      <button
        v-if="index > 0"
        type="button"
        class="ic prev"
        aria-label="ภาพก่อนหน้า"
        @click="slide(-1)"
      >
        <PvIcon name="back" />
      </button>
      <button
        v-if="index < available.length - 1"
        type="button"
        class="ic"
        aria-label="ภาพถัดไป"
        @click="slide(1)"
      >
        <PvIcon name="chev" />
      </button>
      <div class="pips" aria-hidden="true">
        <i v-for="(item, i) in available" :key="item.thumb" :class="{ sel: i === index }"></i>
      </div>
    </template>
  </div>
</template>

<style scoped>
.gallery {
  touch-action: pan-y pinch-zoom;
}
</style>
