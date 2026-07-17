# Spanless Design

## Summary

Spanless is a privacy-first web application that reconstructs request timelines
from ordinary structured logs. A developer can drop one or more JSONL/NDJSON
files into the browser, map common fields, and inspect events grouped by
`trace_id` or `request_id` without deploying an observability backend.

The first release is intentionally narrow: it analyzes existing structured log
files. It does not collect live logs, infer distributed-tracing spans, or claim
causality that the input data cannot prove.

## Problem and Opportunity

Existing browser log viewers are good at viewing, formatting, and filtering
individual lines. Full observability products can reconstruct distributed
requests, but require instrumentation, ingestion, storage, and infrastructure.
There is room between those categories for a zero-install incident triage tool
that uses correlation IDs already present in application logs.

Spanless serves backend engineers, SREs, QA engineers, and support engineers who
receive log bundles during an incident and need to answer:

- Which request failed?
- Which service logged the first error?
- Where did the longest unexplained delay occur?
- What evidence can be shared in an incident report?

All parsing and analysis happens in the browser. No log content is transmitted,
stored remotely, or included in telemetry.

## Research Basis

- Generic local-first JSONL viewers already handle large files well, so Spanless
  should not compete on formatting alone: <https://jsonl.co/>.
- Current log products advertise search, clustering, and generic timelines, but
  not a deterministic request reconstruction workflow from user-mapped fields:
  <https://www.logier.dev/>.
- A HAR waterfall demonstrates that an interactive timeline is a familiar and
  useful debugging interface: <https://harviewer.com/about.html>.
- GitHub Pages supports the desired static, public demonstration model without a
  server-side data boundary.

## Goals

1. Turn JSONL/NDJSON logs into useful request timelines in under one minute.
2. Keep sensitive input entirely on the user's device.
3. Explain every derived signal from visible source events.
4. Provide a polished public demo suitable for real use and portfolio review.
5. Remain easy to run, test, and contribute to.

## Non-goals for v1

- Plain-text or arbitrary regex log parsing.
- Live tailing, ingestion agents, or remote data sources.
- OpenTelemetry trace import or export.
- AI-generated summaries or root-cause claims.
- Accounts, saved cloud projects, collaboration, or a backend.
- Files larger than 50 MB or unbounded in-memory analysis.

These are deferred because they do not improve the core proof: reconstructing a
request from structured logs. The UI will state the 50 MB limit before reading a
file and reject larger inputs without partially processing them.

## Primary Workflow

1. The landing state explains the privacy model and offers **Try sample**,
   **Choose files**, and drag-and-drop.
2. The parser reads each non-empty line as a JSON object. Invalid lines are
   counted and shown with their file and line number; valid lines remain usable.
3. Field detection proposes mappings for timestamp, correlation ID, service,
   level, and message. The user can correct any proposal before analysis.
4. Normalization converts mapped values into a stable event model. Events with
   missing or invalid timestamps or correlation IDs are excluded with explicit
   reasons; optional fields receive visible fallbacks.
5. Events are grouped by correlation ID and sorted by timestamp, then source
   position for deterministic tie-breaking.
6. The workspace opens with request filters, a request list, a service swimlane
   timeline, and a source-event inspector.
7. The user can export the selected request as Markdown or normalized JSON.

## Event Model and Analysis

The normalized event model contains:

```ts
type LogEvent = {
  id: string
  traceId: string
  timestamp: number
  service: string
  level: string
  message: string
  source: { file: string; line: number }
  raw: Record<string, unknown>
}
```

Derived request data includes start time, end time, observed duration, service
set, event count, error count, first error, and the largest gap between adjacent
events. A gap is described as an **observed log gap**, never as service latency.
Likewise, the first error is the earliest error-level event in the supplied
logs, not a claimed root cause.

Level matching is case-insensitive and normalizes common aliases (`warning` to
`warn`, `fatal`/`critical` to `error`). Unknown levels remain `unknown`.

