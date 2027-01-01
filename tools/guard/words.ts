import { disk } from "../../src/adapters/disk.ts";
import { readEnvironment } from "../../src/adapters/environment.ts";
import { locateDataDir } from "../../src/core/data-dir/locate.ts";
import {
  guardWordsFile,
  guardWordsPath,
  readGuardWords,
} from "../../src/core/guard-words.ts";
import { guardMessages } from "../messages.ts";

export interface WordList {
  readonly path: string;
  /** What the person keeps out of the repository, or null when they have no list. */
  readonly words: readonly string[] | null;
}

export async function readWordList(): Promise<WordList> {
  const environment = readEnvironment();
  const folder = locateDataDir(environment).path;
  const path = guardWordsPath(folder, environment.platform);
  const content = await disk.readBytes(path);
  if (content === null) return { path, words: null };
  const words = readGuardWords(content);
  if (words === null)
    throw new Error(guardMessages.listNotUtf8(guardWordsFile));
  return { path, words };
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
