# Issue 1: telemetry and usage-export feasibility

Research and controlled test notes for [#1](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/1).

## Status

**Windows-only feasibility result complete for Copilot CLI 1.0.127, with limitations recorded below.** Issue #1 covers Windows only; its macOS counterpart is tracked separately in [#24](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/24). Platform parity is not established. Documented fields that the short tests did not exercise remain explicitly marked as unverified, not unsupported.

The test prompts were non-sensitive, one-line requests. Usage exports and OTel files were created under a temporary directory, inspected only for schema/metric names, and deleted. No prompt, response, telemetry attribute value, or usage amount was retained in this note.

## Supported-field matrix

| Area | Documented support | Windows observation | Remaining gap |
| --- | --- | --- | --- |
| Session identity | OTel trace spans document `gen_ai.conversation.id`. | A second controlled run found the attribute in both a new-session and resumed-session OTel export; the values matched the same chosen session ID. Values were compared in memory and not printed or retained. | Verify concurrent-session and metric attribution on Windows. Repeat on macOS under #24. |
| Timestamps | OTel uses trace timestamps and metric-point timestamps; the CLI exports traces and metrics. | OTel trace objects exposed `startTime` and `endTime` field names in both calls. Timestamp values were not retained or compared. | Verify precision, semantics, resets and activity attribution on Windows; compare on macOS under #24. |
| Input/output tokens | OTel reports input and output token metrics. Usage JSON reports token details, per-model and per-agent. | OTel emitted input/output usage and per-call metric names. Usage JSON was created for both the initial and resumed test calls. | Verify units, cumulative/delta behavior, dimensions, and how resumed exports relate to the full session. |
| Cache | OTel reports cache-read and cache-write input-token metrics. Input totals include cached input; cache values are subsets, not additive. | OTel emitted cache-read and cache-write metric names. | Verify values and temporality on Windows; compare on macOS under #24. Never add cache subsets to input totals. |
| Reasoning | OTel and usage documentation report reasoning as an output subset. | No reasoning metric name was observed in the short test. This does not establish that the field is unsupported. | Run a session that reports reasoning on Windows and confirm it is not added to output totals; compare on macOS under #24. |
| AI credits | Usage export documents `totalNanoAiu`; CLI help defines 10^9 nano AIU as one AI credit. OTel documents AIU cost on spans. | The usage schema included `totalNanoAiu`, `aiCreditsStatus`, and per-model/per-agent structures. Values were not retained. | Verify partial/unavailable cost behavior, aggregation scope, reset/retry behavior, and whether root-span accounting avoids child duplication. |
| Premium requests | Usage JSON includes `totalPremiumRequestCost` and `totalUserRequests`. The CLI docs distinguish premium requests from AI credits; an OTel billing cost/multiplier must not be interpreted as money or as a request count without evidence. | Both field names were present in the usage-export schema. | Establish precise units and reconciliation with reported premium-request totals. Keep premium-request units separate from credits. |
| Edited lines | OTel reports `github.copilot.code.lines_added` and `github.copilot.code.lines_removed` as file-editing-tool counters. | A controlled request did not modify its ephemeral fixture, so no OTel edited-line counters were observed. Usage JSON contained `codeChanges` with `filesModified`, `filesModifiedCount`, `linesAdded` and `linesRemoved`; values were not retained. | Successfully exercise a file-editing tool on Windows and compare its counters with `codeChanges`. Compare on macOS under #24. Do not treat either as a final Git diff. |
| Model/agent/tool activity | Traces describe agent invocation, model calls and tool executions; usage JSON has model and agent breakdowns. | OTel emitted invocation/model metric names and usage JSON contained `modelMetrics` and `agentMetrics`. No tool was invoked. | Validate model/agent attribution, tool activity and duration semantics, subagents, retries and overlapping spans. |
| Policy and content | OTel is off by default. The documentation says content capture is off by default; settings and organization-managed policy can change effective capture. | OTel was enabled only for each test process and used the local file exporter. No relevant user-level telemetry capture setting was configured. Raw values were not displayed. | Organization-managed effective policy was not independently verified. Confirm policy and metadata-only behavior on both platforms before product capture. |
| Platform support | CLI installation is documented for Windows and macOS, but this alone does not establish telemetry parity. | Windows 1.0.127 tested. | Complete Windows coverage in #1. Repeat the matrix on a supported macOS release under #24 and compare fields and behavior. |

## Sanitized observed schemas

These are structural fixtures, not retained usage values. `<redacted>` indicates an observed field whose value was deliberately not retained.

```json
{
  "source": "Copilot CLI --usage-output-file",
  "cliVersion": "1.0.127",
  "topLevelFields": [
    "totalPremiumRequestCost",
    "totalUserRequests",
    "totalNanoAiu",
    "aiCreditsStatus",
    "tokenDetails",
    "totalApiDurationMs",
    "sessionStartTime",
    "codeChanges",
    "modelMetrics",
    "agentMetrics",
    "providerModelMetrics",
    "currentModel",
    "lastCallInputTokens",
    "lastCallOutputTokens"
  ],
  "modelMetricsFields": [
    "requests",
    "usage",
    "cacheExpiresAt",
    "totalNanoAiu",
    "aiCreditsStatus",
    "tokenDetails"
  ],
  "agentMetricsFields": [
    "totalApiDurationMs",
    "totalNanoAiu",
    "modelMetrics"
  ],
  "codeChangesFields": [
    "filesModified",
    "filesModifiedCount",
    "linesAdded",
    "linesRemoved"
  ],
  "values": "<redacted>"
}
```

Windows OTel file-export tests observed these signal names:

```json
{
  "source": "Copilot CLI OTel file exporter",
  "cliVersion": "1.0.127",
  "sessionIdContinuityAcrossResume": "matched; ID withheld",
  "traceTimestampFieldNames": [
    "startTime",
    "endTime"
  ],
  "observedNames": [
    "gen_ai.client.inference.duration",
    "gen_ai.client.inference.operation.input_tokens",
    "gen_ai.client.inference.operation.output_tokens",
    "gen_ai.client.inference.time_to_first_chunk",
    "gen_ai.client.inference.usage.cache_read.input_tokens",
    "gen_ai.client.inference.usage.cache_write.input_tokens",
    "gen_ai.client.inference.usage.input_tokens",
    "gen_ai.client.inference.usage.output_tokens",
    "gen_ai.invoke_agent.duration",
    "gen_ai.invoke_agent.inference_calls",
    "gen_ai.invoke_agent.tool_calls",
    "github.copilot.agent.turn.count",
    "github.copilot.mcp.server.connection.count",
    "github.copilot.mcp.server.lifecycle",
    "github.copilot.session.usage_info",
    "github.copilot.user.message",
    "invoke_agent"
  ],
  "attributeValues": "<not retained>"
}
```

The short test did not invoke tools or edit files. Absence of tool or edited-line observations in this fixture is not evidence that the CLI lacks those fields.

## Follow-up for issue 6: span structure on Windows (CLI 1.0.127)

[#6](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/6) ran one more controlled, non-sensitive `copilot -p` call with the file exporter and `--usage-output-file`. Only structure, numeric values for reconciliation and the session identifier match were inspected; the files were deleted afterwards and no values are retained. It refines the matrix above, which listed no `chat` span name or per-call AIU:

- The file contains one JSON object per line with `type` of `span` or `metric`. Span objects have `traceId`, `spanId`, optional `parentSpanId`, `name`, `kind`, `startTime`, `endTime` (each a `[seconds, nanoseconds]` pair), `attributes`, `status`, `events`, `resource` and `instrumentationScope`. Metric objects have `name`, `unit` and `dataPoints` (`value`, `startTime`, `endTime`, `attributes`).
- `chat <model>` spans exist, with a `parentSpanId`, and carry `gen_ai.conversation.id`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `github.copilot.nano_aiu`, `github.copilot.cost`, `gen_ai.response.id` and the request and response model names. `gen_ai.usage.cache_write.input_tokens` was present; `gen_ai.usage.cache_read.input_tokens` and the reasoning attribute were absent, so they are unknown, not zero.
- The root `invoke_agent` span has `gen_ai.agent.invocation.root = true`, no parent and its own `github.copilot.nano_aiu`. In this single-call run its input, output and nano AIU equalled the one `chat` span, and its nano AIU equalled the usage file's `totalNanoAiu` (`aiCreditsStatus` was `complete`). That is one observation, not proof for multi-call, subagent or resumed work.
- Only the `chat` and `invoke_agent` spans carried the session's identifier. The `session.*` startup timing spans carried a different `gen_ai.conversation.id` and no usage.
- Metric points have no session identifier, so metrics cannot be attributed to a session.
- Spans also carry `enduser.pseudo.id`, repository, organization, branch and commit attributes. The tracker allowlist must not persist them.
- The usage file's `tokenDetails.input` excluded cache-written tokens, while span input tokens included them. Do not compare the two without the rule that input includes cache traffic.
- No end-of-session record was observed. A session's completion is not established by these spans.

## Accounting notes

- Input includes reported cache-related traffic; cache-read and cache-write values are subsets and must not be added again.
- Output includes reported reasoning; reasoning must not be added to output a second time.
- AI credits and premium-request units are separate measures. `totalPremiumRequestCost` and any OTel cost multiplier must not be presented as money or assumed to be a request count.
- OTel spans, metrics and final usage exports may overlap. Choose one canonical source per metric and scope before aggregating.
- Preserve partial/unavailable credit status. Do not treat absent values as zero.
- Tool-call counts and durations do not establish tokens spent per tool.
- The final usage export was successfully created on both a short initial session and a resumed test invocation. This alone does not prove that the values are session deltas or that resume aggregation is idempotent.

## Sources

- Copilot CLI 1.0.127 built-in help: `copilot help monitoring`, `copilot help billing`, and `copilot --help`, inspected locally on 2026-12-15. The help documents the usage-export fields, OTel activation/exporter settings, metric names, and content-capture defaults.
- [GitHub Copilot OpenTelemetry reference](https://docs.github.com/en/copilot/reference/enterprise-administrators/opentelemetry-reference): trace/metric attributes, AIU semantics, edited-line counters and configuration behavior.
- [OpenTelemetry GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-spans/) and [GenAI metrics](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-metrics/): standard model, token and timestamp conventions.
- [OpenTelemetry trace API time semantics](https://opentelemetry.io/docs/specs/otel/trace/api/#time) and [metrics data model](https://opentelemetry.io/docs/specs/otel/metrics/data-model/).
- [Copilot CLI installation](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli): supported installation platforms. Installation availability is not telemetry parity evidence.
