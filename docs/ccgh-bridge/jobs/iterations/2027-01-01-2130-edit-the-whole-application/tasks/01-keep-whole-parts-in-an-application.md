---
title: Keep whole parts in an application
order: 1
issue: 123
github:
  state: closed
  pr: 131
  merged_at: 2027-01-01T22:31:27Z
  synced_at: 2027-01-02T11:47:37.107Z
---

# Keep whole parts in an application

Until now, `application.json` may only change the title, the profile, the skills and the size of its CV. This task lets it hold any part of
the sheet, written as the CV writes it, the order of these parts, and the skills that the person added. `application preview` and
`application export` follow all of it. It also gives the way back: what has to be kept in the application, from the CV and the sheet. Nothing
changes in the editor yet.

**Files**

- Modify: `src/core/cv/format.ts`, `src/core/json.ts`, `src/core/jobs/application.ts`, `src/core/jobs/adapt-cv.ts`
- Test: `src/core/jobs/application.test.ts`, `src/core/jobs/adapt-cv.test.ts`

**Interfaces**

- Consumes: nothing from another task.
- Produces, in `adapt-cv.ts`: `adaptAnyway(cv, changes): Cv` with all the fields, `changesBetween(cv, sheet): Changes`, which never gives
  `added`, and `refusedSkills(changes, cv): PlacedSkill[]`. In `json.ts`: `isSame(one, other): boolean`. In `format.ts`: `basics`,
  `sections` and `text`.

- [ ] **Write the failing test**

In `src/core/jobs/application.test.ts`, replace:

```ts
test("only the title, the profile and the skills can change", () => {
  for (const field of ["sections", "work", "education", "contacts"]) {
    assert.deepEqual(
      fieldsRefusedIn({ changes: { ...changes, [field]: [] } }),
      [`changes.${field}`],
    );
  }
});
```

with:

```ts
test("an application may hold any part of the sheet, as the CV writes it", () => {
  const { firstName, lastName, contacts } = exampleCv.basics;
  const whole = {
    ...{ firstName, lastName, contacts, contactsTitle: null, summary: null },
    sections: exampleCv.sections,
    order: ["work", "skills"],
    added: ["Invented Tool"],
  };
  const content = JSON.stringify({ ...exampleApplication, changes: whole });
  const result = readApplication(content);
  assert.ok(result.ok);
  assert.deepEqual(result.value.changes, whole);
});

test("what belongs to the CV alone cannot change", () => {
  for (const field of ["language", "theme", "version", "from", "work"]) {
    assert.deepEqual(
      fieldsRefusedIn({ changes: { ...changes, [field]: "web" } }),
      [`changes.${field}`],
    );
  }
});

test("a part is there once, and the skills in one form only", () => {
  const [skills, work] = exampleCv.sections;
  const wrong: [object, string][] = [
    [{ sections: [work, work] }, "changes.sections[1].type"],
    [{ ...changes, sections: [skills] }, "changes.skills"],
    [{ order: ["work", "work"] }, "changes.order"],
    [{ order: ["jobs"] }, "changes.order[0]"],
  ];
  for (const [change, field] of wrong) {
    assert.deepEqual(fieldsRefusedIn({ changes: change }), [field]);
  }
});
```

In `src/core/jobs/application.test.ts`, replace:

```ts
import { dataPaths } from "../cv/data-paths.ts";
```

with:

```ts
import { dataPaths } from "../cv/data-paths.ts";
import { exampleCv } from "../cv/example.ts";
```

In `src/core/jobs/adapt-cv.test.ts`, replace:

```ts
import type { Cv } from "../cv/format.ts";
import { adaptAnyway, adaptCv } from "./adapt-cv.ts";
```

with:

```ts
import type { Cv, Section } from "../cv/format.ts";
import { isSame } from "../json.ts";
import { adaptAnyway, adaptCv, changesBetween } from "./adapt-cv.ts";
import type { Changes } from "./application.ts";
```

In `src/core/jobs/adapt-cv.test.ts`, add at the end:

