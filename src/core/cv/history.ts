import type { ThemeFiles } from "../theme/theme.ts";
import type { Cv } from "./format.ts";

type Identity = Pick<Cv["basics"], "firstName" | "lastName" | "label">;

/** The folder of an export. In the order of the names, it is in the order of time. */
export function folderName(date: Date, name: string, label: string): string {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(two)
    .join("");
  return [dayOf(date), time, name, slug([label])].filter(Boolean).join("_");
}

/** The date of the machine, such as 2027-01-04. The one of UTC may be the day before or after. */
export function dayOf(date: Date): string {
  return [
    String(date.getFullYear()),
    two(date.getMonth() + 1),
    two(date.getDate()),
  ].join("-");
}

function two(value: number): string {
  return String(value).padStart(2, "0");
}

/** The name that the person who receives the CV sees. */
export function pdfName({ firstName, lastName, label }: Identity): string {
  const words = ["CV", ...[firstName, lastName, label].flatMap(asciiWords)];
  return `${cut(words.join("_"), 100)}.pdf`;
}

export function jsonName({ firstName, lastName }: Identity): string {
  return `${["cv", slug([lastName, firstName])].filter(Boolean).join("-")}.json`;
}

/**
 * Says whether two themes are the same. It is the SHA-256 of a list with the one of each file and
 * its path, in the order of the paths, as the command sha256sum writes it.
 */
export async function fingerprint(files: ThemeFiles): Promise<string> {
  const lines = await Promise.all(
    [...files.keys()]
      .sort()
      .map(
        async (path) =>
          `${await sha256(files.get(path) ?? new Uint8Array())}  ${path}\n`,
      ),
  );
  return await sha256(new TextEncoder().encode(lines.join("")));
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return new Uint8Array(digest).toHex();
}

function slug(texts: readonly string[]): string {
  return cut(texts.flatMap(asciiWords).join("-").toLowerCase(), 60);
}

/** Letters without accents and digits: every system and every form on a site accept them. */
function asciiWords(text: string): string[] {
  const letters: Readonly<Record<string, string>> = {
    "\u0153": "oe",
    "\u0152": "OE",
    "\u00e6": "ae",
    "\u00c6": "AE",
    "\u00df": "ss",
  };
  return text
    .replace(/[\u0153\u0152\u00e6\u00c6\u00df]/gu, (it) => letters[it] ?? it)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^A-Za-z\d]+/u)
    .filter(Boolean);
}

function cut(text: string, longest: number): string {
  return text.slice(0, longest).replace(/[-_]+$/u, "");
}
