import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { LogEvent, RequestDetails } from '../domain/types'
import { Timeline } from './Timeline'

const event = (
  id: string,
  service: string,
  timestamp: number,
  level: LogEvent['level'],
): LogEvent => ({
  id,
  traceId: 'req-1',
  timestamp,
  service,
  level,
  message: `${service} event`,
  source: { file: 'app.jsonl', fileIndex: 0, line: Number(id.split(':')[1]) },
  raw: {},
})

const details = (events: LogEvent[], start = 1000, end = 2000): RequestDetails => ({
  events,
  summary: {
    traceId: 'req-1',
    start,
    end,
    duration: end - start,
    services: [...new Set(events.map(({ service }) => service))].sort(),
    eventCount: events.length,
    errorCount: events.filter(({ level }) => level === 'error').length,
    searchableText: '',
    levels: [...new Set(events.map(({ level }) => level))],
  },
})

describe('Timeline', () => {
  it('renders accessible service rows and positions deterministic event buttons', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(
      <Timeline
        request={details([
          event('0:1', 'api', 1000, 'info'),
          event('0:2', 'web', 1500, 'warn'),
          event('0:3', 'api', 2500, 'error'),
        ])}
        onSelect={onSelect}
      />,
    )

    expect(screen.getByRole('group', { name: /api service/i })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /web service/i })).toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: /event at/i })
    expect(buttons.map((button) => button.style.getPropertyValue('--event-position'))).toEqual([
      '0%',
      '100%',
      '50%',
    ])
    expect(buttons[1]).toHaveAccessibleName(/error/i)
    await user.click(buttons[1])
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: '0:3' }))
  })

  it('keeps zero-duration requests usable', () => {
    render(
      <Timeline
        request={details([event('0:1', 'api', 1000, 'info')], 1000, 1000)}
        onSelect={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: /event at/i })).toHaveStyle({
      '--event-position': '0%',
    })
  })
})