```ts
function partOf<T extends Section["type"]>(type: T) {
  const part = exampleCv.sections.find((it) => it.type === type);
  return (part ?? assert.fail(type)) as Extract<Section, { type: T }>;
}

const typesOf = ({ sections }: Cv) => sections.map(({ type }) => type);
const ownTypes = typesOf(exampleCv);
const work: Section = {
  ...partOf("work"),
  items: partOf("work").items.slice(0, 1),
};

test("a part of the application takes the place of the one of the CV", () => {
  const { basics, sections } = adapted({
    ...{ firstName: "Dominique", contacts: [], sections: [work] },
    contactsTitle: "Contact",
  });
  assert.deepEqual(
    [basics.firstName, basics.lastName, basics.contactsTitle],
    ["Dominique", exampleCv.basics.lastName, "Contact"],
  );
  assert.deepEqual(basics.contacts, []);
  assert.deepEqual(sections[1], work);
  assert.deepEqual(sections.toSpliced(1, 1), exampleCv.sections.toSpliced(1, 1));
});

test("a profile and a title can be left out", () => {
  const basics = { ...exampleCv.basics, contactsTitle: "Contact" };
  const changes = { summary: null, contactsTitle: null };
  const { basics: left } = adaptAnyway({ ...exampleCv, basics }, changes);
  assert.deepEqual(
    ["summary" in left, "contactsTitle" in left],
    [false, false],
  );
});

test("the order says which parts are shown, and passes over those that are gone", () => {
  const sections = exampleCv.sections.filter(({ type }) => type !== "projects");
  const cv = { ...exampleCv, sections };
  const order = ["work", "projects", "skills"] as const;
  assert.deepEqual(typesOf(adaptAnyway(cv, { order: [...order] })), [
    ...["work", "skills"],
  ]);
  // A part that the CV does not have comes at the end.
  const projects = partOf("projects");
  assert.deepEqual(typesOf(adaptAnyway(cv, { sections: [projects] })), [
    ...typesOf(cv),
    "projects",
  ]);
});

test("the changes between a CV and its sheet are those that made the sheet", () => {
  const titled = { ...partOf("skills"), title: "Tools" };
  const all: Changes[] = [
    {},
    { label, summary, skills, scale: 0.9 },
    { firstName: "Dominique", lastName: "INVENTED", summary: null },
    { contacts: [], contactsTitle: "Contact" },
    { sections: [work], order: ownTypes.toReversed() },
    { sections: [titled], order: ["skills", "work"] },
    { order: ownTypes.slice(1) },
  ];
  for (const changes of all) {
    const sheet = adaptAnyway(exampleCv, changes);
    assert.deepEqual(changesBetween(exampleCv, sheet), changes);
  }
});

test("what is the same as in the CV is not a change", () => {
  const same: Changes = {
    ...{ label: exampleCv.basics.label, scale: exampleCv.scale },
    ...{ skills: partOf("skills").items, sections: [partOf("work")] },
    order: [...ownTypes],
  };
  const sheet = adaptAnyway(exampleCv, same);
  assert.deepEqual(changesBetween(exampleCv, sheet), {});
  assert.ok(isSame({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 }));
  assert.ok(!isSame({ a: ["b", "c"] }, { a: ["c", "b"] }));
});

test("a skill that the person added is accepted, and another one is still refused", () => {
  const items = [{ name: "Tools", keywords: ["Git", "New", "Invented Tool"] }];
  const refusedIn = (changes: Changes) => {
    const result = adaptCv(exampleCv, changes);
    return result.ok ? [] : result.problem.fields;
  };
  const added = [[{ bold: "new" }]];
  assert.deepEqual(refusedIn({ skills: items, added }), [
    "changes.skills[0].keywords[2]",
  ]);
  const part: Section = { type: "skills", title: "My tools", items };
  assert.deepEqual(refusedIn({ sections: [work, part], added }), [
    "changes.sections[1].items[0].keywords[2]",
  ]);
  const both = [...added, "Invented Tool"];
  assert.deepEqual(refusedIn({ skills: items, added: both }), []);
});

test("skills without a title are never drawn without a word", () => {
  const sections = exampleCv.sections.filter(({ type }) => type !== "skills");
  const cv = { ...exampleCv, sections };
  const changes = { skills: [{ name: "Git" }], added: ["Git"] };
  assert.ok(!adaptCv(cv, changes).ok);
  // The editor shows them, and asks for the title.
  assert.deepEqual(adaptAnyway(cv, changes).sections.at(-1), {
    ...{ type: "skills", title: "", items: [{ name: "Git" }] },
  });
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/application.test.ts src/core/jobs/adapt-cv.test.ts
```

The fields are refused by the format, and `changesBetween` does not exist.

- [ ] **Write the implementation**

In `src/core/json.ts`, add at the end:

```ts
/** Whether two contents of a JSON file are the same, whatever the order of their keys. */
export function isSame(one: unknown, other: unknown): boolean {
  return JSON.stringify(inOrder(one)) === JSON.stringify(inOrder(other));
}

function inOrder(it: unknown): unknown {
  if (Array.isArray(it)) return it.map(inOrder);
  if (typeof it !== "object" || it === null) return it;
  const entries = Object.entries(it).toSorted(([a], [b]) => (a < b ? -1 : 1));
  return Object.fromEntries(entries.map(([key, own]) => [key, inOrder(own)]));
}
```

In `src/core/cv/format.ts`, replace:

```ts
const text = z.union([
```

with:

```ts
export const text = z.union([
```

In `src/core/cv/format.ts`, replace:

```ts
/** What a section of skills holds. An application changes it, and the profile below. */
```

