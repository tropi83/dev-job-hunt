import type { Section } from "../format.ts";

/** What a CV holds several of, with fields of its own. */
export type ItemKind = "contact" | Exclude<Section["type"], "other">;

export interface ItemFields {
  /** Written on the sheet, in this order. */
  readonly shown: readonly string[];
  /** Only in the panel. */
  readonly hidden: readonly string[];
}

const dates = ["startDate", "endDate"];

/** A test compares them with the format, so that a new field is not forgotten. */
export const itemFields: Readonly<Record<ItemKind, ItemFields>> = {
  contact: { shown: ["text"], hidden: ["type", "url"] },
  skills: { shown: ["name", "keywords"], hidden: [] },
  work: {
    shown: ["dates", "position", "name", "location", "highlights"],
    hidden: ["url", ...dates],
  },
  projects: {
    shown: ["dates", "name", "description", "highlights"],
    hidden: ["url", ...dates],
  },
  education: {
    shown: ["dates", "studyType", "institution", "lines"],
    hidden: ["column", "url", ...dates],
  },
  certificates: {
    shown: ["dates", "name", "issuer"],
    hidden: ["url", ...dates],
  },
  languages: { shown: ["language", "fluency"], hidden: [] },
  interests: { shown: ["name"], hidden: [] },
};

/** Those of the CV itself that are in the panel. */
export const panelFields = ["language", "basics.contactsTitle"] as const;
