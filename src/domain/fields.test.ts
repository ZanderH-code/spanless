import { describe, expect, it } from 'vitest'
import type { JsonObject, RawRecord } from './types'
import { discoverPaths, getPath, parseTimestamp, suggestFields } from './fields'

const records = (values: JsonObject[]): RawRecord[] =>
  values.map((value, index) => ({ value, file: 'app.jsonl', fileIndex: 0, line: index + 1 }))

describe('getPath', () => {
  it('reads nested dot paths', () => {
    expect(getPath({ context: { trace_id: 'abc' } }, 'context.trace_id')).toBe('abc')
  })

  it('does not traverse beyond three object levels', () => {
    expect(discoverPaths([{ a: { b: { c: { trace_id: 'too-deep' } } } }])).not.toContain(
      'a.b.c.trace_id',
    )
  })
})

describe('parseTimestamp', () => {
  it.each([
    [1_720_000_000, 1_720_000_000_000],
    [1_720_000_000_123, 1_720_000_000_123],
    [-1_000_000_000_000, -1_000_000_000_000_000],
    ['2026-07-17T10:00:00.000Z', Date.parse('2026-07-17T10:00:00.000Z')],
  ])('normalizes %j', (input, expected) => {
    expect(parseTimestamp(input)).toBe(expected)
  })

  it.each([undefined, null, '', Number.NaN, Number.POSITIVE_INFINITY, 'not-a-date'])(
    'rejects %j',
    (input) => expect(parseTimestamp(input)).toBeUndefined(),
  )
})

describe('suggestFields', () => {
  it('suggests nested candidate paths with usable values', () => {
    const result = suggestFields(
      records([
        { at: 'ignored', context: { trace_id: 'a' }, timestamp: '2026-07-17T10:00:00Z' },
        { context: { trace_id: 'b' }, timestamp: '2026-07-17T10:00:01Z' },
      ]),
    )

    expect(result.traceId).toEqual({ path: 'context.trace_id', score: 1 })
    expect(result.timestamp).toEqual({ path: 'timestamp', score: 1 })
  })

  it('requires sixty percent coverage', () => {
    expect(suggestFields(records([{ request_id: 'a' }, {}, {}, {}, {}])).traceId).toBeUndefined()
  })

  it('requires a fifteen point lead over the runner-up', () => {
    expect(
      suggestFields(
        records([
          { request_id: 'a', trace_id: 'a' },
          { request_id: 'b', trace_id: 'b' },
        ]),
      ).traceId,
    ).toBeUndefined()
  })

  it('samples only the first five hundred records', () => {
    const values = Array.from({ length: 501 }, (_, index) =>
      index === 500 ? { trace_id: 'late' } : { message: `event-${index}` },
    )
    expect(suggestFields(records(values)).traceId).toBeUndefined()
  })
})
