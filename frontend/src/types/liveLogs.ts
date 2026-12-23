export const logSources = [
  'audit',
  'frontend',
  'worker',
  'push',
  'api',
  'backup',
  'docker',
] as const
export const logLevels = ['info', 'warn', 'error'] as const
export const logEnvironments = ['production', 'staging', 'development'] as const

export interface LiveEvent {
  version: 1
  event_id: string
  occurred_at: string
  ingested_at: string
  app: 'pirivoice' | 'pixel' | 'platform'
  environment: (typeof logEnvironments)[number]
  source: (typeof logSources)[number]
  kind: 'activity' | 'technical'
  level: (typeof logLevels)[number]
  outcome: 'success' | 'partial' | 'error' | 'reported' | 'started'
  code: string
  message: string
  request_id: string | null
  job_id: string | null
  duration_ms: number | null
}

export type LiveConnection = 'connecting' | 'open' | 'reconnecting' | 'denied' | 'unavailable'
export type SourceState = 'ready' | 'unavailable' | 'not_connected'
