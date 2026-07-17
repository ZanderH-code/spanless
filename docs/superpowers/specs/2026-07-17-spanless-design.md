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
- Imports larger than 25 MiB in aggregate or 100,000 non-empty lines.

These are deferred because they do not improve the core proof: reconstructing a
request from structured logs. The UI states both limits before import. An
over-limit import fails atomically and produces no partial dataset.

## Primary Workflow

1. The landing state explains the privacy model and offers **Try sample**,
   **Choose files**, and drag-and-drop.
2. Before reading, the worker rejects files whose aggregate `File.size` exceeds
   25 MiB. It then reads each non-empty line as a JSON object. Invalid lines are
   counted; at most the first 100 diagnostics retain file, line, and error text.
   Valid lines remain usable. More than 100,000 non-empty lines rejects the
   entire import.
3. Field detection proposes mappings for timestamp, correlation ID, service,
   level, and message. The user can correct any proposal before analysis.
4. The UI sends the confirmed mapping back to the same worker session.
   Normalization converts mapped values into a stable event model. Events with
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
  source: { file: string; fileIndex: number; line: number }
  raw: Record<string, unknown>
}
```

`fileIndex` is the zero-based order in which files were supplied, and `line` is
one-based. Event IDs are `${fileIndex}:${line}`. Events sort by timestamp,
`fileIndex`, then line. This makes equal timestamps and duplicate filenames
deterministic.

Correlation IDs are normalized with `String(value).trim()`. Empty strings and
non-finite numbers are rejected, so numeric `1` and string `"1"` intentionally
belong to the same request.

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

Field detection flattens object keys to a maximum depth of three and compares
the final path segment case-insensitively against these ordered candidates:

- timestamp: `timestamp`, `time`, `ts`, `@timestamp`, `datetime`, `date`
- correlation ID: `trace_id`, `traceId`, `request_id`, `requestId`,
  `correlation_id`, `correlationId`
- service: `service`, `service_name`, `serviceName`, `app`, `application`,
  `component`
- level: `level`, `severity`, `log_level`, `logLevel`
- message: `message`, `msg`, `event`, `body`

Detection uses the first 500 valid records in deterministic import order. A
timestamp is usable when timestamp normalization succeeds; a correlation ID is
usable when it is a non-empty string or finite number; the other fields are
usable when their scalar string form is non-empty. Each full dot path is scored
as usable records divided by sampled records. A suggestion is made only when
the top score is at least 0.60 and exceeds the runner-up by at least 0.15; ties
are left unmapped. Timestamp and correlation ID are required. Service, level,
and message may be unmapped and fall back to `unknown-service`, `unknown`, and
an empty string. Nested fields use dot paths such as `context.trace_id`.

## Filters and Exports

Filters affect the request list, not the events shown in the selected request;
the timeline always retains full request context. Each filter is an independent
request predicate, and all active predicates must pass; they do not need to
match the same event. Text search is case-insensitive and passes when the trace
ID, any service name, or any event message matches. A service or level filter
passes when any event has that normalized value. Errors-only passes when the
request's normalized error count is nonzero.

JSON export uses `{ schemaVersion: 1, exportedAt, request, events }`. It contains
normalized summary fields and deterministically ordered events, including source
filename and line, but excludes each event's raw object. Timestamps are ISO 8601
UTC strings.

Markdown export contains the trace ID, summary metrics, first error when present,
largest observed gap, and an ordered event table. User-controlled values escape
backslash, pipe, backtick, brackets, angle brackets, exclamation mark, and line
breaks so messages cannot create links, images, HTML, or new table cells. The
report labels conclusions as observed evidence rather than root cause.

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
- Request list ordered by start time descending, then normalized trace ID in
  ascending Unicode code-point order.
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
Web Worker: parse + suggest mappings <-> confirmed UI mapping
       |
       v
Web Worker: normalize + group + derive -> request summaries/details
       |
       v
React state: import summary + request summaries + selected request
       |
       v
Filters / request list / timeline / event details / export
```

Parsing and analysis use one stateful Web Worker per import:

1. `IMPORT(files)` checks limits, parses records, retains parsed objects inside
   the worker, and returns `IMPORT_READY` with a session ID, counts, up to 100
   diagnostics, discovered paths, and mapping suggestions.
2. `ANALYZE(sessionId, mapping)` validates the required mapping, normalizes and
   groups records, discards the parsed-record array, retains normalized requests
   inside the worker, and returns request summaries only.
3. `GET_REQUEST(sessionId, traceId)` returns the selected request's events for
   rendering and export.

