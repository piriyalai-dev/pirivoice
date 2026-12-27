<script setup lang="ts">
import { computed, ref } from 'vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import type { GalleryPhoto } from './PvGallery.vue'

const MIN_ASPECT = 4 / 5
const MAX_ASPECT = 16 / 9

const props = defineProps<{
  open: boolean
  photos: readonly GalleryPhoto[]
  activeIndex: number
}>()

const emit = defineEmits<{
  close: []
  'update:activeIndex': [index: number]
  'update:focal': [index: number, focal: { x: number; y: number }]
  move: [delta: number]
}>()

const frameEl = ref<HTMLElement | null>(null)
const dragging = ref(false)
let startX = 0
let startY = 0
let startFocalX = 50
let startFocalY = 50

const current = computed(() => props.photos[props.activeIndex] ?? null)

const frameAspect = computed(() => {
  const valid = props.photos.filter(
    (p): p is GalleryPhoto & { width: number; height: number } =>
      typeof p.width === 'number' && p.width > 0 && typeof p.height === 'number' && p.height > 0,
  )
  if (!valid.length) return '4 / 5'
  const clamp = (r: number) => Math.max(MIN_ASPECT, Math.min(MAX_ASPECT, r))
  if (valid.length === 1) return clamp(valid[0]!.width / valid[0]!.height).toFixed(4)
  const sum = valid.reduce((acc, p) => acc + clamp(p.width / p.height), 0)
  return (sum / valid.length).toFixed(4)
})

const isPixelArt = computed(() => {
  const p = current.value
  return Boolean(p?.width && p?.height && p.width <= 400 && p.height <= 400)
})

function clampPct(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)))
}

function onPointerDown(event: PointerEvent) {
  if (!current.value || !frameEl.value) return
  dragging.value = true
  startX = event.clientX
  startY = event.clientY
  startFocalX = current.value.focalX ?? 50
  startFocalY = current.value.focalY ?? 50
  frameEl.value.setPointerCapture?.(event.pointerId)
  event.preventDefault()
}

function onPointerMove(event: PointerEvent) {
  if (!dragging.value || !frameEl.value) return
  const rect = frameEl.value.getBoundingClientRect()
  const w = Math.max(1, rect.width)
  const h = Math.max(1, rect.height)
  // ลากภาพไปทางขวา = เลื่อนจุดโฟกัสไปทางซ้าย (เหมือน IG / card-stunt studio)
  const dxPct = ((event.clientX - startX) / w) * 100
  const dyPct = ((event.clientY - startY) / h) * 100
  emit('update:focal', props.activeIndex, {
    x: clampPct(startFocalX - dxPct),
    y: clampPct(startFocalY - dyPct),
  })
}

function onPointerUp(event: PointerEvent) {
  if (!dragging.value) return
  dragging.value = false
  if (frameEl.value?.hasPointerCapture?.(event.pointerId)) {
    frameEl.value.releasePointerCapture(event.pointerId)
  }
}

function resetCenter() {
  emit('update:focal', props.activeIndex, { x: 50, y: 50 })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open && current" class="pv-studio-backdrop" role="dialog" aria-modal="true" aria-label="Crop Studio">
      <div class="pv-studio">
        <div class="pv-studio-head row">
          <button type="button" class="ic" aria-label="ปิดสตูดิโอ" @click="emit('close')">
            <PvIcon name="x" />
          </button>
          <b class="grow">Crop Studio ({{ activeIndex + 1 }}/{{ photos.length }})</b>
          <button type="button" class="light pv-studio-btn" @click="resetCenter">กึ่งกลาง</button>
          <button type="button" class="primary pv-studio-btn" @click="emit('close')">เสร็จสิ้น</button>
        </div>

        <div class="pv-studio-stage">
          <div
            ref="frameEl"
            class="pv-studio-frame"
            :class="{ dragging }"
            :style="{ aspectRatio: frameAspect }"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerUp"
          >
            <img
              :src="current.full"
              :alt="`จัดตำแหน่งรูป ${activeIndex + 1}`"
              :class="{ 'is-pixel': isPixelArt }"
              :style="{ objectPosition: `${current.focalX ?? 50}% ${current.focalY ?? 50}%` }"
              draggable="false"
            />
            <div class="pv-studio-grid" :class="{ visible: dragging }" aria-hidden="true">
              <span></span><span></span><span></span><span></span>
            </div>
          </div>
          <small class="pv-studio-hint">ลากภาพในกรอบเพื่อเลือกตำแหน่งที่จะแสดง</small>
        </div>

        <footer v-if="photos.length > 1" class="pv-studio-foot">
          <div class="pv-studio-order row">
            <button
              type="button"
              class="light pv-studio-btn"
              :disabled="activeIndex === 0"
              aria-label="เลื่อนรูปไปซ้าย"
              @click="emit('move', -1)"
            >
              ◀ เลื่อนซ้าย
            </button>
            <button
              type="button"
              class="light pv-studio-btn"
              :disabled="activeIndex >= photos.length - 1"
              aria-label="เลื่อนรูปไปขวา"
              @click="emit('move', 1)"
            >
              เลื่อนขวา ▶
            </button>
          </div>
          <div class="pv-studio-strip">
            <button
              v-for="(item, i) in photos"
              :key="`${item.thumb}-${i}`"
              type="button"
              class="pv-studio-thumb"
              :class="{ active: i === activeIndex }"
              :aria-label="`เลือกรูปที่ ${i + 1}`"
              @click="emit('update:activeIndex', i)"
            >
              <img :src="item.thumb" :alt="`รูปย่อ ${i + 1}`" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.pv-studio-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(15, 17, 23, 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
}
.pv-studio {
  width: min(100%, 540px);
  max-height: 94dvh;
  background: #171923;
  color: #f8fafc;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
}
.pv-studio-head {
  padding: 12px 14px;
  gap: 8px;
  align-items: center;
  background: #171923;
  color: #f8fafc;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}
.pv-studio-head .ic {
  color: #f8fafc;
  background: rgba(255, 255, 255, 0.1);
}
.pv-studio-btn {
  padding: 6px 12px;
  font-size: 13px;
  min-height: 32px;
}
.pv-studio-stage {
  padding: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  overflow: auto;
}
.pv-studio-frame {
  position: relative;
  width: 100%;
  max-height: 55dvh;
  overflow: hidden;
  border-radius: 10px;
  background: #0b0d13;
  cursor: grab;
  touch-action: none;
  user-select: none;
  border: 1.5px solid rgba(255, 255, 255, 0.35);
}
.pv-studio-frame.dragging {
  cursor: grabbing;
}
.pv-studio-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}
.pv-studio-frame img.is-pixel {
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}
.pv-studio-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
  background-image:
    linear-gradient(to right, rgba(255, 255, 255, 0.35) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255, 255, 255, 0.35) 1px, transparent 1px);
  background-size: 33.333% 33.333%;
}
.pv-studio-grid.visible {
  opacity: 1;
}
.pv-studio-hint {
  color: #94a3b8;
  font-size: 12px;
}
.pv-studio-foot {
  padding: 10px 14px 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pv-studio-order {
  justify-content: center;
  gap: 8px;
}
.pv-studio-strip {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
}
.pv-studio-thumb {
  flex: 0 0 52px;
  width: 52px;
  height: 52px;
  border-radius: 8px;
  overflow: hidden;
  border: 2px solid transparent;
  padding: 0;
  background: #0b0d13;
}
.pv-studio-thumb.active {
  border-color: #ffffff;
}
.pv-studio-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
</style>
