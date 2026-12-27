<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PvIcon from '@/v2/icons/PvIcon.vue'

export interface GalleryPhoto {
  thumb: string
  full: string
  width?: number
  height?: number
  focalX?: number
  focalY?: number
}

const MIN_ASPECT = 4 / 5 // 0.8 (IG portrait)
const MAX_ASPECT = 16 / 9 // ~1.778 (wide landscape cap)

const props = withDefaults(
  defineProps<{
    photos: readonly GalleryPhoto[]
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
const pixelArts = ref(new Set<string>())
const available = computed(() => props.photos.filter((photo) => !failed.value.has(photo.thumb)))
const index = computed(() =>
  available.value.length ? Math.min(Math.max(0, props.modelValue), available.value.length - 1) : 0,
)
const photo = computed(() => available.value[index.value])

// อัตราส่วนเฟรมแปรผันตามรูป: 1 รูปใช้สัดส่วนจริง (จำกัดระหว่าง 4:5 ถึง 16:9), หลายรูปใช้ค่าเฉลี่ยที่เหมาะสมกับทุกรูป
const frameAspect = computed(() => {
  const valid = available.value.filter(
    (p): p is GalleryPhoto & { width: number; height: number } =>
      typeof p.width === 'number' && p.width > 0 && typeof p.height === 'number' && p.height > 0,
  )
  if (!valid.length) return '4 / 5'
  const clamp = (r: number) => Math.max(MIN_ASPECT, Math.min(MAX_ASPECT, r))
  if (valid.length === 1) {
    const first = valid[0]!
    return clamp(first.width / first.height).toFixed(4)
  }
  const sum = valid.reduce((acc, p) => acc + clamp(p.width / p.height), 0)
  return (sum / valid.length).toFixed(4)
})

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

function syncLoadedFromDom() {
  const imgs = track.value?.querySelectorAll('img')
  imgs?.forEach((img, i) => {
    const item = available.value[i]
    if (item && img.complete && img.naturalWidth > 0) {
      const key = `${item.thumb}-${i}`
      loaded.value.add(key)
      if (img.naturalWidth <= 400 && img.naturalHeight <= 400) {
        pixelArts.value.add(key)
      }
    }
  })
}

onMounted(() => {
  syncLoadedFromDom()
})

watch(
  () => props.photos.map((p) => `${p.thumb}|${p.full}`),
  (nextUrls, prevUrls) => {
    if (
      prevUrls &&
      nextUrls.length === prevUrls.length &&
      nextUrls.every((u, i) => u === prevUrls[i])
    ) {
      return
    }
    failed.value = new Set()
    loaded.value = new Set()
    pixelArts.value = new Set()
    void nextTick(syncLoadedFromDom)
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
  if (el && el.clientWidth && typeof el.scrollTo !== 'function') return
  if (el && el.clientWidth) {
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

function zoom(target?: GalleryPhoto) {
  const current = target ?? photo.value
  if (current && Date.now() - lastSwipe > 250) emit('zoom', current.full)
}

function onImgLoad(key: string, event: Event) {
  loaded.value.add(key)
  const img = event.target as HTMLImageElement | null
  if (img && img.naturalWidth > 0 && img.naturalWidth <= 400 && img.naturalHeight <= 400) {
    pixelArts.value.add(key)
  }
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
        :style="{ aspectRatio: frameAspect }"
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
          :class="{
            'is-loaded': loaded.has(`${item.thumb}-${i}`),
            'is-pixel': pixelArts.has(`${item.thumb}-${i}`),
          }"
          :style="{ objectPosition: `${item.focalX ?? 50}% ${item.focalY ?? 50}%` }"
          :loading="eager || i <= 1 ? 'eager' : 'lazy'"
          @load="onImgLoad(`${item.thumb}-${i}`, $event)"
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
.gallery-slide img.is-pixel {
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}
.pips i {
  transition: transform 0.2s ease, opacity 0.2s ease, background-color 0.2s ease;
}
.pips i.edge {
  transform: scale(0.68);
  opacity: 0.72;
}
</style>
