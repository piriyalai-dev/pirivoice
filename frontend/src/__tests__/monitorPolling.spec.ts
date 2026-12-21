import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePolling } from '@/composables/usePolling'

/**
 * 🧪 usePolling — หัวใจของหน้าสถานะเซิร์ฟเวอร์
 * ครอบ in-flight guard, fail streak → stale (โดยไม่ล้างข้อมูล), pause/hover-pause, enabled
 */
describe('usePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('ยิงทันทีแล้วตามรอบ interval', async () => {
    const fetcher = vi.fn<() => Promise<number>>().mockResolvedValue(1)
    const poll = usePolling({ fetcher, intervalMs: 5000 })
    poll.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(poll.data.value).toBe(1)
    expect(poll.lastSuccessAt.value).not.toBeNull()

    await vi.advanceTimersByTimeAsync(5000)
    expect(fetcher).toHaveBeenCalledTimes(2)
    poll.stop()
  })

  it('in-flight guard — ไม่ยิงซ้อนถ้ารอบก่อนยังไม่กลับ', async () => {
    let resolveFirst!: (v: number) => void
    const fetcher = vi.fn<() => Promise<number>>(
      () =>
        new Promise<number>((resolve) => {
          resolveFirst = resolve
        }),
    )
    const poll = usePolling({ fetcher, intervalMs: 5000 })
    poll.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(fetcher).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(5000)
    expect(fetcher).toHaveBeenCalledTimes(1)

    resolveFirst(7)
    await vi.advanceTimersByTimeAsync(0)
    expect(poll.data.value).toBe(7)
    poll.stop()
  })

  it('fail ติดกัน 3 ครั้ง → stale แต่คงข้อมูลเดิมไว้', async () => {
    const fetcher = vi.fn<() => Promise<{ v: number }>>()
    fetcher.mockResolvedValueOnce({ v: 1 })
    fetcher.mockRejectedValue(new Error('boom'))
    const poll = usePolling({ fetcher, intervalMs: 5000 })
    poll.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(poll.data.value).toEqual({ v: 1 })

    await vi.advanceTimersByTimeAsync(5000)
    await vi.advanceTimersByTimeAsync(5000)
    expect(poll.isStale.value).toBe(false)
    await vi.advanceTimersByTimeAsync(5000)
    expect(poll.isStale.value).toBe(true)
    expect(poll.data.value).toEqual({ v: 1 }) // ไม่ถูกล้าง
    expect(poll.error.value).toBeNull() // มีข้อมูลแล้ว ⇒ ไม่กลายเป็น error ทั้งหน้า
    poll.stop()
  })

  it('pause หยุดยิง · resume ยิงทันทีหนึ่งครั้ง', async () => {
    const fetcher = vi.fn<() => Promise<number>>().mockResolvedValue(1)
    const poll = usePolling({ fetcher, intervalMs: 5000 })
    poll.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(fetcher).toHaveBeenCalledTimes(1)

    poll.pause()
    await vi.advanceTimersByTimeAsync(20000)
    expect(fetcher).toHaveBeenCalledTimes(1)

    poll.resume()
    await vi.advanceTimersByTimeAsync(0)
    expect(fetcher).toHaveBeenCalledTimes(2)
    poll.stop()
  })

  it('hover-pause ทำงานเหมือน pause', async () => {
    const fetcher = vi.fn<() => Promise<number>>().mockResolvedValue(1)
    const poll = usePolling({ fetcher, intervalMs: 5000 })
    poll.start()
    await vi.advanceTimersByTimeAsync(0)
    poll.setHoverPaused(true)
    await vi.advanceTimersByTimeAsync(10000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    poll.setHoverPaused(false)
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetcher).toHaveBeenCalledTimes(2)
    poll.stop()
  })

  it('enabled=false → ไม่ยิงเลย', async () => {
    const fetcher = vi.fn<() => Promise<number>>().mockResolvedValue(1)
    const poll = usePolling({ fetcher, intervalMs: 5000, enabled: () => false })
    poll.start()
    await vi.advanceTimersByTimeAsync(15000)
    expect(fetcher).not.toHaveBeenCalled()
    poll.stop()
  })

  it('stop() ยกเลิก in-flight request ผ่าน AbortSignal โดยไม่นับเป็น failStreak', async () => {
    let capturedSignal: AbortSignal | undefined
    let rejectFn!: (err: unknown) => void
    const fetcher = vi.fn<(signal?: AbortSignal) => Promise<number>>(
      (signal) =>
        new Promise<number>((_resolve, reject) => {
          capturedSignal = signal
          rejectFn = reject
        }),
    )
    const poll = usePolling({ fetcher, intervalMs: 5000 })
    poll.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(capturedSignal?.aborted).toBe(false)

    poll.stop()
    expect(capturedSignal?.aborted).toBe(true)
    rejectFn(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
    await vi.advanceTimersByTimeAsync(0)
    expect(poll.failStreak.value).toBe(0)
    expect(poll.error.value).toBeNull()
  })
})