React retains only import metadata, request summaries, and the currently
selected request. Every worker response carries the session ID; stale responses
are ignored. **Import new** terminates the worker, revokes active download URLs,
clears React state, and creates a fresh worker. Browser File, Blob, URL, and
Worker APIs cover import and export without extra dependencies.

After its own HTML, CSS, and JavaScript are loaded, the production application
initiates no network requests. Static assets are bundled, fonts use the system
stack, and a document CSP sets `connect-src 'none'` and restricts other resource
types to same-origin or required `blob:`/`data:` schemes. GitHub Pages serves the
build output.

Imported records and filenames exist only in worker or React memory for the
current tab. Spanless uses neither persistent browser storage nor telemetry.
Exports contain filenames only after an explicit user action. Reloading or
choosing **Import new** discards the in-memory dataset.

## Error Handling and Safety

- Reject aggregate input over 25 MiB before reading any file.
- Reject an import after detecting more than 100,000 non-empty lines; do not
  expose partial analysis.
- Continue past invalid JSON lines while preserving only the first 100
  diagnostics and the total invalid count.
- Never render log messages as HTML.
- Revoke generated object URLs after downloads.
- Do not log imported content to the browser console.
- Do not include analytics, remote fonts, CDNs, or third-party scripts.
- Show when an analysis is incomplete because of excluded records.
- Zero valid objects, no usable correlation IDs after mapping, or no usable
  timestamps produce distinct user-facing errors and no workspace.
- Analysis cannot start until both required mappings are present and distinct.
- Starting a new import terminates any active worker. Stale responses are ignored
  by session ID, so a cancelled analysis cannot replace the new state.
- Worker failures return a user-facing error and leave the import state usable.

## Testing and Verification

Unit tests cover parsing, nested field access, field detection, timestamp and
level normalization, deterministic ordering, request summaries, filtering, and
export escaping. Each behavior is written test-first.

Component tests cover mapping validation and the main workspace interactions.
One browser smoke test imports the bundled sample, selects the failed request,
inspects its first error, and exports a report.

A generated benchmark fixture contains 10,000 events across 1,000 requests and
is at most 5 MiB. In Playwright Chromium on GitHub's current `ubuntu-latest`
runner, file selection through rendered request summaries must complete within
10 seconds. The measured duration is printed in CI. This is the repeatable proxy
for the goal of reaching a useful timeline in under one minute on ordinary
inputs; upper-limit files retain progress feedback but have no hard timing SLA.

Continuous integration runs formatting checks, lint, type checking, unit tests,
the production build, and the smoke test. A build check rejects remote asset or
endpoint URLs in the generated application. The browser test observes network
activity and confirms that import, analysis, selection, and export initiate no
requests after the application load. The published Pages site is manually
checked at desktop and mobile widths before v1.0.0.

## Repository Deliverables

- Source code and tests under the MIT license.
- A README with demo, screenshot, quick start, scoped privacy statement, supported
  fields, limitations, and architecture overview.
- `CONTRIBUTING.md`, `SECURITY.md`, code of conduct, issue templates, pull
  request template, and `AGENTS.md`.
- GitHub Actions for CI and Pages deployment.
- Sample logs that demonstrate a successful and a failed distributed request.
- Initial semantic version tag and GitHub release.

## Acceptance Checklist

- A new visitor can load the sample without instructions, identify the first
  error in the failed request, inspect surrounding service events, and export
  both report formats.
- Equal timestamps, duplicate filenames, and repeated runs produce identical
  event and request ordering.
- The standard 10,000-event benchmark reaches rendered request summaries within
  10 seconds on the documented CI environment.
- Imports above either resource limit fail atomically; malformed lines below the
  limits produce counts and capped diagnostics while valid records remain usable.
- Missing mappings, zero valid records, zero usable correlation IDs, and worker
  failure each produce a clear recoverable state.
- Export fixtures containing Markdown images, links, HTML, pipes, backticks, and
  newlines cannot create active Markdown or corrupt the table.
- Production import, analysis, and export cause zero app-initiated network
  requests, and the build contains no remote assets or endpoints.
- Every interactive control is keyboard reachable with a visible focus state;
  event severity has a text or icon cue in addition to color.
- At 360 px width, import and request inspection remain usable, with timeline
  overflow scrolling instead of page overflow.
- A clean checkout installs and passes format, lint, typecheck, unit, browser,
  privacy, and production-build checks using the documented commands.
- CI and Pages deployment pass on the public GitHub repository, and the v1.0.0
  release links to the working public demo.
