import type { ChangeEvent, DragEvent } from 'react'
import type { ImportMeta, WorkerResponse } from '../domain/types'
import type { AnalysisStatus } from '../useLogWorker'

type ImportPanelProps = {
  status: AnalysisStatus
  progress?: Extract<WorkerResponse, { type: 'PROGRESS' }>
  meta?: ImportMeta
  error?: { message: string }
  onFiles(files: File[]): void
  onSample(): void
  onReset(): void
}

export function ImportPanel({
  status,
  progress,
  error,
  onFiles,
  onSample,
  onReset,
}: ImportPanelProps) {
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    onFiles(Array.from(event.target.files ?? []))
  }
  const drop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    onFiles(Array.from(event.dataTransfer.files))
  }

  return (
    <main className="import-screen">
      <div className="brand" aria-label="Spanless">
        <span aria-hidden="true">S</span> Spanless
      </div>
      <div className="import-copy">
        <p className="eyebrow">Local-first log analysis</p>
        <h1>Reconstruct request timelines from structured logs.</h1>
        <p className="lede">
          Follow one request across every service. Your logs never leave this browser tab.
        </p>
        {progress && (
          <p role="status">
            {progress.phase === 'reading' ? 'Reading files' : 'Analyzing records'} ·{' '}
            {progress.completed.toLocaleString()} / {progress.total.toLocaleString()}
          </p>
        )}
        {error && (
          <div role="alert">
            <p>{error.message}</p>
            <button type="button" onClick={onReset}>
              Import new
            </button>
          </div>
        )}
        <section className="drop-zone" onDragOver={(event) => event.preventDefault()} onDrop={drop}>
          <label className="button primary">
            <span>Choose log files</span>
            <input
              key={status}
              type="file"
              accept=".jsonl,.ndjson,.log,.txt"
              multiple
              onChange={choose}
            />
          </label>
          <button
            className="button secondary"
            type="button"
            onClick={onSample}
            disabled={status === 'importing'}
          >
            Try sample
          </button>
          <p>or drop JSONL / NDJSON here</p>
          <small>Up to 25 MiB and 100,000 lines</small>
        </section>
      </div>
      <footer>Private by architecture · No account · No upload</footer>
    </main>
  )
}
