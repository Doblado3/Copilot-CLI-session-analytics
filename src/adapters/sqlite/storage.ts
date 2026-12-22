import { DatabaseSync } from "node:sqlite";
import { parseSessionId, type Observation, type SessionId } from "../../domain/accounting.js";
import type { Checkpoint, IngestStatus, Storage } from "../../application/storage.js";

// Append-only list; each entry runs once, in order, inside a transaction.
const MIGRATIONS: readonly string[] = [
  `CREATE TABLE observations (
     key TEXT PRIMARY KEY,
     kind TEXT NOT NULL CHECK (kind IN ('chat', 'root')),
     session_id TEXT NOT NULL,
     model TEXT,
     start_utc TEXT NOT NULL,
     end_utc TEXT NOT NULL,
     input_tokens INTEGER,
     output_tokens INTEGER,
     cache_read_tokens INTEGER,
     cache_write_tokens INTEGER,
     nano_aiu INTEGER,
     fingerprint TEXT NOT NULL
   ) STRICT;
   CREATE INDEX observations_session ON observations (session_id);
   CREATE TABLE quarantine (
     key TEXT PRIMARY KEY,
     session_id TEXT NOT NULL,
     observed_utc TEXT NOT NULL
   ) STRICT;
   CREATE TABLE checkpoints (
     source TEXT PRIMARY KEY,
     offset INTEGER NOT NULL,
     size INTEGER NOT NULL,
     updated_utc TEXT NOT NULL
   ) STRICT;
   CREATE TABLE ingest_status (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     last_attempt_utc TEXT,
     last_success_utc TEXT,
     last_error TEXT,
     rejected_lines INTEGER NOT NULL DEFAULT 0,
     truncations INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   INSERT INTO ingest_status (id) VALUES (1);
   CREATE TABLE end_confirmations (
     session_id TEXT PRIMARY KEY,
     confirmed_utc TEXT NOT NULL
   ) STRICT;`,
  `CREATE TABLE session_names (
     session_id TEXT PRIMARY KEY,
     name TEXT NOT NULL
   ) STRICT;`,
];

type Row = Record<string, string | number | bigint | null | Uint8Array>;

function toObservation(r: Row): Observation {
  const sessionId = parseSessionId(r["session_id"]);
  if (sessionId === undefined) throw new Error("Corrupt stored session id");
  const base = {
    key: r["key"] as string,
    sessionId,
    startUtc: r["start_utc"] as string,
    endUtc: r["end_utc"] as string,
    inputTokens: r["input_tokens"] as number | null,
    outputTokens: r["output_tokens"] as number | null,
    nanoAiu: r["nano_aiu"] === null ? null : BigInt(r["nano_aiu"] as number | bigint),
  };
  return r["kind"] === "root"
    ? { kind: "root", ...base }
    : {
        kind: "chat",
        ...base,
        model: r["model"] as string | null,
        cacheReadTokens: r["cache_read_tokens"] as number | null,
        cacheWriteTokens: r["cache_write_tokens"] as number | null,
      };
}

