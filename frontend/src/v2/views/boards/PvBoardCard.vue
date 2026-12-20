<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toggleBoardReaction } from '@/services/board'
import {
  BOARD_TYPE_LABELS,
  boardAuthorFallback,
  type BoardSummary,
  type ReactionType,
} from '@/types/board'
import { fmtRelative } from '@/datetime'
import PvAvatar from '@/v2/icons/PvAvatar.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvGallery from '@/v2/primitives/PvGallery.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvField from '@/v2/primitives/PvField.vue'
import { usePvToast } from '@/v2/composables/usePvToast'
import {
  applyReaction,
  boardPhotos,
  boardReactions,
  errorMessage,
  sharePost,
} from './boardPresentation'
import PvBoardActions from './PvBoardActions.vue'
import type { FixtureFeedPost } from '@/v2/fixtures/referenceAdapter'

const props = withDefaults(
  defineProps<{
    board: BoardSummary
    full?: boolean
    authenticated: boolean
    saved?: boolean
    saving?: boolean
    slide?: number
    canComment?: boolean
    moderator?: boolean
    openMenu?: boolean
    fixture?: FixtureFeedPost
  }>(),
  {
    full: false,
    saved: false,
    saving: false,
    slide: 0,
    canComment: true,
    moderator: false,
    openMenu: false,
    fixture: undefined,
  },
)
const emit = defineEmits<{
  open: [section?: 'comments']
  login: []
  save: []
  zoom: [url: string]
  hide: []
  'update:slide': [index: number]
}>()
const name = computed(() =>
  props.board.is_anonymous
    ? 'ไม่แสดงชื่อ'
    : props.board.author_name || boardAuthorFallback(props.board.board_type),
)
const meta = computed(() =>
  props.fixture ? props.fixture.meta : fmtRelative(props.board.created_at),
)
const type = computed(() => props.fixture?.type ?? BOARD_TYPE_LABELS[props.board.board_type])
const photos = computed(
  () => props.fixture?.pics.map((src) => ({ thumb: src, full: src })) ?? boardPhotos(props.board),
)
const summary = computed(() =>
  props.full || props.board.description.length <= 230
    ? props.board.description
    : props.board.description.slice(0, 230) + '…',
)
const menu = ref(props.openMenu)
const reacting = ref(false)
const sharing = ref(false)
const shareLink = ref('')
const { showToast } = usePvToast()
watch(
  () => props.openMenu,
  (value) => {
    menu.value = value
  },
)

async function react(type: ReactionType) {
  if (!props.authenticated) {
    emit('login')
    return
  }
  if (reacting.value) return
  const board = props.board
  reacting.value = true
  try {
    applyReaction(board, await toggleBoardReaction(board.id, type))
    menu.value = false
  } catch (error) {
    showToast(errorMessage(error, 'ส่งรีแอ็กชันไม่สำเร็จ'))
  } finally {
    reacting.value = false
  }
}

async function share() {
  if (sharing.value) return
  sharing.value = true
  try {
    shareLink.value =
      (await sharePost(props.board, props.authenticated, () => showToast('คัดลอกลิงก์แล้ว'))) ?? ''
    menu.value = false
  } catch (error) {
    showToast(errorMessage(error, 'แชร์โพสต์ไม่สำเร็จ'))
  } finally {
    sharing.value = false
  }
}

function hide() {
  menu.value = false
  emit('hide')
}

function save() {
  menu.value = false
  emit('save')
}
</script>

<template>
  <article class="paper post">
    <div class="row face">
      <PvAvatar :variant="fixture?.avatarVariant" :name="name" />
      <div class="grow">
        <b class="who"
          >{{ name }}<template v-if="fixture?.isOfficial"> <PvIcon name="check" /></template
        ></b>
        <small>{{ meta }} · {{ type }}</small>
      </div>
      <button type="button" class="ic" aria-label="ตัวเลือกโพสต์" @click="menu = true">
        <PvIcon name="more" />
      </button>
    </div>

    <PvGallery
      v-if="photos.length"
      :photos="photos"
      :model-value="slide"
      :eager="full || Boolean(fixture)"
      @update:model-value="emit('update:slide', $event)"
      @zoom="emit('zoom', $event)"
    />
    <PvBoardActions
      v-if="photos.length"
      :board="board"
      :border="false"
      :can-comment="canComment"
      :authenticated="authenticated"
      :saved="saved"
      :saving="saving"
      :reacting="reacting"
      :sharing="sharing"
      @react="react(board.my_reaction ?? 'love')"
      @comments="emit('open', 'comments')"
      @share="share"
      @save="save"
    />

    <h2 v-if="full" class="title">{{ board.title }}</h2>
    <button v-else type="button" class="title" @click="emit('open')">{{ board.title }}</button>
    <p class="detailtext">{{ summary }}</p>
    <button
      v-if="!full && board.description.length > 230"
      type="button"
      class="textbtn"
      @click="emit('open')"
    >
      อ่านต่อ
    </button>
    <slot />
    <button
      v-if="!full && fixture?.firstReply"
      type="button"
      class="reply"
      @click="emit('open', 'comments')"
    >
      <PvAvatar :variant="fixture.firstReply.avatarVariant" :name="fixture.firstReply.author" />
      <span
        ><b>{{ fixture.firstReply.author }}</b
        >{{ fixture.firstReply.body
        }}<template v-if="fixture.firstReply.hasPhoto"> <PvIcon name="photo" /></template
      ></span>
    </button>
    <PvBoardActions
      v-if="!photos.length"
      :board="board"
      :border="true"
      :can-comment="canComment"
      :authenticated="authenticated"
      :saved="saved"
      :saving="saving"
      :reacting="reacting"
      :sharing="sharing"
      @react="react(board.my_reaction ?? 'love')"
      @comments="emit('open', 'comments')"
      @share="share"
      @save="save"
    />
  </article>

  <PvSheet v-model="menu" title="ตัวเลือกโพสต์">
    <div v-if="authenticated" class="row" role="group" aria-label="รีแอ็กชัน">
      <button
        v-for="reaction in boardReactions"
        :key="reaction.type"
        type="button"
        class="reaction"
        :class="{ active: board.my_reaction === reaction.type }"
        :aria-label="reaction.label"
        :aria-pressed="board.my_reaction === reaction.type"
        :disabled="reacting"
        @click="react(reaction.type)"
      >
        {{ reaction.glyph }}
      </button>
    </div>
    <PvLinkRow
      v-if="authenticated"
      icon="save"
      :title="saved ? 'นำออกจากบันทึก' : 'บันทึกโพสต์'"
      subtitle="ของฉัน → บันทึกไว้"
      :disabled="saving"
      @click="save"
    />
    <PvLinkRow icon="send" title="แชร์โพสต์" @click="share" />
    <PvLinkRow
      v-if="moderator"
      icon="shield"
      title="ซ่อนบอร์ดจากสาธารณะ"
      @click="hide"
    />
  </PvSheet>
  <PvSheet :model-value="Boolean(shareLink)" title="แชร์โพสต์" @update:model-value="shareLink = ''">
    <PvField :model-value="shareLink" label="ลิงก์สำหรับแชร์" readonly />
  </PvSheet>
</template>
