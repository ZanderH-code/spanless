import type { LogEvent } from '../domain/types'

export function EventDetails({ event }: { event?: LogEvent }) {
  if (!event) return <p>Select an event to inspect its source record.</p>
  return (
    <aside aria-label="Event details">
      <h3>Event details</h3>
      <dl>
        <dt>Service</dt><dd>{event.service}</dd>
        <dt>Level</dt><dd>{event.level}</dd>
        <dt>Source</dt><dd>{event.source.file}:{event.source.line}</dd>
      </dl>
      <pre>{JSON.stringify(event.raw, null, 2)}</pre>
    </aside>
  )
}
