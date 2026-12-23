import api from './api'
import { createSseParser } from './notificationStream'
import {
  logEnvironments,
  logLevels,
  logSources,
  type LiveConnection,
  type LiveEvent,
  type SourceState,
} from '@/types/liveLogs'

interface Handlers {
  event: (event: LiveEvent) => void
  gap: (dropped: number) => void
  clearScope: (app: LiveEvent['app']) => void
  sources: (sources: Record<string, SourceState>) => void
  state: (state: LiveConnection) => void
}

const IDLE_MS = 16000
const FRAME_LIMIT = 8192
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function isEvent(value: unknown): value is LiveEvent {
  return (
    isRecord(value) &&
    value.version === 1 &&
    ['pirivoice', 'pixel', 'platform'].some((app) => app === value.app) &&
    logEnvironments.some((env) => env === value.environment) &&
    logSources.some((source) => source === value.source) &&
    logLevels.some((level) => level === value.level) &&
    (value.kind === 'activity' || value.kind === 'technical') &&
    ['success', 'error', 'partial', 'reported', 'started'].some(
      (outcome) => outcome === value.outcome,
    ) &&
    typeof value.message === 'string' &&
    typeof value.code === 'string' &&
    typeof value.event_id === 'string' &&
    typeof value.occurred_at === 'string' &&
    Number.isFinite(Date.parse(value.occurred_at)) &&
    typeof value.ingested_at === 'string' &&
    (value.request_id === null || typeof value.request_id === 'string') &&
    (value.job_id === null || typeof value.job_id === 'string') &&
    (value.duration_ms === null || typeof value.duration_ms === 'number')
  )
}

export function startLiveLogs(handlers: Handlers, getToken: () => string | null) {
  const base = (api.defaults.baseURL || 'http://localhost:8000').replace(/\/+$/, '')
  let controller: AbortController | undefined
  let retryTimer: number | undefined
  let idleTimer: number | undefined
  let cursor: string | undefined
  let stopped = false
  let retries = 0

  async function connect() {
    if (stopped) return
    const token = getToken()
    if (!token) {
      handlers.state('denied')
      return
    }
    const attempt = new AbortController()
    controller = attempt
    const resetIdle = () => {
      window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => attempt.abort(), IDLE_MS)
    }
    resetIdle()
    try {
      const response = await fetch(`${base}/api/ops/logs/stream`, {
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
          ...(cursor ? { 'Last-Event-ID': cursor } : {}),
        },
        signal: attempt.signal,
        cache: 'no-store',
      })
      if (stopped) return
      if (response.status === 401 || response.status === 403) {
        handlers.state('denied')
        return
      }
      if (response.status === 404) {
        handlers.state('unavailable')
        return
      }
      if (
        !response.ok ||
        !response.body ||
        !response.headers.get('content-type')?.startsWith('text/event-stream')
      ) {
        throw new Error('Live Logs unavailable')
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      const parser = createSseParser(FRAME_LIMIT)
      try {
        while (!stopped) {
          const { value, done } = await reader.read()
          if (done || stopped) break
          for (const frame of parser.push(decoder.decode(value, { stream: true }))) {
            if (frame.event === 'heartbeat') {
              resetIdle()
              retries = 0
              if (frame.id && /^[a-z0-9.,~]{1,180}$/.test(frame.id)) cursor = frame.id
              handlers.state('open')
            } else if (frame.event === 'denied') {
              cursor = undefined
              handlers.state('denied')
              return
            } else if (frame.event === 'unavailable') {
              handlers.sources({})
              handlers.state('unavailable')
              break
            } else if (frame.event === 'gap') {
              const value: unknown = JSON.parse(frame.data)
              handlers.gap(
                isRecord(value) && typeof value.dropped_at_least === 'number'
                  ? value.dropped_at_least
                  : 0,
              )
            } else if (frame.event === 'scope_cleared') {
              const value: unknown = JSON.parse(frame.data)
              if (isRecord(value) && value.app === 'pixel') handlers.clearScope('pixel')
            } else if (frame.event === 'source_status') {
              const payload: unknown = JSON.parse(frame.data)
              if (!isRecord(payload) || !isRecord(payload.sources)) continue
              const statuses: Record<string, SourceState> = {}
              for (const source of [...logSources, 'pixel']) {
                const value = payload.sources[source]
                if (value === 'ready' || value === 'unavailable' || value === 'not_connected') statuses[source] = value
              }
              handlers.sources(statuses)
              if (statuses.pixel !== 'ready') handlers.clearScope('pixel')
            } else if (frame.event === 'log') {
              const value: unknown = JSON.parse(frame.data)
              if (isEvent(value)) handlers.event(value)
            }
          }
        }
      } finally {
        void reader.cancel().catch(() => undefined)
        reader.releaseLock()
      }
    } catch {
      // Timeouts and broken responses are transient unless the caller has stopped the stream.
    } finally {
      window.clearTimeout(idleTimer)
      attempt.abort()
    }
    if (stopped) return
    handlers.state('reconnecting')
    retryTimer = window.setTimeout(connect, Math.min(1000 * 2 ** retries++, 15000))
  }

  void connect()
  return () => {
    stopped = true
    controller?.abort()
    window.clearTimeout(retryTimer)
    window.clearTimeout(idleTimer)
  }
}

export function reportAnnouncementRender(token: string | null) {
  if (import.meta.env.VITE_SYSTEM_LIVE_LOGS !== 'true' || !token) return
  const base = (api.defaults.baseURL || 'http://localhost:8000').replace(/\/+$/, '')
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 2000)
  void fetch(`${base}/api/ops/logs/browser-render`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    signal: controller.signal,
    cache: 'no-store',
  })
    .catch(() => undefined)
    .finally(() => window.clearTimeout(timeout))
}
