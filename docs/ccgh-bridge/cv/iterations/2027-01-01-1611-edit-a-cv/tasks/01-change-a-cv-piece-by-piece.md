---
title: Change a CV piece by piece
order: 1
issue: 91
github:
  state: closed
  pr: 97
  merged_at: 2027-01-01T17:08:55Z
  synced_at: 2027-01-01T17:29:11.812Z
---

# Change a CV piece by piece

The editor never receives a whole CV from the page: it receives one change at a time, such as a new text, or an item that moves. This task
says which changes exist and what each one gives, without any disk nor browser. It also cleans what a browser writes in a text, and turns a
CV that is being written, with its empty texts, into one that the other commands accept.

The format decides what is possible. A change that would give something else than a CV is refused, so the page cannot break the file, and no
list of the fields has to follow the format by hand.

**Files**

- Create: `src/core/cv/edit/blanks.ts`, `src/core/cv/edit/clean-text.ts`, `src/core/cv/edit/change-cv.ts`
- Modify: `src/core/json.ts`
- Test: `src/core/cv/edit/clean-text.test.ts`, `src/core/cv/edit/change-cv.test.ts`

**Interfaces**

- Consumes, from `src/core/cv/format.ts`: `cvFormat`, `Cv`, `Section`, `Text`. From `src/core/cv/read-cv.ts`: `readCv`.
- Produces, in `src/core/cv/edit/change-cv.ts`: `changeFormat`, the zod format of a change; `Change`, its type, which is one of
  `{ do: "set", field, value }`, `{ do: "add", list, at?, type? }`, `{ do: "move", list, from, to }` and `{ do: "remove", field }`;
  `changeCv(draft: Cv, change: Change): Cv | null`, null when the change is refused; `finishCv(draft: Cv): Result<Cv, CvProblem>`, the CV to
  write in the file.
- Produces, in `src/core/cv/edit/blanks.ts`: `blankSections`, a new part of each type, and `sectionTypes`.
- Produces, in `src/core/json.ts`: `fieldKeys(field)`, which reads the paths that `fieldPath` writes.

A **draft** is a `Cv` whose texts may be empty. An empty text is shown on the sheet to be filled, and never written in the file.

- [ ] **Write the failing test**

Create `src/core/cv/edit/clean-text.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleCv } from "../example.ts";
import type { Text } from "../format.ts";
import { cleanText } from "./clean-text.ts";

const noBreak = "\u00a0";

test("pieces of the same look become one, and a plain one becomes a string", () => {
  assert.equal(cleanText(["Wrote ", "the tests"]), "Wrote the tests");
  assert.deepEqual(cleanText([{ bold: "Wr" }, { bold: "ote" }, " it"]), [
    { bold: "Wrote" },
    " it",
  ]);
});

test("the spaces at the ends of bold go outside it", () => {
  assert.deepEqual(cleanText(["From", { bold: " 12 to 3 " }, "minutes"]), [
    "From ",
    { bold: "12 to 3" },
    " minutes",
  ]);
});

test("spaces at the ends go, and several become one", () => {
  assert.equal(cleanText(`${noBreak}one${noBreak} two \n three  `), "one two three");
  assert.deepEqual(cleanText(["one ", { bold: " two" }]), [
    "one ",
    { bold: "two" },
  ]);
});

test("a no-break space that is alone between two words stays", () => {
  assert.equal(cleanText(`10${noBreak}years`), `10${noBreak}years`);
});

test("a break stays between two lines, and goes at the ends", () => {
  const text: Text = [
    { break: true },
    "one ",
    { break: true },
    " two",
    { break: true },
  ];
  assert.deepEqual(cleanText(text), ["one", { break: true }, "two"]);
});

test("without any letter, a text is empty", () => {
  const empty: Text[] = ["", " ", noBreak, [], [" ", { break: true }]];
  for (const text of empty) assert.equal(cleanText(text), "");
});

test("the texts of the example are clean already", () => {
  const texts = exampleCv.sections.flatMap((section) =>
    section.type === "work"
      ? section.items.flatMap(({ highlights = [] }) => highlights)
      : [],
  );
  assert.ok(texts.length > 2);
  assert.deepEqual(texts.map(cleanText), texts);
});
```

