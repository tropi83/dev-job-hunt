import { posix, win32 } from "node:path";
import type { Disk } from "./disk.ts";

/** Where a person writes what must never enter the repository of the tool. */
export const guardWordsFile = "guard-words.txt";

export function guardWordsPath(
  folder: string,
  platform: NodeJS.Platform,
): string {
  const { join } = platform === "win32" ? win32 : posix;
  return join(folder, guardWordsFile);
}

/**
 * One word or expression a line, without the comments. Null when the list is not text in UTF-8:
 * read wrong, it would find nothing without a sound.
 */
export function readGuardWords(content: Uint8Array): string[] | null {
  const text = decode(content);
  // A list in UTF-16 can be valid UTF-8, with NUL after each letter.
  if (text === null || text.includes("\0")) return null;
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

export interface GuardWordsReport {
  readonly exists: boolean;
  /** How many words are read, or null when none can be. */
  readonly count: number | null;
}

/** What may be said of the list. The words themselves never leave this function. */
export async function checkGuardWords(
  path: string,
  disk: Disk,
): Promise<GuardWordsReport> {
  const content = await disk.readBytes(path);
  if (content === null) return { exists: false, count: null };
  return { exists: true, count: readGuardWords(content)?.length ?? null };
}

function decode(content: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    return null;
  }
}
