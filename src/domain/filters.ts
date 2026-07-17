import type { LogLevel, RequestSummary } from './types'

export type RequestFilters = {
  text: string
  service: string
  level: LogLevel | ''
  errorsOnly: boolean
}

export function filterRequests(requests: RequestSummary[], filters: RequestFilters) {
  const text = filters.text.trim().toLowerCase()
  return requests.filter(
    (request) =>
      (!text || request.searchableText.includes(text)) &&
      (!filters.service || request.services.includes(filters.service)) &&
      (!filters.level || request.levels.includes(filters.level)) &&
      (!filters.errorsOnly || request.errorCount > 0),
  )
}
