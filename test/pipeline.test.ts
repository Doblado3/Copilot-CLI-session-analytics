import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseOtelLine } from "../src/adapters/source/otelFile.js";
import { readNewLines } from "../src/adapters/source/tail.js";
import { openSqliteStorage } from "../src/adapters/sqlite/storage.js";
import { pollSource } from "../src/application/ingest.js";
import { getSession, health, listSessions } from "../src/application/reporting.js";
import { refreshSessionNames } from "../src/application/names.js";
import { parseSessionListing } from "../src/adapters/source/copilotSessions.js";

const fixture = readFileSync(new URL("./fixtures/single-call.otel.jsonl", import.meta.url), "utf8");
const SESSION = "11111111-1111-4111-8111-111111111111";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "analytics-test-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const deps = (storage: ReturnType<typeof openSqliteStorage>) => ({
  storage,
  now: () => new Date("2026-12-19T10:00:00.000Z"),
  source: { readNewLines, parseLine: parseOtelLine },
});

describe("session names", () => {
  it("keeps only id and name from the CLI listing and drops paths and empty names", () => {
    const stdout = JSON.stringify({
      sessions: [
        { resumeId: "s1", name: "  Upgrade the build  ", cwd: "C:\\secret", repository: "r", branch: "b" },
        { resumeId: "s2", name: null },
        { resumeId: "s3", name: "   " },
      ],
    });
    expect(parseSessionListing(stdout)).toEqual([{ sessionId: "s1", name: "Upgrade the build" }]);
    expect(() => parseSessionListing('{"unexpected":1}')).toThrow();
  });

  it("stores a name only for captured sessions and reports it", async () => {
    const file = join(dir, "otel.jsonl");
    writeFileSync(file, fixture);
    const storage = openSqliteStorage(join(dir, "db.sqlite"));
    pollSource(deps(storage), file);
    const saved = await refreshSessionNames({
      storage,
      listNames: async () => [
        { sessionId: SESSION as never, name: "Readable name" },
        { sessionId: "other-session" as never, name: "Not captured" },
      ],
    });
    expect(saved).toBe(1);
    expect(getSession(storage, SESSION)!.name).toBe("Readable name");
    expect(storage.sessionName("other-session" as never)).toBeNull();
    storage.close();
  });
});

describe("ingestion pipeline with a real SQLite database", () => {
  it("captures a session, reconciles it and keeps it partial", () => {
    const file = join(dir, "otel.jsonl");
    writeFileSync(file, fixture);
    const storage = openSqliteStorage(join(dir, "db.sqlite"));

    expect(pollSource(deps(storage), file)).toMatchObject({ inserted: 2, conflicts: 0 });
    const session = getSession(storage, SESSION)!;
    expect(session.modelCalls).toBe(1);
    expect(session.inputTokens).toMatchObject({ status: "partial", value: "31590" });
    expect(session.cacheReadTokens).toEqual({ status: "unknown" });
    expect(session.nanoAiu).toMatchObject({ value: "7901300000" });
    expect(session.aiCredits).toMatchObject({ value: "7.9013" });
    expect(session.gaps).toContain("session_end_unconfirmed");
    expect(listSessions(storage)).toHaveLength(1);
    expect(health(storage).lastSuccessUtc).toBe("2026-12-19T10:00:00.000Z");
    storage.close();
  });

  it("is idempotent across replay and restart", () => {
    const file = join(dir, "otel.jsonl");
    const dbPath = join(dir, "db.sqlite");
    writeFileSync(file, fixture);
    let storage = openSqliteStorage(dbPath);
    pollSource(deps(storage), file);
    expect(pollSource(deps(storage), file)).toMatchObject({ inserted: 0 });
    storage.close();

    storage = openSqliteStorage(dbPath);
    expect(pollSource(deps(storage), file)).toMatchObject({ inserted: 0 });
    // Lost checkpoint: the whole file is re-read and must add nothing.
    storage.transaction(() => storage.saveCheckpoint(file, { offset: 0, size: 0 }, "x"));
    expect(pollSource(deps(storage), file)).toMatchObject({ inserted: 0, duplicates: 2 });
    expect(getSession(storage, SESSION)!.inputTokens).toMatchObject({ value: "31590" });
    storage.close();
  });

  it("waits for a partial trailing line and quarantines conflicting duplicates", () => {
    const file = join(dir, "otel.jsonl");
    const [first, second] = fixture.split("\n");
    writeFileSync(file, `${first}\n${second!.slice(0, 40)}`);
    const storage = openSqliteStorage(join(dir, "db.sqlite"));
    expect(pollSource(deps(storage), file)).toMatchObject({ inserted: 1 });

    appendFileSync(file, `${second!.slice(40)}\n`);
    expect(pollSource(deps(storage), file)).toMatchObject({ inserted: 1 });

    appendFileSync(file, `${first!.replace('"gen_ai.usage.output_tokens":4', '"gen_ai.usage.output_tokens":5')}\nnot json\n`);
    expect(pollSource(deps(storage), file)).toMatchObject({ conflicts: 1, rejected: 1 });
    const session = getSession(storage, SESSION)!;
    expect(session.outputTokens).toMatchObject({ value: "4" });
    expect(session.gaps).toContain("conflicting_duplicates");
    expect(health(storage).rejectedLines).toBe(1);
    storage.close();
  });

  it("reports a missing source and a truncated source without losing data", () => {
    const file = join(dir, "otel.jsonl");
    const storage = openSqliteStorage(join(dir, "db.sqlite"));
    pollSource(deps(storage), file);
    expect(health(storage)).toMatchObject({ lastSuccessUtc: null });
    expect(health(storage).lastError).toMatch(/not found/);

    writeFileSync(file, fixture);
    pollSource(deps(storage), file);
    writeFileSync(file, "");
    pollSource(deps(storage), file);
    expect(health(storage)).toMatchObject({ truncations: 1, lastError: null });
    expect(getSession(storage, SESSION)).toBeDefined();
    storage.close();
  });

  it("persists no prohibited fields", () => {
    const file = join(dir, "otel.jsonl");
    const dbPath = join(dir, "db.sqlite");
    writeFileSync(file, fixture);
    const storage = openSqliteStorage(dbPath);
    pollSource(deps(storage), file);
    storage.close();
    const bytes = readFileSync(dbPath).toString("latin1");
    expect(bytes).toContain(SESSION);
    expect(bytes).not.toContain("redacted");
  });
});
