<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    variant: 0 | 1 | 2 | 3 | 4 | number
    big?: boolean
  }>(),
  {
    big: false,
  },
)

const BACKGROUNDS = ['#f59a72', '#281864', '#7cbada', '#f9ca60', '#b3d9ab'] as const
const idx = computed<0 | 1 | 2 | 3 | 4>(() => {
  const n = ((Math.trunc(props.variant) % 5) + 5) % 5
  return n as 0 | 1 | 2 | 3 | 4
})
</script>

<template>
  <svg
    aria-hidden="true"
    :class="big ? 'artbig' : 'art'"
    viewBox="0 0 64 44"
    preserveAspectRatio="xMidYMid slice"
  >
    <rect width="64" height="44" :fill="BACKGROUNDS[idx]" />
    <template v-if="idx === 0">
      <circle cx="51" cy="8" r="11" fill="#fcdc76" />
      <g transform="rotate(-10 32 22)">
        <rect x="11" y="9" rx="3" width="42" height="27" fill="#31304e" />
        <path fill="#fcda91" d="M14 12h36v14H14z" />
        <rect x="20" y="17" width="24" height="7" rx="4" fill="#d45552" />
        <circle cx="24" cy="20" r="3" />
        <circle cx="40" cy="20" r="3" />
        <path d="M19 36l3-7h20l3 7" fill="#9db1bf" />
      </g>
    </template>
    <template v-else-if="idx === 1">
      <circle cx="31" cy="19" r="12" fill="#ee63de" />
      <path fill="#6535ae" d="M0 15l24 16 26-16 14 2v27H0" />
      <path
        stroke="#74ffff"
        d="M0 16l22 14 16-9 26 9M0 36h64M0 41h64M4 44l24-12m30 12L35 32"
        fill="none"
      />
      <path stroke="#fff" d="M9 8h6m-3-3v6m38-1h4m-2-2v4" />
    </template>
    <template v-else-if="idx === 2">
      <path fill="#306968" d="M0 34l16-11 18 8 17-10 13 5v18H0" />
      <path d="M0 4q32 10 64-2" fill="none" stroke="#632f33" />
      <path
        transform="translate(10 6)"
        d="M0 0h8l3 7-3 8H0l-3-8Z M3 15v12"
        stroke="#a23623"
        fill="#ffbd42"
        stroke-width="2"
      />
      <path
        transform="translate(29 9)"
        d="M0 0h8l3 7-3 8H0l-3-8Z M3 15v12"
        stroke="#a23623"
        fill="#ffbd42"
        stroke-width="2"
      />
      <path
        transform="translate(48 6)"
        d="M0 0h8l3 7-3 8H0l-3-8Z M3 15v12"
        stroke="#a23623"
        fill="#ffbd42"
        stroke-width="2"
      />
    </template>
    <template v-else-if="idx === 3">
      <circle cx="32" cy="22" r="16" fill="#f47c42" stroke="#713a3a" />
      <path
        d="M16 22h32M32 6v32M22 9q12 14 0 26M42 9q-12 14 0 26"
        fill="none"
        stroke="#713a3a"
        stroke-width="2"
      />
    </template>
    <template v-else>
      <path
        fill="#226767"
        d="M15 0H9q-6 0-6 5v34h24V15h10v29h25V1H45v29H15"
      />
      <path d="M28 10v19q-11 0-6 6t10-2V14l10-2V6Z" fill="#ffdf5b" />
    </template>
  </svg>
</template>
