import { computed, getCurrentInstance, onBeforeUnmount, ref, shallowRef, type Ref } from 'vue'

/**
 * 🔁 polling loop กลางของหน้า monitoring — ยกแบบมาจาก `ImportStudents.vue`
 *
 * กฎที่ต้องคงไว้ (ทุกข้อมีเหตุผลจากของจริง):
 * - **in-flight guard** — ห้ามยิงซ้อนถ้ารอบก่อนยังไม่กลับ (เซิร์ฟเวอร์ช้า = อย่าทับถม)
 * - **fail streak → stale** — พังติดกัน N ครั้งให้ธง `isStale` แต่ **ห้ามล้าง data**
 *   (หน้าเว็บต้องคงค่าล่าสุด + จางลง ไม่ใช่กลายเป็น 0)
 * - **pause/hover-pause** — ผู้ใช้กำลังอ่านกราฟ/ลากข้อความ ห้ามข้อมูลกระโดดหนี
 * - หยุดเมื่อแท็บถูกซ่อน (ไม่เปลืองเน็ต/CPU ของมือถือ)
 */
export interface UsePollingOptions<T> {
  fetcher: (signal?: AbortSignal) => Promise<T>
  intervalMs?: number
  enabled?: () => boolean
  immediate?: boolean
  failLimit?: number
}

export function usePolling<T>(options: UsePollingOptions<T>) {
  const intervalMs = options.intervalMs ?? 5000
  const failLimit = options.failLimit ?? 3
  const enabled = options.enabled ?? (() => true)

  const data = shallowRef<T | null>(null)
  const error = ref<Error | null>(null)
  const isLoading = ref(true)
  const isFetching = ref(false)
  const failStreak = ref(0)
  const isPaused = ref(false)
  const isHoverPaused = ref(false)
  const lastSuccessAt = ref<Date | null>(null)

  const isStale = computed(() => failStreak.value >= failLimit)

  let timer: ReturnType<typeof setInterval> | null = null
  let inFlight = false
  let currentController: AbortController | null = null

  function shouldRun(): boolean {
    if (!enabled()) return false
    if (isPaused.value || isHoverPaused.value) return false
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
    return true
  }

  function isAbortedError(err: unknown, controller: AbortController): boolean {
    if (controller.signal.aborted) return true
    return err instanceof Error && (err.name === 'AbortError' || err.name === 'CanceledError')
  }

  async function tick(): Promise<void> {
    if (inFlight || !shouldRun()) return
    inFlight = true
    isFetching.value = true
    const controller = new AbortController()
    currentController = controller
    try {
      const result = await options.fetcher(controller.signal)
      if (controller.signal.aborted) return
      data.value = result
      error.value = null
      failStreak.value = 0
      lastSuccessAt.value = new Date()
    } catch (e) {
      if (isAbortedError(e, controller)) return
      failStreak.value += 1
      // ⚠️ ล้าง error เฉพาะตอนยังไม่เคยมีข้อมูล — ถ้ามีแล้วให้คงหน้าเดิม (stale)
      if (data.value === null) {
        error.value = e instanceof Error ? e : new Error('เกิดข้อผิดพลาด')
      }
    } finally {
      if (currentController === controller) {
        currentController = null
        isFetching.value = false
        isLoading.value = false
        inFlight = false
      }
    }
  }

  function abortInFlight(): void {
    if (currentController) {
      currentController.abort()
      currentController = null
      isFetching.value = false
      inFlight = false
    }
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      void tick()
    } else {
      abortInFlight()
    }
  }

  function start(): void {
    if (timer !== null) return
    if (options.immediate !== false) void tick()
    timer = setInterval(() => {
      void tick()
    }, intervalMs)
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
    }
  }

  function stop(): void {
    abortInFlight()
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }

  function refresh(force = false): Promise<void> {
    if (force) abortInFlight()
    return tick()
  }

  function pause(): void {
    isPaused.value = true
  }

  function resume(): void {
    isPaused.value = false
    void tick()
  }

  function setHoverPaused(value: boolean): void {
    isHoverPaused.value = value
  }

  // นอก component setup (เช่น unit test) ไม่มี instance — ข้ามการผูก lifecycle ไป
  if (getCurrentInstance()) onBeforeUnmount(stop)

  return {
    data: data as Ref<T | null>,
    error,
    isLoading,
    isFetching,
    isStale,
    failStreak,
    isPaused,
    isHoverPaused,
    lastSuccessAt,
    start,
    stop,
    refresh,
    pause,
    resume,
    setHoverPaused,
  }
}
