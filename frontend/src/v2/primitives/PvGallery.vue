<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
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

const track = ref<HTMLElement | null>(null)
const failed = ref(new Set<string>())
const loaded = ref(new Set<string>())
const available = computed(() => props.photos.filter((photo) => !failed.value.has(photo.thumb)))
const index = computed(() =>
  available.value.length ? Math.min(Math.max(0, props.modelValue), available.value.length - 1) : 0,
)
const photo = computed(() => available.value[index.value])

// หน้าต่างจุดบอกตำแหน่งแบบ Instagram (แสดงสูงสุด 7 จุด เพื่อไม่ให้ล้นจอเมื่อมี 50 รูป)
const dotWindow = computed(() => {
  const total = available.value.length
  if (total <= 7) {
    return available.value.map((item, i) => ({ key: `${item.thumb}-${i}`, index: i, edge: false }))
  }
  const half = 3
  let start = Math.max(0, index.value - half)
  let end = start + 7
  if (end > total) {
    end = total
    start = Math.max(0, end - 7)
  }
  return Array.from({ length: end - start }, (_, offset) => {
    const i = start + offset
    const item = available.value[i]!
    const isLeftEdge = start > 0 && offset === 0
    const isRightEdge = end < total && offset === 6
    return { key: `${item.thumb}-${i}`, index: i, edge: isLeftEdge || isRightEdge }
  })
})

let scrollTimer: ReturnType<typeof setTimeout> | undefined
let syncing = false
let pointerStartX: number | undefined
let pointerStartY: number | undefined
let lastSwipe = 0

watch(
  () => props.photos,
  () => {
    failed.value = new Set()
    loaded.value = new Set()
  },
)

watch(index, (nextIndex) => {
  const el = track.value
  if (!el || !el.clientWidth || typeof el.scrollTo !== 'function') return
  const targetLeft = nextIndex * el.clientWidth
  if (Math.abs(el.scrollLeft - targetLeft) > 4) {
    syncing = true
    el.scrollTo({ left: targetLeft, behavior: 'smooth' })
    setTimeout(() => {
      syncing = false
    }, 320)
  }
})

onBeforeUnmount(() => {
  if (scrollTimer) clearTimeout(scrollTimer)
})

function slide(delta: number) {
  if (!available.value.length) return
  const next = Math.max(0, Math.min(available.value.length - 1, index.value + delta))
  if (next === index.value) return
  emit('update:modelValue', next)
  const el = track.value
  if (el && el.clientWidth && typeof el.scrollTo === 'function') {
    syncing = true
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
    setTimeout(() => {
      syncing = false
    }, 320)
  }
}

function onScroll() {
  if (syncing) return
  const el = track.value
  if (!el || !el.clientWidth) return
  if (scrollTimer) clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => {
    const next = Math.round(el.scrollLeft / el.clientWidth)
    const clamped = Math.max(0, Math.min(available.value.length - 1, next))
    if (clamped !== index.value) {
      lastSwipe = Date.now()
      emit('update:modelValue', clamped)
    }
  }, 60)
}

function startSwipe(event: TouchEvent) {
  if (event.touches.length !== 1) return
  pointerStartX = event.touches[0]?.clientX
  pointerStartY = event.touches[0]?.clientY
}

function endSwipe(event: TouchEvent) {
  const point = event.changedTouches[0]
  if (!point || pointerStartX === undefined || pointerStartY === undefined || available.value.length < 2) {
    pointerStartX = pointerStartY = undefined
    return
  }
  const distance = point.clientX - pointerStartX
  const el = track.value
  // Fallback for environments without native horizontal scroll-snap (e.g. jsdom)
  if (
    (!el || !el.clientWidth) &&
    Math.abs(distance) > 40 &&
    Math.abs(distance) > Math.abs(point.clientY - pointerStartY)
  ) {
    lastSwipe = Date.now()
    slide(distance < 0 ? 1 : -1)
  }
  pointerStartX = pointerStartY = undefined
}

function zoom(target?: { thumb: string; full: string }) {
  const current = target ?? photo.value
  if (current && Date.now() - lastSwipe > 250) emit('zoom', current.full)
}

function onImgLoad(key: string) {
  loaded.value.add(key)
}

async function onImgError(thumb: string, key: string) {
  loaded.value.add(key)
  failed.value.add(thumb)
  await nextTick()
  if (index.value !== props.modelValue && available.value.length) {
    emit('update:modelValue', index.value)
  }
}
</script>

<template>
  <div
    v-if="photo"
    class="gallery"
    tabindex="0"
    @touchstart.passive="startSwipe"
    @touchend.passive="endSwipe"
    @keydown.left.prevent="slide(-1)"
    @keydown.right.prevent="slide(1)"
  >
    <div ref="track" class="gallery-track" @scroll.passive="onScroll">
      <button
        v-for="(item, i) in available"
        :key="`${item.thumb}-${i}`"
        type="button"
        class="big gallery-slide"
        @click="zoom(item)"
      >
        <span
          v-if="!loaded.has(`${item.thumb}-${i}`)"
          class="gallery-skeleton"
          aria-hidden="true"
        ></span>
        <img
          :src="item.thumb"
          :alt="`รูปประกอบโพสต์ ${i + 1}`"
          :class="{ 'is-loaded': loaded.has(`${item.thumb}-${i}`) }"
          :loading="eager || i <= 1 ? 'eager' : 'lazy'"
          @load="onImgLoad(`${item.thumb}-${i}`)"
          @error="onImgError(item.thumb, `${item.thumb}-${i}`)"
        />
      </button>
    </div>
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
        <i
          v-for="dot in dotWindow"
          :key="dot.key"
          :class="{ sel: dot.index === index, edge: dot.edge }"
        ></i>
      </div>
    </template>
  </div>
</template>

<style scoped>
.gallery {
  touch-action: pan-y pinch-zoom;
  outline: none;
}
.gallery-track {
  display: flex;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-behavior: smooth;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.gallery-track::-webkit-scrollbar {
  display: none;
}
.gallery-slide {
  position: relative;
  flex: 0 0 100%;
  width: 100%;
  scroll-snap-align: center;
  scroll-snap-stop: always;
}
.gallery-skeleton {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, #e5e7eb 25%, #f3f4f6 50%, #e5e7eb 75%);
  background-size: 200% 100%;
  animation: pv-gallery-shimmer 1.35s ease-in-out infinite;
}
@keyframes pv-gallery-shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}
.gallery-slide img {
  opacity: 0;
  transition: opacity 0.22s ease;
}
.gallery-slide img.is-loaded {
  opacity: 1;
}
.pips i {
  transition: transform 0.2s ease, opacity 0.2s ease, background-color 0.2s ease;
}
.pips i.edge {
  transform: scale(0.68);
  opacity: 0.72;
}
</style>
