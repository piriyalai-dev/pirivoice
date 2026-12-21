<script setup lang="ts">
import { useRouter } from 'vue-router'
import { PLAYBOOKS } from '@/types/playbook'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'

const router = useRouter()

function getSavedPage(id: string): number | null {
  try {
    const raw = localStorage.getItem(`piri_playbook_page_${id}`)
    if (!raw) return null
    const parsed = Number.parseInt(raw, 10)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  } catch {
    return null
  }
}

function subtitleFor(id: string, desc: string, totalPages: number): string {
  const saved = getSavedPage(id)
  if (!saved) return desc
  return `อ่านถึงหน้า ${saved}/${totalPages} · ${desc}`
}
</script>

<template>
  <section class="pv-playbooks-view">
    <PvTitleBar title="คู่มือการทำงาน" />
    <PvPaper>
      <PvLinkRow
        v-for="pb in PLAYBOOKS"
        :key="pb.id"
        icon="book"
        :title="pb.title"
        :subtitle="subtitleFor(pb.id, pb.description, pb.totalPages)"
        @click="router.push({ name: 'playbook-reader', params: { id: pb.id } })"
      />
    </PvPaper>
  </section>
</template>

<style scoped>
</style>
