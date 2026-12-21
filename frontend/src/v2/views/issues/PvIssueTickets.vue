<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { Issue } from '@/types/issue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvIcon from '@/v2/icons/PvIcon.vue'
import { issueRowMeta, issueStatusLabel, issueStatusTag } from './issuePresentation'

defineProps<{
  issues: Issue[]
  loading: boolean
  error: string
  emptyText: string
  emptyDetail?: string
  backQuery?: Record<string, string>
}>()

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <PvEmpty v-if="loading" mode="loading" message="กำลังโหลดเรื่อง…" />
  <PvEmpty v-else-if="error" mode="error" :message="error" @retry="emit('retry')" />
  <PvEmpty v-else-if="!issues.length" :message="emptyText" />
  <template v-else>
    <p v-if="emptyDetail" class="muted">{{ emptyDetail }}</p>
    <RouterLink
      v-for="issue in issues"
      :key="issue.id"
      class="ticketLine"
      :to="{ name: 'issue-detail', params: { id: issue.id }, query: backQuery }"
    >
      <span class="grow">
        <b>{{ issue.title }}</b>
        <small>{{ issueRowMeta(issue) }}</small>
      </span>
      <span class="tag" :class="issueStatusTag(issue.status)">{{ issueStatusLabel(issue.status) }}</span>
      <PvIcon name="chev" icon-class="muted" />
    </RouterLink>
  </template>
</template>

<style scoped>
.ticketLine {
  text-decoration: none;
  color: inherit;
  text-align: left;
}
</style>
