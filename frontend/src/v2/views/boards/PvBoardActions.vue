<script setup lang="ts">
import { computed } from 'vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import { boardReactions } from './boardPresentation'
import type { BoardSummary } from '@/types/board'

const props = defineProps<{
  board: BoardSummary
  border: boolean
  canComment: boolean
  authenticated: boolean
  saved: boolean
  saving: boolean
  reacting: boolean
  sharing: boolean
}>()
const emit = defineEmits<{ react: []; comments: []; share: []; save: [] }>()
const reaction = computed(() =>
  boardReactions.find((item) => item.type === props.board.my_reaction),
)
</script>

<template>
  <div class="actions" :class="{ border }">
    <button
      type="button"
      class="act"
      :class="{ selected: reaction }"
      aria-label="ถูกใจโพสต์"
      :aria-pressed="Boolean(reaction)"
      :disabled="reacting"
      @click="emit('react')"
    >
      <template v-if="reaction && reaction.type !== 'love'">{{ reaction.glyph }}</template>
      <PvIcon v-else name="heart" />{{ board.reaction_count || '' }}
    </button>
    <button
      v-if="canComment"
      type="button"
      class="act"
      aria-label="ความคิดเห็น"
      @click="emit('comments')"
    >
      <PvIcon name="chat" />{{ board.comment_count || '' }}
    </button>
    <button type="button" class="act" aria-label="แชร์" :disabled="sharing" @click="emit('share')">
      <PvIcon name="send" />{{ board.share_count || '' }}
    </button>
    <button
      v-if="authenticated"
      type="button"
      class="act end"
      :class="{ selected: saved }"
      aria-label="บันทึก"
      :aria-pressed="saved"
      :disabled="saving"
      @click="emit('save')"
    >
      <PvIcon name="save" />
    </button>
  </div>
</template>
