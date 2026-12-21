import { onScopeDispose, ref } from 'vue'

function createMediaRef(query: string) {
  const mql =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query)
      : null
  const matches = ref<boolean>(mql ? mql.matches : false)

  if (mql) {
    const handler = (e: MediaQueryListEvent) => {
      matches.value = e.matches
    }
    mql.addEventListener('change', handler)
    onScopeDispose(() => {
      mql.removeEventListener('change', handler)
    })
  }

  return matches
}

/**
 * ซิงโครนัส `matchMedia` ที่จุดตัด 760px และ 945px ตามต้นแบบ `PIRIvoice-Lite.html`
 * - `<=760px`: สลับ Student Nav เป็นแถบล่าง 5 ปุ่ม (`สร้าง` อยู่ลำดับที่ 3 ตรงกลาง) และ `<dialog>` เป็น Bottom Sheet
 * - `<=945px`: ซ่อนคอลัมน์ขวา `#side`, ซ่อน `.finder` และซ่อนเมนูซ้ายโหมดทำงาน (`.work #left` -> `.staffMobile`)
 */
export function usePvBreakpoints() {
  const isMobile760 = createMediaRef('(max-width: 760px)')
  const isCompact945 = createMediaRef('(max-width: 945px)')

  return {
    isMobile760,
    isCompact945,
  }
}
