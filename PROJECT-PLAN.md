# Copilot CLI session analytics

## Purpose

Build a personal, local dashboard to explore Copilot CLI usage during a session and over time. It should make usage easier to understand than scattered session summaries, and help the user relate changes in activity to changes in workflows, skills, models or habits.

The dashboard should answer questions such as:

- How do this session's tokens, credits, duration and edited lines compare with averages from previous sessions?
- How did usage change by day, week or month?
- Which models and tools were used, and how much activity did they account for?
- How did context occupancy change during a recent session?
- What changed around the time a workflow annotation was recorded?
- How complete and current is the data behind each view?

Comparisons describe resource use, not productivity or quality. Sessions can represent very different tasks. Edited lines are not a quality score, and a change after an annotation does not establish causation.

## Scope

| Area | Decision |
| --- | --- |
| Audience | One user, with an independent installation on each laptop |
| Platforms | Windows in the first release; macOS deferred until a separate validation and packaging phase |
| Interface | Local browser dashboard |
| Storage | Local SQLite database |
| Collection | Background collection, independent of the browser |
| Startup | Per-user sign-in startup, without administrator permissions |
| Controls | Visible pause/resume and collection health |
| Refresh | Approximately five seconds; source updates may be less frequent |
| History | Session comparisons and daily, weekly and monthly trends |
| Filters | Project and reported model, where attribution is reliable |
| Workflow changes | Dated annotations with an optional note and scope |
| Historical import | Best effort, not a release blocker |
| Privacy | Metadata only; no prompts, responses, code, credentials or tool payloads |

No synchronization, hosted service, account/profile filtering, Linux packaging or native desktop interface is required. Installations do not share their databases.

The first release is Windows-only. Treat macOS as deferred work, not as supported or release-ready, until its capture, configuration, packaging and validation work is complete.

SQLite is preferred over a local PostgreSQL server because this is a single-user application with local collection and modest concurrency. It provides transactions and queries without a separate service to install or maintain.

## Data sources and feasibility

The capability descriptions below are based on Copilot CLI documentation. Revalidate them against the supported Windows version before implementation. Documentation does not establish that every field is available per session or without additional configuration. Repeat feasibility checks on macOS before enabling macOS support.

| Source | Potential use | Verify first |
| --- | --- | --- |
| OpenTelemetry traces and metrics | Model, agent and tool activity; tokens, durations, costs and edited-line counters | Session attribution, timestamps, field semantics, counter behavior and coverage |
| Custom status-line input | Session identity and context occupancy | Callback cadence, semantics and coexistence with existing customization |
| Final usage JSON | Session totals and model/agent breakdowns | Availability and reconciliation; `--usage-output-file` is an explicit launch option |
| Local historical metadata | Best-effort import of earlier sessions | Supported access, stable fields, coverage and metadata-only ingestion |
| `/context` | Interactive context breakdown | An automatic structured interface is not established |

Prefer supported structured interfaces. Do not rely on terminal scraping, undocumented payload assumptions or conversation content to recover metadata. Automatic collection must not require every session to be launched with a special command.

If a requested metric or attribution cannot be captured reliably, show it as unavailable or partial. Do not substitute an undocumented approximation. In particular, tool-call counts and durations do not establish tokens spent on each tool.

## Metrics

Record source, units, scope, observation time and completeness. Distinguish reported values from derived values and unavailable data.

| Metric | Meaning |
| --- | --- |
| Input tokens | Cumulative model-input traffic, including reported cache-related input |
| Output tokens | Generated output, including reported reasoning |
| Cache-read and cache-write tokens | Reported input served from or written to cache |
| Reasoning tokens | Reported reasoning subset of output |
| AI credits | Reported consumption, marked partial when coverage is incomplete |
| Premium-request units | Separate reported measure, never merged with credits or presented as money |
| Context occupancy | Observed context tokens, capacity and percentage, with observation time |
| Session duration | Reported elapsed duration, or a separately labeled derived duration when validated |
| Model, agent and tool durations | Reported measures, kept separate because they can overlap |
| Model and tool activity | Supported call counts and tool durations, by reported name where permitted |
| Edited lines added and removed | Editing-tool counters, not necessarily the final Git diff |
| Data completeness | Missing attribution, partial costs, stale samples, collection gaps and source limitations |

Do not add cache counts to input tokens or reasoning tokens to output tokens. Cumulative input traffic is not context-window occupancy. Auto mode does not establish which model handled each call.

