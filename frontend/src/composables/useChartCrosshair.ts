import { ref } from 'vue'

/**
 * 🎯 ตำแหน่ง crosshair ที่แชร์กันระหว่างกราฟในแท็บเดียวกัน
 *
 * ทุกกราฟในแท็บต้องใช้ `labels` ชุดเดียวกัน (backend คืน `timestamps` ที่ align แล้ว)
 * ⇒ แค่แชร์ index ก็เพียงพอ ให้ tooltip ของ CPU/Memory/Disk ตรงเวลาเดียวกัน
 */
export function useChartCrosshair() {
  const hoverIndex = ref<number | null>(null)

  function bind(index: number | null): void {
    hoverIndex.value = index
  }

  function clear(): void {
    hoverIndex.value = null
  }

  return { hoverIndex, bind, clear }
}
