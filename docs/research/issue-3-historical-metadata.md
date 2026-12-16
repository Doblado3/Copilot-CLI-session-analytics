# Issue 3: Windows historical metadata feasibility

Research and controlled test notes for [#3](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/3).

## Status

**A supported local listing exists, but it is not a complete historical usage export.** Copilot CLI **1.0.127** was tested on **Windows 11 Enterprise, version 10.0.26100, build 26100**, on 2026-12-16. The documented `copilot sessions list --local --json` interface returned metadata for an isolated synthetic session before and after resume. It does not expose a documented completion state, end time, or token and credit totals.

The test used an isolated `COPILOT_HOME`, disabled session sync for the test runs, and did not query existing user sessions. A human signed in and ran one synthetic prompt in a real terminal, then resumed the session. The probe compared the generated ID and timestamps in memory and retained only field types, counts and comparison results; it did not retain raw listing output, identifiers, names, paths, prompts or responses. The isolated CLI profile itself created normal local session state containing the synthetic prompt.

## Supported-field matrix

| Area | Documented support | Windows observation | Limitations |
| --- | --- | --- | --- |
| Access | `copilot sessions list --local --json` lists the selected profile's local sessions without starting an interactive session or login flow. | An empty isolated profile returned zero rows; after creating the synthetic session it returned one row. | This tests one CLI version and isolated profile, not all historical sessions or other platforms. |
| Fields | JSON contains `source`, `resumeId`, `taskId`, `name`, `createdAt`, `modifiedAt`, `cwd`, `repository` and `branch`; fields are always present and may be null. | One row had exactly those nine fields. Types after resume are shown below. | Names, paths, repository and branch can be sensitive; do not persist them by default. Schema and nullability across versions are unverified. |
| Identity | `resumeId` is the documented resume identifier. | The returned ID matched the generated session ID both before and after resume; the listing contained one row each time. | One session and one resume do not establish identity for forks, imports, subagents or other session sources. Preserve source and reconcile identities rather than assuming global uniqueness. |
| Timestamps | The listing reports `createdAt` and `modifiedAt`; results sort by latest modification, nulls last. | Both timestamps were strings parsed with UTC offsets; creation was unchanged, and modification did not decrease or change after this resume. | Neither timestamp establishes completion or when usage occurred. Behavior after other activities and clock changes was not tested. |
| Completion and usage | No completion flag, end time, per-period usage, model attribution, token totals or credits are documented in this listing. | None of those appeared in the nine returned fields. | Treat these values as unknown, not zero; do not infer completion from inactivity or distribute totals by creation or modification date. |
| Coverage and filters | The default limit is 20 and the allowed limit is 1–100. `--cwd` and `--repo` filter before limiting; no pagination for the local list is documented. | A limit of one returned one row. A matching working-directory filter returned one row and a nonmatching filter returned zero. Limits 0 and 101 exited with code 2. | A result at the cap cannot prove complete coverage. Filtering cannot guarantee complete recovery of sessions with missing or unknown mappings. Surface partial coverage. |
| Failures | The documented exit codes are 0 for success, 1 for operational/authentication errors and 2 for invalid usage. | Invalid limit values returned 2; the empty listing succeeded. | Operational failure and recovery were not tested. Historical import must not block capture of new sessions. |

## Sanitized fixtures

These are **fabricated examples**, not captured output. The single-row shape and types match the tested row after resume; the ID, name, timestamps and path are placeholders. They do not imply that fields are always non-null.

```json
{"sessions":[]}
```

```json
{
  "sessions": [
    {
      "source": "local",
      "resumeId": "00000000-0000-4000-8000-000000000000",
      "taskId": null,
      "name": "synthetic session",
      "createdAt": "2026-01-01T00:00:00Z",
      "modifiedAt": "2026-01-01T00:00:00Z",
      "cwd": "C:\\example",
      "repository": null,
      "branch": null
    }
  ]
}
```

Importers should validate this external data, use an explicit metadata allowlist, preserve source and timestamp meaning, and retain only the minimal local identity and mapping needed for reconciliation. Do not retain or log raw list output. Repeated imports must not double-count; missing completion, usage and activity timestamps remain unknown.

## Privacy and remaining gaps

- The local session store and session files can contain conversation content; their existence is not a documented stable metadata-only database contract. Do not scrape the terminal, query `/chronicle`, read transcripts or recover conversation content for metadata.
- A session may be resumed after it was last observed. The listing does not establish reliable session completion, and one unchanged `modifiedAt` observation is not a general update rule.
- Coverage past 100 results, partial or missing fields, multiple profiles, forked or imported sessions, operational errors and version changes need separate validation. The synthetic test did not cover them.
- Any historical import must be best effort and independent of new-session capture. macOS remains out of scope until separately validated.

## Sources

- Copilot CLI 1.0.127 built-in `copilot help sessions`, `copilot sessions list --help` and `copilot help config`: listing schema, limits, filters, selected profile, exit codes and session storage.
- [GitHub: About Copilot session data](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/session-data): local session contents, storage and sync privacy.
- [GitHub: Using Copilot CLI session data](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/chronicle#resuming-a-previous-session): resume semantics and conversation history.
- [Issue 2 status-line findings](issue-2-status-line.md): separate callback identity observations, not proof of historical listing identity.
