export type JsonObject = Record<string, unknown>
export type FieldName = 'timestamp' | 'traceId' | 'service' | 'level' | 'message'
export type FieldMapping = Record<FieldName, string | undefined>
export type RawRecord = { value: JsonObject; file: string; fileIndex: number; line: number }
export type ImportDiagnostic = { file: string; fileIndex: number; line: number; message: string }
export type FieldSuggestion = { path: string; score: number }
export type ExclusionCounts = {
  missingTraceId: number
  invalidTraceId: number
  missingTimestamp: number
  invalidTimestamp: number
}

export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'unknown'
export type LogEvent = {
  id: string
  traceId: string
  timestamp: number
  service: string
  level: LogLevel
  message: string
  source: { file: string; fileIndex: number; line: number }
  raw: JsonObject
}
export type EventSummary = Omit<LogEvent, 'raw'>

export type RequestSummary = {
  traceId: string
  start: number
  end: number
  duration: number
  services: string[]
  eventCount: number
  errorCount: number
  firstError?: EventSummary
  largestGap?: { duration: number; beforeId: string; afterId: string }
  searchableText: string
  levels: LogLevel[]
}

export type RequestDetails = { summary: RequestSummary; events: LogEvent[] }

export type ImportMeta = {
  sessionId: string
  fileCount: number
  nonEmptyLines: number
  validRecords: number
  invalidLines: number
  diagnostics: ImportDiagnostic[]
  paths: string[]
  suggestions: Partial<Record<FieldName, FieldSuggestion>>
}

export type ErrorCode =
  | 'SIZE_LIMIT'
  | 'LINE_LIMIT'
  | 'NO_VALID_OBJECTS'
  | 'INVALID_MAPPING'
  | 'NO_USABLE_TRACE_IDS'
  | 'NO_USABLE_TIMESTAMPS'
  | 'STALE_SESSION'
  | 'WORKER_FAILURE'

export type WorkerRequest =
  | { type: 'IMPORT'; files: File[] }
  | { type: 'ANALYZE'; sessionId: string; mapping: FieldMapping }
  | { type: 'GET_REQUEST'; sessionId: string; traceId: string }

export type WorkerResponse =
  | {
      type: 'PROGRESS'
      sessionId: string
      phase: 'reading' | 'analyzing'
      completed: number
      total: number
    }
  | { type: 'IMPORT_READY'; meta: ImportMeta }
  | {
      type: 'ANALYSIS_READY'
      sessionId: string
      summaries: RequestSummary[]
      exclusions: ExclusionCounts
    }
  | { type: 'REQUEST_READY'; sessionId: string; request: RequestDetails }
  | { type: 'ERROR'; sessionId?: string; code: ErrorCode; message: string }

export const EMPTY_EXCLUSIONS: ExclusionCounts = {
  missingTraceId: 0,
  invalidTraceId: 0,
  missingTimestamp: 0,
  invalidTimestamp: 0,
}
