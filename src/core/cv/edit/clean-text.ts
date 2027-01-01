import type { Text } from "../format.ts";

type Piece = Exclude<Text, string>[number];

interface Letter {
  text: string;
  bold: boolean;
}

const lineBreak = "\n";
const isSpace = ({ text }: Letter) => text !== lineBreak && /\s/u.test(text);

/**
 * A text as the file keeps it, from what a browser made of it: one piece for each look, no space
 * at the ends nor at the ends of bold, and one space at a time. Chrome writes a no-break space in
 * place of the second one and of the last one: only one that is alone between two words is meant.
 */
export function cleanText(text: Text): Text {
  const letters: Letter[] = [];
  for (const letter of lettersOf(text)) {
    const last = letters.at(-1);
    const startsLine = last === undefined || last.text === lineBreak;
    if (isSpace(letter)) {
      if (startsLine) continue;
      if (isSpace(last)) {
        last.text = " ";
        continue;
      }
    }
    if (letter.text === lineBreak) {
      if (last === undefined) continue;
      if (isSpace(last)) letters.pop();
    }
    letters.push(letter);
  }
  while (/^\s$/u.test(letters.at(-1)?.text ?? "")) letters.pop();
  letters.forEach((letter, index) => {
    if (!isSpace(letter)) return;
    const isInBold = (it?: Letter) => it?.bold === true;
    letter.bold = isInBold(letters[index - 1]) && isInBold(letters[index + 1]);
  });
  const pieces = piecesOf(letters);
  const [first = "", ...others] = pieces;
  return typeof first === "string" && others.length === 0 ? first : pieces;
}

function lettersOf(text: Text): Letter[] {
  const pieces = typeof text === "string" ? [text] : text;
  return pieces.flatMap((piece) => {
    if (typeof piece === "object" && "break" in piece) {
      return [{ text: lineBreak, bold: false }];
    }
    const bold = typeof piece === "object";
    const letters = (bold ? piece.bold : piece).replace(/[\t\n\r]/gu, " ");
    return Array.from(letters, (it) => ({ text: it, bold }));
  });
}

function piecesOf(letters: readonly Letter[]): Piece[] {
  const runs: Letter[] = [];
  for (const { text, bold } of letters) {
    const run = runs.at(-1);
    const continues =
      run?.bold === bold && run.text !== lineBreak && text !== lineBreak;
    if (continues) run.text += text;
    else runs.push({ text, bold });
  }
  return runs.map(({ text, bold }) => {
    if (text === lineBreak) return { break: true };
    return bold ? { bold: text } : text;
  });
}
