<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import PvIcon from '@/v2/icons/PvIcon.vue'

const props = withDefaults(
  defineProps<{
    src: string | null
    alt?: string
  }>(),
  {
    alt: 'ภาพขยาย',
  },
)

const emit = defineEmits<{
  close: []
}>()

const dialogEl = ref<HTMLDialogElement | null>(null)
let triggerEl: HTMLElement | null = null

function closeLightbox() {
  const el = dialogEl.value
  if (el?.open && typeof el.close === 'function') {
    el.close()
  }
  emit('close')
}

function onNativeClose() {
  emit('close')
  if (triggerEl && typeof triggerEl.focus === 'function' && document.contains(triggerEl)) {
    triggerEl.focus()
  }
  triggerEl = null
}

watch(
  () => props.src,
  async (val) => {
    if (val) {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        triggerEl = document.activeElement
      }
      await nextTick()
      const el = dialogEl.value
      if (el && !el.open) {
        if (typeof el.showModal === 'function') {
          el.showModal()
        } else {
          el.setAttribute('open', '')
        }
      }
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  const el = dialogEl.value
  if (el?.open && typeof el.close === 'function') {
    el.close()
  }
})
</script>

<template>
  <Teleport to="body">
    <dialog
      v-if="src"
      ref="dialogEl"
      style="
        background: #15171d;
        width: 100vw;
        max-width: 100vw;
        height: 100dvh;
        max-height: 100dvh;
        margin: 0;
        border-radius: 0;
      "
      @close="onNativeClose"
    >
      <div class="overlay">
        <img :alt="alt" :src="src" />
        <button type="button" class="light" @click="closeLightbox">
          <PvIcon name="x" />ปิดภาพ
        </button>
      </div>
    </dialog>
  </Teleport>
</template>
