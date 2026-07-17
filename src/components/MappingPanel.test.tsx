import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { FieldMapping, ImportMeta } from '../domain/types'
import { MappingPanel } from './MappingPanel'

const meta: ImportMeta = {
  sessionId: 'session',
  fileCount: 1,
  nonEmptyLines: 3,
  validRecords: 2,
  invalidLines: 1,
  diagnostics: [{ file: 'app.jsonl', fileIndex: 0, line: 2, message: 'Unexpected token' }],
  paths: ['context.trace_id', 'message', 'timestamp'],
  suggestions: {
    timestamp: { path: 'timestamp', score: 1 },
    traceId: { path: 'context.trace_id', score: 1 },
    message: { path: 'message', score: 1 },
  },
}

const initial: FieldMapping = {
  timestamp: 'timestamp',
  traceId: 'context.trace_id',
  service: undefined,
  level: undefined,
  message: 'message',
}

describe('MappingPanel', () => {
  it('shows import diagnostics and submits editable field choices', async () => {
    const user = userEvent.setup()
    const onAnalyze = vi.fn()
    render(<MappingPanel meta={meta} initial={initial} onAnalyze={onAnalyze} onReset={vi.fn()} />)

    expect(screen.getByText(/2 valid records/i)).toBeInTheDocument()
    expect(screen.getByText(/app\.jsonl:2/i)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(/service field/i), 'message')
    await user.click(screen.getByRole('button', { name: /build timelines/i }))

    expect(onAnalyze).toHaveBeenCalledWith({ ...initial, service: 'message' })
  })

  it('blocks identical required mappings', async () => {
    const user = userEvent.setup()
    const onAnalyze = vi.fn()
    render(<MappingPanel meta={meta} initial={initial} onAnalyze={onAnalyze} onReset={vi.fn()} />)
    await user.selectOptions(screen.getByLabelText(/correlation id field/i), 'timestamp')
    await user.click(screen.getByRole('button', { name: /build timelines/i }))

    expect(onAnalyze).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/must be different/i)
  })
})
