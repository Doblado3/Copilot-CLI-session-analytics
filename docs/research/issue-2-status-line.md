# Issue 2: Windows status-line and context feasibility

Research and controlled test notes for [#2](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/2).

## Status

**Supported in the tested interactive configuration, with limitations below.** Copilot CLI **1.0.127** was tested on **Windows 11 Enterprise, version 10.0.26100, build 26100**, on 2026-12-16. A real Windows terminal invoked the callback with both a two-second refresh and the default event-driven configuration. A separate new-session and resume test matched the callback session ID against the explicitly supplied session ID in all 13 observations.

Earlier prompt-mode and piped `-i` tests on 2026-12-15 produced no callback; neither was a real-terminal test. Crucially, the earlier temporary repository-level configuration was not a valid test of the setting: `copilot config --local statusLine.command` rejects the setting as not repository-overridable. The earlier attempts therefore do not establish whether callbacks work in those modes.

The real-terminal tests used an isolated `COPILOT_HOME` and an otherwise empty temporary repository. The personal settings file had no `statusLine.command`, and no project repository status-line settings existed. No persistent personal settings were changed. The probe retained only allowlisted field types, UTC observation times, context numbers and session-ID match results; it did not retain raw callback JSON, identifiers, paths, prompts or responses. The isolated CLI profile itself created normal local session state, including the synthetic test prompts.

## Supported-field matrix

| Area | Documented support | Windows observation | Remaining gap |
| --- | --- | --- | --- |
| Callback input | `statusLine.command` receives JSON on stdin. | All documented top-level fields listed below were present. `session_id` was a string; `session_name` and model fields were initially null and later strings; `username` was null. The probe did not inspect other nested objects. | Availability and nullability may differ across sessions and versions. |
| Session identity | The callback reports `session_id`. | In a new session started with a generated `--session-id`, all nine callbacks matched it; all four callbacks after `--resume` matched the same ID. Only match results were recorded. | Other session flows, subagents and independent session identity collisions were not tested. |
| Context fields | `context_window` documents token totals, `context_window_size` and `used_percentage`. The changelog also describes `displayed_context_limit` and `current_usage`. | Capacity and percentage were null initially, then numeric. A tested sample showed capacity and displayed limit of 200,000 tokens and 17% used. Numeric `current_usage` token and cache fields appeared after the response. | Model and provider variations are unverified. Null is unknown, not zero. |
| Occupancy semantics | Context describes current tokens relative to available context; it is not cumulative usage. Compaction may reduce occupancy. | The reported percentage changed from 0 to 17 after a short model response. Each probe record had a UTC observation time. | Compaction, exact calculation, sampling guarantees and relationships between counters were not verified. Do not equate total token counters with occupancy. |
| Callback cadence | Updates are event-driven by default; `statusLine.refreshInterval` adds timed refreshes. Disabling `footer.showCustom` prevents execution. | With a two-second interval, the initial run produced 37 callbacks over about 73 seconds, with 36 gaps averaging 2.02 seconds (range 1.06–3.14 seconds). Without an interval, seven callbacks occurred during one roughly 20-second run, including a 15.6-second gap. | These are observations, not delivery guarantees or a complete event list. |
| Coexistence | There is one `statusLine.command`; replacing it can displace customization. | No personal command was configured in the inspected settings. Repository-local `statusLine.command` is rejected by CLI 1.0.127. The isolated profile avoided changing personal settings. | Organization-managed policy was not independently verified. Preserve restrictions and require an explicit compatibility decision before replacing any existing command. |
| Windows execution | Plain commands run through `cmd.exe` on Windows. | A Node command received JSON and wrote sanitized observations in a real interactive terminal. The user did not see its footer marker, although callbacks were recorded. | Footer visibility and command failure behavior were not investigated. |

## Sanitized documented schema

This sanitized shape records field names and types observed on Windows. It is not raw callback JSON and does not establish that these fields are always present:

```json
{
  "session_id": "string",
  "session_name": "null or string",
  "model": { "id": "null or string", "display_name": "null or string" },
  "context_window": {
    "total_input_tokens": "number",
    "total_output_tokens": "number",
    "context_window_size": "null or number",
    "used_percentage": "null or number",
    "displayed_context_limit": "number when observed",
    "current_usage": {
      "input_tokens": "number",
      "output_tokens": "number",
      "cache_read_input_tokens": "number",
      "cache_creation_input_tokens": "number"
    }
  },
  "otherObservedTopLevelFields": [
    "cwd", "transcript_path", "workspace", "username", "remote",
    "version", "cost", "ai_used", "allow_all_enabled"
  ]
}
```

`current_usage` was absent in some earlier callbacks. The probe checked only an explicit field allowlist, not the complete schema. Status-line input can contain sensitive local metadata such as usernames, working directories and transcript paths; a collector must not persist raw callback input. Store capacity and observation time alongside each occupancy sample.

## Gaps and next verification

- Verify field availability, context capacity and percentage across supported models, including Auto/custom-provider variations and compaction.
- Validate callback failure behavior, delivery gaps and session identity across additional lifecycle and subagent scenarios.
- Check coexistence against effective organization-managed settings before proposing any change to an existing command; do not silently replace customization.
- Prompt mode and piped interactive input remain unverified because the earlier repository-level setting was rejected.
- Repeat these checks on macOS only under the deferred macOS feasibility work.

## Sources

- Copilot CLI 1.0.127 built-in `copilot help config` and `copilot help monitoring`, plus the `setting:statusLine.command` entry: callback shape, Windows command execution, context fields and cadence settings.
- [Copilot CLI changelog: status-line context updates](https://github.com/github/copilot-cli/blob/main/changelog.md#L4996-L5002), [timed refresh](https://github.com/github/copilot-cli/blob/main/changelog.md#L3783-L3785), [Auto-routed context limit](https://github.com/github/copilot-cli/blob/main/changelog.md#L1343-L1345), and [custom-provider current usage](https://github.com/github/copilot-cli/blob/main/changelog.md#L573-L575).
- [Copilot context management](https://docs.github.com/en/copilot/concepts/prompting-and-context/context-management): current context occupancy, available capacity and compaction.
- [Managed-settings precedence](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#precedence-of-deployment-methods) and [enterprise policy scope](https://docs.github.com/en/copilot/concepts/enterprise/policies): configuration precedence and policy limitations.
- [Copilot CLI installation prerequisites](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli#prerequisites): Windows prerequisites; installation availability does not establish callback behavior.
