<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import PvIcon from '@/v2/icons/PvIcon.vue'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    title: string
    headingId?: string
  }>(),
  {
    headingId: undefined,
  },
)

const emit = defineEmits<{
  'update:modelValue': [open: boolean]
}>()

const fallbackId = `pv-dt-${useId()}`
const dialogEl = ref<HTMLDialogElement | null>(null)
let triggerEl: HTMLElement | null = null
let notifiedClose = false

function openDialog(el: HTMLDialogElement) {
  if (!el.open) {
    if (typeof el.showModal === 'function') {
      el.showModal()
    } else {
      el.setAttribute('open', '')
    }
  }
  el.scrollTop = 0
}

function notifyClose() {
  if (notifiedClose || !props.modelValue) return
  notifiedClose = true
  emit('update:modelValue', false)
}

function closeSheet() {
  const el = dialogEl.value
  if (el?.open && typeof el.close === 'function') {
    el.close()
  }
  notifyClose()
}

function onNativeClose() {
  notifyClose()
  if (triggerEl && typeof triggerEl.focus === 'function' && document.contains(triggerEl)) {
    triggerEl.focus()
  }
  triggerEl = null
}

function onBackdropClick(e: MouseEvent) {
  if (e.target === dialogEl.value) {
    closeSheet()
  }
}

watch(
  () => props.modelValue,
  async (isOpen) => {
    if (isOpen) {
      notifiedClose = false
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        triggerEl = document.activeElement
      }
      await nextTick()
      if (dialogEl.value) {
        openDialog(dialogEl.value)
      }
    } else {
      const el = dialogEl.value
      if (el?.open) {
        if (typeof el.close === 'function') {
          el.close()
        } else {
          el.removeAttribute('open')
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
      v-if="modelValue"
      ref="dialogEl"
      :aria-labelledby="headingId || fallbackId"
      @click="onBackdropClick"
      @close="onNativeClose"
    >
      <div class="sheet">
        <div class="row sheethead">
          <h2 :id="headingId || fallbackId" class="grow">{{ title }}</h2>
          <button
            type="button"
            class="ic"
            aria-label="ปิด"
            title="ปิด"
            @click="closeSheet"
          >
            <PvIcon name="x" />
          </button>
        </div>
        <slot />
        <div v-if="$slots.footer" class="foot row">
          <slot name="footer" />
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