Create `src/core/cv/edit/change-cv.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleCv } from "../example.ts";
import type { Cv, Section } from "../format.ts";
import { blankSections, sectionTypes } from "./blanks.ts";
import {
  changeCv,
  changeFormat,
  finishCv,
  type Change,
} from "./change-cv.ts";

function changed(change: Change, cv: Cv = exampleCv): Cv {
  const result = changeCv(cv, change);
  assert.ok(result, JSON.stringify(change));
  return result;
}

function sectionOf<T extends Section["type"]>(cv: Cv, type: T) {
  const section = cv.sections.find((it) => it.type === type);
  assert.ok(section, type);
  return section as Extract<Section, { type: T }>;
}

const wrongFields = (cv: Cv) => {
  const finished = finishCv(cv);
  if (finished.ok) return [];
  return "fields" in finished.problem ? finished.problem.fields : null;
};

test("a text is replaced, cleaned, and the draft before is left as it was", () => {
  const before = structuredClone(exampleCv);
  const cv = changed({
    do: "set",
    field: "sections[1].items[0].highlights[1]",
    value: ["Wrote ", { bold: "every " }, "test"],
  });
  assert.deepEqual(sectionOf(cv, "work").items[0]?.highlights?.[1], [
    "Wrote ",
    { bold: "every" },
    " test",
  ]);
  assert.deepEqual(exampleCv, before);
});

test("an optional field that misses is added, and a number is accepted where the format has one", () => {
  const url = "https://workshop.example.com/";
  const field = "sections[1].items[0].url";
  const cv = changed({ do: "set", field, value: url });
  assert.equal(sectionOf(cv, "work").items[0]?.url, url);
  assert.equal(changed({ do: "set", field: "scale", value: 0.9 }).scale, 0.9);
});

test("what is typed wrong is kept in the draft, and its field is named", () => {
  const field = "sections[1].items[0].url";
  const cv = changed({ do: "set", field, value: "not an address" });
  assert.deepEqual(wrongFields(cv), [field]);
});

test("a change that the format does not know is refused", () => {
  const refused: Change[] = [
    { do: "set", field: "basics.age", value: "40" },
    { do: "set", field: "basics", value: "Camille" },
    { do: "set", field: "basics.label", value: ["a ", { bold: "b" }] },
    { do: "set", field: "sections[1].items[9].position", value: "a" },
    { do: "set", field: "sections[1].items[0].highlights", value: "a" },
    { do: "set", field: "sections[0].type", value: "work" },
    { do: "set", field: "scale", value: 9 },
    { do: "set", field: "theme", value: "other" },
    { do: "set", field: "version", value: 2 },
    { do: "set", field: "__proto__.label", value: "a" },
    { do: "set", field: "constructor", value: "a" },
    { do: "set", field: "", value: "a" },
    { do: "add", list: "sections" },
    { do: "add", list: "sections", type: "work" },
    { do: "add", list: "basics.summary" },
    { do: "add", list: "basics.label" },
    { do: "add", list: "basics.highlights" },
    { do: "add", list: "sections[1].items", at: 9 },
    { do: "move", list: "sections[1].items", from: 0, to: 2 },
    { do: "move", list: "sections[1].items[0].highlights[0]", from: 0, to: 1 },
    { do: "remove", field: "basics.firstName" },
    { do: "remove", field: "basics.contacts" },
    { do: "remove", field: "scale" },
    { do: "remove", field: "sections[1].items[0].position" },
    { do: "remove", field: "sections[1].items[0].url" },
  ];
  for (const change of refused) {
    assert.equal(changeCv(exampleCv, change), null, JSON.stringify(change));
  }
});

test("a change that is not one is refused before it is read", () => {
  for (const change of [
    null,
    { do: "erase", field: "basics" },
    { do: "set", field: "basics.label" },
    { do: "set", field: "basics.label", value: "a", more: 1 },
    { do: "move", list: "sections", from: -1, to: 0 },
    { do: "add", list: "sections", type: "hobbies" },
  ]) {
    assert.equal(changeFormat.safeParse(change).success, false);
  }
});

test("a new line goes where it is asked, or at the end", () => {
  const list = "sections[7].lines";
  const line = (at?: number) =>
    sectionOf(
      changed({ do: "add", list, ...(at === undefined ? {} : { at }) }),
      "other",
    ).lines;
  const [first, second] = sectionOf(exampleCv, "other").lines;
  assert.deepEqual(line(1), [first, "", second]);
  assert.deepEqual(line(), [first, second, ""]);
});

test("a list that the item does not have yet is made with its first line", () => {
  const cv = changed({ do: "add", list: "sections[3].items[1].lines" });
  assert.deepEqual(sectionOf(cv, "education").items[1]?.lines, [""]);
});

test("a new education goes in the column of the one before it", () => {
  const cv = changed({ do: "add", list: "sections[3].items", at: 2 });
  assert.equal(sectionOf(cv, "education").items[2]?.column, 2);
});

test("each part can be added to a CV without any, and names what has to be filled", () => {
  const empty: Cv = { ...exampleCv, sections: [] };
  const required: Record<Section["type"], string[]> = {
    skills: ["title", "items[0].name"],
    work: ["title", "items[0].position"],
    projects: ["title", "items[0].name"],
    education: ["title", "items[0].studyType"],
    certificates: ["title", "items[0].name"],
    languages: ["title", "items[0].language"],
    interests: ["title", "items[0].name"],
    other: ["title", "lines"],
  };
  for (const type of sectionTypes) {
    const cv = changed({ do: "add", list: "sections", type }, empty);
    assert.deepEqual(cv.sections, [blankSections[type]]);
    assert.deepEqual(
      wrongFields(cv),
      required[type].map((field) => `sections[0].${field}`),
    );
  }
});

test("the profile comes back once it is removed", () => {
  const without = changed({ do: "remove", field: "basics.summary" });
  assert.equal("summary" in without.basics, false);
  const cv = changed({ do: "add", list: "basics.summary" }, without);
  assert.deepEqual(wrongFields(cv), [
    "basics.summary.title",
    "basics.summary.text",
  ]);
});

test("a contact is added, moved and removed, down to the last one", () => {
  const list = "basics.contacts";
  let cv = changed({ do: "add", list, at: 0 });
  assert.deepEqual(cv.basics.contacts[0], { type: "email", text: "" });
  assert.deepEqual(wrongFields(cv), ["basics.contacts[0].text"]);
  cv = changed({ do: "move", list, from: 0, to: 3 }, cv);
  assert.equal(cv.basics.contacts[3]?.text, "");
  for (let left = 4; left > 0; left--) {
    cv = changed({ do: "remove", field: `${list}[0]` }, cv);
  }
  assert.deepEqual(cv.basics.contacts, []);
  assert.ok(finishCv(cv).ok);
});

test("a part moves with all it holds", () => {
  const cv = changed({ do: "move", list: "sections", from: 1, to: 0 });
  assert.deepEqual(
    cv.sections.slice(0, 3).map(({ type }) => type),
    ["work", "skills", "projects"],
  );
  assert.deepEqual(sectionOf(cv, "work"), sectionOf(exampleCv, "work"));
});

test("a list goes with its last line, and a part with its last item", () => {
  const project = changed({
    do: "remove",
    field: "sections[2].items[0].highlights[0]",
  });
  assert.equal(
    "highlights" in (sectionOf(project, "projects").items[0] ?? {}),
    false,
  );
  const cv = changed({ do: "remove", field: "sections[2].items[0]" });
  assert.ok(cv.sections.every(({ type }) => type !== "projects"));
  const line = { do: "remove", field: "sections[7].lines[0]" } as const;
  const other = changed(line, changed(line));
  assert.ok(other.sections.every(({ type }) => type !== "other"));
});

test("the file holds no empty text, and a required one is named", () => {
  let cv = changed({ do: "add", list: "sections[1].items", at: 0 });
  assert.deepEqual(wrongFields(cv), ["sections[1].items[0].position"]);
  const field = "sections[1].items[0].position";
  cv = changed({ do: "set", field, value: "Tester" }, cv);
  cv = changed({ do: "set", field: "basics.contactsTitle", value: " " }, cv);
  const finished = finishCv(cv);
  assert.ok(finished.ok);
  assert.deepEqual(sectionOf(finished.value, "work").items[0], {
    position: "Tester",
  });
  assert.equal("contactsTitle" in finished.value.basics, false);
});

test("a CV that nobody changed is finished as it is", () => {
  assert.deepEqual(finishCv(exampleCv), { ok: true, value: exampleCv });
});
```

