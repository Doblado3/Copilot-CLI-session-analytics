import { execFile } from "node:child_process";
import { z } from "zod";
import { parseSessionId, type SessionId } from "../../domain/accounting.js";
import type { SessionName } from "../../application/names.js";

const MAX_NAME_LENGTH = 200;

// Unknown keys (paths, repository, branch) are stripped and never leave this adapter.
const Listing = z.object({
  sessions: z.array(z.object({ resumeId: z.string(), name: z.string().nullable() })),
});

/** Pure: translate the CLI listing into allowlisted id and name pairs. Throws on an unexpected shape. */
export function parseSessionListing(stdout: string): SessionName[] {
  const listing = Listing.parse(JSON.parse(stdout));
  const names: SessionName[] = [];
  for (const { resumeId, name } of listing.sessions) {
    const id: SessionId | undefined = parseSessionId(resumeId);
    const trimmed = name?.trim();
    if (id !== undefined && trimmed) names.push({ sessionId: id, name: trimmed.slice(0, MAX_NAME_LENGTH) });
  }
  return names;
}

/**
 * Best-effort: `copilot sessions list --local --json` (the only validated listing
 * interface, capped at 100 rows). Fixed arguments, no user input; cmd.exe is
 * needed because `copilot` is a .cmd shim on Windows.
 */
export function listSessionNames(): Promise<SessionName[]> {
  return new Promise((resolve, reject) => {
    execFile(
      "cmd.exe",
      ["/d", "/s", "/c", "copilot sessions list --local --json --limit 100"],
      { timeout: 20_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
      (error, stdout) => {
        if (error) return reject(new Error(`copilot sessions list failed (${error.code ?? "error"})`));
        try {
          resolve(parseSessionListing(stdout));
        } catch {
          reject(new Error("copilot sessions list returned an unexpected format"));
        }
      },
    );
  });
}
