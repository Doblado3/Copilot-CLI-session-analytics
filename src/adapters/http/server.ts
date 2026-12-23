import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { confirmSessionEnded, getSession, health, listSessions } from "../../application/reporting.js";
import type { Storage } from "../../application/storage.js";

export interface HttpDeps {
  readonly storage: Storage;
  readonly now: () => Date;
  /** Directory holding index.html, app.js and app.css. */
  readonly uiDir: URL;
}

const STATIC: Record<string, { file: string; type: string }> = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/app.js": { file: "app.js", type: "text/javascript; charset=utf-8" },
  "/app.css": { file: "app.css", type: "text/css; charset=utf-8" },
};

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

function send(res: ServerResponse, status: number, type: string, body: string): void {
  res.writeHead(status, { ...SECURITY_HEADERS, "Content-Type": type });
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  send(res, status, "application/json; charset=utf-8", JSON.stringify(value));
}

/** Host and Origin must name this loopback listener; blocks DNS rebinding and cross-site submissions. */
function isAllowedHost(req: IncomingMessage, port: number): boolean {
  const host = req.headers.host;
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

function isSameOrigin(req: IncomingMessage): boolean {
  return req.headers.origin === `http://${req.headers.host}`;
}

function decodeSegment(segment: string): string | undefined {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
}

export function createApiServer(deps: HttpDeps): Server {
  const server = createServer((req, res) => {
    try {
      handle(req, res);
    } catch {
      // Never let a request take the collector down, and never echo error details.
      if (!res.headersSent) sendJson(res, 500, { error: "internal_error" });
      else res.end();
    }
  });

  function handleGet(path: string, res: ServerResponse): void {
    const asset = STATIC[path];
    if (asset) return send(res, 200, asset.type, readFileSync(new URL(asset.file, deps.uiDir), "utf8"));
    if (path === "/api/health") return sendJson(res, 200, health(deps.storage));
    if (path === "/api/sessions") return sendJson(res, 200, listSessions(deps.storage));
    const one = /^\/api\/sessions\/([^/]+)$/.exec(path);
    const id = one && decodeSegment(one[1]!);
    const session = id ? getSession(deps.storage, id) : undefined;
    return session ? sendJson(res, 200, session) : sendJson(res, 404, { error: "not_found" });
  }

  function handleConfirm(req: IncomingMessage, res: ServerResponse, rawId: string): void {
    if (!isSameOrigin(req)) return sendJson(res, 403, { error: "forbidden_origin" });
    if (!(req.headers["content-type"] ?? "").startsWith("application/json")) {
      return sendJson(res, 415, { error: "json_required" });
    }
    // The body carries nothing we use; do not buffer it.
    req.resume();
    const id = decodeSegment(rawId);
    if (id === undefined || !confirmSessionEnded(deps.storage, id, deps.now())) {
      return sendJson(res, 404, { error: "not_found" });
    }
    return sendJson(res, 200, getSession(deps.storage, id));
  }

  function handle(req: IncomingMessage, res: ServerResponse): void {
    const port = (server.address() as AddressInfo | null)?.port ?? -1;
    if (!isAllowedHost(req, port)) return sendJson(res, 403, { error: "forbidden_host" });

    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    const method = req.method ?? "GET";
    if (method === "GET") return handleGet(path, res);

    const confirm = /^\/api\/sessions\/([^/]+)\/confirm-ended$/.exec(path);
    if (method === "POST" && confirm) return handleConfirm(req, res, confirm[1]!);
    return sendJson(res, 405, { error: "method_not_allowed" });
  }
  return server;
}

/** Listen on loopback only. */
export function listenLoopback(server: Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve((server.address() as AddressInfo).port));
  });
}
