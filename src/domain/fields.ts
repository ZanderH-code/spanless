import type { FieldSuggestion, FieldName, JsonObject, RawRecord } from './types'

const CANDIDATES: Record<FieldName, string[]> = {
  timestamp: ['timestamp', 'time', 'ts', '@timestamp', 'datetime', 'date'],
  traceId: ['trace_id', 'traceid', 'request_id', 'requestid', 'correlation_id', 'correlationid'],
  service: ['service', 'service_name', 'servicename', 'app', 'application', 'component'],
  level: ['level', 'severity', 'log_level', 'loglevel'],
  message: ['message', 'msg', 'event', 'body'],
}

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function getPath(value: JsonObject, path: string): unknown {
  let current: unknown = value
  for (const segment of path.split('.')) {
    if (!isObject(current) || !Object.prototype.hasOwnProperty.call(current, segment)) {
      return undefined
    }
    current = current[segment]
  }
  return current
}

export function discoverPaths(values: JsonObject[]): string[] {
  const paths = new Set<string>()
  const visit = (value: JsonObject, prefix: string[]) => {
    for (const [key, child] of Object.entries(value)) {
      const path = [...prefix, key]
      if (isObject(child) && path.length < 3) visit(child, path)
      else if (!isObject(child) && path.length <= 3) paths.add(path.join('.'))
    }
  }
  values.forEach((value) => visit(value, []))
  return [...paths].sort((left, right) => left.localeCompare(right))
}

export function parseTimestamp(value: unknown): number | undefined {
  let timestamp: number
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined
    timestamp = Math.abs(value) < 1e11 ? value * 1000 : value
  } else if (typeof value === 'string' && value.trim()) {
    timestamp = Date.parse(value)
  } else {
    return undefined
  }
  return Number.isFinite(timestamp) && Number.isFinite(new Date(timestamp).getTime())
    ? timestamp
    : undefined
}

export function suggestFields(
  records: RawRecord[],
): Partial<Record<FieldName, FieldSuggestion>> {
  const sample = records.slice(0, 500)
  if (!sample.length) return {}
  const paths = discoverPaths(sample.map(({ value }) => value))
  const suggestions: Partial<Record<FieldName, FieldSuggestion>> = {}

  for (const field of Object.keys(CANDIDATES) as FieldName[]) {
    const candidates = new Set(CANDIDATES[field])
    const scored = paths
      .filter((path) => candidates.has(path.split('.').at(-1)!.toLowerCase()))
      .map((path) => ({
        path,
        score:
          sample.filter(({ value }) => usable(field, getPath(value, path))).length / sample.length,
      }))
      .sort((left, right) => right.score - left.score || left.path.localeCompare(right.path))
    const [winner, runnerUp] = scored
    if (winner && winner.score >= 0.6 && winner.score - (runnerUp?.score ?? 0) >= 0.15) {
      suggestions[field] = winner
    }
  }
  return suggestions
}

function usable(field: FieldName, value: unknown): boolean {
  if (field === 'timestamp') return parseTimestamp(value) !== undefined
  if (field === 'traceId') {
    return (
      (typeof value === 'string' && value.trim().length > 0) ||
      (typeof value === 'number' && Number.isFinite(value))
    )
  }
  return (
    (typeof value === 'string' && value.trim().length > 0) ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    typeof value === 'boolean'
  )
}
