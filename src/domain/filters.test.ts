import { describe, expect, it } from 'vitest'
import type { RequestSummary } from './types'
import { filterRequests, type RequestFilters } from './filters'

const summary = (overrides: Partial<RequestSummary>): RequestSummary => ({
  traceId: 'req-1',
  start: 1,
  end: 2,
  duration: 1,
  services: ['api'],
  eventCount: 2,
  errorCount: 0,
  searchableText: 'req-1 api started',
  levels: ['info'],
  ...overrides,
})

const empty: RequestFilters = { text: '', service: '', level: '', errorsOnly: false }

describe('filterRequests', () => {
  it('passes every request when filters are empty', () => {
    const requests = [summary({ traceId: 'a' }), summary({ traceId: 'b' })]
    expect(filterRequests(requests, empty)).toEqual(requests)
  })

  it('combines independent text, service, level, and error predicates', () => {
    const matching = summary({
      traceId: 'checkout',
      services: ['web', 'database'],
      levels: ['info', 'error'],
      errorCount: 1,
      searchableText: 'checkout web database pool timeout',
    })
    const requests = [matching, summary({ traceId: 'healthy' })]
    expect(
      filterRequests(requests, {
        text: 'CHECKOUT',
        service: 'database',
        level: 'error',
        errorsOnly: true,
      }),
    ).toEqual([matching])
  })

  it('does not require text and structured filters to match the same event', () => {
    const matching = summary({
      traceId: 'req-mixed',
      services: ['web', 'api'],
      levels: ['warn', 'info'],
      searchableText: 'req-mixed web gateway api completed',
    })
    expect(
      filterRequests([matching], {
        text: 'gateway',
        service: 'api',
        level: 'warn',
        errorsOnly: false,
      }),
    ).toEqual([matching])
  })
})
