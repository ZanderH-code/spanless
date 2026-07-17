import { describe, expect, it } from 'vitest'
import type { FieldMapping, WorkerResponse } from '../domain/types'
import { createWorkerHandler } from './log.worker'

const mapping: FieldMapping = {
  timestamp: 'timestamp',
  traceId: 'trace_id',
  service: 'service',
  level: 'level',
  message: 'message',
}

const file = (text: string, name = 'app.jsonl') => new File([text], name)

const harness = (limits = { maxBytes: 1024, maxLines: 1000, maxDiagnostics: 100 }) => {
  const messages: WorkerResponse[] = []
  const handle = createWorkerHandler((message) => messages.push(message), limits)
  return { messages, handle }
}

const ready = (messages: WorkerResponse[]) =>
  messages.find((message) => message.type === 'IMPORT_READY')

describe('log worker import', () => {
  it('rejects aggregate bytes before parsing', async () => {
    const { handle, messages } = harness({ maxBytes: 2, maxLines: 10, maxDiagnostics: 10 })
    await handle({ type: 'IMPORT', files: [file('abc')] })
    expect(messages).toEqual([expect.objectContaining({ type: 'ERROR', code: 'SIZE_LIMIT' })])
  })

  it('rejects the entire import above the line limit', async () => {
    const { handle, messages } = harness({ maxBytes: 100, maxLines: 2, maxDiagnostics: 10 })
    await handle({ type: 'IMPORT', files: [file('{}\n{}\n{}')] })
    expect(messages.at(-1)).toMatchObject({ type: 'ERROR', code: 'LINE_LIMIT' })
    expect(ready(messages)).toBeUndefined()
  })

  it('rejects JSON primitives and caps diagnostics while retaining valid objects', async () => {
    const invalid = Array.from({ length: 101 }, () => '42').join('\n')
    const { handle, messages } = harness({ maxBytes: 5000, maxLines: 200, maxDiagnostics: 100 })
    await handle({
      type: 'IMPORT',
      files: [file(`${invalid}\n{"timestamp":1,"trace_id":"ok"}`)],
    })
    const message = ready(messages)
    expect(message).toMatchObject({
      type: 'IMPORT_READY',
      meta: { invalidLines: 101, validRecords: 1, diagnostics: { length: 100 } },
    })
  })

  it('reports progress and deterministic field suggestions', async () => {
    const { handle, messages } = harness()
    await handle({
      type: 'IMPORT',
      files: [file('{"timestamp":"2026-07-17T10:00:00Z","trace_id":"req-1"}')],
    })
    expect(messages[0]).toMatchObject({
      type: 'PROGRESS',
      phase: 'reading',
      completed: 1,
      total: 1,
    })
    expect(ready(messages)).toMatchObject({
      type: 'IMPORT_READY',
      meta: {
        paths: ['timestamp', 'trace_id'],
        suggestions: {
          timestamp: { path: 'timestamp', score: 1 },
          traceId: { path: 'trace_id', score: 1 },
        },
      },
    })
  })

  it('returns a distinct error when no valid objects exist', async () => {
    const { handle, messages } = harness()
    await handle({ type: 'IMPORT', files: [file('null\n[]\nnot-json')] })
    expect(messages.at(-1)).toMatchObject({ type: 'ERROR', code: 'NO_VALID_OBJECTS' })
  })
})

describe('log worker analysis', () => {
  it('validates mapping and reports unusable required values', async () => {
    const missingTrace = harness()
    await missingTrace.handle({ type: 'IMPORT', files: [file('{"timestamp":1}')] })
    const traceSession = (
      ready(missingTrace.messages) as Extract<WorkerResponse, { type: 'IMPORT_READY' }>
    ).meta.sessionId
    await missingTrace.handle({ type: 'ANALYZE', sessionId: traceSession, mapping })
    expect(missingTrace.messages.at(-1)).toMatchObject({
      type: 'ERROR',
      code: 'NO_USABLE_TRACE_IDS',
    })

    const missingTime = harness()
    await missingTime.handle({ type: 'IMPORT', files: [file('{"trace_id":"x"}')] })
    const timeSession = (
      ready(missingTime.messages) as Extract<WorkerResponse, { type: 'IMPORT_READY' }>
    ).meta.sessionId
    await missingTime.handle({ type: 'ANALYZE', sessionId: timeSession, mapping })
    expect(missingTime.messages.at(-1)).toMatchObject({
      type: 'ERROR',
      code: 'NO_USABLE_TIMESTAMPS',
    })

    const invalid = harness()
    await invalid.handle({ type: 'IMPORT', files: [file('{"timestamp":1,"trace_id":"x"}')] })
    const invalidSession = (
      ready(invalid.messages) as Extract<WorkerResponse, { type: 'IMPORT_READY' }>
    ).meta.sessionId
    await invalid.handle({
      type: 'ANALYZE',
      sessionId: invalidSession,
      mapping: { ...mapping, traceId: 'timestamp' },
    })
    expect(invalid.messages.at(-1)).toMatchObject({ type: 'ERROR', code: 'INVALID_MAPPING' })
  })

  it('returns summaries, progress, and selected request details for the active session', async () => {
    const { handle, messages } = harness()
    await handle({
      type: 'IMPORT',
      files: [
        file(
          '{"timestamp":1,"trace_id":"x","service":"web","message":"start"}\n' +
            '{"timestamp":2,"trace_id":"x","service":"api","level":"error","message":"boom"}',
        ),
      ],
    })
    const sessionId = (ready(messages) as Extract<WorkerResponse, { type: 'IMPORT_READY' }>).meta
      .sessionId
    await handle({ type: 'ANALYZE', sessionId, mapping })
    expect(messages).toContainEqual(
      expect.objectContaining({ type: 'PROGRESS', phase: 'analyzing', completed: 2, total: 2 }),
    )
    expect(messages.at(-1)).toMatchObject({
      type: 'ANALYSIS_READY',
      sessionId,
      summaries: [{ traceId: 'x', eventCount: 2, errorCount: 1 }],
    })

    await handle({ type: 'GET_REQUEST', sessionId, traceId: 'x' })
    expect(messages.at(-1)).toMatchObject({
      type: 'REQUEST_READY',
      request: { summary: { traceId: 'x' }, events: [{ id: '0:1' }, { id: '0:2' }] },
    })
  })

  it('rejects stale sessions', async () => {
    const { handle, messages } = harness()
    await handle({ type: 'ANALYZE', sessionId: 'old', mapping })
    expect(messages.at(-1)).toMatchObject({ type: 'ERROR', code: 'STALE_SESSION' })
  })
})
