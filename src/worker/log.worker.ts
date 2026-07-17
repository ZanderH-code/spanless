import type { WorkerRequest, WorkerResponse } from '../domain/types'
import type { RawRecord, RequestDetails } from '../domain/types'
import { analyzeRecords, validateMapping } from '../domain/analyze'
import { discoverPaths, suggestFields } from '../domain/fields'

export type WorkerLimits = { maxBytes: number; maxLines: number; maxDiagnostics: number }

export function createWorkerHandler(
  post: (response: WorkerResponse) => void,
  limits: WorkerLimits = { maxBytes: 25 * 1024 * 1024, maxLines: 100_000, maxDiagnostics: 100 },
) {
  let sessionId: string | undefined
  let rawRecords: RawRecord[] | undefined
  let requests: Map<string, RequestDetails> | undefined

  const error = (code: Extract<WorkerResponse, { type: 'ERROR' }>['code'], message: string) =>
    post({ type: 'ERROR', sessionId, code, message })

  return async (request: WorkerRequest) => {
    if (request.type === 'IMPORT') {
      sessionId = createSessionId()
      rawRecords = undefined
      requests = undefined
      if (request.files.reduce((sum, current) => sum + current.size, 0) > limits.maxBytes) {
        error('SIZE_LIMIT', 'The selected files exceed the 25 MiB import limit.')
        return
      }

      const records: RawRecord[] = []
      const diagnostics: Extract<WorkerResponse, { type: 'IMPORT_READY' }>['meta']['diagnostics'] = []
      let invalidLines = 0
      let nonEmptyLines = 0
      for (let fileIndex = 0; fileIndex < request.files.length; fileIndex += 1) {
        const current = request.files[fileIndex]
        const lines = (await current.text()).split(/\r?\n/)
        for (let index = 0; index < lines.length; index += 1) {
          if (!lines[index].trim()) continue
          nonEmptyLines += 1
          if (nonEmptyLines > limits.maxLines) {
            error('LINE_LIMIT', 'The selected files exceed the 100,000-line import limit.')
            return
          }
          try {
            const value: unknown = JSON.parse(lines[index])
            if (!isObject(value)) throw new Error('Expected a JSON object.')
            records.push({ value, file: current.name, fileIndex, line: index + 1 })
          } catch (caught) {
            invalidLines += 1
            if (diagnostics.length < limits.maxDiagnostics) {
              diagnostics.push({
                file: current.name,
                fileIndex,
                line: index + 1,
                message: caught instanceof Error ? caught.message : 'Invalid JSON object.',
              })
            }
          }
        }
        post({
          type: 'PROGRESS',
          sessionId,
          phase: 'reading',
          completed: fileIndex + 1,
          total: request.files.length,
        })
      }

      if (!records.length) {
        error('NO_VALID_OBJECTS', 'No valid JSON objects were found.')
        return
      }
      rawRecords = records
      post({
        type: 'IMPORT_READY',
        meta: {
          sessionId,
          fileCount: request.files.length,
          nonEmptyLines,
          validRecords: records.length,
          invalidLines,
          diagnostics,
          paths: discoverPaths(records.slice(0, 500).map(({ value }) => value)),
          suggestions: suggestFields(records),
        },
      })
      return
    }

    if (!sessionId || request.sessionId !== sessionId) {
      error('STALE_SESSION', 'This analysis session is no longer active.')
      return
    }

    if (request.type === 'ANALYZE') {
      const mappingError = validateMapping(request.mapping)
      if (mappingError) {
        error('INVALID_MAPPING', mappingError)
        return
      }
      if (!rawRecords) {
        error('STALE_SESSION', 'Import a dataset before analyzing it.')
        return
      }
      const total = rawRecords.length
      const result = analyzeRecords(rawRecords, request.mapping, (completed) =>
        post({ type: 'PROGRESS', sessionId: sessionId!, phase: 'analyzing', completed, total }),
      )
      if (!result.summaries.length) {
        const traceRejected =
          result.exclusions.missingTraceId + result.exclusions.invalidTraceId
        error(
          traceRejected === total ? 'NO_USABLE_TRACE_IDS' : 'NO_USABLE_TIMESTAMPS',
          traceRejected === total
            ? 'No usable correlation IDs were found.'
            : 'No usable timestamps were found.',
        )
        return
      }
      requests = result.requests
      rawRecords = undefined
      post({
        type: 'ANALYSIS_READY',
        sessionId,
        summaries: result.summaries,
        exclusions: result.exclusions,
      })
      return
    }

    const requestDetails = requests?.get(request.traceId)
    if (!requestDetails) {
      error('STALE_SESSION', 'The selected request is not available in this session.')
      return
    }
    post({ type: 'REQUEST_READY', sessionId, request: requestDetails })
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const createSessionId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  const worker = globalThis as unknown as DedicatedWorkerGlobalScope
  const handle = createWorkerHandler((message) => worker.postMessage(message))
  worker.onmessage = (event: MessageEvent<WorkerRequest>) => void handle(event.data)
}
