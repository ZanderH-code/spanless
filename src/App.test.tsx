import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { WorkerRequest, WorkerResponse } from './domain/types'
import { App } from './App'

class FakeWorker {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  postMessage = vi.fn<(message: WorkerRequest) => void>()
  terminate = vi.fn()
  emit(message: WorkerResponse) {
    this.onmessage?.({ data: message } as MessageEvent<WorkerResponse>)
  }
}

describe('Spanless import shell', () => {
  it('offers sample and local file import with a privacy statement', () => {
    render(<App workerFactory={() => new FakeWorker() as unknown as Worker} />)

    expect(
      screen.getByRole('heading', { name: /reconstruct request timelines/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try sample/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/choose log files/i)).toHaveAttribute('multiple')
    expect(screen.getByText(/never leave this browser tab/i)).toBeInTheDocument()
  })

  it('imports the bundled sample and opens the suggested mapping', async () => {
    const user = userEvent.setup()
    const worker = new FakeWorker()
    render(<App workerFactory={() => worker as unknown as Worker} />)

    await user.click(screen.getByRole('button', { name: /try sample/i }))
    const request = worker.postMessage.mock.calls[0][0]
    expect(request).toMatchObject({ type: 'IMPORT' })
    if (request.type !== 'IMPORT') throw new Error('Expected import request')
    expect(request.files[0].name).toBe('spanless-sample.jsonl')
    expect(request.files[0].size).toBeGreaterThan(100)

    worker.emit({
      type: 'IMPORT_READY',
      meta: {
        sessionId: 'sample',
        fileCount: 1,
        nonEmptyLines: 8,
        validRecords: 8,
        invalidLines: 0,
        diagnostics: [],
        paths: ['level', 'message', 'service', 'timestamp', 'trace_id'],
        suggestions: {
          timestamp: { path: 'timestamp', score: 1 },
          traceId: { path: 'trace_id', score: 1 },
          service: { path: 'service', score: 1 },
          level: { path: 'level', score: 1 },
          message: { path: 'message', score: 1 },
        },
      },
    })

    expect(await screen.findByRole('heading', { name: /map log fields/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/timestamp field/i)).toHaveValue('timestamp')
    expect(screen.getByLabelText(/correlation id field/i)).toHaveValue('trace_id')
  })
})
