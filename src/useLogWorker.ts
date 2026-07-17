import { useCallback, useEffect, useRef, useState } from 'react'
import InlineLogWorker from './worker/log.worker?worker&inline'
import type {
  ErrorCode,
  ExclusionCounts,
  FieldMapping,
  FieldName,
  ImportMeta,
  RequestDetails,
  RequestSummary,
  WorkerResponse,
} from './domain/types'
import { EMPTY_EXCLUSIONS } from './domain/types'
import { validateMapping } from './domain/analyze'

export type AnalysisStatus = 'idle' | 'importing' | 'mapping' | 'analyzing' | 'ready' | 'error'
export type LogAnalysis = {
  status: AnalysisStatus
  progress?: Extract<WorkerResponse, { type: 'PROGRESS' }>
  meta?: ImportMeta
  mapping?: FieldMapping
  summaries: RequestSummary[]
  exclusions: ExclusionCounts
  selected?: RequestDetails
  error?: { code: ErrorCode; message: string }
  importFiles(files: File[]): void
  analyze(mapping: FieldMapping): void
  selectRequest(traceId: string): void
  reset(): void
}

type State = Omit<LogAnalysis, 'importFiles' | 'analyze' | 'selectRequest' | 'reset'>

const initialState = (): State => ({
  status: 'idle',
  summaries: [],
  exclusions: { ...EMPTY_EXCLUSIONS },
})

const defaultWorkerFactory = () => new InlineLogWorker()
const fields: FieldName[] = ['timestamp', 'traceId', 'service', 'level', 'message']

export function useLogWorker(workerFactory = defaultWorkerFactory): LogAnalysis {
  const [state, setState] = useState<State>(initialState)
  const workerRef = useRef<Worker | undefined>(undefined)
  const sessionRef = useRef<string | undefined>(undefined)
  const generationRef = useRef(0)

  const stopWorker = useCallback(() => {
    workerRef.current?.terminate()
    workerRef.current = undefined
    sessionRef.current = undefined
    generationRef.current += 1
  }, [])

  useEffect(() => stopWorker, [stopWorker])

  const importFiles = useCallback(
    (filesToImport: File[]) => {
      if (!filesToImport.length) return
      stopWorker()
      const generation = generationRef.current
      const worker = workerFactory()
      workerRef.current = worker
      setState({ ...initialState(), status: 'importing' })
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        if (generation !== generationRef.current) return
        const message = event.data
        if (
          'sessionId' in message &&
          sessionRef.current &&
          message.sessionId !== sessionRef.current
        ) {
          return
        }
        if (message.type === 'PROGRESS') {
          setState((current) => ({ ...current, progress: message }))
        } else if (message.type === 'IMPORT_READY') {
          sessionRef.current = message.meta.sessionId
          const mapping = Object.fromEntries(
            fields.map((field) => [field, message.meta.suggestions[field]?.path]),
          ) as FieldMapping
          setState((current) => ({
            ...current,
            status: 'mapping',
            progress: undefined,
            meta: message.meta,
            mapping,
            error: undefined,
          }))
        } else if (message.type === 'ANALYSIS_READY') {
          setState((current) => ({
            ...current,
            status: 'ready',
            progress: undefined,
            summaries: message.summaries,
            exclusions: message.exclusions,
            error: undefined,
          }))
        } else if (message.type === 'REQUEST_READY') {
          setState((current) => ({ ...current, selected: message.request }))
        } else {
          setState((current) => ({
            ...current,
            status: 'error',
            progress: undefined,
            error: { code: message.code, message: message.message },
          }))
        }
      }
      worker.onerror = (event) => {
        if (generation !== generationRef.current) return
        setState((current) => ({
          ...current,
          status: 'error',
          error: {
            code: 'WORKER_FAILURE',
            message: event.message || 'The analysis worker failed.',
          },
        }))
      }
      worker.postMessage({ type: 'IMPORT', files: filesToImport })
    },
    [stopWorker, workerFactory],
  )

  const analyze = useCallback((mapping: FieldMapping) => {
    const message = validateMapping(mapping)
    if (message) {
      setState((current) => ({
        ...current,
        error: { code: 'INVALID_MAPPING', message },
      }))
      return
    }
    if (!workerRef.current || !sessionRef.current) return
    setState((current) => ({ ...current, status: 'analyzing', mapping, error: undefined }))
    workerRef.current.postMessage({
      type: 'ANALYZE',
      sessionId: sessionRef.current,
      mapping,
    })
  }, [])

  const selectRequest = useCallback((traceId: string) => {
    if (!workerRef.current || !sessionRef.current) return
    workerRef.current.postMessage({ type: 'GET_REQUEST', sessionId: sessionRef.current, traceId })
  }, [])

  const reset = useCallback(() => {
    stopWorker()
    setState(initialState())
  }, [stopWorker])

  return { ...state, importFiles, analyze, selectRequest, reset }
}
