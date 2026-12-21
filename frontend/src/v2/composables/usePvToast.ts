import { computed, ref } from 'vue'

const currentToast = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

export function usePvToast() {
  function showToast(text: string, durationMs = 2400) {
    if (toastTimer !== null) {
      clearTimeout(toastTimer)
      toastTimer = null
    }
    currentToast.value = text
    if (text) {
      toastTimer = setTimeout(() => {
        currentToast.value = null
        toastTimer = null
      }, durationMs)
    }
  }

  function clearToast() {
    if (toastTimer !== null) {
      clearTimeout(toastTimer)
      toastTimer = null
    }
    currentToast.value = null
  }

  return {
    toastMessage: computed(() => currentToast.value),
    showToast,
    clearToast,
  }
}
