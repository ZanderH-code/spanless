import type { LogEvent } from '../domain/types'

export function EventDetails({ event }: { event?: LogEvent }) {
  if (!event) return <p className="empty-state">Select an event to inspect its source record.</p>
  return (
    <aside className="event-details" aria-label="Event details">
      <h3>Event details</h3>
      <dl>
        <dt>Correlation ID</dt>
        <dd>{event.traceId}</dd>
        <dt>Timestamp</dt>
        <dd>{new Date(event.timestamp).toISOString()}</dd>
        <dt>Service</dt>
        <dd>{event.service}</dd>
        <dt>Level</dt>
        <dd>{event.level}</dd>
        <dt>Message</dt>
        <dd>{event.message}</dd>
        <dt>Source</dt>
        <dd>
          {event.source.file}:{event.source.line}
        </dd>
      </dl>
      <details>
        <summary>Raw JSON</summary>
        <pre tabIndex={0}>{JSON.stringify(event.raw, null, 2)}</pre>
      </details>
    </aside>
  )
}