with:

```ts
/** What a section of skills holds. */
```

In `src/core/cv/format.ts`, replace:

```ts
export const smallestScale = 0.5;
```

with:

```ts
export const basics = z.strictObject({
  firstName: plain,
  lastName: plain,
  label: plain,
  contactsTitle: plain.optional(),
  contacts: z.array(
    z.strictObject({
      type: z.enum(contactTypes),
      text,
      url: address.optional(),
    }),
  ),
  summary: summary.optional(),
});

/** Those of a CV, or those that an application has of its own. */
export const sections = z
  .array(anySection)
  .superRefine((sections, context) => {
    sections.forEach(({ type }, index) => {
      if (sections.findIndex((it) => it.type === type) < index) {
        context.addIssue({ code: "custom", path: [index, "type"] });
      }
    });
  });

export const smallestScale = 0.5;
```

In `src/core/cv/format.ts`, replace:

```ts
  basics: z.strictObject({
    firstName: plain,
    lastName: plain,
    label: plain,
    contactsTitle: plain.optional(),
    contacts: z.array(
      z.strictObject({
        type: z.enum(contactTypes),
        text,
        url: address.optional(),
      }),
    ),
    summary: summary.optional(),
  }),
  sections: z.array(anySection).superRefine((sections, context) => {
    sections.forEach(({ type }, index) => {
      if (sections.findIndex((it) => it.type === type) < index) {
        context.addIssue({ code: "custom", path: [index, "type"] });
      }
    });
  }),
});
```

with:

```ts
  basics,
  sections,
});
```

In `src/core/jobs/application.ts`, replace:

```ts
import { plain, scale, skillItems, summary } from "../cv/format.ts";
```

with:

```ts
import { sectionTypes } from "../cv/edit/blanks.ts";
import {
  basics,
  plain,
  scale,
  sections,
  skillItems,
  summary,
  text,
} from "../cv/format.ts";
```

In `src/core/jobs/application.ts`, replace:

```ts
const applicationFormat = z.strictObject({
```

with:

```ts
/**
 * What is not the same as in the CV. Each part is there whole, as the CV writes it, and null when the
 * application leaves it out. What is not there follows the CV.
 */
const changes = z
  .strictObject({
    firstName: basics.shape.firstName.optional(),
    lastName: basics.shape.lastName.optional(),
    label: plain.optional(),
    contactsTitle: plain.nullable().optional(),
    contacts: basics.shape.contacts.optional(),
    summary: summary.nullable().optional(),
    /** The groups alone: their title is the one of the CV. */
    skills: skillItems.optional(),
    sections: sections.optional(),
    /** The parts that are shown. Without it, those of the CV, then the others. */
    order: z
      .array(z.enum(sectionTypes))
      .refine((types) => new Set(types).size === types.length)
      .optional(),
    /** Another profile may need another size to fit on the page. */
    scale: scale.optional(),
    /** The skills that the person added. The CV does not hold them, and no other one is accepted. */
    added: z.array(text).optional(),
  })
  .refine(
    ({ skills, sections = [] }) =>
      skills === undefined || !sections.some(({ type }) => type === "skills"),
    { path: ["skills"] },
  );

const applicationFormat = z.strictObject({
```

In `src/core/jobs/application.ts`, replace:

```ts
  /** All that may differ from the CV: an experience or a date has no place here. */
  changes: z.strictObject({
    label: plain.optional(),
    summary: summary.optional(),
    skills: skillItems.optional(),
    /** Another profile may need another size to fit on the page. */
    scale: scale.optional(),
  }),
});
```

with:

```ts
  changes,
});
```

In `src/core/jobs/adapt-cv.ts`, replace all that comes before `/** A skill, and where it is:` with:

