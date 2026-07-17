import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const patterns = [
  ['remote HTML resource', /\b(?:src|href)\s*=\s*["']https?:\/\//gi],
  ['remote CSS resource', /url\(\s*["']?https?:\/\//gi],
  [
    'remote JavaScript endpoint',
    /\b(?:fetch|WebSocket|EventSource)\s*\(\s*["'`](?:https?|wss?):\/\//gi,
  ],
]

export function checkRemoteReferences(text) {
  return patterns.flatMap(([name, pattern]) =>
    [...text.matchAll(pattern)].map((match) => ({ name, index: match.index })),
  )
}

async function filesWithin(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(
    entries.map((entry) => {
      const target = path.join(directory, entry.name)
      return entry.isDirectory() ? filesWithin(target) : [target]
    }),
  )
  return files.flat()
}

async function main(directory) {
  const findings = []
  for (const file of await filesWithin(directory)) {
    if (!/\.(?:html|js|css)$/i.test(file)) continue
    for (const finding of checkRemoteReferences(await readFile(file, 'utf8'))) {
      findings.push(`${path.relative(directory, file)}: ${finding.name} at byte ${finding.index}`)
    }
  }
  if (findings.length) {
    console.error(findings.join('\n'))
    process.exitCode = 1
  } else {
    console.log(`No remote assets or endpoints found in ${directory}.`)
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await main(path.resolve(process.argv[2] ?? 'dist'))
}
