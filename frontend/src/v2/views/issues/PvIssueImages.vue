<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { IssueImage } from '@/types/issue'
import { absoluteMediaUrl, formatBytes } from '@/utils/media'
import { KIND_LABELS } from '@/utils/issueImages'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvLightbox from '@/v2/primitives/PvLightbox.vue'
import { receiptText } from './issueAccess'

const props = defineProps<{
  images: IssueImage[]
  hasAssignee: boolean
  canRemove?: (image: IssueImage) => boolean
  busy?: boolean
}>()

const emit = defineEmits<{ refresh: []; remove: [image: IssueImage] }>()
const broken = ref<string[]>([])
const selected = ref<IssueImage | null>(null)

const imageSrc = computed(() => (selected.value ? absoluteMediaUrl(selected.value.url) : null))

watch(
  () => props.images,
  (next) => {
    broken.value = []
    if (selected.value)
      selected.value = next.find((image) => image.id === selected.value?.id) ?? null
  },
)

function markBroken(image: IssueImage) {
  if (!broken.value.includes(image.id)) broken.value = [...broken.value, image.id]
}
</script>

<template>
  <div v-if="images.length" class="sp">
    <div class="pics">
      <figure v-for="(image, index) in images" :key="image.id">
        <button
          v-if="!broken.includes(image.id)"
          type="button"
          class="thumb"
          :aria-label="`เปิดดูรูปที่ ${index + 1} (${KIND_LABELS[image.kind]})`"
          @click="selected = image"
        >
          <img
            :src="absoluteMediaUrl(image.thumb_url)"
            :alt="`${KIND_LABELS[image.kind]} รูปที่ ${index + 1}`"
            loading="lazy"
            @error="markBroken(image)"
          />
        </button>
        <button
          v-else
          type="button"
          class="thumb"
          aria-label="โหลดรูปใหม่"
          @click="emit('refresh')"
        >
          โหลดรูปไม่ได้ · ลองใหม่
        </button>
        <figcaption>
          <span>{{ KIND_LABELS[image.kind] }} · {{ formatBytes(image.bytes) }}</span>
          <span
            v-if="receiptText(image, hasAssignee)"
            data-testid="issue-image-receipt"
            class="receipt"
          >
            {{ receiptText(image, hasAssignee) }}
          </span>
          <PvButton
            v-if="canRemove?.(image)"
            variant="textbtn"
            :disabled="busy"
            :aria-label="`ลบรูปความคืบหน้าที่ ${index + 1}`"
            @click="emit('remove', image)"
            >ลบรูป</PvButton
          >
        </figcaption>
      </figure>
    </div>
    <PvButton variant="textbtn" @click="emit('refresh')">โหลดรูปใหม่</PvButton>
  </div>
  <PvLightbox
    :src="imageSrc"
    :alt="selected ? `${KIND_LABELS[selected.kind]}ภาพขยาย` : 'ภาพขยาย'"
    @close="selected = null"
  />
</template>

<style scoped>
figure {
  margin: 0;
}
.thumb {
  display: block;
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--pv-line);
  border-radius: 12px;
  background: var(--pv-bg);
  padding: 0;
}
.thumb img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
}
figcaption {
  display: grid;
  gap: 2px;
  padding-top: 4px;
  font-size: 11px;
  color: var(--pv-dim);
}
.receipt {
  color: var(--pv-green);
  font-weight: 600;
}
</style>
