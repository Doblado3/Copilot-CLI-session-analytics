# Windows MVP implementation architecture

This guide records the agreed architecture for [#6](https://github.com/Doblado3/Copilot-CLI-session-analytics/issues/6) and later implementation. The rationale is in [ADR 0001](adr/0001-modular-local-backend.md). It complements the [project plan](../PROJECT-PLAN.md), [glossary](../GLOSSARY.md) and [Windows accounting rules](accounting/windows-mvp.md); it does not establish that any source is ready for production capture.

## Shape and dependencies

Build a modular monolith in TypeScript. Start with one local backend process hosting the collector and loopback API; the browser is a separate client and must not be required for collection. Historical import must not block new-session capture. Process changes can be considered when a demonstrated need outweighs the coordination and operational cost.

Organize behavior around cohesive responsibilities, not a mandatory directory tree:

- **Domain modules** own accounting concepts and rules, including units, completeness, attribution, reconciliation and time semantics. They do not import telemetry, SQLite, HTTP or browser code.
- **Application modules** coordinate ingestion and reporting use cases and their transactional effects; they use domain behavior rather than duplicating it in adapters or UI code.
- **Source adapters** accept supported structured input, validate it at runtime and translate only explicitly allowlisted metadata into domain input. Source-specific assumptions stay in the adapter and must pass the relevant Windows validation gates.
- A **SQLite adapter** implements persistence, migrations and atomic updates. Checkpoints and accounting updates must support idempotent recovery.
- A **loopback API adapter** exposes the application to a browser. The browser presents the returned values, provenance and completeness rather than reconstructing accounting rules.

The arrows below show runtime collaboration, not imports or separate services:

```text
Copilot sources -> source adapters -> ingestion -> domain rules
                                         |
                                         v
                                  SQLite adapter
                                         ^
Browser -> loopback API -> reporting ----+
                              |
                              v
                         domain rules
```

Keep dependency direction inward: domain rules know neither adapters nor infrastructure. Define small interfaces at real seams, such as a storage capability consumed by ingestion or reporting; wire concrete adapters at startup. Prefer deep modules that keep invariants and recovery behavior behind a small interface over pass-through layers, a class or repository per table, or speculative abstractions. Use DDD vocabulary and invariants where useful without imposing a full DDD framework, multiple bounded contexts or microservices.

## TypeScript and data rules

- Enable strict TypeScript checking. Treat external input as untrusted even when it has a TypeScript type; validate field types, units, identities and timestamps at ingestion and API boundaries.
- Represent complete, partial and unknown values explicitly. Missing is not zero; carry source, scope, units, timing and completeness as specified by the accounting rules.
- Keep input, cache, output, reasoning, AI credits and premium-request units distinct. Preserve exact integer precision for nano-AIU, detect overflow, and use an explicit lossless representation at JSON and SQLite boundaries.
- Make replay and repeated imports idempotent. Persist the minimal reconciliation state and aggregate changes atomically; preserve gaps and surface errors instead of fabricating successful totals.
- Keep prompts, responses, code, credentials, raw tool arguments and raw telemetry payloads out of tracker-managed persistence and logs, including queues and exports. If a capture path cannot meet that constraint or coexist with existing settings and managed policy, expose the gap rather than silently changing configuration.
- Bind the API to loopback and protect it from unintended browser origins and untrusted submissions. Restrict local files to the current user where supported.

## Verification for issue 6

The first slice should exercise one supported source through validation, accounting, SQLite and the local API to a minimal page, with the collector continuing when the page is closed. Expose the metric's source and completeness through the API and show completeness on the page (the source label stays in the API response and the research notes; gaps are documented in the project docs, not listed on the page); keep it partial or unknown when the accounting validation gates are not met.

Cover domain behavior with focused scenarios for overlap and replay, missing versus zero, and attribution or time boundaries relevant to the slice. Exercise the source adapter with synthetic input, persistence and recovery with a temporary real SQLite database, and the API's origin and submission protections. Run a controlled Windows session only with the source and privacy behavior validated; do not treat synthetic fixtures as proof of live capture.

## Deferred choices

The runtime, package manager, UI framework, charting library, telemetry transport and packaging approach are not selected here. Do not install dependencies or introduce a framework merely to enforce the architecture; choose the smallest options needed when implementation reaches them. Windows is the first release; macOS requires separate capture, configuration, packaging and validation work before support is enabled.
