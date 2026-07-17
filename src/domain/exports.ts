import type { RequestDetails } from './types'

export const escapeMarkdown = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/`/g, '\\`')
    .replace(/\[/g, '\\[')
    .replace(/]/g, '\\]')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/!/g, '\\!')
    .replace(/\r\n?|\n/g, '\\n')

const code = (value: string) => {
  const escaped = escapeMarkdown(value)
  const longest = Math.max(0, ...[...escaped.matchAll(/`+/g)].map(([run]) => run.length))
  const fence = '`'.repeat(longest + 1)
  return `${fence} ${escaped} ${fence}`
}

const iso = (timestamp: number) => new Date(timestamp).toISOString()

export function exportMarkdown(request: RequestDetails, now = new Date()) {
  const { summary, events } = request
  const firstError = summary.firstError
    ? `- ${code(summary.firstError.service)} at ${iso(summary.firstError.timestamp)} — ${code(summary.firstError.message)} (${code(`${summary.firstError.source.file}:${summary.firstError.source.line}`)})`
    : '- None observed.'
  const gap = summary.largestGap
    ? `${summary.largestGap.duration.toLocaleString('en-US')} ms between ${code(summary.largestGap.beforeId)} and ${code(summary.largestGap.afterId)}`
    : 'None observed.'
  const rows = events.map((event) => {
    const offset = event.timestamp - summary.start
    return `| ${iso(event.timestamp).slice(11, 23)} | +${offset} ms | ${code(event.service)} | ${code(event.level)} | ${code(event.message)} | ${code(`${event.source.file}:${event.source.line}`)} |`
  })
  return [
    `# Request ${code(summary.traceId)}`,
    '',
    `Generated ${now.toISOString()}`,
    '',
    '> Observed evidence from the supplied logs. The first logged error and gaps are not root-cause claims.',
    '',
    '## Summary',
    '',
    `- Start: ${iso(summary.start)}`,
    `- End: ${iso(summary.end)}`,
    `- Observed duration: ${summary.duration.toLocaleString('en-US')} ms`,
    `- Events: ${summary.eventCount.toLocaleString('en-US')}`,
    `- Services: ${summary.services.map(code).join(', ')}`,
    `- Largest observed gap: ${gap}`,
    '',
    '## First logged error',
    '',
    firstError,
    '',
    '## Events',
    '',
    '| Time (UTC) | Offset | Service | Level | Message | Source |',
    '| --- | ---: | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n')
}

export function exportJson(request: RequestDetails, now = new Date()) {
  const summary = request.summary
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: now.toISOString(),
      request: {
        traceId: summary.traceId,
        start: iso(summary.start),
        end: iso(summary.end),
        duration: summary.duration,
        services: summary.services,
        eventCount: summary.eventCount,
        errorCount: summary.errorCount,
        largestGap: summary.largestGap,
        ...(summary.firstError ? { firstErrorId: summary.firstError.id } : {}),
      },
      events: request.events.map((event) => ({
        id: event.id,
        traceId: event.traceId,
        timestamp: iso(event.timestamp),
        service: event.service,
        level: event.level,
        message: event.message,
        source: event.source,
      })),
    },
    null,
    2,
  )
}

export function downloadText(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  queueMicrotask(() => URL.revokeObjectURL(url))
}
