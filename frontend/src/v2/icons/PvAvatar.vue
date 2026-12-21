<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { avatarCharOf } from '@/utils/avatar'

const props = withDefaults(
  defineProps<{
    src?: string | null
    name?: string | null
    /** 0..4 สำหรับชุดอวตาร SVG ต้นแบบ, 9 สำหรับบัญชีทางการ (สภานักเรียน/หน่วยงานโรงเรียน) */
    variant?: 0 | 1 | 2 | 3 | 4 | 9 | null
    official?: boolean
    alt?: string
  }>(),
  {
    src: null,
    name: null,
    variant: null,
    official: false,
    alt: '',
  },
)

const imgFailed = ref(false)
watch(
  () => props.src,
  () => {
    imgFailed.value = false
  },
)

const BACKGROUNDS = ['#a4d4f6', '#fcdca1', '#c6e7d9', '#decffb', '#ffd4d3'] as const

const isOfficialLogo = computed(() => props.official || props.variant === 9)
const showImg = computed(() => Boolean(props.src) && !imgFailed.value && !isOfficialLogo.value)
const portraitIndex = computed<0 | 1 | 2 | 3 | 4 | null>(() => {
  if (props.variant === 0 || props.variant === 1 || props.variant === 2 || props.variant === 3 || props.variant === 4) {
    return props.variant
  }
  return null
})
const hasLongHair = computed(() => portraitIndex.value === 1 || portraitIndex.value === 3)
const portraitBg = computed(() => (portraitIndex.value !== null ? BACKGROUNDS[portraitIndex.value] : '#fbebed'))
const initial = computed(() => avatarCharOf(props.name))
</script>

<template>
  <span
    v-if="isOfficialLogo"
    class="portrait"
    style="background: #fbe9eb; display: grid; place-items: center"
  >
    <svg style="width: 76%; height: 76%" viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M4 13Q4 3 15 3H26Q37 3 37 14V21Q37 32 26 32H17L7 39V30Q3 28 3 21Z"
        fill="#bc2339"
      />
      <path
        d="M11 16v5m6-11v16m6-13v10m6-8v5"
        stroke="white"
        stroke-width="3.5"
        stroke-linecap="round"
      />
    </svg>
  </span>
  <img
    v-else-if="showImg && src"
    class="portrait"
    :src="src"
    :alt="alt"
    style="object-fit: cover"
    @error="imgFailed = true"
  />
  <svg
    v-else-if="portraitIndex !== null"
    class="portrait"
    viewBox="0 0 48 48"
    aria-hidden="true"
  >
    <rect width="48" height="48" :fill="portraitBg" />
    <rect x="9" y="6" width="30" :height="hasLongHair ? 36 : 24" rx="14" fill="#282437" />
    <path d="M7 49Q8 35 24 35T41 49" fill="#fff" />
    <path d="M18 37l6 8 6-8" fill="#38476c" />
    <rect x="12" y="11" width="24" height="26" rx="11" fill="#ffcc9a" />
    <path
      fill="#282437"
      :d="
        hasLongHair
          ? 'M11 21Q11 6 24 6T38 21L31 14V19H23V15L21 19H14L12 26Z'
          : 'M10 21Q9 6 23 5L19 2Q37 4 38 23L31 16 28 14 29 18 22 15 18 19 19 15Z'
      "
    />
    <path
      d="M18 22v2m12-2v2m-9 5q3 3 6 0"
      stroke="#362333"
      stroke-width="1.7"
      stroke-linecap="round"
      fill="none"
    />
    <path d="M14 27h4m12 0h4" stroke="#f5947d" stroke-width="2.4" />
    <path v-if="hasLongHair" d="M11 14l5-3" stroke="#f76359" stroke-width="3" />
  </svg>
  <span v-else class="portrait portrait-fallback" aria-hidden="true">{{ initial }}</span>
</template>
