<script setup lang="ts">
import { computed } from 'vue'
import { REACTION_DISPLAY, topReactionTypes } from '@/constants/reactions'
import type { ReactionType } from '@/types/board'
import ReactionIcon from './ReactionIcon.vue'

const props = withDefaults(
  defineProps<{
    reactionCount: number
    reactionCounts?: Partial<Record<ReactionType, number>>
    size?: 'sm' | 'md'
  }>(),
  { reactionCounts: () => ({}), size: 'md' },
)

const topTypes = computed(() => topReactionTypes(props.reactionCounts, 3))
const summaryLabel = computed(() =>
  topTypes.value.map((t) => `${REACTION_DISPLAY[t].label} ${props.reactionCounts?.[t] ?? 0}`).join(', '),
)
</script>

<template>
  <span
    v-if="reactionCount > 0"
    class="inline-flex items-center gap-1.5 text-ink-2"
    :class="size === 'sm' ? 'text-[11px]' : 'text-xs'"
    :title="summaryLabel"
  >
    <span v-if="topTypes.length" class="inline-flex items-center -space-x-1">
      <span
        v-for="t in topTypes"
        :key="t"
        class="inline-flex items-center justify-center rounded-full bg-surface ring-1 ring-surface"
        :class="size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'"
      >
        <ReactionIcon :type="t" :size="size === 'sm' ? 'xs' : 'sm'" />
      </span>
    </span>
    <span class="tabular-nums font-medium">{{ reactionCount.toLocaleString('en-US') }}</span>
  </span>
</template>
