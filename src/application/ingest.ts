import { classifyReplay, fingerprint } from "../domain/accounting.js";
import type { SourceReader, TailResult } from "./source.js";
import type { Storage } from "./storage.js";

export interface IngestDeps {
  readonly storage: Storage;
  readonly now: () => Date;
  readonly source: SourceReader;
}

export interface PollResult {
  readonly inserted: number;
  readonly duplicates: number;
  readonly conflicts: number;
  readonly rejected: number;
}

/**
 * Read newly appended lines from the source, then apply observations and the
 * checkpoint in one transaction so a crash replays the batch idempotently.
 */
export function pollSource(deps: IngestDeps, sourcePath: string): PollResult {
  const { storage } = deps;
  const nowUtc = deps.now().toISOString();
  const before = storage.ingestStatus();

  let tail: TailResult;
  try {
    tail = deps.source.readNewLines(sourcePath, storage.checkpoint(sourcePath)?.offset ?? 0);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    storage.saveIngestStatus({
      ...before,
      lastAttemptUtc: nowUtc,
      lastError:
        code === "ENOENT"
          ? "Source file not found. Start Copilot CLI with COPILOT_OTEL_FILE_EXPORTER_PATH set to it."
          : `Source file cannot be read (${code ?? "unknown error"}).`,
    });
    return { inserted: 0, duplicates: 0, conflicts: 0, rejected: 0 };
  }

  return storage.transaction(() => {
    let inserted = 0;
    let duplicates = 0;
    let conflicts = 0;
    let rejected = 0;

    for (const line of tail.lines) {
      const parsed = deps.source.parseLine(line);
      if (parsed.outcome === "rejected") rejected++;
      if (parsed.outcome !== "observation") continue;
      const observation = parsed.observation;
      const replay = classifyReplay(storage.fingerprintOf(observation.key), observation);
      if (replay === "new") {
        storage.insertObservation(observation, fingerprint(observation));
        inserted++;
      } else if (replay === "duplicate") {
        duplicates++;
      } else {
        storage.quarantine(observation.key, observation.sessionId, nowUtc);
        conflicts++;
      }
    }

    storage.saveCheckpoint(sourcePath, { offset: tail.nextOffset, size: tail.size }, nowUtc);
    storage.saveIngestStatus({
      lastAttemptUtc: nowUtc,
      lastSuccessUtc: nowUtc,
      lastError: null,
      rejectedLines: before.rejectedLines + rejected,
      truncations: before.truncations + (tail.truncated ? 1 : 0),
    });
    return { inserted, duplicates, conflicts, rejected };
  });
}
