import type { CSSProperties } from 'react'
import type { LogEvent, RequestDetails } from '../domain/types'

export function Timeline({
  request,
  selectedId,
  onSelect,
}: {
  request: RequestDetails
  selectedId?: string
  onSelect(event: LogEvent): void
}) {
  const duration = request.summary.duration
  const position = (event: LogEvent) =>
    duration <= 0
      ? 0
      : Math.max(0, Math.min(100, ((event.timestamp - request.summary.start) / duration) * 100))

  return (
    <div className="timeline" aria-label="Service timeline">
      {request.summary.services.map((service) => (
        <div className="timeline-row" key={service} role="group" aria-label={`${service} service`}>
          <span className="service-name">{service}</span>
          <div className="timeline-track">
            {request.events
              .filter((event) => event.service === service)
              .map((event) => (
                <button
                  key={event.id}
                  type="button"
                  aria-pressed={event.id === selectedId}
                  className={`event-dot level-${event.level}`}
                  aria-label={`Event at ${new Date(event.timestamp).toISOString()}, ${event.service}, ${event.level}: ${event.message}`}
                  style={{ '--event-position': `${position(event)}%` } as CSSProperties}
                  onClick={() => onSelect(event)}
                >
                  <span className="event-symbol" aria-hidden="true">
                    {event.level === 'error' ? '×' : event.level === 'warn' ? '!' : '·'}
                  </span>
                  <span className="severity-label">{event.level}</span>
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}