- [ ] **Run it to verify it fails**

```
node --test "src/core/cv/edit/*.test.ts"
```

Expected: both files fail, because their modules do not exist.

- [ ] **Write the implementation**

Create `src/core/cv/edit/clean-text.ts`:

```ts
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
```

Create `src/core/cv/edit/blanks.ts`:

```ts
import type { Section } from "../format.ts";

type SectionOf<T extends Section["type"]> = Extract<Section, { type: T }>;

/** A new part, with one item to fill. Its empty texts are shown, and never written in the file. */
export const blankSections: {
  readonly [T in Section["type"]]: SectionOf<T>;
} = {
  skills: {
    type: "skills",
    title: "",
    items: [{ name: "", keywords: [""] }],
  },
  work: {
    type: "work",
    title: "",
    items: [
      { dates: "", position: "", name: "", location: "", highlights: [""] },
    ],
  },
  projects: {
    type: "projects",
    title: "",
    items: [{ dates: "", name: "", description: "", highlights: [""] }],
  },
  education: {
    type: "education",
    title: "",
    items: [{ dates: "", studyType: "", institution: "", lines: [""] }],
  },
  certificates: {
    type: "certificates",
    title: "",
    items: [{ dates: "", name: "", issuer: "" }],
  },
  languages: {
    type: "languages",
    title: "",
    items: [{ language: "", fluency: "" }],
  },
  interests: { type: "interests", title: "", items: [{ name: "" }] },
  other: { type: "other", title: "", lines: [""] },
};

export const sectionTypes = Object.keys(blankSections) as Section["type"][];
```

