import { ImportPanel } from './components/ImportPanel'
import { MappingPanel } from './components/MappingPanel'
import { Workspace } from './components/Workspace'
import sampleRaw from './fixtures/sample.jsonl?raw'
import { useLogWorker } from './useLogWorker'

export function App({ workerFactory }: { workerFactory?: () => Worker }) {
  const analysis = useLogWorker(workerFactory)
  const importSample = () =>
    analysis.importFiles([
      new File([sampleRaw], 'spanless-sample.jsonl', { type: 'application/x-ndjson' }),
    ])

  if (analysis.status === 'mapping' && analysis.meta && analysis.mapping) {
    return (
      <MappingPanel
        meta={analysis.meta}
        initial={analysis.mapping}
        onAnalyze={analysis.analyze}
        onReset={analysis.reset}
      />
    )
  }

  if (analysis.status === 'ready') {
    return (
      <Workspace
        summaries={analysis.summaries}
        selected={analysis.selected}
        exclusions={analysis.exclusions}
        onSelect={analysis.selectRequest}
        onReset={analysis.reset}
      />
    )
  }

  if (analysis.status === 'analyzing') {
    return (
      <main className="status-screen">
        <p className="eyebrow">Spanless / Workspace</p>
        <h1>Building timelines</h1>
        {analysis.progress && (
          <p role="status">
            Analyzing records · {analysis.progress.completed.toLocaleString()} /{' '}
            {analysis.progress.total.toLocaleString()}
          </p>
        )}
      </main>
    )
  }

  return (
    <ImportPanel
      status={analysis.status}
      progress={analysis.progress}
      meta={analysis.meta}
      error={analysis.error}
      onFiles={analysis.importFiles}
      onSample={importSample}
      onReset={analysis.reset}
    />
  )
}
