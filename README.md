# Spanless

**Reconstruct request timelines from structured logs—locally, without an observability backend.**

[![CI](https://github.com/ZanderH-code/spanless/actions/workflows/ci.yml/badge.svg)](https://github.com/ZanderH-code/spanless/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-GitHub%20Pages-55d9d0)](https://zanderh-code.github.io/spanless/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Try the live demo](https://zanderh-code.github.io/spanless/) · [Report a bug](https://github.com/ZanderH-code/spanless/issues/new?template=bug.yml) · [Request a feature](https://github.com/ZanderH-code/spanless/issues/new?template=feature.yml)

![Spanless request timeline](docs/assets/spanless-workspace.png)

Spanless turns newline-delimited JSON logs into a request-centric timeline. It discovers likely fields, groups events by correlation ID, orders them deterministically, surfaces failures, and exports a compact evidence bundle for incident notes. Parsing and analysis happen in a Web Worker; imported logs never leave the browser tab.

## Why Spanless?

Log viewers usually show isolated lines. Distributed tracing products need prior instrumentation and a running backend. Spanless covers the gap: you already have structured logs with a request or trace ID and need to understand one request now.

- **Request reconstruction** — group events across services using an editable correlation-ID mapping.
- **Automatic field discovery** — suggest timestamp, trace ID, service, level, and message fields, including nested paths.
- **Operational timeline** — inspect service lanes, event severity, source line, and the untouched JSON record.
- **Fast triage** — search and combine service, level, and error-only filters.
- **Evidence export** — download the selected request as Markdown or normalized JSON.
- **Private by architecture** — no account, upload, analytics, remote assets, or runtime network calls.

## Quick start

Use the [hosted app](https://zanderh-code.github.io/spanless/) and choose **Try sample**, or run it locally:

```bash
git clone https://github.com/ZanderH-code/spanless.git
cd spanless
npm ci
npm run dev
```

Import `.jsonl`, `.ndjson`, `.log`, or `.txt` files containing one JSON object per non-empty line:

```json
{
  "timestamp": "2026-07-17T10:01:01.442Z",
  "trace_id": "req-42",
  "service": "database",
  "level": "error",
  "message": "Connection pool timeout"
}
```

The timestamp and correlation ID mappings are required. Service, level, and message are optional. The importer accepts up to 25 MiB and 100,000 non-empty lines per session and reports malformed lines without discarding valid records.

## Privacy and security

Spanless has no server component. Files are read with browser APIs, analyzed in a dedicated worker, and retained only in tab memory. A restrictive Content Security Policy and a production-bundle audit prevent accidental remote endpoints. Exported files are created from temporary local `Blob` URLs.

For sensitive logs, prefer a trusted local checkout and review your organization's data-handling policy. Spanless is an analysis aid, not a replacement for access controls, retention policy, or a production tracing system. See [SECURITY.md](SECURITY.md) for vulnerability reporting.

## Engineering notes

The application uses React, TypeScript, Vite, and native browser APIs. The analysis core is framework-independent; the UI communicates with it through a typed worker protocol. Ordering is stable by timestamp, file index, then source line, so identical input produces identical timelines.

The browser test suite verifies a 10,000-event fixture (under 5 MiB) completes in under 10 seconds on CI. A typical local run is well below one second; the threshold is the portable contract, not a hardware claim.

```bash
npm run format:check
npm run typecheck
npm run lint
npm test
node --test scripts/check-build.test.mjs
npm run build
npm run check:build
npm run test:e2e
```

See [CONTRIBUTING.md](CONTRIBUTING.md) to propose a change. Spanless is available under the [MIT License](LICENSE).
