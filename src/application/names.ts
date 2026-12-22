import type { SessionId } from "../domain/accounting.js";
import type { Storage } from "./storage.js";

export interface SessionName {
  readonly sessionId: SessionId;
  readonly name: string;
}

/**
 * Names are display labels only. Store a name only for sessions that already
 * have captured observations, so the listing is never kept as an inventory.
 */
export async function refreshSessionNames(
  deps: { storage: Storage; listNames: () => Promise<SessionName[]> },
): Promise<number> {
  const names = await deps.listNames();
  const known = new Set<string>(deps.storage.sessionIdsByRecentActivity());
  const relevant = names.filter((n) => known.has(n.sessionId));
  deps.storage.transaction(() => {
    for (const n of relevant) deps.storage.saveSessionName(n.sessionId, n.name);
  });
  return relevant.length;
}