Create `src/core/cv/edit/change-cv.ts`:

```ts
import { z } from "zod";
import { fieldKeys } from "../../json.ts";
import type { Result } from "../../result.ts";
import { cvFormat, type Cv, type Section } from "../format.ts";
import type { CvProblem } from "../problems.ts";
import { readCv } from "../read-cv.ts";
import { blankSections, sectionTypes } from "./blanks.ts";
import { cleanText } from "./clean-text.ts";

const index = z.int().min(0);
const value = z.union([
  z.string(),
  z.number(),
  z.array(
    z.union([
      z.string(),
      z.strictObject({ bold: z.string() }),
      z.strictObject({ break: z.literal(true) }),
    ]),
  ),
]);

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

/** What the editor keeps as it is. */
const fixedFields = /^(?:version|theme|from|sections\[\d+\]\.type)$/u;

/**
 * The draft after a change, or null when it is refused. A draft is a CV whose texts may be empty, or
 * wrong where somebody types an address or a date: `finishCv` says which.
 */
export function changeCv(draft: Cv, change: Change): Cv | null {
  const cv = structuredClone(draft);
  return makeChange(cv, change) && isPossible(cv) ? cv : null;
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

const listNames = /(?:^|\.)(?:contacts|sections|items|keywords|highlights|lines)$/u;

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
```

In `src/core/json.ts`, replace:

```ts
export function fieldPath(path: readonly PropertyKey[]): string {
```

with:

```ts
/** The keys of a path that `fieldPath` wrote, or null when it is not one. */
export function fieldKeys(field: string): (string | number)[] | null {
  if (!/^[a-zA-Z]+(?:\[\d{1,4}\]|\.[a-zA-Z]+)*$/u.test(field)) return null;
  const keys = field.match(/[a-zA-Z]+|\d+/gu) ?? [];
  return keys.map((key) => (/^\d/u.test(key) ? Number(key) : key));
}

export function fieldPath(path: readonly PropertyKey[]): string {
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/cv/edit/*.test.ts"
pnpm run format
git add src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Change a CV piece by piece"
```