The Windows first-release source elections, reconciliation and completeness rules are specified in [Windows MVP accounting rules](docs/accounting/windows-mvp.md).

Context occupancy is a sampled state, not cumulative consumption. Retain the observed capacity with the percentage and token count. Compaction or a model change can change the value or capacity. Do not infer missing samples, claim irregular samples form a time-weighted average, or rate an occupancy percentage as universally good or bad.

Editing-tool counters do not necessarily include shell edits, surviving unique lines or all changes in a repository. Summed model or tool durations are not elapsed wall-clock time when work overlaps. The application does not measure human working time.

## Dashboard

### Live and session views

Show supported usage, context occupancy, separate durations, edited lines, model and tool activity, data completeness and collection health. Show the observation time and stale state for live values. Closing the browser must not stop collection.

For a selected session, show its metrics alongside a **virtual session** built from averages of earlier sessions:

- The user selects the baseline period. Default to the preceding seven days; offer 30 days and a custom period where feasible.
- For a finished session, anchor the period to its end. For a live session, anchor it to the current time and label it ongoing.
- Include earlier sessions completed within the selected period, excluding the selected session. Require reliable completion and timestamps; otherwise exclude the affected sessions and show the limitation.
- Calculate each metric's average from sessions with complete values for that metric. Show its contributing session count and flag small samples. Missing values are not zero, and partial totals are not treated as complete.
- Show actual and baseline values and their difference where meaningful. Do not divide by zero or present a combined efficiency score.
- Apply project and model filters only where attribution supports them. Make the scope of filtered values clear, especially when a session uses multiple models.

### Trends and annotations

Show daily, weekly and monthly activity totals, session counts, and supported averages and ratios. Group usage by when it occurred, not by the session's creation date. Store timestamps in UTC and use a fixed reporting timezone, initially selected from the device timezone. Weeks run Monday through Sunday.

When activity timestamps cannot be established, keep the amount unassigned and show coverage. Do not place it in the session's creation period or distribute it across days. A session crossing a period boundary contributes to each period only where the timing is supported.

Model usage should be explorable by call count and tokens, with credits where available. Label the denominator for every percentage and include unknown attribution explicitly. A session can use multiple models, so model-specific session counts may overlap.

Display dated annotations alongside trends without implying causation. The user can add a title, optional note and optional scope. Do not copy instruction files or skill contents into the tracker.

## Architecture and storage

```text
Copilot CLI structured sources
    -> local collector and validated source adapters
    -> SQLite
    -> loopback-only local API
    -> browser dashboard
```

Use TypeScript for the collector, API and browser application. Select the UI framework, charting library, telemetry transport and packaging approach after capture feasibility is established. Use a cross-platform runtime packaged or checked by the installer.

Follow the [implementation architecture](docs/architecture.md) and [modular-backend decision](docs/adr/0001-modular-local-backend.md), including the issue 6 verification checklist.

Keep the data model focused on:

- Source versions, stream checkpoints and collection health.
- Session identity, timing, completeness, and metadata-only session summaries.
- Daily activity summaries and reliable project, model and tool dimensions.
- Recent observations, including context samples.
- Local project mappings and workflow annotations.

Retain per-session and daily dimensions needed for comparisons and filters where supported. Do not persist arbitrary telemetry attributes, raw tool arguments, command text, repository URLs or absolute paths in observations. If project matching requires paths, isolate the minimum mapping in local configuration.

### Retention

- Retain metadata-only session and daily summaries until the user deletes them. Keep supported per-session model and tool summaries for historical breakdowns.
- Retain detailed observations, including recent context samples, for 30 days. Keep older context summaries only where supported.
- Prune eligible detail after summaries and reconciliation checkpoints are safely persisted. Do not delete data needed for an ongoing session, late arrival or recovery; surface retention failures rather than silently losing data.
- Retain the minimal ledger and checkpoints needed to handle repeated imports, resets and resumed sessions without double-counting.
- Apply retention and privacy rules to tracker-managed queues, exports, journals, backups and bounded diagnostic logs as well as the database.

Deleting database rows alone does not guarantee secure erasure. The tracker must not change or delete Copilot's own history or settings as a retention mechanism.

## Correctness and privacy

