import { z } from "zod";
import { fieldKeys } from "../../json.ts";
import type { Result } from "../../result.ts";
import { cvFormat, type Cv, type Section } from "../format.ts";
import type { CvProblem } from "../problems.ts";
import { readCv } from "../read-cv.ts";
import { blankSections, sectionTypes } from "./blanks.ts";
import { cleanText } from "./clean-text.ts";

const index = z.int().min(0);

/** A text as a page sends it: `cleanText` puts it right. */
export const writtenText = z.union([
  z.string(),
  z.array(
    z.union([
      z.string(),
      z.strictObject({ bold: z.string() }),
      z.strictObject({ break: z.literal(true) }),
    ]),
  ),
]);

const value = z.union([writtenText, z.number()]);

/** One change of a CV, as the page asks for it. Fields are written as `fieldPath` writes them. */
export const changeFormat = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("set"), field: z.string(), value }),
  z.strictObject({
    do: z.literal("add"),
    list: z.string(),
    /** At the end without it. */
    at: index.optional(),
    /** For a part only. */
    type: z.enum(sectionTypes).optional(),
  }),
  z.strictObject({
    do: z.literal("move"),
    list: z.string(),
    from: index,
    to: index,
  }),
  z.strictObject({ do: z.literal("remove"), field: z.string() }),
]);

export type Change = z.output<typeof changeFormat>;

/** Only the program asks for it: a whole value in a field. */
export interface Put {
  readonly do: "put";
  readonly field: string;
  readonly value: unknown;
}

/** What the editor keeps as it is. */
const fixedFields = /^(?:version|theme|from|sections\[\d+\]\.type)$/u;

/**
 * The draft after a change, or null when it is refused. A draft is a CV whose texts may be empty, or
 * wrong where somebody types an address or a date: `finishCv` says which.
 */
export function changeCv(draft: Cv, change: Change | Put): Cv | null {
  if (change.do === "put") return putIn(draft, change.field, change.value);
  const cv = structuredClone(draft);
  return makeChange(cv, change) && isPossible(cv) ? cv : null;
}

/** The draft with this value in a field, as it is, or null when it has no place for it. */
export function putIn(draft: Cv, field: string, value: unknown): Cv | null {
  const cv = structuredClone(draft);
  const place = placeOf(cv, field);
  if (place === null) return null;
  place.parent[place.key] = structuredClone(value);
  return isPossible(cv) ? cv : null;
}

/** The draft with one more item in a list, which is made when it is not there. */
export function insertIn(
  draft: Cv,
  { list: field, at }: { readonly list: string; readonly at: number },
  value: unknown,
): Cv | null {
  const cv = structuredClone(draft);
  const list = listAt(cv, field) ?? newListAt(cv, field);
  if (list === null || at > list.length) return null;
  list.splice(at, 0, structuredClone(value));
  return isPossible(cv) ? cv : null;
}

/** The CV to write in the file, without its empty texts. The fields of a problem are those of the draft. */
export function finishCv(draft: Cv): Result<Cv, CvProblem> {
  // Only texts leave a list: the numbers of the items, which the fields hold, do not change.
  return readCv(JSON.stringify(withoutBlanks(draft)));
}

function makeChange(cv: Cv, change: Change): boolean {
  switch (change.do) {
    case "set": {
      const place = placeOf(cv, change.field);
      if (place === null || fixedFields.test(change.field)) return false;
      place.parent[place.key] =
        typeof change.value === "number"
          ? change.value
          : cleanText(change.value);
      return true;
    }
    case "add":
      return change.list === "basics.summary"
        ? addSummary(cv)
        : addTo(cv, change);
    case "move": {
      const list = listAt(cv, change.list);
      if (list === null) return false;
      const [item] = list.slice(change.from, change.from + 1);
      if (item === undefined || change.to >= list.length) return false;
      list.splice(change.from, 1);
      list.splice(change.to, 0, item);
      return true;
    }
    case "remove":
      return remove(cv, change.field);
  }
}

function addSummary({ basics }: Cv): boolean {
  if (basics.summary !== undefined) return false;
  basics.summary = { title: "", text: "" };
  return true;
}

function addTo(
  cv: Cv,
  { list: field, at, type }: Extract<Change, { do: "add" }>,
): boolean {
  const list = listAt(cv, field) ?? newListAt(cv, field);
  const position = at ?? list?.length ?? 0;
  if (list === null || position > list.length) return false;
  if (field === "sections") {
    if (type === undefined || cv.sections.some((it) => it.type === type)) {
      return false;
    }
    list.splice(position, 0, structuredClone(blankSections[type]));
    return true;
  }
  const item = blankFor(cv, field);
  const before = list[position - 1];
  // A new education stays in the column where it is asked.
  if (isKeyed(item) && isKeyed(before) && before.column !== undefined) {
    item.column = before.column;
  }
  list.splice(position, 0, item);
  return true;
}

