# Repository guide

- Preserve the browser-only privacy contract: no telemetry, uploads, remote assets, or runtime network calls.
- Keep the analysis core deterministic and independent from React.
- Treat imported values as untrusted text; never render log content as HTML.
- Add or update tests before changing behavior.
- Prefer native browser APIs and existing dependencies.
- Run the complete command sequence in `CONTRIBUTING.md` before claiming completion.
- Use synthetic data in tests, screenshots, issues, and documentation.
