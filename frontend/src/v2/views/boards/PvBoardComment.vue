<script setup lang="ts">
import { computed, ref } from 'vue'
import { toggleCommentReaction } from '@/services/board'
import { fmtDayTime } from '@/datetime'
import type { BoardComment, ReactionType } from '@/types/board'
import PvAvatar from '@/v2/icons/PvAvatar.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import { applyReaction, boardReactions, errorMessage, mediaPhoto } from './boardPresentation'
import { getFixtureCommentImage } from '@/v2/fixtures/boardReference'

const props = defineProps<{
  boardId: number
  comment: BoardComment
  authenticated: boolean
  viewerId?: number
  canReply: boolean
  moderator: boolean
  fixture?: boolean
  parentName?: string
}>()
const emit = defineEmits<{
  reply: [comment: BoardComment]
  report: [comment: BoardComment]
  hide: [comment: BoardComment]
  zoom: [src: string]
  login: []
}>()
const name = computed(() => props.comment.commenter_name || 'ผู้ใช้')
const avatar = computed(() =>
  props.fixture ? (props.comment.id === 1 ? 2 : props.comment.id === 2 ? 3 : 1) : null,
)
const photo = computed(() => {
  if (import.meta.env.VITE_UI_FIXTURE === '1' && props.fixture && props.comment.id === 1) {
    const src = getFixtureCommentImage()
    return { thumb: src, full: src }
  }
  return mediaPhoto(props.comment.image)
})
const { showToast } = usePvToast()
const menu = ref(false)
const pending = ref(false)
const reaction = computed(() =>
  boardReactions.find((item) => item.type === props.comment.my_reaction),
)

function openReactions() {
  if (!props.authenticated) emit('login')
  else menu.value = true
}

async function react(type: ReactionType) {
  if (!props.authenticated || pending.value) return
  pending.value = true
  try {
    applyReaction(props.comment, await toggleCommentReaction(props.boardId, props.comment.id, type))
    menu.value = false
  } catch (err) {
    showToast(errorMessage(err, 'ส่งรีแอ็กชันไม่สำเร็จ'))
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="cm" :class="{ 'pv-comment-child': parentName }">
    <PvAvatar :name="comment.commenter_first_name || name" :variant="avatar" />
    <div class="grow">
      <b class="by">{{ name }}</b>
      <small v-if="!fixture">{{ fmtDayTime(comment.created_at) }}</small>
      <div class="detailtext">
        <b v-if="parentName" class="red">@{{ parentName }} </b>{{ comment.body }}
      </div>
      <button v-if="photo" type="button" @click="emit('zoom', photo.full)">
        <img :src="photo.thumb" alt="รูปในความคิดเห็น" :loading="fixture ? 'eager' : 'lazy'" />
      </button>
      <div class="small-actions">
        <button v-if="canReply" type="button" @click="emit('reply', comment)">ตอบกลับ</button>
        <button
          v-if="authenticated && (comment.user_id == null || comment.user_id !== viewerId)"
          type="button"
          @click="emit('report', comment)"
        >
          รายงาน
        </button>
        <button type="button" :class="{ red: reaction }" @click="openReactions">
          {{ reaction ? reaction.glyph + ' ' + reaction.label : 'ถูกใจ'
          }}{{ comment.reaction_count ? ' ' + comment.reaction_count : '' }}
        </button>
        <button v-if="moderator" type="button" @click="emit('hide', comment)">ซ่อน</button>
      </div>
    </div>
  </div>
  <PvBoardComment
    v-for="reply in comment.replies"
    :key="reply.id"
    :board-id="boardId"
    :comment="reply"
    :authenticated="authenticated"
    :viewer-id="viewerId"
    :can-reply="canReply"
    :moderator="moderator"
    :fixture="fixture"
    :parent-name="name"
    @reply="emit('reply', $event)"
    @report="emit('report', $event)"
    @hide="emit('hide', $event)"
    @zoom="emit('zoom', $event)"
    @login="emit('login')"
  />
  <PvSheet v-model="menu" title="รีแอ็กชันความคิดเห็น">
    <div class="row">
      <button
        v-for="item in boardReactions"
        :key="item.type"
        type="button"
        class="reaction"
        :aria-label="item.label"
        :aria-pressed="reaction?.type === item.type"
        :class="{ active: reaction?.type === item.type }"
        :disabled="pending"
        @click="react(item.type)"
      >
        {{ item.glyph }}
      </button>
    </div>
  </PvSheet>
</template>

<style scoped>
.pv-comment-child {
  margin-inline-start: 22px;
}
.small-actions {
  flex-wrap: wrap;
}
</style>
