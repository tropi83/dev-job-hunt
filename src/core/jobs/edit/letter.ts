import {
  openFileSession,
  type FileKind,
  type FileSession,
} from "../../cv/edit/file-session.ts";
import type { CvStore } from "../../cv/load-cv.ts";
import { succeed } from "../../result.ts";
import type { ApplicationEditProblem } from "./problems.ts";

/** A letter that is open: each change gives its whole text. */
export type LetterSession = FileSession<string, string, ApplicationEditProblem>;

const kind: FileKind<string, string, ApplicationEditProblem> = {
  read: (content) => succeed(linesOf(content ?? "")),
  write: (text) => text,
  finish: succeed,
  change: (_, text) => linesOf(text),
  // The page sends the text at each pause: one of them is enough to take back.
  typedIn: () => null,
  changedElsewhere: () => ({
    name: "application-changed-elsewhere",
    file: "letter.txt",
    refused: null,
  }),
};

/** Opens the letter of an application, whose name has been checked. Without a file, it is empty. */
export async function openLetter(
  name: string,
  { disk, paths }: CvStore,
): Promise<LetterSession> {
  const path = paths.letter(name);
  const content = await disk.readText(path);
  const value = linesOf(content ?? "");
  return openFileSession({ disk, path, content, value }, kind);
}

/** With the line breaks of a text that a browser gives. */
function linesOf(content: string): string {
  return content.replace(/^\ufeff/u, "").replace(/\r\n?/gu, "\n");
}
