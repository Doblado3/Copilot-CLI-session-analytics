import type { Observation, SessionId } from "../domain/accounting.js";

export interface Checkpoint {
  readonly offset: number;
  readonly size: number;
}

export interface IngestStatus {
  readonly lastAttemptUtc: string | null;
  readonly lastSuccessUtc: string | null;
  readonly lastError: string | null;
  readonly rejectedLines: number;
  readonly truncations: number;
}

/** Persistence capability consumed by ingestion and reporting. */
export interface Storage {
  transaction<T>(fn: () => T): T;
  fingerprintOf(key: string): string | undefined;
  insertObservation(observation: Observation, fingerprint: string): void;
  quarantine(key: string, sessionId: SessionId, observedUtc: string): void;
  quarantinedCount(sessionId: SessionId): number;
  checkpoint(source: string): Checkpoint | undefined;
  saveCheckpoint(source: string, checkpoint: Checkpoint, updatedUtc: string): void;
  ingestStatus(): IngestStatus;
  saveIngestStatus(status: IngestStatus): void;
  sessionIdsByRecentActivity(): SessionId[];
  observations(sessionId: SessionId): Observation[];
  endConfirmation(sessionId: SessionId): string | null;
  confirmEnd(sessionId: SessionId, confirmedUtc: string): void;
  saveSessionName(sessionId: SessionId, name: string): void;
  sessionName(sessionId: SessionId): string | null;
}
