import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { LogEvent, RequestDetails, RequestSummary } from '../domain/types'
import { Workspace } from './Workspace'

const event = (overrides: Partial<LogEvent>): LogEvent => ({
  id: '0:1',
  traceId: 'req-failed',
  timestamp: Date.parse('2026-07-17T10:00:00Z'),
  service: 'web',
  level: 'info',
  message: 'start',
  source: { file: 'app.jsonl', fileIndex: 0, line: 1 },
  raw: { message: 'start' },
  ...overrides,
})

const failedEvents = [
  event({}),
  event({
    id: '0:2',
    service: 'database',
    level: 'error',
    message: '<img src=x onerror=alert(1)>',
    source: { file: 'app.jsonl', fileIndex: 0, line: 2 },
    raw: { unsafe: '<img src=x onerror=alert(1)>' },
  }),
]

const failedSummary: RequestSummary = {
  traceId: 'req-failed',
  start: failedEvents[0].timestamp,
  end: failedEvents[1].timestamp,
  duration: 0,
  services: ['database', 'web'],
  eventCount: 2,
  errorCount: 1,
  firstError: failedEvents[1],
  searchableText: 'req-failed database web timeout',
  levels: ['info', 'error'],
}

const healthySummary: RequestSummary = {
  ...failedSummary,
  traceId: 'req-ok',
  services: ['web'],
  errorCount: 0,
  firstError: undefined,
  searchableText: 'req-ok web completed',
  levels: ['info'],
}

const details: RequestDetails = { summary: failedSummary, events: failedEvents }
const healthyDetails: RequestDetails = {
  summary: healthySummary,
  events: [
    event({
      id: '0:3',
      traceId: 'req-ok',
      message: 'completed',
      raw: { message: 'completed' },
    }),
  ],
}

describe('Workspace', () => {
  it('filters request summaries with independent controls', async () => {
    const user = userEvent.setup()
    render(
      <Workspace
        summaries={[failedSummary, healthySummary]}
        exclusions={{
          missingTraceId: 1,
          invalidTraceId: 0,
          missingTimestamp: 0,
          invalidTimestamp: 0,
        }}
        onSelect={vi.fn()}
        onReset={vi.fn()}
      />,
    )

    await user.type(screen.getByRole('searchbox'), 'timeout')
    await user.selectOptions(screen.getByLabelText(/service/i), 'database')
    await user.selectOptions(screen.getByLabelText(/level/i), 'error')
    await user.click(screen.getByLabelText(/errors only/i))

    expect(screen.getByRole('button', { name: /req-failed/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /req-ok/i })).not.toBeInTheDocument()
    expect(screen.getByText(/1 record excluded/i)).toBeInTheDocument()
  })

  it('selects requests and inspects raw events as inert text', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const { container, rerender } = render(
      <Workspace
        summaries={[failedSummary, healthySummary]}
        selected={details}
        exclusions={{
          missingTraceId: 0,
          invalidTraceId: 0,
          missingTimestamp: 0,
          invalidTimestamp: 0,
        }}
        onSelect={onSelect}
        onReset={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: /req-ok/i }))
    expect(onSelect).toHaveBeenCalledWith('req-ok')
    await user.click(screen.getByRole('button', { name: /event at.*database.*error/i }))
    const inspector = screen.getByRole('complementary', { name: 'Event details' })
    expect(within(inspector).getByText('req-failed')).toBeInTheDocument()
    expect(within(inspector).getByText('2026-07-17T10:00:00.000Z')).toBeInTheDocument()
    expect(within(inspector).getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
    expect(container.querySelector('details:not([open])')).toContainElement(
      screen.getByText(/"unsafe"/i),
    )
    expect(container.querySelector('img')).toBeNull()

    rerender(
      <Workspace
        summaries={[failedSummary, healthySummary]}
        selected={healthyDetails}
        exclusions={{
          missingTraceId: 0,
          invalidTraceId: 0,
          missingTimestamp: 0,
          invalidTimestamp: 0,
        }}
        onSelect={onSelect}
        onReset={vi.fn()}
      />,
    )
    expect(screen.queryByRole('complementary', { name: 'Event details' })).not.toBeInTheDocument()
    expect(screen.getByText(/select an event to inspect/i)).toBeInTheDocument()
  })
})