Timestamp parsing accepts finite Unix seconds, Unix milliseconds, and strings
recognized by `Date.parse`. Numeric values below `1e11` are treated as seconds.
Invalid or out-of-range results are rejected.

Field detection checks exact, case-insensitive keys from a documented candidate
list. It scores candidates by the proportion of sampled records containing a
usable value and chooses a field only when the result is unambiguous. Otherwise,
the UI requires a manual choice. Nested fields use dot paths such as
`context.trace_id`.

## Interface

The application has two states:

### Import

- Concise product explanation and privacy statement.
- File picker and accessible drag-and-drop target.
- Built-in sample data for an immediate demo.
- Import summary and field-mapping form.
- Clear validation errors with file and line references.

### Workspace

- Header with dataset summary and **Import new** action.
- Filter controls for text, service, level, and errors-only mode.
- Request list ordered by latest start time by default.
- Timeline with one row per service and events positioned relative to the
  selected request duration.
- Keyboard-accessible event markers with level, time, message, and source.
- Detail panel showing normalized fields and expandable raw JSON.
- Export actions for Markdown and JSON.

The visual language uses a neutral dark slate canvas, restrained cyan accents,
and semantic severity colors. It avoids dashboard ornamentation that does not
encode information. The layout works from 360 px mobile widths upward; the
timeline becomes horizontally scrollable when needed. Controls have visible
labels, focus states, sufficient contrast, and non-color severity indicators.

## Architecture

Spanless is a static React and TypeScript application built with Vite.

```text
File / sample input
       |
       v
Web Worker: parse -> sample -> normalize -> group -> derive
       |
       v
React state: import summary + request summaries + selected request
       |
       v
Filters / request list / timeline / event details / export
```

Parsing and analysis run in a Web Worker so malformed or moderately large files
cannot block interface interaction. The worker returns serializable domain
objects only. React owns view state; no state library is needed. Browser File,
Blob, URL, and Worker APIs cover import and export without extra dependencies.

The production application has no network calls. Static assets are bundled, and
fonts use the system stack. GitHub Pages serves the build output.

## Error Handling and Safety

- Reject inputs over 50 MB before reading them.
- Cap total parsed records at 250,000 and report the limit clearly.
- Continue past invalid JSON lines while preserving a diagnostic sample.
- Never render log messages as HTML.
- Revoke generated object URLs after downloads.
- Do not log imported content to the browser console.
- Do not include analytics, remote fonts, CDNs, or third-party scripts.
- Show when an analysis is incomplete because of excluded records.
- Worker failures return a user-facing error and leave the import state usable.

## Testing and Verification

Unit tests cover parsing, nested field access, field detection, timestamp and
level normalization, deterministic ordering, request summaries, filtering, and
export escaping. Each behavior is written test-first.

Component tests cover mapping validation and the main workspace interactions.
One browser smoke test imports the bundled sample, selects the failed request,
inspects its first error, and exports a report.

Continuous integration runs formatting checks, lint, type checking, unit tests,
the production build, and the smoke test. The published Pages site is manually
checked at desktop and mobile widths before v1.0.0.

## Repository Deliverables

- Source code and tests under the MIT license.
- A README with demo, screenshot, quick start, privacy guarantee, supported
  fields, limitations, and architecture overview.
- `CONTRIBUTING.md`, `SECURITY.md`, code of conduct, issue templates, pull
  request template, and `AGENTS.md`.
- GitHub Actions for CI and Pages deployment.
- Sample logs that demonstrate a successful and a failed distributed request.
- Initial semantic version tag and GitHub release.

## Success Criteria

The design is complete when a new visitor can open the public site, load the
sample without instructions, identify the first error in the failed request,
inspect the surrounding service events, and export a readable incident report.
The repository must install and verify from a clean checkout using documented
commands, and CI must pass on the public GitHub repository.
