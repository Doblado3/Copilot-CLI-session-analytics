import type { Observation } from "../domain/accounting.js";

export const OTEL_FILE_SOURCE = {
  id: "copilot-cli-otel-file",
  label: "Copilot CLI OTel file exporter",
  validatedCliVersion: "1.0.127",
  validatedPlatform: "Windows",
} as const;

export type ParsedLine =
  | { readonly outcome: "observation"; readonly observation: Observation }
  | { readonly outcome: "ignored" }
  | { readonly outcome: "rejected"; readonly reason: string };

export interface TailResult {
  /** Complete lines only; a trailing partial line is left for the next read. */
  readonly lines: readonly string[];
  readonly nextOffset: number;
  readonly size: number;
  /** The file is shorter than the checkpoint: it was truncated or replaced. */
  readonly truncated: boolean;
}

/** Source capabilities wired at startup. */
export interface SourceReader {
  readNewLines(path: string, offset: number): TailResult;
  parseLine(line: string): ParsedLine;
}
