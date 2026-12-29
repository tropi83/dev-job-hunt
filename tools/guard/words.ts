import { isUtf8 } from "node:buffer";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readEnvironment } from "../../src/adapters/environment.ts";
import { locateDataDir } from "../../src/core/data-dir/locate.ts";

export const wordsFile = "guard-words.txt";

/** The words each person keeps out of the repository, or null when they have no list. */
export function readWords(): string[] | null {
  try {
    const folder = locateDataDir(readEnvironment()).path;
    return parseWords(decode(readFileSync(join(folder, wordsFile))));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return null;
    throw error;
  }
}

/** Read in the wrong encoding, a list would find nothing without a sound. */
function decode(content: Buffer): string {
  if (isUtf8(content)) return content.toString("utf8");
  throw new Error(
    `${wordsFile} n'est pas en UTF-8, ses mots ne seraient pas reconnus. Réenregistrez-le en UTF-8.`,
  );
}

export function parseWords(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

export function findWordLines(
  text: string,
  words: readonly string[],
): number[] {
  const patterns = words.map(
    (word) =>
      new RegExp(
        `(?<![\\p{L}\\p{N}])${RegExp.escape(plain(word))}(?![\\p{L}\\p{N}])`,
        "u",
      ),
  );
  return text
    .split("\n")
    .flatMap((line, index) =>
      patterns.some((pattern) => pattern.test(plain(line))) ? [index + 1] : [],
    );
}

/** Without case nor accents: a name is often typed without them. */
function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
