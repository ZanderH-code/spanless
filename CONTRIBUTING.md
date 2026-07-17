# Contributing to Spanless

Thanks for helping make request-level log analysis more useful and private.

## Before you start

- Search existing issues before opening a new one.
- Use the bug or feature issue form for user-facing changes.
- Never attach real production logs, credentials, personal data, or private service names. Reduce examples to synthetic JSONL.
- Keep Spanless browser-only. A change that adds telemetry, uploads, remote assets, or runtime network access needs explicit maintainer discussion.

## Development

Requires Node.js 22 or newer.

```bash
npm ci
npm run dev
```

Create a focused branch, add tests for behavior changes, and run the full gate before opening a pull request:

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

## Pull requests

Explain the problem, the chosen behavior, and how you verified it. Add before/after screenshots for interface changes. Prefer small changes with no new dependency; if a dependency is necessary, document its purpose, size, and security implications.

By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
