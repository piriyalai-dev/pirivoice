<script setup lang="ts">
export type PvStrokeIconName =
  | 'home'
  | 'chat'
  | 'people'
  | 'cal'
  | 'plus'
  | 'me'
  | 'search'
  | 'bell'
  | 'heart'
  | 'save'
  | 'right'
  | 'chev'
  | 'out'
  | 'more'
  | 'x'
  | 'tick'
  | 'grid'
  | 'school'
  | 'book'
  | 'lock'
  | 'vote'
  | 'pin'
  | 'flag'
  | 'bulb'
  | 'photo'
  | 'send'
  | 'job'
  | 'down'
  | 'back'
  | 'meg'
  | 'time'
  | 'tune'
  | 'edit'
  | 'shield'
  | 'eye'
  | 'eyeOff'
  | 'download'

export type PvIconName = PvStrokeIconName | 'logo' | 'check'

const ICON_PATHS: Record<PvStrokeIconName, string> = {
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  chat: 'M20.5 11a8.6 8.6 0 0 1-9 8.7 10 10 0 0 1-4-.9L3 21l1.5-4.8A8.8 8.8 0 1 1 20.5 11Z',
  people:
    'M14 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M8 3a3.5 3.5 0 1 0 .01 7A3.5 3.5 0 1 0 8 3M16 3a3.5 3.5 0 0 1 0 7m1 3a5 5 0 0 1 5 5v2',
  cal: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 14h1m5 0h1m-7 3h1',
  plus: 'M12 4v16M4 12h16',
  me: 'M20 21a8 7 0 0 0-16 0M12 3a4.5 4.5 0 1 0 .01 9A4.5 4.5 0 1 0 12 3',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6 3 5 3 8H3c0-3 3-2 3-8M10 20q2 3 4 0',
  heart: 'M12 21C-7 9 6-2 12 7c6-9 19 2 0 14Z',
  save: 'M6 3h12v18l-6-4-6 4Z',
  right: 'M4 12h16m-6-6 6 6-6 6',
  chev: 'M9 6l6 6-6 6',
  out: 'M6 18 18 6H7m11 0v11',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  x: 'M5 5l14 14M19 5 5 19',
  tick: 'M4 13l5 5L20 6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  school: 'M2 21h20M4 21V10l8-5 8 5v11M12 5V1l5 1-5 1M10 21v-6h4v6M7 11h.1m9.9 0h.1',
  book: 'M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1ZM12 5v15',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  vote: 'M5 20v-7M12 20V4m7 16V9',
  pin: 'M12 22S4 14 4 10a8 8 0 0 1 16 0c0 4-8 12-8 12ZM12 7a3 3 0 1 0 .01 6A3 3 0 1 0 12 7',
  flag: 'M5 22V3q4-2 8 0t7 0v11q-3 2-7 0t-8 0',
  bulb: 'M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4',
  photo: 'M3 3h18v18H3ZM3 17l5-6 5 5 3-3 5 5M15 7a1.5 1.5 0 1 0 .1 3A1.5 1.5 0 1 0 15 7',
  send: 'M3 3l19 9-19 9 4-9ZM7 12h15',
  job: 'M3 7h18v14H3ZM8 7V3h8v4M3 12q9 4 18 0M12 13v3',
  down: 'M6 9l6 6 6-6',
  back: 'M15 6l-6 6 6 6',
  meg: 'M3 9h6l11-5v16L9 15H3ZM9 9v6m-4 0 2 6h3l-2-6',
  time: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0M12 7v5l3 2',
  tune: 'M4 7h6m4 0h6M4 17h10m4 0h2M10 4h4v6h-4ZM14 14h4v6h-4Z',
  edit: 'M4 17 17 4l3 3L7 20H4ZM14 7l3 3',
  shield: 'M12 2 3 6v5q1 8 9 11 8-3 9-11V6ZM8 12l3 3 5-6',
  eye: 'M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7ZM12 9a3 3 0 1 0 .01 6A3 3 0 1 0 12 9',
  eyeOff:
    'M3 3l18 18M10.6 10.7a3 3 0 0 0 4.2 4.2M9.9 5.2A10.4 10.4 0 0 1 12 5c6.2 0 10 7 10 7a17.3 17.3 0 0 1-4.1 4.9M6.6 6.6A17.6 17.6 0 0 0 2 12s3.8 7 10 7a10.4 10.4 0 0 0 5.4-1.5',
  download: 'M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
}

defineProps<{
  name: PvIconName
  iconClass?: string
}>()
</script>

<template>
  <svg
    v-if="name === 'logo'"
    width="28"
    height="28"
    viewBox="0 0 40 40"
    aria-hidden="true"
    :class="iconClass"
  >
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
  <svg
    v-else-if="name === 'check'"
    class="check"
    :class="iconClass"
    viewBox="0 0 20 20"
    role="img"
    aria-label="บัญชีทางการ"
  >
    <path
      fill="currentColor"
      d="M10 0 13 2 17 3 18 7 20 10 18 13 17 17 13 18 10 20 7 18 3 17 2 13 0 10 2 7 3 3 7 2Z"
    />
    <path stroke="white" stroke-width="2" fill="none" d="M5 10l3 3 6-6" />
  </svg>
  <svg
    v-else
    aria-hidden="true"
    viewBox="0 0 24 24"
    class="ico"
    :class="iconClass"
    fill="none"
    stroke="currentColor"
    :stroke-width="name === 'more' ? 3.5 : 1.85"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path :d="ICON_PATHS[name]" />
  </svg>
</template>
