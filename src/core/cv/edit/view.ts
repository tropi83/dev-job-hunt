import type { Cv } from "../format.ts";

/** What the page shows after each call. */
export interface View {
  /** False when the change was refused: the page then shows the last sheet again. */
  readonly accepted: boolean;
  readonly revision: number;
  /** The draft: its texts may be empty. */
  readonly cv: Cv;
  readonly sheet: string;
  /** Null when all is in the file. */
  readonly problem: ShownProblem | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export interface ShownProblem {
  readonly name: string;
  readonly message: string;
  /** The fields to put right. */
  readonly fields: readonly string[];
  /** Whether the version of the file can take the place of the draft. */
  readonly canTake: boolean;
}

/** What the page receives once, when it opens. */
export interface Opening extends View {
  /** The whole page of the sheet, with its fonts. */
  readonly html: string;
  readonly plainKeys: readonly string[];
  readonly words: EditorWords;
}

/** The texts of the page. */
export interface EditorWords {
  readonly title: string;
  readonly saved: string;
  readonly saving: string;
  readonly notSaved: string;
  readonly failed: string;
  readonly stopped: string;
  readonly undo: string;
  readonly redo: string;
  readonly bold: string;
  readonly keep: string;
  readonly take: string;
  readonly retry: string;
  /** The name of a field, by its key, or by the type of its part and its key. */
  readonly names: Readonly<Record<string, string>>;
}

/** The fields that the format keeps without bold nor break. */
export const plainKeys: readonly string[] = [
  "firstName",
  "lastName",
  "label",
  "title",
  "contactsTitle",
  "dates",
];
