import { closeSync, fstatSync, openSync, readSync } from "node:fs";

import type { TailResult } from "../../application/source.js";

/** Read complete JSON lines appended after `offset` (bytes). Throws if the file cannot be opened. */
export function readNewLines(path: string, offset: number): TailResult {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const truncated = size < offset;
    const start = truncated ? 0 : offset;
    const length = size - start;
    if (length === 0) return { lines: [], nextOffset: start, size, truncated };

    const buffer = Buffer.alloc(length);
    let read = 0;
    while (read < length) {
      const n = readSync(fd, buffer, read, length - read, start + read);
      if (n === 0) break;
      read += n;
    }
    const lastNewline = buffer.subarray(0, read).lastIndexOf(0x0a);
    if (lastNewline === -1) return { lines: [], nextOffset: start, size, truncated };

    const text = buffer.subarray(0, lastNewline).toString("utf8");
    const lines = text.split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l.length > 0);
    return { lines, nextOffset: start + lastNewline + 1, size, truncated };
  } finally {
    closeSync(fd);
  }
}
