import { z } from "zod";
import { parseSessionId, type Observation } from "../../domain/accounting.js";

import type { ParsedLine } from "../../application/source.js";

const HrTime = z.tuple([z.number().int().nonnegative(), z.number().int().min(0).max(999_999_999)]);

// Unknown keys are stripped, so only the fields below can leave this adapter.
const SpanLine = z.object({
  type: z.literal("span"),
  traceId: z.string().min(1).max(64),
  spanId: z.string().min(1).max(64),
  name: z.string(),
  startTime: HrTime,
  endTime: HrTime,
  attributes: z.record(z.string(), z.unknown()),
});

const Count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

function toUtc([seconds, nanos]: z.infer<typeof HrTime>): string {
  return new Date(seconds * 1000 + Math.floor(nanos / 1_000_000)).toISOString();
}

function optionalCount(attrs: Record<string, unknown>, key: string): number | null | "invalid" {
  if (!(key in attrs)) return null;
  const parsed = Count.safeParse(attrs[key]);
  return parsed.success ? parsed.data : "invalid";
}

export function parseOtelLine(line: string): ParsedLine {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    return { outcome: "rejected", reason: "not_json" };
  }
  if (typeof json !== "object" || json === null || (json as { type?: unknown }).type !== "span") {
    return { outcome: "ignored" };
  }
  const span = SpanLine.safeParse(json);
  if (!span.success) return { outcome: "rejected", reason: "invalid_span_shape" };
  const { name, attributes: attrs } = span.data;

  const isChat = name.startsWith("chat ");
  const isRoot = name === "invoke_agent" && attrs["gen_ai.agent.invocation.root"] === true;
  if (!isChat && !isRoot) return { outcome: "ignored" };

  const sessionId = parseSessionId(attrs["gen_ai.conversation.id"]);
  if (sessionId === undefined) return { outcome: "rejected", reason: "missing_session_id" };

  const input = optionalCount(attrs, "gen_ai.usage.input_tokens");
  const output = optionalCount(attrs, "gen_ai.usage.output_tokens");
  const cacheRead = optionalCount(attrs, "gen_ai.usage.cache_read.input_tokens");
  const cacheWrite = optionalCount(attrs, "gen_ai.usage.cache_write.input_tokens");
  const nano = optionalCount(attrs, "github.copilot.nano_aiu");
  if ([input, output, cacheRead, cacheWrite, nano].includes("invalid")) {
    return { outcome: "rejected", reason: "invalid_usage_value" };
  }

  const startUtc = toUtc(span.data.startTime);
  const endUtc = toUtc(span.data.endTime);
  if (endUtc < startUtc) return { outcome: "rejected", reason: "end_before_start" };

  const base = {
    key: `${span.data.traceId}:${span.data.spanId}`,
    sessionId,
    startUtc,
    endUtc,
    inputTokens: input as number | null,
    outputTokens: output as number | null,
    nanoAiu: nano === null ? null : BigInt(nano as number),
  };

  if (isRoot) return { outcome: "observation", observation: { kind: "root", ...base } };

  const response = attrs["gen_ai.response.model"];
  const request = attrs["gen_ai.request.model"];
  const modelValue = typeof response === "string" ? response : request;
  const model = typeof modelValue === "string" && modelValue.length > 0 && modelValue.length <= 128 ? modelValue : null;
  return {
    outcome: "observation",
    observation: {
      kind: "chat",
      ...base,
      model,
      cacheReadTokens: cacheRead as number | null,
      cacheWriteTokens: cacheWrite as number | null,
    },
  };
}
