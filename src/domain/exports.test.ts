import { describe, expect, it, vi } from 'vitest'
import type { LogEvent, RequestDetails } from './types'
import { downloadText, escapeMarkdown, exportJson, exportMarkdown } from './exports'

const attack = '![x](https://example.test)|`x`\\[y]<img>\nnext'
const unsafeEvent: LogEvent = {
  id: '0:1',
  traceId: attack,
  timestamp: Date.parse('2026-07-17T10:00:00Z'),
  service: attack,
  level: 'error',
  message: attack,
  source: { file: attack, fileIndex: 0, line: 7 },
  raw: { secret: 'not exported' },
}
const request: RequestDetails = {
  events: [unsafeEvent],
  summary: {
    traceId: attack,
    start: unsafeEvent.timestamp,
    end: unsafeEvent.timestamp,
    duration: 0,
    services: [attack],
    eventCount: 1,
    errorCount: 1,
    firstError: unsafeEvent,
    largestGap: undefined,
    searchableText: attack,
    levels: ['error'],
  },
}

describe('Markdown export', () => {
  it('escapes every documented Markdown metacharacter and line break', () => {
    expect(escapeMarkdown(attack)).toBe(
      '\\!\\[x\\](https://example.test)\\|\\`x\\`\\\\\\[y\\]&lt;img&gt;\\nnext',
    )
  })

  it('cannot create active links, images, HTML, or extra table cells from log fields', () => {
    const markdown = exportMarkdown(request, new Date('2026-07-17T12:00:00Z'))
    expect(markdown).not.toContain('![x](')
    expect(markdown).not.toContain('<img>')
    expect(markdown).toContain('Observed evidence')
    const eventRow = markdown.split('\n').find((line) => line.startsWith('| 10:00:00.000'))!
    expect(eventRow.match(/(?<!\\)\|/g)).toHaveLength(7)
  })
})

describe('JSON export', () => {
  it('uses the exact versioned schema, ISO timestamps, sources, and no raw fields', () => {
    const value = JSON.parse(exportJson(request, new Date('2026-07-17T12:00:00Z')))
    expect(Object.keys(value)).toEqual(['schemaVersion', 'exportedAt', 'request', 'events'])
    expect(value).toMatchObject({
      schemaVersion: 1,
      exportedAt: '2026-07-17T12:00:00.000Z',
      request: {
        start: '2026-07-17T10:00:00.000Z',
        end: '2026-07-17T10:00:00.000Z',
        firstErrorId: '0:1',
      },
      events: [{ timestamp: '2026-07-17T10:00:00.000Z', source: { file: attack, line: 7 } }],
    })
    expect(JSON.stringify(value)).not.toContain('not exported')
    expect(value.request).not.toHaveProperty('searchableText')
    expect(value.events[0]).not.toHaveProperty('raw')
  })
})

describe('downloadText', () => {
  it('downloads through a temporary object URL and revokes it', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)

    downloadText('request.md', 'content', 'text/markdown')
    await Promise.resolve()

    expect(create).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(revoke).toHaveBeenCalledWith('blob:test')
  })
})
