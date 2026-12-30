/** The invented company of the guard's tests: they need accents to prove that it ignores them. */
const accepted = new Set([
  "Soci\u00e9t\u00e9",
  "Invent\u00e9e",
  "invent\u00e9e",
]);

/** A license has to show the name of its author, and is not ours to change. */
const acceptedInFile: ReadonlyMap<string, string> = new Map([
  ["themes/default/icons/LICENSE", "Pawe\u0142"],
]);

/** The lines that hold a letter English does not have. French without accents is not seen. */
export function findAccentedLines(
  text: string,
  path: string | null = null,
): number[] {
  const author = path === null ? undefined : acceptedInFile.get(path);
  const isRefused = (word: string) => isAccented(word) && word !== author;
  return text
    .split("\n")
    .flatMap((line, index) =>
      wordsOf(line).some(isRefused) ? [index + 1] : [],
    );
}

/** A letter may be followed by its accent, as a character of its own. */
function wordsOf(line: string): string[] {
  // In code, the letter of a line break or of a tab is not a part of the word that follows it.
  const text = line.replace(/\\[nrt]/g, " ");
  return text.match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
}

function isAccented(word: string): boolean {
  return /[^A-Za-z]/.test(word) && !accepted.has(word.normalize("NFC"));
}
