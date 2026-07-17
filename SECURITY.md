# Security policy

## Supported versions

Security fixes are applied to the latest release on the `main` branch.

## Reporting a vulnerability

Please use GitHub's **Report a vulnerability** form in the repository Security tab. Do not open a public issue and do not include sensitive log data in a report.

Include the affected version, impact, minimal reproduction, and any suggested mitigation. You should receive an initial response within seven days. Confirmed issues will be coordinated privately until a fix and advisory are ready.

## Security model

Spanless is a static browser application with no backend. Its privacy contract forbids runtime network requests, remote assets, analytics, and telemetry. Imported data remains in memory until the tab is closed or a new import replaces the session. This model does not protect a compromised browser, extension, operating system, or modified deployment.
