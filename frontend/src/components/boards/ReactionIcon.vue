<script setup lang="ts">
import { computed } from 'vue'
import { REACTION_DISPLAY } from '@/constants/reactions'
import type { ReactionType } from '@/types/board'

/**
 * 🎨 ตัวแสดงผล Reaction ชิ้นเดียว — อ่านจาก REACTION_DISPLAY เท่านั้น
 * หากเปลี่ยนรูปแบบใน constants/reactions.ts (เช่น Emoji → SVG/รูป) ทุกจุดในแอปจะเปลี่ยนตามทันที
 */
const props = withDefaults(
  defineProps<{
    type: ReactionType
    size?: 'xs' | 'sm' | 'md' | 'lg'
  }>(),
  { size: 'md' },
)

const meta = computed(() => REACTION_DISPLAY[props.type])

const sizeClass = computed(() => {
  if (props.size === 'xs') return 'text-xs leading-none'
  if (props.size === 'sm') return 'text-sm leading-none'
  if (props.size === 'lg') return 'text-xl leading-none'
  return 'text-base leading-none'
})

const imgSizeClass = computed(() => {
  if (props.size === 'xs') return 'h-3.5 w-3.5'
  if (props.size === 'sm') return 'h-4 w-4'
  if (props.size === 'lg') return 'h-6 w-6'
  return 'h-5 w-5'
})
</script>

<template>
  <span
    v-if="meta.visual.kind === 'emoji'"
    class="inline-flex shrink-0 items-center justify-center select-none"
    :class="sizeClass"
    aria-hidden="true"
  >
    {{ meta.visual.value }}
  </span>
  <i
    v-else-if="meta.visual.kind === 'icon'"
    :class="[meta.visual.iconClass, sizeClass]"
    aria-hidden="true"
  />
  <img
    v-else
    :src="meta.visual.src"
    alt=""
    class="inline-block shrink-0 object-contain"
    :class="imgSizeClass"
  />
</template>
