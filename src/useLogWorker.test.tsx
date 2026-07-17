import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { WorkerRequest, WorkerResponse } from './domain/types'
import { useLogWorker } from './useLogWorker'

class FakeWorker {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  postMessage = vi.fn<(message: WorkerRequest) => void>()
  terminate = vi.fn()
  emit(message: WorkerResponse) {
    this.onmessage?.({ data: message } as MessageEvent<WorkerResponse>)
  }
  fail() {
    this.onerror?.(new ErrorEvent('error', { message: 'worker crashed' }))
  }
}

const importReady = (sessionId: string): WorkerResponse => ({
  type: 'IMPORT_READY',
  meta: {
    sessionId,
    fileCount: 1,
    nonEmptyLines: 1,
    validRecords: 1,
    invalidLines: 0,
    diagnostics: [],
    paths: ['timestamp', 'trace_id'],
    suggestions: {
      timestamp: { path: 'timestamp', score: 1 },
      traceId: { path: 'trace_id', score: 1 },
    },
  },
})

describe('useLogWorker', () => {
  it('terminates the old worker on a new import and ignores stale responses', () => {
    const workers: FakeWorker[] = []
    const factory = () => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker as unknown as Worker
    }
    const { result } = renderHook(() => useLogWorker(factory))

    act(() => result.current.importFiles([new File(['{}'], 'one.jsonl')]))
    act(() => workers[0].emit(importReady('first')))
    expect(result.current.status).toBe('mapping')

    act(() => result.current.importFiles([new File(['{}'], 'two.jsonl')]))
    expect(workers[0].terminate).toHaveBeenCalledOnce()
    act(() => workers[0].emit(importReady('stale')))
    expect(result.current.meta).toBeUndefined()
    act(() => workers[1].emit(importReady('second')))
    expect(result.current.meta?.sessionId).toBe('second')
  })

  it('does not analyze until required mappings are present and distinct', () => {
    const worker = new FakeWorker()
    const { result } = renderHook(() => useLogWorker(() => worker as unknown as Worker))
    act(() => result.current.importFiles([new File(['{}'], 'app.jsonl')]))
    act(() => worker.emit(importReady('session')))
    worker.postMessage.mockClear()

    act(() =>
      result.current.analyze({
        timestamp: 'timestamp',
        traceId: 'timestamp',
        service: undefined,
        level: undefined,
        message: undefined,
      }),
    )

    expect(worker.postMessage).not.toHaveBeenCalled()
    expect(result.current.error?.code).toBe('INVALID_MAPPING')
  })

  it('tracks progress, summaries, exclusions, selection, and runtime failure', () => {
    const worker = new FakeWorker()
    const { result } = renderHook(() => useLogWorker(() => worker as unknown as Worker))
    act(() => result.current.importFiles([new File(['{}'], 'app.jsonl')]))
    act(() => worker.emit(importReady('session')))
    act(() =>
      result.current.analyze({
        timestamp: 'timestamp',
        traceId: 'trace_id',
        service: undefined,
        level: undefined,
        message: undefined,
      }),
    )
    expect(worker.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'ANALYZE', sessionId: 'session' }),
    )

    act(() =>
      worker.emit({
        type: 'ANALYSIS_READY',
        sessionId: 'session',
        summaries: [],
        exclusions: {
          missingTraceId: 1,
          invalidTraceId: 0,
          missingTimestamp: 0,
          invalidTimestamp: 0,
        },
      }),
    )
    expect(result.current.status).toBe('ready')
    expect(result.current.exclusions.missingTraceId).toBe(1)

    act(() => result.current.selectRequest('req-1'))
    expect(worker.postMessage).toHaveBeenLastCalledWith({
      type: 'GET_REQUEST',
      sessionId: 'session',
      traceId: 'req-1',
    })

    act(() => worker.fail())
    expect(result.current.error).toEqual({ code: 'WORKER_FAILURE', message: 'worker crashed' })
  })
})
