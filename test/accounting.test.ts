import { describe, expect, it } from "vitest";
import {
  classifyReplay,
  fingerprint,
  formatAiCredits,
  parseSessionId,
  summarizeSession,
  type ChatCall,
  type RootInteraction,
  type SessionId,
} from "../src/domain/accounting.js";

const sid = parseSessionId("s1") as SessionId;

const chat = (over: Partial<ChatCall> = {}): ChatCall => ({
  kind: "chat",
  key: "t:c1",
  sessionId: sid,
  model: "m",
  startUtc: "2026-01-01T10:00:00.000Z",
  endUtc: "2026-01-01T10:00:01.000Z",
  inputTokens: 100,
  outputTokens: 20,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  nanoAiu: 1000n,
  ...over,
});

const root = (over: Partial<RootInteraction> = {}): RootInteraction => ({
  kind: "root",
  key: "t:r1",
  sessionId: sid,
  startUtc: "2026-01-01T10:00:00.000Z",
  endUtc: "2026-01-01T10:00:02.000Z",
  inputTokens: 100,
  outputTokens: 20,
  nanoAiu: 1000n,
  ...over,
});

describe("session summary", () => {
  it("keeps nanoAiu unknown and skips mismatch when root nanoAiu is null", () => {
    const s = summarizeSession(sid, [root({nanoAiu: null}), chat({nanoAiu: 1000n})], 0, null)!;
    expect(s.nanoAiu).toEqual({ status: "unknown"});
    expect(s.gaps).not.toContain("credits_root_vs_calls_mismatch");
  });

  it("counts credits from the root once, not root plus child", () => {
    const s = summarizeSession(sid, [chat(), root()], 0, null)!;
    expect(s.nanoAiu).toMatchObject({ status: "partial", value: 1000n, reported: 1 });
    expect(s.gaps).not.toContain("credits_root_vs_calls_mismatch");
  });

  it("flags a root versus call credit mismatch", () => {
    const s = summarizeSession(sid, [chat({ nanoAiu: 400n }), root()], 0, null)!;
    expect(s.gaps).toContain("credits_root_vs_calls_mismatch");
    expect(s.nanoAiu).toMatchObject({ value: 1000n });
  });

  it("keeps missing values unknown instead of zero and reports the missing count", () => {
    const s = summarizeSession(sid, [chat(), chat({ key: "t:c2", inputTokens: null })], 0, null)!;
    expect(s.inputTokens).toMatchObject({ status: "partial", value: 100, reported: 1, missing: 1 });
    expect(s.cacheReadTokens).toEqual({ status: "unknown" });
    expect(summarizeSession(sid, [chat()], 0, null)!.nanoAiu).toEqual({ status: "unknown" });
  });

  it("treats an explicit zero as reported, still partial", () => {
    const s = summarizeSession(sid, [chat({ cacheReadTokens: 0 })], 0, null)!;
    expect(s.cacheReadTokens).toMatchObject({ status: "partial", value: 0 });
  });

  it("never reports complete and surfaces end confirmation separately", () => {
    const open = summarizeSession(sid, [chat()], 0, null)!;
    expect(open.gaps).toEqual(["coverage_unproven", "session_end_unconfirmed"]);
    const confirmed = summarizeSession(sid, [chat()], 0, "2026-01-01T11:00:00.000Z")!;
    expect(confirmed.gaps).toEqual(["coverage_unproven"]);
    const resumed = summarizeSession(sid, [chat()], 0, "2026-01-01T09:00:00.000Z")!;
    expect(resumed.gaps).toContain("activity_after_confirmation");
  });

  it("marks quarantined conflicts and detects credit overflow", () => {
    expect(summarizeSession(sid, [chat()], 1, null)!.gaps).toContain("conflicting_duplicates");
    const huge = 9223372036854775807n;
    const s = summarizeSession(sid, [root(), root({ key: "t:r2", nanoAiu: huge })], 0, null)!;
    expect(s.nanoAiu).toEqual({ status: "unknown" });
    expect(s.gaps).toContain("credits_overflow");
  });

  it("flags token overflow instead of silently dropping the total", () => {
    const big = Number.MAX_SAFE_INTEGER;
    const s = summarizeSession(sid, [chat({ inputTokens: big }), chat({ key: "t:c2", inputTokens: 2 })], 0, null)!;
    expect(s.inputTokens).toEqual({ status: "unknown" });
    expect(s.gaps).toContain("tokens_overflow");
  });

  it("returns nothing for a session without observations", () => {
    expect(summarizeSession(sid, [], 0, null)).toBeUndefined();
  });
});

describe("replay", () => {
  it("treats an identical re-export as a duplicate and changed values as a conflict", () => {
    const a = chat();
    expect(classifyReplay(undefined, a)).toBe("new");
    expect(classifyReplay(fingerprint(a), chat())).toBe("duplicate");
    expect(classifyReplay(fingerprint(a), chat({ inputTokens: 101 }))).toBe("conflict");
  });
});

describe("formatAiCredits", () => {
  it("is exact", () => {
    expect(formatAiCredits(7_901_300_000n)).toBe("7.9013");
    expect(formatAiCredits(1_000_000_000n)).toBe("1");
    expect(formatAiCredits(1n)).toBe("0.000000001");
  });
});
