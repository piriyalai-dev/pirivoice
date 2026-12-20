<script setup lang="ts">
import PvIcon, { type PvStrokeIconName } from '@/v2/icons/PvIcon.vue'

withDefaults(
  defineProps<{
    icon: PvStrokeIconName
    title: string
    subtitle?: string
    badgeTone?: '' | 'rose' | 'mint' | 'sand'
    trailingIcon?: PvStrokeIconName | null
    trailingMuted?: boolean
    href?: string | null
    external?: boolean
  }>(),
  {
    subtitle: '',
    badgeTone: '',
    trailingIcon: 'chev',
    trailingMuted: true,
    href: null,
    external: false,
  },
)
</script>

<template>
  <a
    v-if="href"
    class="linkrow"
    :href="href"
    :target="external ? '_blank' : undefined"
    :rel="external ? 'noopener noreferrer' : undefined"
  >
    <span class="badge" :class="badgeTone">
      <PvIcon :name="icon" />
    </span>
    <span class="grow">
      <b>{{ title }}</b>
      <small v-if="subtitle">{{ subtitle }}</small>
    </span>
    <PvIcon
      v-if="trailingIcon"
      :name="trailingIcon"
      :icon-class="trailingMuted ? 'muted' : ''"
    />
  </a>
  <button v-else type="button" class="linkrow">
    <span class="badge" :class="badgeTone">
      <PvIcon :name="icon" />
    </span>
    <span class="grow">
      <b>{{ title }}</b>
      <small v-if="subtitle">{{ subtitle }}</small>
    </span>
    <PvIcon
      v-if="trailingIcon"
      :name="trailingIcon"
      :icon-class="trailingMuted ? 'muted' : ''"
    />
  </button>
</template>
