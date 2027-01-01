import type { ContactType, Cv, Section } from "../format.ts";
import type { ItemFields, ItemKind } from "./item-fields.ts";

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

/** What the page says of the length, or of an export. */
export interface Report {
  readonly isRight: boolean;
  readonly message: string;
  /** The fields to put right. */
  readonly fields: readonly string[];
}

/** What the page receives once, when it opens. */
export interface Opening extends View {
  /** The whole page of the sheet, with its fonts. */
  readonly html: string;
  readonly plainKeys: readonly string[];
  readonly itemFields: Readonly<Record<ItemKind, ItemFields>>;
  readonly panelFields: readonly string[];
  readonly scales: { readonly smallest: number; readonly largest: number };
  readonly contactTypes: readonly ContactType[];
  readonly sectionTypes: readonly Section["type"][];
  readonly words: EditorWords;
  /** Whether it was opened from an application, to which it goes back. */
  readonly isOfApplication: boolean;
}

/** The texts of the page. */
export interface EditorWords {
  readonly title: string;
  /** What the page of a CV says when it was opened from an application. */
  readonly shared: string;
  readonly back: string;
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
  readonly up: string;
  readonly down: string;
  readonly add: string;
  readonly remove: string;
  /** The titles of the panel. */
  readonly selected: string;
  readonly missing: string;
  readonly document: string;
  readonly page: string;
  readonly size: string;
  readonly fit: string;
  readonly export: string;
  readonly exporting: string;
  /** One item, by its kind. */
  readonly kinds: Readonly<Record<ItemKind, string>>;
  readonly parts: Readonly<Record<Section["type"] | "summary", string>>;
  readonly contactTypes: Readonly<Record<ContactType, string>>;
  readonly columns: readonly [string, string];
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
