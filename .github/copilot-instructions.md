# Copilot CLI session analytics instructions

## Project

Build a personal, local dashboard for exploring Copilot CLI usage during sessions and over time. The first release is Windows-only, with an independent local installation and no shared backend. Defer macOS until its capture, configuration, packaging and validation work is complete.

Use TypeScript for the collector, local API and browser UI, and SQLite for local storage. The UI framework, charting library, telemetry transport, runtime and packaging approach are not yet selected. Do not assume a choice or install dependencies without a task that requires them.

Before implementing capture-dependent features for the first release, validate the relevant Copilot CLI interfaces and version on Windows. Record supported fields, sanitized fixtures, accounting rules and limitations. Validate macOS separately before enabling macOS support. If a required capability is unavailable, surface the gap rather than inventing a substitute.

## Working style

- Prefer the smallest solution. Model domain data explicitly and validate external data at boundaries.
- Fix root causes and verify outcomes against the real behavior. Measure before claiming a performance improvement.

## Collection and privacy

- Prefer supported structured telemetry and exports. Do not scrape the terminal or read conversation content to recover metadata.
- Collect independently of the browser. Expose pause/resume, health, last successful ingestion, gaps, stale observations and actionable errors.
- Ingest an explicit metadata allowlist. Never persist or log prompts, responses, code, credentials, raw tool arguments or payloads.
- Bind listeners to loopback, restrict local files to the current user where supported, and protect endpoints against unintended browser-origin requests and untrusted submissions.
- Preserve existing Copilot configuration and organization-managed restrictions. Require an explicit decision when existing telemetry or status-line customization cannot coexist safely.
- Keep project mappings minimal and local. Treat project labels, tool names and annotation text as potentially sensitive.

## Accounting and reporting

- Preserve source, units, scope, timestamp and completeness. Treat missing data as unknown, not zero; label partial values.
- Reconcile overlapping sources, counter resets, retries, subagents and resumed sessions without double-counting. Validate session identity and completion instead of inferring them from first observation or inactivity.
- Input includes reported cache-related traffic, and output includes reported reasoning. Keep AI credits separate from premium-request units.
- Attribute usage to the period when it occurred. Keep amounts without reliable activity timestamps unassigned. Store timestamps in UTC and use a fixed reporting timezone for daily, weekly and monthly views.
- Label percentage and average denominators and coverage. Keep unknown model attribution visible and avoid double-counting sessions using multiple models.
- Treat context occupancy as a sampled state, retaining capacity and observation time. Do not reconstruct missing samples or rate occupancy as universally good or bad.
- Keep session, model, agent and tool durations distinct. Tool counts and durations do not establish tokens spent per tool.
- Present edited lines as editing-tool counters, not a final Git diff or a quality measure. Do not create a productivity score or imply that annotations establish causation.

## Session comparisons and retention

- Compare a selected session with a virtual session formed from averages of earlier completed sessions. Default to the preceding seven days and allow the user to select another period.
- Anchor a finished session's baseline to its end; use the current time for an ongoing session. Exclude the selected session and sessions without reliable completion or timestamps.
- Calculate each average from complete values for that metric. Show contributing counts, flag small samples and handle missing values and zero baselines explicitly.
- Retain metadata-only session and daily summaries until the user deletes them. Retain detailed observations for 30 days, pruning only after summaries and reconciliation checkpoints are safe.
- Keep the minimal state needed for late arrivals, resumed sessions and idempotent imports. Surface retention failures instead of silently losing data. Apply privacy and retention rules to tracker-managed queues, exports, journals, backups and logs.

## Verification

Add focused tests for observable behavior, not implementation details. For ingestion and analytics, cover the relevant accounting, missing-data, time-boundary, comparison and recovery cases. Validate Windows startup, packaging and configuration for the first release; validate macOS separately before enabling that platform.

Historical import is best effort and must not block new-session capture. Keep unsupported features and data gaps visible rather than presenting estimates as reported values.