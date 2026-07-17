import type {
  ExclusionCounts,
  FieldMapping,
  LogEvent,
  LogLevel,
  RawRecord,
  RequestDetails,
  RequestSummary,
} from './types'
import { EMPTY_EXCLUSIONS } from './types'
import { getPath, parseTimestamp } from './fields'

export type NormalizationResult = { event: LogEvent } | { reason: keyof ExclusionCounts }
export type AnalysisResult = {
  summaries: RequestSummary[]
  requests: Map<string, RequestDetails>
  exclusions: ExclusionCounts
}

export function normalizeTraceId(value: unknown): string | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : undefined
  if (typeof value !== 'string') return undefined
  const normalized = value.trim()
  return normalized || undefined
}

export function normalizeLevel(value: unknown): LogLevel {
  const level = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (['error', 'fatal', 'critical'].includes(level)) return 'error'
  if (['warn', 'warning'].includes(level)) return 'warn'
  if (level === 'info') return 'info'
  if (level === 'debug') return 'debug'
  return 'unknown'
}

export function validateMapping(mapping: FieldMapping): string | undefined {
  if (!mapping.timestamp) return 'Choose a timestamp field.'
  if (!mapping.traceId) return 'Choose a correlation ID field.'
  if (mapping.timestamp === mapping.traceId)
    return 'Timestamp and correlation ID must be different.'
  return undefined
}

export function normalizeRecord(record: RawRecord, mapping: FieldMapping): NormalizationResult {
  const traceValue = mapping.traceId ? getPath(record.value, mapping.traceId) : undefined
  if (isMissing(traceValue)) return { reason: 'missingTraceId' }
  const traceId = normalizeTraceId(traceValue)
  if (!traceId) return { reason: 'invalidTraceId' }

  const timestampValue = mapping.timestamp ? getPath(record.value, mapping.timestamp) : undefined
  if (isMissing(timestampValue)) return { reason: 'missingTimestamp' }
  const timestamp = parseTimestamp(timestampValue)
  if (timestamp === undefined) return { reason: 'invalidTimestamp' }

  const service = scalar(mapping.service ? getPath(record.value, mapping.service) : undefined)
  const message = scalar(mapping.message ? getPath(record.value, mapping.message) : undefined)
  const level = normalizeLevel(mapping.level ? getPath(record.value, mapping.level) : undefined)
  return {
    event: {
      id: `${record.fileIndex}:${record.line}`,
      traceId,
      timestamp,
      service: service || 'unknown-service',
      level,
      message: message ?? '',
      source: { file: record.file, fileIndex: record.fileIndex, line: record.line },
      raw: record.value,
    },
  }
}

export function analyzeRecords(
  records: RawRecord[],
  mapping: FieldMapping,
  onProgress?: (completed: number) => void,
): AnalysisResult {
  const exclusions = { ...EMPTY_EXCLUSIONS }
  const grouped = new Map<string, LogEvent[]>()
  records.forEach((record, index) => {
    const result = normalizeRecord(record, mapping)
    if ('reason' in result) {
      exclusions[result.reason] += 1
    } else {
      const events = grouped.get(result.event.traceId) ?? []
      events.push(result.event)
      grouped.set(result.event.traceId, events)
    }
    if ((index + 1) % 2000 === 0 || index === records.length - 1) onProgress?.(index + 1)
  })

  const requests = new Map<string, RequestDetails>()
  for (const [traceId, events] of grouped) {
    events.sort(
      (left, right) =>
        left.timestamp - right.timestamp ||
        left.source.fileIndex - right.source.fileIndex ||
        left.source.line - right.source.line,
    )
    const start = events[0].timestamp
    const end = events.at(-1)!.timestamp
    const firstErrorEvent = events.find(({ level }) => level === 'error')
    const firstError = firstErrorEvent
      ? {
          id: firstErrorEvent.id,
          traceId: firstErrorEvent.traceId,
          timestamp: firstErrorEvent.timestamp,
          service: firstErrorEvent.service,
          level: firstErrorEvent.level,
          message: firstErrorEvent.message,
          source: firstErrorEvent.source,
        }
      : undefined
    let largestGap: RequestSummary['largestGap']
    for (let index = 1; index < events.length; index += 1) {
      const duration = events[index].timestamp - events[index - 1].timestamp
      if (!largestGap || duration > largestGap.duration) {
        largestGap = { duration, beforeId: events[index - 1].id, afterId: events[index].id }
      }
    }
    const services = [...new Set(events.map(({ service }) => service))].sort(compareText)
    const levels = [...new Set(events.map(({ level }) => level))]
    const summary: RequestSummary = {
      traceId,
      start,
      end,
      duration: end - start,
      services,
      eventCount: events.length,
      errorCount: events.filter(({ level }) => level === 'error').length,
      firstError,
      largestGap,
      searchableText: [traceId, ...services, ...events.map(({ message }) => message)]
        .join('\n')
        .toLowerCase(),
      levels,
    }
    requests.set(traceId, { summary, events })
  }

  const summaries = [...requests.values()]
    .map(({ summary }) => summary)
    .sort((left, right) => right.start - left.start || compareText(left.traceId, right.traceId))
  return { summaries, requests, exclusions }
}

const isMissing = (value: unknown) =>
  value === undefined || value === null || (typeof value === 'string' && !value.trim())

function scalar(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : undefined
  if (typeof value === 'boolean') return String(value)
  return undefined
}

const compareText = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)
