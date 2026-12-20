import { defineAsyncComponent, defineComponent, h, type Component } from 'vue'
import { useUiVersion } from '@/v2/composables/useUiVersion'

const V2AppShell = defineAsyncComponent(() => import('@/v2/shell/PvAppShell.vue'))
const LegacyMainLayout = defineAsyncComponent(() => import('@/layouts/MainLayout.vue'))

/**
 * ตัวสลับ Layout ระดับ `/app` แบบ Lazy — โหลดเฉพาะ Layout ของโหมดที่ใช้งานจริง
 * เมื่ออยู่ในโหมด `v2` จะไม่ fetch หรือ mount `MainLayout.vue` เลย
 */
export const AppShellSwitch = defineComponent({
  name: 'AppShellSwitch',
  setup() {
    const { activeDocumentUi } = useUiVersion()
    return () =>
      h(activeDocumentUi.value === 'v2' ? V2AppShell : LegacyMainLayout)
  },
})

export function resolveUiView(
  v2Loader: () => Promise<{ default: Component }>,
  legacyLoader: () => Promise<{ default: Component }>,
) {
  const V2View = defineAsyncComponent(v2Loader)
  const LegacyView = defineAsyncComponent(legacyLoader)
  return defineComponent({
    name: 'UiRouteSwitch',
    setup() {
      const { activeDocumentUi } = useUiVersion()
      return () => h(activeDocumentUi.value === 'v2' ? V2View : LegacyView)
    },
  })
}
