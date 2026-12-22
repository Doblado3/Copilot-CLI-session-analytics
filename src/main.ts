import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseOtelLine } from "./adapters/source/otelFile.js";
import { readNewLines } from "./adapters/source/tail.js";
import { openSqliteStorage } from "./adapters/sqlite/storage.js";
import { createApiServer, listenLoopback } from "./adapters/http/server.js";
import { pollSource } from "./application/ingest.js";
import { refreshSessionNames } from "./application/names.js";
import { listSessionNames } from "./adapters/source/copilotSessions.js";

const dataDir = process.env["COPILOT_ANALYTICS_DATA_DIR"] ?? join(process.env["LOCALAPPDATA"] ?? ".", "CopilotAnalytics");
const sourcePath = process.env["COPILOT_ANALYTICS_OTEL_FILE"] ?? join(dataDir, "otel.jsonl");
const dbPath = process.env["COPILOT_ANALYTICS_DB"] ?? join(dataDir, "analytics.sqlite");
const port = Number(process.env["COPILOT_ANALYTICS_PORT"] ?? 47821);
const POLL_MS = 2000;
const NAMES_POLL_MS = 60_000;

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error("COPILOT_ANALYTICS_PORT must be an integer between 0 and 65535.");
  process.exit(1);
}

mkdirSync(dirname(dbPath), { recursive: true });
const storage = openSqliteStorage(dbPath);
const deps = {
  storage,
  now: () => new Date(),
  source: { readNewLines, parseLine: parseOtelLine },
};

// Collection runs in this process whether or not a browser is open.
const poll = (): void => {
  try {
    pollSource(deps, sourcePath);
  } catch (error) {
    console.error(`Ingestion failed: ${(error as Error).message}`);
  }
};
poll();
const timer = setInterval(poll, POLL_MS);

// Best-effort display names; failures never affect capture.
const refreshNames = async (): Promise<void> => {
  try {
    await refreshSessionNames({ storage, listNames: listSessionNames });
  } catch (error) {
    console.error(`Session names unavailable: ${(error as Error).message}`);
  }
};
await refreshNames();
const namesTimer = setInterval(() => void refreshNames(), NAMES_POLL_MS);

const server = createApiServer({ storage, now: deps.now, uiDir: new URL("../ui/", import.meta.url) });
const actualPort = await listenLoopback(server, port);
console.log(`Dashboard: http://127.0.0.1:${actualPort}/`);
console.log(`Reading ${sourcePath}; database ${dbPath}`);

const shutdown = (): void => {
  clearInterval(timer);
  clearInterval(namesTimer);
  server.close(() => {
    storage.close();
    process.exit(0);
  });
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
