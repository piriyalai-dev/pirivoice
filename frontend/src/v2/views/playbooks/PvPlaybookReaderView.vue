<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getPlaybookById, playbookVolume, PLAYBOOKS } from '@/types/playbook'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvPaper from '@/v2/primitives/PvPaper.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'

const route = useRoute()
const router = useRouter()

const playbook = computed(() => getPlaybookById(String(route.params.id ?? '')))
const currentPage = ref(1)
const pageFailed = ref(false)
const lightboxOpen = ref(false)

function storageKey(id: string): string {
  return `piri_playbook_page_${id}`
}

function loadSavedPage() {
  const pb = playbook.value
  if (!pb) return
  pageFailed.value = false
  try {
    const raw = localStorage.getItem(storageKey(pb.id))
    const parsed = raw ? Number.parseInt(raw, 10) : 1
    currentPage.value =
      Number.isFinite(parsed) && parsed >= 1 && parsed <= pb.totalPages ? parsed : 1
  } catch {
    currentPage.value = 1
  }
}

function persistPage(page: number) {
  const pb = playbook.value
  if (!pb) return
  try {
    localStorage.setItem(storageKey(pb.id), String(page))
  } catch {
    /* ignore storage quota */
  }
}

watch(() => route.params.id, loadSavedPage, { immediate: true })

watch(currentPage, (page) => {
  pageFailed.value = false
  persistPage(page)
})

const pageSrc = computed(() => {
  const pb = playbook.value
  if (!pb) return ''
  return `${pb.basePath}page-${String(currentPage.value).padStart(2, '0')}.webp`
})

const pageOptions = computed(() => {
  const pb = playbook.value
  if (!pb) return []
  return Array.from({ length: pb.totalPages }, (_, i) => i + 1)
})

const nextPlaybook = computed(() => {
  const pb = playbook.value
  if (!pb) return undefined
  const idx = PLAYBOOKS.findIndex((p) => p.id === pb.id)
  return idx >= 0 ? PLAYBOOKS[idx + 1] : undefined
})

function goToPage(page: number) {
  const pb = playbook.value
  if (!pb) return
  const clamped = Math.max(1, Math.min(pb.totalPages, page))
  currentPage.value = clamped
}

function onSelectChange(e: Event) {
  const val = Number.parseInt((e.target as HTMLSelectElement).value, 10)
  if (Number.isFinite(val)) goToPage(val)
}

function onKeyDown(e: KeyboardEvent) {
  if (lightboxOpen.value) return
  const tag = (e.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (e.key === 'ArrowLeft') goToPage(currentPage.value - 1)
  else if (e.key === 'ArrowRight') goToPage(currentPage.value + 1)
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <section class="pv-reader-view">
    <PvTitleBar :title="playbook ? `เล่มที่ ${playbookVolume(playbook.id)} · ${playbook.title}` : 'คู่มือการทำงาน'">
      <PvButton variant="light" icon="back" @click="router.push({ name: 'playbooks' })">
        คู่มือทั้งหมด
      </PvButton>
    </PvTitleBar>

    <PvEmpty v-if="!playbook" message="ไม่พบคู่มือเล่มที่ระบุ" />

    <template v-else>
      <PvPaper class="pv-reader-bar">
        <div class="row pv-reader-controls">
          <PvButton
            variant="light"
            icon="back"
            :disabled="currentPage <= 1"
            aria-label="หน้าก่อนหน้า"
            @click="goToPage(currentPage - 1)"
          >
            ก่อนหน้า
          </PvButton>
          <select
            class="pv-page-select grow"
            :value="currentPage"
            aria-label="เลือกหน้า"
            @change="onSelectChange"
          >
            <option v-for="n in pageOptions" :key="n" :value="n">
              หน้า {{ n }} / {{ playbook.totalPages }}
            </option>
          </select>
          <PvButton
            variant="light"
            icon="right"
            :disabled="currentPage >= playbook.totalPages"
            aria-label="หน้าถัดไป"
            @click="goToPage(currentPage + 1)"
          >
            ถัดไป
          </PvButton>
        </div>
        <div class="row pv-reader-meta">
          <span class="muted grow">{{ playbook.description }}</span>
          <a :href="playbook.pdfUrl" download class="textbtn">ดาวน์โหลด PDF</a>
        </div>
      </PvPaper>

      <PvPaper class="pv-reader-stage">
        <PvNote v-if="pageFailed">
          ยังไม่พบไฟล์ภาพของหน้า {{ currentPage }} ({{ pageSrc }})
        </PvNote>
        <button
          v-else
          type="button"
          class="pv-page-btn"
          aria-label="ขยายดูภาพเต็มจอ"
          @click="lightboxOpen = true"
        >
          <img
            :src="pageSrc"
            :alt="`${playbook.title} — หน้า ${currentPage}`"
            class="pv-page-img"
            @error="pageFailed = true"
          />
        </button>
      </PvPaper>

      <PvPaper v-if="nextPlaybook">
        <button
          type="button"
          class="linkrow"
          @click="router.push({ name: 'playbook-reader', params: { id: nextPlaybook.id } })"
        >
          <span class="grow">
            <small class="muted">อ่านเล่มถัดไป</small>
            <b>เล่มที่ {{ playbookVolume(nextPlaybook.id) }} · {{ nextPlaybook.title }}</b>
          </span>
        </button>
      </PvPaper>

      <PvLightbox
        :src="lightboxOpen ? pageSrc : null"
        :alt="`${playbook.title} — หน้า ${currentPage}`"
        @close="lightboxOpen = false"
      />
    </template>
  </section>
</template>

<style scoped>
.pv-reader-view {
  display: grid;
  gap: 12px;
}
.pv-reader-bar {
  position: sticky;
  top: 66px;
  z-index: 15;
  display: grid;
  gap: 8px;
}
.pv-reader-controls {
  gap: 8px;
}
.pv-page-select {
  min-width: 0;
}
.pv-reader-meta {
  gap: 8px;
  align-items: baseline;
}
.pv-reader-stage {
  padding: 10px;
}
.pv-page-btn {
  display: block;
  width: 100%;
  border: 0;
  background: transparent;
  padding: 0;
  cursor: zoom-in;
}
.pv-page-img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 10px;
}
</style>