/** What a list holds once something is added to it. */
function blankFor(cv: Cv, field: string): unknown {
  if (field === "basics.contacts") return { type: "email", text: "" };
  if (!field.endsWith(".items")) return "";
  const section = placeOf(cv, field)?.parent as Section | undefined;
  if (section === undefined) return undefined;
  const blank = blankSections[section.type];
  return "items" in blank ? structuredClone(blank.items[0]) : undefined;
}

function remove(cv: Cv, field: string): boolean {
  const place = placeOf(cv, field);
  if (place === null || fixedFields.test(field) || field === "scale") {
    return false;
  }
  const { parent, key } = place;
  if (!Object.hasOwn(parent, key)) return false;
  if (typeof key === "string") return Reflect.deleteProperty(parent, key);
  const list = field.replace(/\[\d+\]$/u, "");
  const items = listAt(cv, list);
  items?.splice(key, 1);
  const mayBeEmpty = list === "basics.contacts" || list === "sections";
  if (items === null || items.length > 0 || mayBeEmpty) return items !== null;
  // The format refuses an empty list. A part without it is nothing.
  const isWholePart = /^sections\[\d+\]\.\w+$/u.test(list);
  return remove(cv, isWholePart ? list.replace(/\.\w+$/u, "") : list);
}

type Keyed = Record<string | number, unknown>;

interface Place {
  readonly parent: Keyed;
  readonly key: string | number;
}

/** Where a field is, or would be. Null when what has to hold it does not exist. */
function placeOf(cv: Cv, field: string): Place | null {
  const keys = fieldKeys(field);
  const key = keys?.at(-1);
  if (keys === null || key === undefined) return null;
  let parent: unknown = cv;
  for (const it of keys.slice(0, -1)) {
    const isThere = isKeyed(parent) && Object.hasOwn(parent, it);
    parent = isThere ? (parent as Keyed)[it] : undefined;
  }
  if (!isKeyed(parent)) return null;
  const isInList = typeof key === "number";
  if (Array.isArray(parent) !== isInList) return null;
  return isInList && !Object.hasOwn(parent, key) ? null : { parent, key };
}

const listNames =
  /(?:^|\.)(?:contacts|sections|items|keywords|highlights|lines)$/u;

function listAt(cv: Cv, field: string): unknown[] | null {
  const place = listNames.test(field) ? placeOf(cv, field) : null;
  const list = place?.parent[place.key];
  return Array.isArray(list) ? (list as unknown[]) : null;
}

/** Makes the list of an item that has none yet. */
function newListAt(cv: Cv, field: string): unknown[] | null {
  const place = listNames.test(field) ? placeOf(cv, field) : null;
  if (place === null || Object.hasOwn(place.parent, place.key)) return null;
  const list: unknown[] = [];
  place.parent[place.key] = list;
  return list;
}

/** Whether the draft is a CV, apart from texts that are empty or still wrong. */
function isPossible(cv: Cv): boolean {
  const { error } = cvFormat.safeParse(withBlanksFilled(cv));
  return (
    error === undefined ||
    error.issues.every(
      ({ code }) => code === "custom" || code === "invalid_format",
    )
  );
}

function withBlanksFilled(it: unknown): unknown {
  if (it === "") return "-";
  if (Array.isArray(it)) return it.map(withBlanksFilled);
  return isKeyed(it) ? mapValues(it, withBlanksFilled) : it;
}

function withoutBlanks(it: unknown): unknown {
  if (Array.isArray(it)) {
    return it.filter((item) => item !== "").map(withoutBlanks);
  }
  if (!isKeyed(it)) return it;
  const filled = Object.entries(it).filter(([, item]) => !isBlank(item));
  return mapValues(Object.fromEntries(filled), withoutBlanks);
}

/** An empty text, or a list of them. */
function isBlank(it: unknown): boolean {
  return Array.isArray(it)
    ? it.length > 0 && it.every((item) => item === "")
    : it === "";
}

function mapValues(it: Keyed, map: (item: unknown) => unknown): Keyed {
  return Object.fromEntries(
    Object.entries(it).map(([key, item]) => [key, map(item)]),
  );
}

function isKeyed(it: unknown): it is Keyed {
  return typeof it === "object" && it !== null;
}
