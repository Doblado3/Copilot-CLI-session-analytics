import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseOtelLine } from "../src/adapters/source/otelFile.js";

const fixtureLines = readFileSync(new URL("./fixtures/single-call.otel.jsonl", import.meta.url), "utf8")
  .split("\n")
  .filter(Boolean);

describe("OTel file adapter", () => {
  it("translates a chat span and a root invoke_agent span", () => {
    const chat = parseOtelLine(fixtureLines[0]!);
    expect(chat).toMatchObject({
      outcome: "observation",
      observation: {
        kind: "chat",
        key: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1:bbbbbbbbbbbbbb01",
        sessionId: "11111111-1111-4111-8111-111111111111",
        model: "claude-sonnet-5.5",
        inputTokens: 31590,
        outputTokens: 4,
        cacheReadTokens: null,
        cacheWriteTokens: 31586,
        nanoAiu: 7901300000n,
        startUtc: "2026-12-19T09:10:48.198Z",
      },
    });
    expect(parseOtelLine(fixtureLines[1]!)).toMatchObject({ observation: { kind: "root", nanoAiu: 7901300000n } });
  });

  it("emits only allowlisted fields", () => {
    const serialized = JSON.stringify(parseOtelLine(fixtureLines[0]!), (_k, v) => (typeof v === "bigint" ? v.toString() : v));
    expect(serialized).not.toContain("redacted");
  });

  it("ignores other spans, metrics and non-root agents", () => {
    expect(parseOtelLine(fixtureLines[2]!).outcome).toBe("ignored");
    expect(parseOtelLine(fixtureLines[3]!).outcome).toBe("ignored");
    const sub = JSON.parse(fixtureLines[1]!);
    sub.attributes["gen_ai.agent.invocation.root"] = false;
    expect(parseOtelLine(JSON.stringify(sub)).outcome).toBe("ignored");
  });

  it("rejects malformed or invalid input instead of storing zero", () => {
    expect(parseOtelLine("{not json")).toEqual({ outcome: "rejected", reason: "not_json" });
    const mutate = (fn: (o: any) => void) => {
      const o = JSON.parse(fixtureLines[0]!);
      fn(o);
      return parseOtelLine(JSON.stringify(o));
    };
    expect(mutate((o) => (o.attributes["gen_ai.usage.input_tokens"] = -1))).toMatchObject({ reason: "invalid_usage_value" });
    expect(mutate((o) => (o.attributes["github.copilot.nano_aiu"] = "7"))).toMatchObject({ reason: "invalid_usage_value" });
    expect(mutate((o) => delete o.attributes["gen_ai.conversation.id"])).toMatchObject({ reason: "missing_session_id" });
    expect(mutate((o) => (o.endTime = [1, 0]))).toMatchObject({ reason: "end_before_start" });
    expect(mutate((o) => (o.startTime = "x"))).toMatchObject({ reason: "invalid_span_shape" });
    expect(mutate((o) => (o.endTime = [253_402_300_800, 0]))).toMatchObject({ reason: "invalid_span_shape" });
  });
});