export function openSqliteStorage(path: string): Storage & { close(): void } {
  const db = new DatabaseSync(path, { readBigInts: true });
  db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;");
  migrate(db);

  // readBigInts makes every INTEGER a bigint; narrow safe integers back to number.
  const num = (v: unknown): number | null => (v === null ? null : Number(v));
  const rows = (sql: string, ...params: (string | number)[]): Row[] =>
    (db.prepare(sql).all(...params) as Row[]).map((r) =>
      Object.fromEntries(
        Object.entries(r).map(([k, v]) => [k, typeof v === "bigint" && k !== "nano_aiu" ? Number(v) : v]),
      ),
    );
  let depth = 0;

  return {
    transaction<T>(fn: () => T): T {
      if (depth > 0) return fn();
      db.exec("BEGIN IMMEDIATE");
      depth++;
      try {
        const result = fn();
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      } finally {
        depth--;
      }
    },

    fingerprintOf(key) {
      return rows("SELECT fingerprint FROM observations WHERE key = ?", key)[0]?.["fingerprint"] as string | undefined;
    },

    insertObservation(o, fingerprint) {
      db.prepare(
        `INSERT INTO observations (key, kind, session_id, model, start_utc, end_utc, input_tokens, output_tokens,
           cache_read_tokens, cache_write_tokens, nano_aiu, fingerprint)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        o.key,
        o.kind,
        o.sessionId,
        o.kind === "chat" ? o.model : null,
        o.startUtc,
        o.endUtc,
        o.inputTokens,
        o.outputTokens,
        o.kind === "chat" ? o.cacheReadTokens : null,
        o.kind === "chat" ? o.cacheWriteTokens : null,
        o.nanoAiu,
        fingerprint,
      );
    },

    quarantine(key, sessionId, observedUtc) {
      db.prepare("INSERT OR IGNORE INTO quarantine (key, session_id, observed_utc) VALUES (?, ?, ?)").run(
        key,
        sessionId,
        observedUtc,
      );
    },

    quarantinedCount(sessionId) {
      return Number(rows("SELECT COUNT(*) AS n FROM quarantine WHERE session_id = ?", sessionId)[0]?.["n"] ?? 0);
    },

    checkpoint(source): Checkpoint | undefined {
      const r = rows("SELECT offset, size FROM checkpoints WHERE source = ?", source)[0];
      return r && { offset: num(r["offset"]) as number, size: num(r["size"]) as number };
    },

    saveCheckpoint(source, c, updatedUtc) {
      db.prepare(
        `INSERT INTO checkpoints (source, offset, size, updated_utc) VALUES (?, ?, ?, ?)
         ON CONFLICT (source) DO UPDATE SET offset = excluded.offset, size = excluded.size, updated_utc = excluded.updated_utc`,
      ).run(source, c.offset, c.size, updatedUtc);
    },

    ingestStatus(): IngestStatus {
      const r = rows("SELECT * FROM ingest_status WHERE id = 1")[0]!;
      return {
        lastAttemptUtc: r["last_attempt_utc"] as string | null,
        lastSuccessUtc: r["last_success_utc"] as string | null,
        lastError: r["last_error"] as string | null,
        rejectedLines: num(r["rejected_lines"]) as number,
        truncations: num(r["truncations"]) as number,
      };
    },

    saveIngestStatus(s) {
      db.prepare(
        `UPDATE ingest_status SET last_attempt_utc = ?, last_success_utc = ?, last_error = ?,
           rejected_lines = ?, truncations = ? WHERE id = 1`,
      ).run(s.lastAttemptUtc, s.lastSuccessUtc, s.lastError, s.rejectedLines, s.truncations);
    },

    sessionIdsByRecentActivity(): SessionId[] {
      return rows("SELECT session_id FROM observations GROUP BY session_id ORDER BY MAX(end_utc) DESC").map(
        (r) => r["session_id"] as SessionId,
      );
    },

    observations(sessionId) {
      return rows("SELECT * FROM observations WHERE session_id = ? ORDER BY start_utc, key", sessionId).map(
        toObservation,
      );
    },

    endConfirmation(sessionId) {
      return (rows("SELECT confirmed_utc FROM end_confirmations WHERE session_id = ?", sessionId)[0]?.[
        "confirmed_utc"
      ] ?? null) as string | null;
    },

    confirmEnd(sessionId, confirmedUtc) {
      db.prepare("INSERT OR IGNORE INTO end_confirmations (session_id, confirmed_utc) VALUES (?, ?)").run(
        sessionId,
        confirmedUtc,
      );
    },

    saveSessionName(sessionId, name) {
      db.prepare(
        "INSERT INTO session_names (session_id, name) VALUES (?, ?) ON CONFLICT (session_id) DO UPDATE SET name = excluded.name",
      ).run(sessionId, name);
    },

    sessionName(sessionId) {
      return (rows("SELECT name FROM session_names WHERE session_id = ?", sessionId)[0]?.["name"] ?? null) as string | null;
    },

    close: () => db.close(),
  };
}

function migrate(db: DatabaseSync): void {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_utc TEXT NOT NULL) STRICT");
  const row = db.prepare("SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations").get() as { v: number | bigint };
  for (let version = Number(row.v); version < MIGRATIONS.length; version++) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(MIGRATIONS[version]!);
      db.prepare("INSERT INTO schema_migrations (version, applied_utc) VALUES (?, ?)").run(
        version + 1,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}
