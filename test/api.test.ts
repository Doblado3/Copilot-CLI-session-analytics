import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseOtelLine } from "../src/adapters/source/otelFile.js";
import { readNewLines } from "../src/adapters/source/tail.js";
import { openSqliteStorage } from "../src/adapters/sqlite/storage.js";
import { createApiServer, listenLoopback } from "../src/adapters/http/server.js";
import { pollSource } from "../src/application/ingest.js";

const fixture = readFileSync(new URL("./fixtures/single-call.otel.jsonl", import.meta.url), "utf8");
const SESSION = "11111111-1111-4111-8111-111111111111";

let dir: string;
let server: Server;
let storage: ReturnType<typeof openSqliteStorage>;
let base: string;
let port: number;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "analytics-api-"));
  const file = join(dir, "otel.jsonl");
  writeFileSync(file, fixture);
  storage = openSqliteStorage(join(dir, "db.sqlite"));
  const now = () => new Date("2026-12-19T10:00:00.000Z");
  pollSource({ storage, now, source: { readNewLines, parseLine: parseOtelLine } }, file);
  server = createApiServer({ storage, now, uiDir: new URL("../ui/", import.meta.url) });
  port = await listenLoopback(server, 0);
  base = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  await new Promise((r) => server.close(r));
  storage.close();
  rmSync(dir, { recursive: true, force: true });
});

const post = (headers: Record<string, string>) =>
  fetch(`${base}/api/sessions/${SESSION}/confirm-ended`, { method: "POST", headers, body: "{}" });

describe("loopback API", () => {
  it("listens on loopback only and serves the page and session report", async () => {
    expect(server.address()).toMatchObject({ address: "127.0.0.1" });
    expect((await fetch(`${base}/`)).headers.get("content-security-policy")).toContain("default-src 'none'");
    const sessions = (await (await fetch(`${base}/api/sessions`)).json()) as any[];
    expect(sessions[0]).toMatchObject({ sessionId: SESSION, source: { label: expect.any(String) } });
  });

  it("rejects foreign Host headers", async () => {
    // fetch forbids overriding Host, so use a raw request.
    const status = await new Promise<number | undefined>((resolve, reject) => {
      request({ host: "127.0.0.1", port, path: "/api/sessions", headers: { Host: "evil.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
        .on("error", reject)
        .end();
    });
    expect(status).toBe(403);
  });

  it("answers a malformed session path with 404 and stays up", async () => {
    expect((await fetch(`${base}/api/sessions/%zz`)).status).toBe(404);
    expect((await fetch(`${base}/api/health`)).status).toBe(200);
  });

  it("protects the end confirmation from cross-origin and non-JSON submissions", async () => {
    const json = { "Content-Type": "application/json" };
    expect((await post({ ...json, Origin: "http://evil.example" })).status).toBe(403);
    expect((await post(json)).status).toBe(403);
    expect((await post({ Origin: base, "Content-Type": "text/plain" })).status).toBe(415);
    expect(storage.endConfirmation(SESSION as never)).toBeNull();

    const ok = await post({ ...json, Origin: base });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as any).endConfirmedAtUtc).toBe("2026-12-19T10:00:00.000Z");
    expect((await fetch(`${base}/api/sessions/unknown/confirm-ended`, { method: "POST", headers: { ...json, Origin: base }, body: "{}" })).status).toBe(404);
  });
});
