import { ImportPanel } from './components/ImportPanel'

export function App(props: { onFiles(files: File[]): void; onSample(): void }) {
  return <ImportPanel {...props} />
}
