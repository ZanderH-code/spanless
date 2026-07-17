import { describe, expect, it } from 'vitest'
import type { FieldMapping, JsonObject, RawRecord } from './types'
import {
  analyzeRecords,
  normalizeLevel,
  normalizeRecord,
  normalizeTraceId,
  validateMapping,
} from './analyze'

const mapping: FieldMapping = {
  timestamp: 'ts',
  traceId: 'trace',
  service: 'service',
  level: 'level',
  message: 'message',
}

const raw = (value: JsonObject, fileIndex = 0, line = 1, file = 'app.jsonl'): RawRecord => ({
  value,
  file,
  fileIndex,
  line,
})

describe('normalization', () => {
  it.each([
    [1, '1'],
    [' 1 ', '1'],
    [-0, '0'],
  ])('normalizes correlation ID %j', (input, expected) => {
    expect(normalizeTraceId(input)).toBe(expected)
  })

  it.each([Number.NaN, Number.POSITIVE_INFINITY, '', '   ', {}, null, undefined])(
    'rejects correlation ID %j',
    (input) => expect(normalizeTraceId(input)).toBeUndefined(),
  )

  it.each([
    ['CRITICAL', 'error'],
    ['fatal', 'error'],
    ['WARNING', 'warn'],
    ['INFO', 'info'],
    ['debug', 'debug'],
    ['verbose', 'unknown'],
  ])('normalizes level %s', (input, expected) => {
    expect(normalizeLevel(input)).toBe(expected)
  })

  it('requires distinct timestamp and correlation mappings', () => {
    expect(validateMapping({ ...mapping, traceId: undefined })).toMatch(/correlation/i)
    expect(validateMapping({ ...mapping, traceId: 'ts' })).toMatch(/different/i)
    expect(validateMapping(mapping)).toBeUndefined()
  })

  it('creates a stable event with optional fallbacks', () => {
    expect(
      normalizeRecord(raw({ ts: 1_720_000_000, trace: ' req ', service: '', level: null }), {
        ...mapping,
        message: undefined,
      }),
    ).toEqual({
      event: {
        id: '0:1',
        traceId: 'req',
        timestamp: 1_720_000_000_000,
        service: 'unknown-service',
        level: 'unknown',
        message: '',
        source: { file: 'app.jsonl', fileIndex: 0, line: 1 },
        raw: { ts: 1_720_000_000, trace: ' req ', service: '', level: null },
      },
    })
  })
})

describe('request analysis', () => {
  it('groups normalized IDs and orders events by time, file index, then line', () => {
    const result = analyzeRecords(
      [
        raw({ ts: 2000, trace: 7, service: 'api', message: 'second' }, 1, 2, 'same.jsonl'),
        raw({ ts: 2000, trace: '7', service: 'web', message: 'first' }, 0, 9, 'same.jsonl'),
        raw({ ts: 1000, trace: '7', service: 'web', message: 'start' }, 1, 1, 'other.jsonl'),
      ],
      mapping,
    )

    expect(result.requests.get('7')?.events.map(({ id }) => id)).toEqual(['1:1', '0:9', '1:2'])
  })

  it('derives first error, largest observed gap, and stable request order', () => {
    const result = analyzeRecords(
      [
        raw({ ts: 1000, trace: 'z', service: 'web', level: 'info', message: 'start' }, 0, 1),
        raw({ ts: 5000, trace: 'z', service: 'api', level: 'error', message: 'boom' }, 0, 2),
        raw({ ts: 6000, trace: 'z', service: 'api', level: 'info', message: 'end' }, 0, 3),
        raw({ ts: 1000, trace: 'a', service: 'web', level: 'info', message: 'other' }, 0, 4),
      ],
      mapping,
    )

    expect(result.summaries.map(({ traceId }) => traceId)).toEqual(['a', 'z'])
    expect(result.requests.get('z')?.summary).toMatchObject({
      duration: 5_000_000,
      errorCount: 1,
      firstError: { id: '0:2' },
      largestGap: { duration: 4_000_000, beforeId: '0:1', afterId: '0:2' },
    })
    expect(result.summaries.find(({ traceId }) => traceId === 'z')).not.toHaveProperty(
      'firstError.raw',
    )
  })

  it('counts every exclusion reason separately', () => {
    const result = analyzeRecords(
      [
        raw({ ts: 1000, trace: '' }, 0, 1),
        raw({ ts: 1000, trace: {} }, 0, 2),
        raw({ trace: 'a' }, 0, 3),
        raw({ ts: 'bad', trace: 'a' }, 0, 4),
      ],
      mapping,
    )

    expect(result.exclusions).toEqual({
      missingTraceId: 1,
      invalidTraceId: 1,
      missingTimestamp: 1,
      invalidTimestamp: 1,
    })
  })
})
