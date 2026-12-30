// A string ends with its line, closed or not: what follows is read by Chrome too.
const stringOrComment =
  /"[^"\n\r\f]*(?:"|$|(?=[\n\r\f]))|'[^'\n\r\f]*(?:'|$|(?=[\n\r\f]))|\/\*[\s\S]*?(?:\*\/|$)/gu;

const refusedWords = [
  "\\", // It can write any of the others in disguise.
  "url(",
  "image-set(",
  "@import",
  "@font-face",
  "</style",
];

/**
 * What a style sheet may not hold, or null. A theme changes the look: it adds no text, and loads
 * nothing. It is a first barrier: the requests are blocked and the text of the PDF is compared too.
 */
export function findRefused(css: string): string | null {
  const code = css
    .replace(stringOrComment, (it) => (it.startsWith("/*") ? " " : it))
    .toLowerCase();
  const word = refusedWords.find((it) => code.includes(it));
  if (word !== undefined) return word;
  const contents = code.matchAll(/(?<![-\w])content\s*:([^;}]*)/gu);
  return [...contents].every(([, value = ""]) => addsNoText(value))
    ? null
    : "content";
}

/** An empty string draws a shape. */
function addsNoText(value: string): boolean {
  return /^\s*(?:""|''|none)\s*(?:!\s*important\s*)?$/u.test(value);
}
