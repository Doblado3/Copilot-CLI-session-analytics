export type SessionId = string & { readonly __brand: "SessionId" };

export function parseSessionId(value: unknown): SessionId | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= 128
    ? (value as SessionId)
    : undefined;
}

interface ObservationBase {
  /** Source identity of the span: `<traceId>:<spanId>`. */
  readonly key: string;
  readonly sessionId: SessionId;
  readonly startUtc: string;
  readonly endUtc: string;
  /** Reported counts; null means the source did not report the value (unknown, not zero). */
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly nanoAiu: bigint | null;
}

/** One model API call (OTel `chat` span). */
export interface ChatCall extends ObservationBase {
  readonly kind: "chat";
  readonly model: string | null;
  readonly cacheReadTokens: number | null;
  readonly cacheWriteTokens: number | null;
}

/** One root agent interaction (OTel root `invoke_agent` span); the only AI-credit path. */
export interface RootInteraction extends ObservationBase {
  readonly kind: "root";
}

export type Observation = ChatCall | RootInteraction;

export const INT64_MAX = 9223372036854775807n;

export function fingerprint(o: Observation): string {
  return JSON.stringify([
    o.kind,
    o.sessionId,
    o.startUtc,
    o.endUtc,
    o.inputTokens,
    o.outputTokens,
    o.nanoAiu === null ? null : o.nanoAiu.toString(),
    o.kind === "chat" ? [o.model, o.cacheReadTokens, o.cacheWriteTokens] : null,
  ]);
}

export type Replay = "new" | "duplicate" | "conflict";

/** Identical re-export is a no-op; the same identity with different values is a conflict. */
export function classifyReplay(existingFingerprint: string | undefined, incoming: Observation): Replay {
  if (existingFingerprint === undefined) return "new";
  return existingFingerprint === fingerprint(incoming) ? "duplicate" : "conflict";
}

export type Measure<T> =
  | { readonly status: "unknown" }
  | {
      readonly status: "partial";
      readonly value: T;
      /** Observations that reported this metric. */
      readonly reported: number;
      /** Observations of the relevant kind that did not report it. */
      readonly missing: number;
    };

export type GapCode =
  | "coverage_unproven"
  | "session_end_unconfirmed"
  | "activity_after_confirmation"
  | "conflicting_duplicates"
  | "credits_overflow"
  | "tokens_overflow"
  | "credits_root_vs_calls_mismatch";

export interface SessionSummary {
  readonly sessionId: SessionId;
  readonly modelCalls: number;
  readonly rootInteractions: number;
  readonly inputTokens: Measure<number>;
  readonly outputTokens: Measure<number>;
  readonly cacheReadTokens: Measure<number>;
  readonly cacheWriteTokens: Measure<number>;
  readonly nanoAiu: Measure<bigint>;
  /** Earliest and latest observed span times; not the session start or end. */
  readonly firstActivityUtc: string;
  readonly lastActivityUtc: string;
  readonly endConfirmedAtUtc: string | null;
  readonly gaps: readonly GapCode[];
}

function sumNumbers(values: readonly (number | null)[]): { measure: Measure<number>; overflow: boolean } {
  const reported = values.filter((v): v is number => v !== null);
  if (reported.length === 0) return { measure: { status: "unknown" }, overflow: false };
  const value = reported.reduce((a, b) => a + b, 0);
  if (!Number.isSafeInteger(value)) return { measure: { status: "unknown" }, overflow: true };
  return {
    measure: { status: "partial", value, reported: reported.length, missing: values.length - reported.length },
    overflow: false,
  };
}

function sumNanoAiu(values: readonly (bigint | null)[]): { measure: Measure<bigint>; overflow: boolean } {
  const reported = values.filter((v): v is bigint => v !== null);
  if (reported.length === 0) return { measure: { status: "unknown" }, overflow: false };
  const value = reported.reduce((a, b) => a + b, 0n);
  if (value > INT64_MAX) return { measure: { status: "unknown" }, overflow: true };
  return {
    measure: { status: "partial", value, reported: reported.length, missing: values.length - reported.length },
    overflow: false,
  };
}

/**
 * Totals are always partial or unknown: loss-free coverage, session identity
 * across resume and completion are not validated, so none may be asserted.
 * Input and output already include reported cache and reasoning traffic and
 * are summed from distinct model calls only; credits come from root spans only.
 */
export function summarizeSession(
  sessionId: SessionId,
  observations: readonly Observation[],
  quarantined: number,
  endConfirmedAtUtc: string | null,
): SessionSummary | undefined {
  if (observations.length === 0) return undefined;
  const calls = observations.filter((o): o is ChatCall => o.kind === "chat");
  const roots = observations.filter((o): o is RootInteraction => o.kind === "root");
  const credits = sumNanoAiu(roots.map((r) => r.nanoAiu));

  const starts = observations.map((o) => o.startUtc).sort();
  const ends = observations.map((o) => o.endUtc).sort();
  const firstActivityUtc = starts[0]!;
  const lastActivityUtc = ends[ends.length - 1]!;

  const gaps: GapCode[] = ["coverage_unproven"];
  if (endConfirmedAtUtc === null) gaps.push("session_end_unconfirmed");
  else if (lastActivityUtc > endConfirmedAtUtc) gaps.push("activity_after_confirmation");
  if (quarantined > 0) gaps.push("conflicting_duplicates");
  if (credits.overflow) gaps.push("credits_overflow");
  const input = sumNumbers(calls.map((c) => c.inputTokens));
  const output = sumNumbers(calls.map((c) => c.outputTokens));
  const cacheRead = sumNumbers(calls.map((c) => c.cacheReadTokens));
  const cacheWrite = sumNumbers(calls.map((c) => c.cacheWriteTokens));
  if (input.overflow || output.overflow || cacheRead.overflow || cacheWrite.overflow) gaps.push("tokens_overflow");

  const callCredits = sumNanoAiu(calls.map((c) => c.nanoAiu)).measure;
  if (
    credits.measure.status === "partial" &&
    callCredits.status === "partial" &&
    callCredits.missing === 0 &&
    callCredits.value !== credits.measure.value
  ) {
    gaps.push("credits_root_vs_calls_mismatch");
  }

  return {
    sessionId,
    modelCalls: calls.length,
    rootInteractions: roots.length,
    inputTokens: input.measure,
    outputTokens: output.measure,
    cacheReadTokens: cacheRead.measure,
    cacheWriteTokens: cacheWrite.measure,
    nanoAiu: credits.measure,
    firstActivityUtc,
    lastActivityUtc,
    endConfirmedAtUtc,
    gaps,
  };
}

const NANO_PER_CREDIT = 1_000_000_000n;

/** Exact decimal AI credits from nano AIU, without floating point. */
export function formatAiCredits(nanoAiu: bigint): string {
  const whole = nanoAiu / NANO_PER_CREDIT;
  const frac = (nanoAiu % NANO_PER_CREDIT).toString().padStart(9, "0").replace(/0+$/, "");
  return frac === "" ? whole.toString() : `${whole}.${frac}`;
}
