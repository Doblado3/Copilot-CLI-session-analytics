import {
  formatAiCredits,
  summarizeSession,
  parseSessionId,
  type GapCode,
  type Measure,
  type SessionSummary,
} from "../domain/accounting.js";
import { OTEL_FILE_SOURCE } from "./source.js";
import type { IngestStatus, Storage } from "./storage.js";

export type MeasureDto =
  | { readonly status: "unknown" }
  | { readonly status: "partial"; readonly value: string; readonly reported: number; readonly missing: number };

export interface SessionDto {
  readonly sessionId: string;
  /** Display label from the local session listing; null when unavailable. */
  readonly name: string | null;
  readonly source: typeof OTEL_FILE_SOURCE;
  readonly modelCalls: number;
  readonly rootInteractions: number;
  readonly inputTokens: MeasureDto;
  readonly outputTokens: MeasureDto;
  readonly cacheReadTokens: MeasureDto;
  readonly cacheWriteTokens: MeasureDto;
  /** Exact integer nano AIU as a string; one AI credit is 1,000,000,000 nano AIU. */
  readonly nanoAiu: MeasureDto;
  readonly aiCredits: MeasureDto;
  readonly firstActivityUtc: string;
  readonly lastActivityUtc: string;
  readonly endConfirmedAtUtc: string | null;
  readonly gaps: readonly GapCode[];
}

export interface HealthDto extends IngestStatus {
  readonly source: typeof OTEL_FILE_SOURCE;
}

function measure<T>(m: Measure<T>, format: (v: T) => string): MeasureDto {
  return m.status === "unknown"
    ? m
    : { status: "partial", value: format(m.value), reported: m.reported, missing: m.missing };
}

function toDto(s: SessionSummary, name: string | null): SessionDto {
  return {
    sessionId: s.sessionId,
    name,
    source: OTEL_FILE_SOURCE,
    modelCalls: s.modelCalls,
    rootInteractions: s.rootInteractions,
    inputTokens: measure(s.inputTokens, String),
    outputTokens: measure(s.outputTokens, String),
    cacheReadTokens: measure(s.cacheReadTokens, String),
    cacheWriteTokens: measure(s.cacheWriteTokens, String),
    nanoAiu: measure(s.nanoAiu, String),
    aiCredits: measure(s.nanoAiu, formatAiCredits),
    firstActivityUtc: s.firstActivityUtc,
    lastActivityUtc: s.lastActivityUtc,
    endConfirmedAtUtc: s.endConfirmedAtUtc,
    gaps: s.gaps,
  };
}

export function getSession(storage: Storage, id: string): SessionDto | undefined {
  const sessionId = parseSessionId(id);
  if (sessionId === undefined) return undefined;
  const summary = summarizeSession(
    sessionId,
    storage.observations(sessionId),
    storage.quarantinedCount(sessionId),
    storage.endConfirmation(sessionId),
  );
  return summary && toDto(summary, storage.sessionName(sessionId));
}

export function listSessions(storage: Storage): SessionDto[] {
  return storage
    .sessionIdsByRecentActivity()
    .map((id) => getSession(storage, id))
    .filter((s): s is SessionDto => s !== undefined);
}

export function health(storage: Storage): HealthDto {
  return { ...storage.ingestStatus(), source: OTEL_FILE_SOURCE };
}

/** The user declares the session ended; telemetry does not verify it. Returns false for an unknown session. */
export function confirmSessionEnded(storage: Storage, id: string, now: Date): boolean {
  const sessionId = parseSessionId(id);
  if (sessionId === undefined || storage.observations(sessionId).length === 0) return false;
  if (storage.endConfirmation(sessionId) === null) storage.confirmEnd(sessionId, now.toISOString());
  return true;
}
