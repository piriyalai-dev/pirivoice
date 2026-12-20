<script setup lang="ts">
import { computed, ref } from 'vue'
import { submitVote } from '@/services/board'
import type { BoardDetail, VoteChoice } from '@/types/board'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvPollArt from '@/v2/icons/PvPollArt.vue'
import { errorMessage, httpStatus, safePhotoUrl } from './boardPresentation'

const props = defineProps<{ board: BoardDetail; authenticated: boolean; illustrate?: boolean }>()
const emit = defineEmits<{ login: []; refresh: [] }>()
const selected = ref<number | null>(null)
const pending = ref(false)
const error = ref('')
const refreshRequired = ref(false)
const voted = computed(() => props.board.my_vote_choice_id != null)
const closed = computed(() => props.board.status !== 'active')
const showResults = computed(() => voted.value || closed.value)
function percent(choice: VoteChoice) {
  return props.board.total_votes
    ? Math.round((choice.vote_count * 100) / props.board.total_votes)
    : 0
}
async function confirm() {
  if (!props.authenticated) {
    emit('login')
    return
  }
  const board = props.board
  const choice = board.choices.find((option) => option.id === selected.value)
  if (!choice || pending.value || showResults.value || refreshRequired.value) return
  pending.value = true
  error.value = ''
  try {
    const result = await submitVote(board.id, choice.id)
    board.my_vote_choice_id = result.choice_id
    board.total_votes += 1
    const votedChoice = board.choices.find((option) => option.id === result.choice_id)
    if (votedChoice) votedChoice.vote_count += 1
    emit('refresh')
  } catch (err) {
    error.value = errorMessage(err, 'โหวตไม่สำเร็จ')
    if (httpStatus(err) === 409 || httpStatus(err) === 404) {
      refreshRequired.value = true
      emit('refresh')
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="poll">
    <p v-if="!board.choices.length">ยังไม่มีตัวเลือกโหวต</p>
    <template v-for="(choice, index) in board.choices" :key="choice.id">
      <div v-if="showResults" class="opt" :class="{ sel: board.my_vote_choice_id === choice.id }">
        <span class="bar" :style="{ width: percent(choice) + '%' }"></span>
        <PvPollArt v-if="illustrate" :variant="index" />
        <img
          v-else-if="choice.image_url && safePhotoUrl(choice.image_url)"
          class="art pv-poll-photo"
          :src="safePhotoUrl(choice.image_url) ?? undefined"
          alt=""
        />
        <span
          >{{ choice.choice_text
          }}<small v-if="choice.description">{{ choice.description }}</small></span
        >
        <PvIcon v-if="board.my_vote_choice_id === choice.id" name="tick" />
        <b class="end">{{ percent(choice) }}%</b>
      </div>
      <button
        v-else
        type="button"
        class="opt"
        :class="{ sel: selected === choice.id }"
        :disabled="pending || refreshRequired"
        :aria-pressed="selected === choice.id"
        @click="authenticated ? (selected = choice.id) : emit('login')"
      >
        <PvPollArt v-if="illustrate" :variant="index" />
        <img
          v-else-if="choice.image_url && safePhotoUrl(choice.image_url)"
          class="art pv-poll-photo"
          :src="safePhotoUrl(choice.image_url) ?? undefined"
          alt=""
        />
        <span
          >{{ choice.choice_text
          }}<small v-if="choice.description">{{ choice.description }}</small></span
        >
        <i class="circle"></i>
      </button>
    </template>
    <div class="row">
      <small class="grow">{{ board.total_votes }} เสียง</small>
      <b v-if="closed" class="good">ปิดโหวตแล้ว</b>
      <b v-else-if="voted" class="good">โหวตแล้ว</b>
      <button v-else-if="!authenticated" type="button" class="primary" @click="emit('login')">
        เข้าสู่ระบบเพื่อโหวต
      </button>
      <button
        v-else
        type="button"
        class="primary"
        :disabled="selected === null || pending || refreshRequired"
        @click="confirm"
      >
        ยืนยันโหวต
      </button>
    </div>
    <p v-if="error && !showResults" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.pv-poll-photo {
  object-fit: cover;
  border-radius: 8px;
}
</style>
