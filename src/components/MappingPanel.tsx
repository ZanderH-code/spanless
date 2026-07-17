import { useState, type FormEvent } from 'react'
import type { FieldMapping, ImportMeta } from '../domain/types'
import { validateMapping } from '../domain/analyze'

export function MappingPanel({
  meta,
  initial,
  onAnalyze,
  onReset,
}: {
  meta: ImportMeta
  initial: FieldMapping
  onAnalyze(mapping: FieldMapping): void
  onReset(): void
}) {
  const [mapping, setMapping] = useState(initial)
  const [error, setError] = useState<string>()
  const fields: Array<{ key: keyof FieldMapping; label: string; required?: boolean }> = [
    { key: 'timestamp', label: 'Timestamp field', required: true },
    { key: 'traceId', label: 'Correlation ID field', required: true },
    { key: 'service', label: 'Service field' },
    { key: 'level', label: 'Level field' },
    { key: 'message', label: 'Message field' },
  ]
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problem = validateMapping(mapping)
    if (problem) setError(problem)
    else onAnalyze(mapping)
  }

  return (
    <main className="mapping-screen">
      <p className="eyebrow">Spanless / Import</p>
      <h1>Map log fields</h1>
      <p>
        {meta.validRecords.toLocaleString()} valid records · {meta.invalidLines.toLocaleString()}{' '}
        invalid lines
      </p>
      {meta.diagnostics.length > 0 && (
        <details>
          <summary>Import diagnostics ({meta.invalidLines.toLocaleString()})</summary>
          <ul>
            {meta.diagnostics.map((diagnostic) => (
              <li key={`${diagnostic.fileIndex}:${diagnostic.line}`}>
                {diagnostic.file}:{diagnostic.line} — {diagnostic.message}
              </li>
            ))}
          </ul>
        </details>
      )}
      <form className="mapping-form" onSubmit={submit}>
        {fields.map(({ key, label, required }) => (
          <label key={key}>
            {label}
            <select
              value={mapping[key] ?? ''}
              required={required}
              onChange={(event) => {
                setError(undefined)
                setMapping((current) => ({ ...current, [key]: event.target.value || undefined }))
              }}
            >
              <option value="">{required ? 'Select a field' : 'Not mapped'}</option>
              {meta.paths.map((path) => (
                <option key={path} value={path}>
                  {path}
                </option>
              ))}
            </select>
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        <div className="form-actions">
          <button className="button primary" type="submit">
            Build timelines
          </button>
          <button className="button secondary" type="button" onClick={onReset}>
            Import new
          </button>
        </div>
      </form>
    </main>
  )
}