- Validate source identity, session attribution, timestamps and completion semantics before relying on them. First observation is not necessarily session creation.
- Establish one canonical accounting path per metric and scope. Reconcile overlapping traces, metrics and final exports instead of adding them together.
- Handle cumulative counters, deltas, resets, retries, restarts, subagents and resumed sessions without duplicating usage. Keep missing or partial values distinct from zero.
- Store totals and counts needed for weighted aggregation. Label each average or ratio with its denominator and coverage.
- Expose collector health, last successful ingestion, gaps, stale data and actionable errors. Pause must not imply that missing live observations were recovered.
- Bind listeners to loopback. Restrict local files to the current user where supported and protect endpoints against unintended browser-origin requests and untrusted submissions.
- Ingest an explicit metadata allowlist. Do not persist raw telemetry payloads or log prompts, code, credentials, tool arguments or request bodies.
- Do not enable external analytics or remote error reporting by default. Preserve organization-managed restrictions and obtain permission where required.
- Preserve existing Copilot configuration. If a custom status line or telemetry setup cannot coexist safely, expose the limitation and require an explicit choice.

Project labels, tool names and annotation text can themselves be sensitive. Store permitted reported names only; leave unsupported or unsafe names unknown.

## Implementation milestones

### 0. Validate capture feasibility

For the Windows first release, run controlled sessions on Windows. Verify session identity, completion and resume behavior; timestamps; model and tool attribution; token and credit semantics; duration and line counters; context callbacks; historical metadata; and applicable telemetry policy.

Produce a supported-field matrix, sanitized metadata fixtures, accounting rules and an explicit list of gaps. If a must-have is unavailable, make a product decision rather than inventing data.

### 1. Collect and persist

Implement the selected supported adapters, local SQLite storage, migrations, reconciliation, checkpoints and health reporting. Preserve existing configuration and ensure collection continues without the browser.

### 2. Explore sessions and trends

Implement the live view, virtual-session comparison, activity-period trends, supported filters, annotations and visible completeness states.

### 3. Complete retention and historical import

Implement verified summaries, 30-day detail pruning, late-arrival handling and best-effort historical import. Do not block new-session capture on historical data.

### 4. Package and validate

Package and validate the Windows first release: per-user installation, sign-in startup, pause/resume, sleep/wake, restart and uninstall. Measure data growth and collection overhead, check compatibility and verify local-only network behavior.

### 5. Deferred macOS support

When macOS access is available, repeat capture feasibility for telemetry, status-line input and historical metadata. Revisit platform-specific setup and configuration coexistence, implement per-user macOS packaging, then run cross-platform validation before claiming macOS support.

## Acceptance criteria

- Supported session totals reconcile with a precise structured source where available. Partial and missing values remain visible.
- Cache and reasoning subsets, overlapping sources, counter resets, retries and subagent activity do not cause double-counting.
- Two simultaneous sessions are attributed reliably or marked unknown. A resumed session does not duplicate earlier usage.
- Activity crossing midnight, Sunday/Monday, a month boundary or a daylight-saving transition is assigned to the correct period when timestamps are reliable; otherwise it is unassigned.
- The virtual session uses the selected period and anchor, excludes the selected session, and shows per-metric coverage and small samples. Zero baselines and missing completion data are handled explicitly.
- Model percentages have clear denominators and unknown buckets. Multiple models in one session do not inflate global session counts.
- Recent context samples show their observation times and capacity. Older summaries do not imply a reconstructed timeline.
- Repeated historical imports and collector restarts do not change totals for the same observations.
- Summaries and checkpoints are verified before pruning; interrupted aggregation or retention failures do not silently lose data.
- Closing the browser does not stop Windows capture. Pause, collection gaps, stale sources and unsupported versions are visible.
- Existing configuration is preserved or a compatibility decision is requested. No prohibited content is retained or logged, and listeners are loopback-only.
- macOS is not advertised as supported until its feasibility, configuration, packaging and cross-platform validation are complete.

## Documentation basis

Revalidate these Copilot CLI documentation entries for the Windows first release during milestone 0. Repeat the checks against a supported macOS version before enabling macOS support:

- `topic:monitoring`: activation, exported traces and metrics, edited-line counters and content capture.
- `setting:statusLine.command`: structured status input.
- `flag:--usage-output-file`: final usage export.
- `command:/context`: interactive context breakdown.
- `topic:billing`: usage accounting, cache and reasoning subsets, partial credits and cost units.

Implementation starts only when requested. The first step is the capture feasibility milestone.
