# Windows MVP accounting rules

Canonical rules for [#4](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/4). These are accounting decisions, not a claim that every source is ready for collection. The evidence is limited to Windows and Copilot CLI 1.0.127 in [issue 1](../research/issue-1-telemetry.md). The prescribed path for a metric is enabled only after its identity, units, scope, timing, completeness and relevant lifecycle behavior have been validated on the supported Windows version. Until then, expose the metric as unknown or as a clearly labeled partial subtotal. Revalidate separately before enabling macOS.

## Accounting contract

Every value carries its source and version, unit, metric, scope, activity time or interval, observation time, attribution and completeness. Scope identifies the session and, where actually supported, model, agent or tool; it must not be inferred from a process-wide metric or an unrelated session. Keep input, cache, output, reasoning, AI credits and premium-request units as distinct measures.

**Complete** means coverage for the stated metric, scope and period has been established, including identity, timing, all relevant work and loss-free collection. A live result may be complete *through a verified watermark*, but that is not a completed session total. **Partial** is a usable subtotal whose coverage is missing or unproven. **Unknown** means no usable amount is known; do not store or display it as zero. A zero is complete only when an applicable source explicitly reports zero and coverage is verified. Source-reported partial or unavailable credit status must survive aggregation. Staleness, gaps and attribution coverage are separate from completeness and remain visible.

Do not infer a session start from first observation, or completion from inactivity, a callback, an agent invocation ending, a process exit or a usage-file write. A completed-session total or comparison requires independently validated session completion and coverage, including resumed work. Preserve unknown model attribution and show its contribution rather than assigning Auto to a model.

## Canonical paths and units

The table selects **one path per metric and scope**. OTel sources below require attribution and semantic validation; a named field's documented existence alone does not establish that it is emitted, complete or session-scoped on Windows. The usage JSON from `--usage-output-file` is optional and is never required for independent capture. It can corroborate an overlapping path; it is not silently added to or substituted for it. Any exception requires the source election and disjointness rules below.

| Metric | Canonical path, unit and scope | Completeness and restrictions |
| --- | --- | --- |
| Input and output tokens | OTel `chat` spans' `gen_ai.usage.input_tokens` and `gen_ai.usage.output_tokens`; integer tokens per unique model call, aggregated to a reliably attributed session and period. | Include cache-related input in input and reasoning in output. Only add distinct validated calls. Missing attributes or unobserved calls make the affected total partial or unknown. |
| Cache read and cache write | The corresponding `chat` span `gen_ai.usage.cache_read.input_tokens` and `gen_ai.usage.cache_write.input_tokens`; integer tokens per call, aggregated as above. | These are reported input subsets, not additions to input. An absent subset is unknown, not zero. Do not assume the subsets are mutually exclusive unless validated. |
| Reasoning | `chat` span `gen_ai.usage.reasoning.output_tokens`; integer tokens per call, aggregated as above. | A reported output subset, never an addition to output. It was not observed in the short Windows test; absence is unknown. |
| AI credits | OTel root `invoke_agent` span `github.copilot.nano_aiu`; integer nano AIU per uniquely identified root interaction, aggregated to a reliably attributed session and period. One AI credit is 1,000,000,000 nano AIU. | The GitHub reference directs AIU accounting to the root, not both root and child spans. Root coverage, nested/subagent behavior and missing cost on Windows remain unverified. Keep exact integer precision, detect overflow and retain partial/unavailable status. Per-model or per-agent credit breakdowns are unknown unless independently validated as disjoint and reconcilable to the root total. |
| Premium-request units | Candidate: usage JSON `totalPremiumRequestCost`, as a separate session-level reported measure only after its unit, scope, completeness and resume behavior are verified. | Until then it is unknown. `github.copilot.cost` is a model multiplier, not money or a request count; do not sum it as premium-request usage or convert it into credits. `totalUserRequests` is not a substitute. |
| Model calls | One unique OTel `chat` span per documented model API call; calls per reliably attributed session, model and period. | Validate dispatch, failed-call and retry semantics before claiming a complete count. An unreported model remains unknown. |
| Model-call duration | OTel `chat` span duration in seconds per call; aggregate distinct call durations only with a label such as summed model-call time. | Not session elapsed time. Concurrent calls may overlap. Require valid span times and attribution. |
| Agent-invocation duration | OTel `invoke_agent` span duration in seconds per invocation, separately attributed to an agent where verified. | Never add parent and nested agent durations as wall-clock time; parent and child work can overlap. An invocation is not a session. |
| Tool calls and duration | Unique OTel `execute_tool` spans; calls and seconds per execution, with session and permitted tool-name attribution only when linkage is validated. | Counts and summed durations are not session elapsed time and do not establish tokens per tool. Failed or missing spans and unsupported attribution affect completeness. |
| Edited lines added and removed | OTel `github.copilot.code.lines_added` and `github.copilot.code.lines_removed` counters; integer lines per validated counter stream and interval. | Session, project or tool attribution is unknown unless the stream dimensions actually support it. Windows edit emission and counter semantics remain unverified. These are editing-tool counters, not a final Git diff or quality measure. |
| Session duration | Only a verified start and reliable completion time for the same session; elapsed seconds, separately labeled as derived. | Unknown until both boundaries and resume semantics are validated. Do not substitute summed model, agent or tool durations. |

OTel counter and histogram metrics and usage-file totals can cover the same activity as spans. They are not additional usage. The usage file's `modelMetrics`, `agentMetrics` and session totals can also overlap each other; a parent aggregate and its breakdown are different views, not independent amounts. Account-wide plan and quota figures are not session usage. Context occupancy is a sampled state, not a consumption counter; its capture decisions belong to [#5](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/5).

## Windows context occupancy and historical metadata

These are the Windows MVP decisions for [#5](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/5), based on the Copilot CLI 1.0.127 tests on Windows 11 Enterprise 10.0.26100 (build 26100). See the [status-line findings](../research/issue-2-status-line.md) and [historical metadata findings](../research/issue-3-historical-metadata.md). Revalidate independently before enabling macOS.

### Context occupancy

- Capture context occupancy from the structured status-line callback using its default event-driven cadence. Do not configure timed refresh in the MVP. The observed callbacks were irregular and are not a delivery guarantee.
- Store each valid sample with its UTC observation time and reported context capacity. Keep occupancy as a sampled state; do not reconstruct missing samples, infer consumption rates, or infer session completion or inactivity from a callback.
- Mark the last valid sample stale when it is more than 15 minutes old. This is a product freshness threshold, not a Copilot CLI guarantee. Continue to show its observation time; staleness does not turn the sample into zero or erase it.
- Missing or invalid occupancy or capacity is unknown. Do not derive occupancy from cumulative token totals or substitute a value from another source. If callbacks are unavailable or policy prevents their use, expose the gap.
- Preserve any existing `statusLine.command`. Do not replace an existing customization; if it cannot safely coexist, leave context capture unavailable until the user explicitly decides how to proceed. The tested empty profile does not establish compatibility with managed settings.

### Historical metadata

- Historical import may use only `copilot sessions list --local --json`, as a best-effort operation independent of new-session capture.
- Persist only the allowlisted `source`, `resumeId`, `createdAt` and `modifiedAt` fields needed for local identity and inventory. Do not import session names, paths, repository or branch labels by default, and never read conversation content or scrape terminal output to recover metadata.
- **Decision for [#6](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/6) (user-approved exception):** the `name` field alone may be read, from the same `copilot sessions list --local --json --limit 100` call, as a best-effort display label so a session can be matched to VS Code and the Copilot CLI session panel. The output is an object with a `sessions` array. Store a name only for a session that already has captured observations, matched by `resumeId` equal to the span session id; never store the listing as an inventory, and still exclude paths, repository, branch and task id. A missing or failed lookup falls back to the session id and never blocks capture. Sessions beyond the latest 100 stay unnamed.
- The local listing is limited to 100 results per request, with no documented pagination. Request no more than 100; when the result reaches that cap, report coverage as potentially incomplete rather than assuming the listing is exhaustive.
- The listing provides no reliable completion state, end time, model attribution, token totals or credit totals. Treat those fields as unknown; do not infer usage dates or completion from creation or modification timestamps. Imported records therefore do not contribute to completed-session usage totals or comparisons.
- Re-imports must be idempotent. Import failures or uncertain coverage remain visible and must not block capture of new sessions.

## Source election and reconciliation

1. For each metric, scope and covered interval, retain the path above as authoritative when its validation gates are met. Record provenance and coverage; do not sum an overlapping OTel span, histogram, counter, shutdown event or usage export. Compare overlapping sources only when their metric, unit, identity, scope and interval are known to be equivalent. A mismatch is a visible reconciliation gap, not permission to choose the larger number.
2. An alternate source may fill a **verified disjoint** interval or scope only after its semantics and boundaries are validated and its election is recorded. Do not fill a suspected gap with a whole-session snapshot whose overlap cannot be determined. If no authoritative or disjoint value is available, retain the partial subtotal or unknown and identify the gap.
3. Validate external values and dimensions at ingestion. Preserve only allowlisted metadata; do not persist or log raw payloads, prompts, responses, code, credentials or tool arguments. A source without trustworthy session identity can contribute only to a separately labeled scope it actually supports, never to an inferred session.
4. Deduplicate re-exported spans by validated source identity and trace/span identity, and metric points by their validated stream identity, temporality and interval. Reprocessing an identical observation is a no-op. A conflicting duplicate or ambiguous identity is quarantined and marks the affected result incomplete; it is not silently added or discarded as success.
5. Treat an actual retry as a distinct call when the source reports a distinct call identity and usage; a failed attempt with reported consumption still counts. A transport retry of the same observation does not. Do not deduplicate calls by prompt, model, timestamp proximity or equal token values. If attempt identity is ambiguous, mark the affected coverage incomplete.
6. Count a subagent's model calls once through the same call-level token path when parentage and session attribution are verified. Never add parent `invoke_agent` token totals to child `chat` totals. For credits, use the validated root-only rule, not both root and child AIU. Agent names and definitions are not necessarily unique invocations; unresolved lineage remains unknown.
7. Resume preserves the same session only when source identity and continuity are verified. Keep previously accounted observations and add only proven new, non-overlapping work. A resumed usage-file snapshot may be cumulative, a delta or another scope: its presence alone proves none of these. Never add two snapshots or infer a delta from them until their relationship is validated.

## Counter streams, restarts and recovery

- Key each counter stream by the source, resource and instrumentation scope, metric, unit, supported dimensions and stream epoch needed to distinguish producers. Retain only the minimal allowlisted identity needed for reconciliation.
- Respect source-declared delta versus cumulative temporality and point intervals. Add a validated delta only once, and only if its interval does not overlap another accounted delta. For a cumulative stream with a known continuous epoch and ordered checkpoints, account the nonnegative difference between consecutive values; never repeatedly add the full counter.
- A first cumulative sample with no trusted zero baseline does not establish earlier usage. If a counter decreases or its epoch changes, do not subtract a negative amount or assume the new value is a delta. Start a new epoch only with validated reset semantics and baseline; otherwise record the gap and rebase without inventing the missing amount. A confirmed zero-based reset permits accounting the subsequent increase within that new epoch, provided its interval and coverage are known.
- Checkpoint identities, values, epochs and aggregate updates atomically. After restart or repeated import, replay is idempotent. Handle late arrivals in source-time order and recompute affected intervals from retained checkpoints when safe; otherwise retain the last sound subtotal and surface an unresolved gap. Do not prune reconciliation state until summaries and checkpoints are safe, including for late arrivals and resumed sessions.

## Time, attribution and reporting

Store timestamps in UTC and apply the configured fixed reporting timezone for day, Monday-based week and month boundaries, including daylight-saving changes. Use validated activity timestamps, not receipt time, session creation, session modification or a final export's write time.

A per-call or per-interaction amount may be assigned to a reporting period only when its trustworthy activity interval fits wholly within that period, or when the source gives a validated finer-grained attribution. The same rule applies to counter deltas. Use validated source interval boundary semantics at exact period edges; if the boundary is ambiguous, leave the amount unassigned. If an interval crosses a period boundary and the source cannot split the amount, leave it unassigned for that period's granularity; do not distribute it or place it at an arbitrary endpoint. Show the unassigned amount and coverage. A coarser period may be usable even when a finer one is not.

For model or agent breakdowns, include only reliably attributed contributions and show unknown attribution explicitly. A session using multiple models contributes once to the global session count; model-specific session counts may overlap. Label ratio and average denominators and contributing counts. Comparisons use complete values for each metric only; partial and unknown values do not become zero or complete merely because other metrics are complete.

## Worked checks

These are fabricated accounting examples, not claims about observed CLI behavior.

- A validated call reports 100 input tokens, including 30 cache-read tokens, and 20 output tokens, including 5 reasoning tokens. Record input 100, cache read 30, output 20 and reasoning 5; do not report 130 input or 25 output.
- An interaction root reports 1,000 nano AIU and child spans together also report 1,000. The credit path records 1,000 nano AIU once, not 2,000. If subagent inclusion in the root cannot be established, the result is partial or unknown.
- A cumulative stream with a trusted continuous baseline advances from 100 to 112: record 12 once. If it then drops to 5 without a validated reset and baseline, do not add 5 or subtract 107; flag a gap. A replay of the same point adds nothing.
- A model call retried with two distinct, validated attempt identities reports 10 and 3 tokens: record 13 when both represent actual consumed usage. Re-exporting the first attempt adds nothing. If those identities cannot be distinguished reliably, do not assume either result.
- A session has 60 attributed tokens from the main agent and 40 from a subagent, plus a parent summary of 100. Its call-level total is 100, not 200. If the subagent cannot be attributed reliably, do not infer that the session total is complete.
- A call spans midnight in the reporting timezone and only its total is known. Keep its amount unassigned to daily buckets; do not place it on either day. If it falls wholly within one reporting month, it may be assigned to that month with the finer-grained gap visible.

## Validation still required

Before enabling these paths, verify Windows source identities and parent/child coverage, simultaneous sessions, span attributes and units, AIU root/subagent and partial-cost semantics, line counters, temporality and resets, failed/retried calls, timestamp boundaries, delivery gaps and resumed usage-file scope. Verify supported behavior under the effective organization policy. The rules do not make unsupported capture available; failed validation remains a visible product gap.

## Sources

- [Issue 1 Windows feasibility evidence](../research/issue-1-telemetry.md).
- Copilot CLI 1.0.127 `copilot help monitoring`, `copilot help billing` and `--usage-output-file` help.
- [GitHub OpenTelemetry reference](https://docs.github.com/en/copilot/reference/enterprise-administrators/opentelemetry-reference): `chat` and root-span attributes, root-only AIU accounting, metrics and content capture.
- [OpenTelemetry metrics data model](https://opentelemetry.io/docs/specs/otel/metrics/data-model/): temporality, stream identity and point intervals.