```ts
import type { Cv, Section, Text } from "../cv/format.ts";
import { fieldPath, isSame } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import type { Changes } from "./application.ts";

/** The application asks for skills that its CV does not hold, and that the person did not add. */
export interface UnknownSkills {
  readonly name: "cv-skill-unknown";
  readonly fields: readonly string[];
}

export type Skills = NonNullable<Changes["skills"]>;

/** The CV, with the changes of an application. All the rest is its own. */
export function adaptCv(cv: Cv, changes: Changes): Result<Cv, UnknownSkills> {
  const refused = refusedSkills(changes, cv);
  if (refused.length === 0) return succeed(adaptAnyway(cv, changes));
  const part = changes.sections?.findIndex(({ type }) => type === "skills");
  const list =
    changes.skills === undefined ? ["sections", part ?? 0, "items"] : ["skills"];
  const fields = refused.map(({ group, skill }) => {
    const place = skill === null ? ["name"] : ["keywords", skill];
    return fieldPath(["changes", ...list, group, ...place]);
  });
  return fail({ name: "cv-skill-unknown", fields });
}

/** The same, with the skills that are refused: the editor shows them. */
export function adaptAnyway(cv: Cv, changes: Changes): Cv {
  const { contactsTitle: ownTitle, summary: ownSummary, ...own } = cv.basics;
  const { contactsTitle = ownTitle, summary = ownSummary } = changes;
  return {
    ...cv,
    scale: changes.scale ?? cv.scale,
    basics: {
      firstName: changes.firstName ?? own.firstName,
      lastName: changes.lastName ?? own.lastName,
      label: changes.label ?? own.label,
      ...(isThere(contactsTitle) ? { contactsTitle } : {}),
      contacts: changes.contacts ?? own.contacts,
      ...(isThere(summary) ? { summary } : {}),
    },
    sections: sectionsOf(cv, changes),
  };
}

/** The other way: what an application has to hold to give this sheet. */
export function changesBetween(cv: Cv, sheet: Cv): Changes {
  const [own, now] = [cv.basics, sheet.basics];
  const typesOf = (sections: readonly Section[]) =>
    sections.map(({ type }) => type);
  const ownTypes = typesOf(cv.sections);
  const changed = sheet.sections.filter(
    (it) => !cv.sections.some((section) => isSame(section, it)),
  );
  const title = cv.sections.find(({ type }) => type === "skills")?.title;
  const skills = changed.find(
    (it) => it.type === "skills" && it.title === title,
  );
  const sections = changed.filter((it) => it !== skills);
  const others = typesOf(sections).filter((type) => !ownTypes.includes(type));
  const order = typesOf(sheet.sections);
  return {
    ...ifChanged("firstName", now.firstName, own.firstName),
    ...ifChanged("lastName", now.lastName, own.lastName),
    ...ifChanged("label", now.label, own.label),
    ...ifChanged(
      "contactsTitle",
      now.contactsTitle ?? null,
      own.contactsTitle ?? null,
    ),
    ...ifChanged("contacts", now.contacts, own.contacts),
    ...ifChanged("summary", now.summary ?? null, own.summary ?? null),
    ...(skills?.type === "skills" ? { skills: skills.items } : {}),
    ...ifChanged("sections", sections, []),
    ...ifChanged("order", order, [...ownTypes, ...others]),
    ...ifChanged("scale", sheet.scale, cv.scale),
  };
}

function ifChanged<K extends string, T>(key: K, now: T, own: T) {
  return (isSame(now, own) ? {} : { [key]: now }) as Partial<Record<K, T>>;
}

function isThere<T>(it: T | null | undefined): it is T {
  return it !== null && it !== undefined;
}

function sectionsOf(
  cv: Cv,
  { skills, sections = [], order }: Changes,
): Section[] {
  const shown = cv.sections.map((own): Section => {
    if (own.type === "skills" && skills !== undefined) {
      return { ...own, items: skills };
    }
    return sections.find(({ type }) => type === own.type) ?? own;
  });
  const others = sections.filter(
    ({ type }) => !shown.some((it) => it.type === type),
  );
  const all = [...shown, ...others];
  if (skills !== undefined && skillsOf(cv) === null) {
    // The CV lost the title of this part: it has to be written.
    all.push({ type: "skills", title: "", items: skills });
  }
  return order === undefined
    ? all
    : order.flatMap((type) => all.find((it) => it.type === type) ?? []);
}

/** The skills of an application that neither its CV nor the person gave. */
export function refusedSkills(changes: Changes, cv: Cv): PlacedSkill[] {
  const { skills, sections = [], added = [] } = changes;
  // Without their part in the CV, they have no title to be drawn under.
  if (skills !== undefined && skillsOf(cv) === null) return placed(skills);
  const part = sections.find((it) => it.type === "skills");
  const accepted = new Set(added.map(wordsOf));
  return unknownSkills(skills ?? part?.items ?? [], cv).filter(
    ({ text }) => !accepted.has(wordsOf(text)),
  );
}

```

In `src/core/jobs/adapt-cv.ts`, replace:

```ts
export function unknownSkills(skills: Skills, cv: Cv): PlacedSkill[] {
  const known = new Set(
    placed(skillsOf(cv) ?? []).map(({ text }) => wordsOf(text)),
  );
  return placed(skills).filter(({ text }) => !known.has(wordsOf(text)));
}
```

with:

```ts
/** Those that the CV does not hold. One that is being written has no word yet. */
export function unknownSkills(skills: Skills, cv: Cv): PlacedSkill[] {
  const known = new Set([
    "",
    ...placed(skillsOf(cv) ?? []).map(({ text }) => wordsOf(text)),
  ]);
  return placed(skills).filter(({ text }) => !known.has(wordsOf(text)));
}
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/application.test.ts src/core/jobs/adapt-cv.test.ts src/core/jobs/make-application.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Keep whole parts in an application"
```
