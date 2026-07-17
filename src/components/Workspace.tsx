import { useMemo, useState } from 'react'
import type {
  ExclusionCounts,
  LogEvent,
  LogLevel,
  RequestDetails,
  RequestSummary,
} from '../domain/types'
import { filterRequests, type RequestFilters } from '../domain/filters'
import { EventDetails } from './EventDetails'
import { Timeline } from './Timeline'
import { downloadText, exportJson, exportMarkdown } from '../domain/exports'

export function Workspace({
  summaries,
  selected,
  exclusions,
  onSelect,
  onReset,
}: {
  summaries: RequestSummary[]
  selected?: RequestDetails
  exclusions: ExclusionCounts
  onSelect(traceId: string): void
  onReset(): void
}) {
  const [filters, setFilters] = useState<RequestFilters>({
    text: '',
    service: '',
    level: '',
    errorsOnly: false,
  })
  const [selectedEvent, setSelectedEvent] = useState<LogEvent>()
  const inspectedEvent =
    selectedEvent && selected?.summary.traceId === selectedEvent.traceId ? selectedEvent : undefined
  const visible = filterRequests(summaries, filters)
  const services = useMemo(
    () => [...new Set(summaries.flatMap(({ services }) => services))].sort(),
    [summaries],
  )
  const levels = useMemo(() => [...new Set(summaries.flatMap(({ levels }) => levels))], [summaries])
  const exclusionTotal = Object.values(exclusions).reduce((sum, count) => sum + count, 0)
  const setFilter = <Key extends keyof RequestFilters>(key: Key, value: RequestFilters[Key]) =>
    setFilters((current) => ({ ...current, [key]: value }))

  return (
    <main className="workspace">
      <header className="workspace-header">
        <div>
          <p className="eyebrow">Spanless / Workspace</p>
          <h1>Request timelines</h1>
        </div>
        <button className="button secondary" type="button" onClick={onReset}>
          Import new
        </button>
      </header>
      {exclusionTotal > 0 && (
        <p className="notice" role="status">
          {exclusionTotal.toLocaleString()} {exclusionTotal === 1 ? 'record' : 'records'} excluded ·{' '}
          {exclusions.missingTraceId > 0 && `missing correlation ID: ${exclusions.missingTraceId} `}
          {exclusions.invalidTraceId > 0 && `invalid correlation ID: ${exclusions.invalidTraceId} `}
          {exclusions.missingTimestamp > 0 && `missing timestamp: ${exclusions.missingTimestamp} `}
          {exclusions.invalidTimestamp > 0 && `invalid timestamp: ${exclusions.invalidTimestamp}`}
        </p>
      )}
      <section className="filters" aria-label="Request filters">
        <label>
          Search requests
          <input
            type="search"
            value={filters.text}
            onChange={(event) => setFilter('text', event.target.value)}
          />
        </label>
        <label>
          Service
          <select
            value={filters.service}
            onChange={(event) => setFilter('service', event.target.value)}
          >
            <option value="">All services</option>
            {services.map((service) => (
              <option key={service}>{service}</option>
            ))}
          </select>
        </label>
        <label>
          Level
          <select
            value={filters.level}
            onChange={(event) => setFilter('level', event.target.value as LogLevel | '')}
          >
            <option value="">All levels</option>
            {levels.map((level) => (
              <option key={level}>{level}</option>
            ))}
          </select>
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={filters.errorsOnly}
            onChange={(event) => setFilter('errorsOnly', event.target.checked)}
          />
          Errors only
        </label>
      </section>
      <div className="workspace-grid">
        <nav className="request-list" aria-label="Requests">
          <p className="list-count">{visible.length.toLocaleString()} requests</p>
          {visible.map((request) => (
            <button
              className="request-card"
              aria-pressed={selected?.summary.traceId === request.traceId}
              key={request.traceId}
              type="button"
              onClick={() => onSelect(request.traceId)}
            >
              <strong>{request.traceId}</strong>
              <span className="request-route">{request.services.join(' → ')}</span>
              <span className="request-meta">{request.eventCount} events</span>
              {request.errorCount > 0 && (
                <span className="error-badge">{request.errorCount} errors</span>
              )}
            </button>
          ))}
        </nav>
        <section className="request-view" aria-label="Selected request">
          {!selected && (
            <p className="empty-state">Select a request to inspect its complete event timeline.</p>
          )}
          {selected && (
            <>
              <div className="request-heading">
                <div>
                  <h2>{selected.summary.traceId}</h2>
                  <p>
                    {selected.summary.eventCount} events across {selected.summary.services.length}{' '}
                    services
                  </p>
                </div>
                <div className="export-actions">
                  <button
                    className="button secondary"
                    type="button"
                    onClick={() =>
                      downloadText('spanless-request.md', exportMarkdown(selected), 'text/markdown')
                    }
                  >
                    Export Markdown
                  </button>
                  <button
                    className="button secondary"
                    type="button"
                    onClick={() =>
                      downloadText(
                        'spanless-request.json',
                        exportJson(selected),
                        'application/json',
                      )
                    }
                  >
                    Export JSON
                  </button>
                </div>
              </div>
              <Timeline
                request={selected}
                selectedId={inspectedEvent?.id}
                onSelect={setSelectedEvent}
              />
              <EventDetails event={inspectedEvent} />
            </>
          )}
        </section>
      </div>
    </main>
  )
}
