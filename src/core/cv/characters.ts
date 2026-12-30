import type { Font } from "../theme/font.ts";
import type { Leaf } from "./html.ts";

/**
 * The fields with a character that one of the fonts does not have. Chrome would draw it with a
 * font of the machine, and the PDF would change from one computer to another.
 */
export function findUnsupported(
  texts: readonly Leaf[],
  fonts: readonly Font[],
): string[] {
  const isKnown = (character: string) => {
    const code = character.codePointAt(0) ?? 0;
    return fonts.every(({ characters }) => characters.has(code));
  };
  const fields = texts
    .filter(({ text }) => !Array.from(text).every(isKnown))
    .map(({ field }) => field);
  return [...new Set(fields)];
}
