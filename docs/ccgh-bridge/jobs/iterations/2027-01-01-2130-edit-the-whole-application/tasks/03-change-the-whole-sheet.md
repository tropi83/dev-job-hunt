---
title: Change the whole sheet of an application
order: 3
issue: 125
github:
  state: closed
  pr: 133
  merged_at: 2027-01-01T22:37:30Z
  synced_at: 2027-01-02T11:47:37.107Z
---

# Change the whole sheet of an application

The program lets a page change, in an application, what it may change in a CV: any text, line, experience or part. The change is made on the
sheet by the code of the CV, then only what is not the same as in the CV is kept. A text, a part or a line that was left out can be taken
from the CV again. What the person writes among the skills is a skill that they add. The page of this task still only writes the title and
the profile: a later task opens the rest.

**Files**

- Modify: `src/core/cv/edit/change-cv.ts`, `src/core/jobs/edit/change-application.ts`, `src/core/jobs/edit/session.ts`,
  `src/core/jobs/edit/calls.ts`, `src/core/jobs/edit/view.ts`, `src/editor/page/application.js`, `src/messages/en.ts`
- Test: `src/core/jobs/edit/session.test.ts`, `src/core/jobs/edit/calls.test.ts`, `src/cli/run.test.ts`, `src/cli/main.test.ts`

**Interfaces**

- Consumes: `adaptAnyway`, `changesBetween` and `refusedSkills` of the first task; `compareSheets`, `differingParts` and `Part` of the
  second one.
- Produces: the changes `set`, `add`, `move` and `remove` of a CV, and `restore` (`what`, a `Part`), `restoreText` (`field` on the sheet) and
  `putBack` (`field` in the CV); `keepChanges(cv, sheet, before): Changes`; in the view, `differs` as `differingParts` gives it, `changed`
  (`{ field, before }[]`), `left` (`{ field, text }[]`) and `places`, the field in the CV of each text that has another one there.

- [ ] **Write the failing test**

Write `src/core/jobs/edit/session.test.ts` again:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../../testing/application.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { exampleCv } from "../../cv/example.ts";
import type { Cv, Section } from "../../cv/format.ts";
import { adaptAnyway } from "../adapt-cv.ts";
import type { Application, Changes } from "../application.ts";
import {
  applicationChange,
  type ApplicationChange,
} from "./change-application.ts";
import { differingParts } from "./compare.ts";
import { openApplication } from "./session.ts";

const path = "/data/applications/workshop/application.json";
const cvPath = "/data/cvs/web.json";
const paths = dataPaths("/data", "linux");
const { label, summary, skills } = exampleApplication.changes;
const job = "sections[1].items[0]";
const line = `${job}.highlights[1]`;

async function opened(changes: Changes = {}, cv: Cv = exampleCv) {
  const content = JSON.stringify({ ...exampleApplication, changes });
  const disk = memoryDisk({ [path]: content, [cvPath]: JSON.stringify(cv) });
  const session = await openApplication("workshop", { disk, paths });
  assert.ok(session.ok);
  const saved = () => JSON.parse(String(disk.files.get(path))) as Application;
  const { change, state } = session.value;
  const ask = (asked: ApplicationChange) => change(asked, state().revision);
  const write = (field: string, value: string) =>
    ask({ do: "set", field, value });
  /** What the sheet shows of a part. */
  const shown = <T extends Section["type"]>(type: T) => {
    const { sections } = adaptAnyway(
      session.value.cv(),
      state().value.changes,
    );
    return sections.find((it) => it.type === type) as
      | Extract<Section, { type: T }>
      | undefined;
  };
  return { ...session.value, disk, content, saved, ask, write, shown };
}

test("an application, or a CV, that cannot be read is not opened", async () => {
  const problemOf = async (
    files: Record<string, string>,
    name = "workshop",
  ) => {
    const disk = memoryDisk(files);
    const session = await openApplication(name, { disk, paths });
    return session.ok ? null : session.problem.name;
  };
  const application = { [path]: JSON.stringify(exampleApplication) };
  assert.equal(await problemOf({}), "application-not-found");
  assert.equal(await problemOf({}, "My job"), "application-name-invalid");
  assert.equal(await problemOf({ [path]: "{" }), "application-unreadable");
  assert.equal(await problemOf(application), "cv-not-found");
  assert.equal(
    await problemOf({ ...application, [cvPath]: "{" }),
    "cv-unreadable",
  );
});

test("the file is left alone until something changes, even one that could be shorter", async () => {
  const same = { label: exampleCv.basics.label, scale: exampleCv.scale };
  const { disk, content, save, state, write, saved } = await opened(same);
  await save();
  assert.equal(disk.files.get(path), content);
  assert.deepEqual([state().problem, state().canUndo], [null, false]);
  await write("basics.firstName", "Dominique");
  assert.deepEqual(saved().changes, { firstName: "Dominique" });
});

test("a text of the sheet is written in the application, with its part, and never in the CV", async () => {
  const { disk, write, saved } = await opened();
  const before = disk.files.get(cvPath);
  await write("basics.summary.text", " At  ease ");
  const { title } = exampleCv.basics.summary ?? assert.fail();
  assert.deepEqual(saved().changes, { summary: { title, text: "At ease" } });
  await write(line, "Wrote every test");
  const { sections = [], ...others } = saved().changes;
  assert.deepEqual(Object.keys(others), ["summary"]);
  assert.deepEqual(
    sections.map(({ type }) => type),
    ["work"],
  );
  assert.equal(disk.files.get(cvPath), before);
  assert.deepEqual(saved(), {
    ...exampleApplication,
    changes: saved().changes,
  });
});

test("lines, experiences and parts are added, moved and removed", async () => {
  const { ask, write, saved, shown } = await opened();
  await ask({ do: "add", list: `${job}.highlights`, at: 0 });
  assert.equal(saved().changes.sections, undefined);
  assert.equal(shown("work")?.items[0]?.highlights?.[0], "");
  await write(`${job}.highlights[0]`, "Invented line");
  await ask({ do: "move", list: "sections[1].items", from: 0, to: 1 });
  const moved = shown("work")?.items.at(1);
  assert.equal(moved?.highlights?.[0], "Invented line");
  assert.equal(moved.highlights.length, 3);
  await ask({ do: "remove", field: "sections[2]" });
  assert.equal(shown("projects"), undefined);
  assert.equal(saved().changes.order?.includes("projects"), false);
  await ask({ do: "remove", field: "basics.summary" });
  assert.equal(saved().changes.summary, null);
});

test("a part that was not changed follows the CV, and one that becomes the same again too", async () => {
  const { disk, readCv, write, shown, saved } = await opened();
  await write(line, "Wrote every test");
  const title = { "sections[1].title": "Jobs", "sections[2].title": "Works" };
  const sections = exampleCv.sections.map((it, index) => {
    const now = Object.entries(title)[index - 1]?.[1];
    return now === undefined ? it : { ...it, title: now };
  });
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, sections }));
  await readCv();
  assert.equal(shown("work")?.title, "Experience");
  assert.equal(shown("projects")?.title, "Works");
  await write("sections[1].title", "Jobs");
  const own = exampleCv.sections[1];
  assert.ok(own?.type === "work");
  await write(line, own.items[0]?.highlights?.[1] as string);
  assert.deepEqual(saved().changes, {});
});

test("what belongs to the CV alone is refused, and no call can name anything else", async () => {
  const { write, disk } = await opened();
  const before = [...disk.files];
  for (const field of ["language", "theme", "version", "from", "$schema"]) {
    assert.equal(await write(field, "fr"), false, field);
  }
  assert.equal(await write("sections[1].type", "other"), false);
  assert.deepEqual([...disk.files], before);
  const wrong = [
    { do: "write", field: "basics.label", value: "x" },
    { do: "set", field: "basics.label", value: "x", path: "/etc" },
    { do: "restore" },
    { do: "putBack", field: 1 },
    { do: "tick", skill: ["Git"] },
    { do: "send", on: "2027-01-04" },
  ];
  for (const asked of wrong) {
    assert.ok(
      !applicationChange.safeParse(asked).success,
      JSON.stringify(asked),
    );
  }
});

test("a text that is emptied is a problem, and the file keeps the last one", async () => {
  const { write, state, saved } = await opened();
  await write("basics.label", "Tester");
  await write("basics.label", "");
  assert.deepEqual(state().problem, {
    name: "application-invalid",
    fields: ["basics.label"],
  });
  assert.equal(saved().changes.label, "Tester");
  await write("basics.label", "Developer");
  await write(`${job}.position`, "");
  const { problem } = state();
  assert.ok(problem?.name === "application-invalid");
  assert.deepEqual(problem.fields, [`${job}.position`]);
});

test("a profile is added to an application whose CV has none, and only then", async () => {
  const { summary: own, ...basics } = exampleCv.basics;
  assert.ok(own);
  const it = await opened({}, { ...exampleCv, basics });
  const add = { do: "add", list: "basics.summary" } as const;
  assert.equal(await it.ask(add), true);
  assert.equal(it.state().problem?.name, "application-invalid");
  await it.write("basics.summary.title", "Profile");
  await it.write("basics.summary.text", "At ease");
  assert.deepEqual(it.saved().changes.summary, {
    ...{ title: "Profile", text: "At ease" },
  });
  assert.equal(await (await opened()).ask(add), false);
});

test("each part that differs can be taken from the CV again", async () => {
  const { ask, state, write, saved } = await opened({
    ...{ label, summary, skills, scale: 0.9, contacts: [] },
    firstName: "Dominique",
  });
  await write(line, "Wrote every test");
  await ask({ do: "move", list: "sections", from: 0, to: 3 });
  const now = () =>
    differingParts(
      exampleCv,
      adaptAnyway(exampleCv, state().value.changes),
    ).map(({ what }) => what);
  assert.deepEqual(now().toSorted(), [
    ...["contacts", "firstName", "label", "order", "scale"],
    ...["skills", "summary", "work"],
  ]);
  for (const what of now()) assert.ok(await ask({ do: "restore", what }), what);
  assert.deepEqual([now(), saved().changes], [[], {}]);
  for (const what of ["work", "steps", "language"]) {
    assert.equal(await ask({ do: "restore", what }), false);
  }
});

test("one text is taken from the CV again, and the others stay", async () => {
  const { ask, write, saved, shown } = await opened();
  await write(line, "Wrote every test");
  await write(`${job}.position`, "Developer");
  await ask({ do: "restoreText", field: line });
  assert.equal(
    shown("work")?.items[0]?.highlights?.[1],
    "Wrote the end-to-end tests of the customer area",
  );
  assert.equal(shown("work")?.items[0]?.position, "Developer");
  await ask({ do: "restoreText", field: `${job}.position` });
  assert.deepEqual(saved().changes, {});
  for (const field of [line, "basics", "nothing"]) {
    assert.equal(await ask({ do: "restoreText", field }), false);
  }
});

test("what was left out goes back where it was", async () => {
  const { ask, saved } = await opened();
  const fields = [
    ...[line, `${job}.location`, `${job}.highlights[0]`],
    ...["sections[3]", "sections[2]", "basics.summary", "basics.contacts[1]"],
  ];
  for (const field of fields) {
    assert.ok(await ask({ do: "remove", field }), field);
  }
  // Two parts are gone: on the sheet, this line has another field than in the CV.
  assert.ok(await ask({ do: "remove", field: "sections[5].lines[0]" }));
  for (const field of ["sections[7].lines[0]", ...fields]) {
    assert.notDeepEqual(saved().changes, {});
    assert.ok(await ask({ do: "putBack", field }), field);
  }
  assert.deepEqual(saved().changes, {});
  assert.equal(await ask({ do: "putBack", field: line }), false);
});

test("what is written among the skills is a skill that the person adds", async () => {
  const gone = [{ name: "Tools", keywords: ["Gone", "Git"] }];
  const { ask, write, saved, state } = await opened({ skills: gone });
  const keyword = "sections[0].items[0].keywords[1]";
  await write(keyword, "Invented Tool");
  assert.deepEqual(saved().changes.added, ["Invented Tool"]);
  await write(keyword, "Invented Tool 2");
  assert.deepEqual(saved().changes.added, ["Invented Tool 2"]);
  // One that was refused before is not confirmed by a change elsewhere.
  await write("sections[0].title", "My tools");
  assert.deepEqual(saved().changes.added, ["Invented Tool 2"]);
  assert.equal(saved().changes.skills, undefined);
  await write(keyword, "sql");
  assert.equal("added" in saved().changes, false);
  await ask({ do: "restore", what: "skills" });
  assert.deepEqual(state().value.changes, {});
});

test("Undo brings back the exact application before", async () => {
  const { ask, undo, saved, write } = await opened({ skills });
  const before = saved();
  await ask({ do: "tick", skill: "sql" });
  await write(line, "Wrote every test");
  await ask({ do: "restore", what: "skills" });
  await undo();
  assert.equal(saved().changes.skills?.length, 2);
  await undo();
  await undo();
  assert.deepEqual(saved(), before);
});

test("an application is sent once, after it was prepared", async () => {
  const { ask, undo, saved } = await opened();
  const send = { do: "send", on: "2027-01-05" } as const;
  assert.equal(await ask(send), true);
  assert.deepEqual(saved().steps, [
    ...exampleApplication.steps,
    { on: "2027-01-05", state: "sent" },
  ]);
  assert.equal(await ask(send), false);
  await undo();
  assert.deepEqual(saved().steps, exampleApplication.steps);
});

test("the CV is the last right one of its file", async () => {
  const { disk, cv, cvProblem, readCv } = await opened();
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, scale: 0.9 }));
  await readCv();
  assert.deepEqual([cv().scale, cvProblem()], [0.9, null]);
  disk.files.set(cvPath, "{");
  await readCv();
  assert.deepEqual([cv().scale, cvProblem()], [0.9, { name: "cv-unreadable" }]);
});

test("a file that is broken, or that starts from another CV, cannot be taken", async () => {
  const { disk, write, takeFile, state, keepMine, saved } = await opened();
  const other = JSON.stringify({ ...exampleApplication, cv: "other" });
  for (const [content, refused] of [
    ["{", { name: "application-unreadable" }],
    [other, { name: "application-invalid", fields: ["cv"] }],
  ] as const) {
    disk.files.set(path, content);
    await write("basics.label", "Tester");
    await takeFile();
    assert.deepEqual(state().problem, {
      ...{ name: "application-changed-elsewhere", file: "application.json" },
      refused,
    });
  }
  await keepMine();
  assert.deepEqual([saved().cv, saved().changes.label], ["web", "Tester"]);
});
```

In `src/core/jobs/edit/calls.test.ts`, replace:

```ts
    change({ do: "write", field, value });
```

with:

```ts
    change({ do: "set", field, value });
```

In `src/core/jobs/edit/calls.test.ts`, replace:

```ts
  assert.deepEqual(opening.differs, ["label", "scale"]);
```

with:

```ts
  assert.deepEqual(
    opening.differs.map(({ what }) => what),
    ["label", "scale"],
  );
```

In `src/core/jobs/edit/calls.test.ts`, replace:

```ts
    { do: "set", field: "sections[1].title", value: "x" },
    { do: "write", field: "sections[1].title", value: "x" },
```

with:

```ts
    { do: "write", field: "sections[1].title", value: "x" },
    { do: "set", field: "basics.label", value: "x", cv: "other" },
```

In `src/core/jobs/edit/calls.test.ts`, replace:

```ts
  assert.deepEqual(differs, ["label"]);
  assert.equal(saved().changes.label, "Tester");
  const change = { do: "resize", scale: 0.9 };
```

with:

```ts
  assert.deepEqual(differs, [{ what: "label", isMoved: false }]);
  assert.equal(saved().changes.label, "Tester");
  const change = { do: "set", field: "scale", value: 0.9 };
```

In `src/core/jobs/edit/calls.test.ts`, add at the end:

```ts
test("the page receives each text that differs, with the one of the CV, and what is left out", async () => {
  const { write, change } = await opened();
  const list = "sections[1].items[0].highlights";
  await change({ do: "remove", field: `${list}[0]` });
  const { changed, left, places } = await write("basics.label", "Tester");
  assert.deepEqual(changed, [
    { field: "basics.label", before: exampleCv.basics.label },
  ]);
  assert.deepEqual(left, [
    { field: `${list}[0]`, text: "Cut the build from 12 to 3 minutes on every branch" },
  ]);
  assert.deepEqual(places, { [`${list}[0]`]: `${list}[1]` });
});

test("the length is measured without the texts that are still empty", async () => {
  const { change, report } = await opened();
  const list = "sections[1].items[0].highlights";
  const { problem } = await change({ do: "add", list });
  assert.equal(problem, null);
  assert.equal((await report("measure"))?.isRight, true);
});
```

The tests of the command ask for the change under its old name, and read its old field.

In `src/cli/run.test.ts`, replace:

```ts
  change: { do: "write", field: "basics.label", value },
```

with:

```ts
  change: { do: "set", field: "basics.label", value },
```

In `src/cli/run.test.ts`, replace:

```ts
    /^Some fields of the application.*\n {2}changes\.label/u,
```

with:

```ts
    /^Some fields of the application.*\n {2}basics\.label/mu,
```

In `src/cli/main.test.ts`, replace:

```ts
  const change = { do: "write", field: "basics.label", value: "Tester" };
```

with:

```ts
  const change = { do: "set", field: "basics.label", value: "Tester" };
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/edit/session.test.ts src/core/jobs/edit/calls.test.ts src/cli/run.test.ts src/cli/main.test.ts
```

The changes of a CV are refused.

- [ ] **Write the implementation**

In `src/core/cv/edit/change-cv.ts`, replace:

```ts
/** The CV to write in the file, without its empty texts. The fields of a problem are those of the draft. */
```

with:

```ts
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
```

Write `src/core/jobs/edit/change-application.ts` again:

```ts
import { z } from "zod";
import {
  changeCv,
  changeFormat,
  finishCv,
  insertIn,
  putIn,
} from "../../cv/edit/change-cv.ts";
import type { Cv } from "../../cv/format.ts";
import { isSame } from "../../json.ts";
import { fail, type Result } from "../../result.ts";
import {
  adaptAnyway,
  changesBetween,
  refusedSkills,
  wordsOf,
} from "../adapt-cv.ts";
import {
  lastStep,
  readApplication,
  writeApplication,
  type Application,
  type ApplicationProblem,
  type Changes,
} from "../application.ts";
import { compareSheets, differingParts } from "./compare.ts";
import { changeSkills, skillActions } from "./skills.ts";

/** All that a page may ask of an application: what it may ask of a CV, and what takes the CV again. */
export const applicationChange = z.discriminatedUnion("do", [
  ...changeFormat.options,
  /** A whole part. */
  z.strictObject({ do: z.literal("restore"), what: z.string() }),
  /** One text, by its field on the sheet. */
  z.strictObject({ do: z.literal("restoreText"), field: z.string() }),
  /** What the sheet left out, by its field in the CV. */
  z.strictObject({ do: z.literal("putBack"), field: z.string() }),
  ...skillActions,
]);

export type ApplicationChange =
  | z.output<typeof applicationChange>
  /** Only the program asks for it, with the date of today. */
  | { readonly do: "send"; readonly on: string };

/** The draft after a change, or null when it is refused. Its texts may be empty, as those of a CV. */
export function changeApplication(
  draft: Application,
  change: ApplicationChange,
  cv: Cv,
): Application | null {
  if (change.do === "send") {
    const { on } = change;
    return lastStep(draft.steps).state === "prepared"
      ? { ...draft, steps: [...draft.steps, { on, state: "sent" }] }
      : null;
  }
  const sheet = changeSheet(draft.changes, change, cv);
  return sheet && { ...draft, changes: keepChanges(cv, sheet, draft.changes) };
}

/** What goes in the file, without the empty texts. The fields of a problem are those of the sheet. */
export function finishApplication(
  draft: Application,
  cv: Cv,
): Result<Application, ApplicationProblem> {
  const sheet = adaptAnyway(cv, draft.changes);
  const finished = finishCv(sheet);
  if (!finished.ok) {
    const { problem } = finished;
    const fields = "fields" in problem ? problem.fields : [];
    return fail({ name: "application-invalid", fields });
  }
  // A file that has nothing to change is left as it is, even when it could be shorter.
  const changes = isSame(finished.value, sheet)
    ? draft.changes
    : keepChanges(cv, finished.value, draft.changes);
  return readApplication(writeApplication({ ...draft, changes }));
}

/**
 * What an application has to hold for this sheet. A skill that is new on it was added by the person:
 * those that were refused before still are.
 */
export function keepChanges(cv: Cv, sheet: Cv, before: Changes): Changes {
  const changes = changesBetween(cv, sheet);
  const seen = new Set(
    refusedSkills(before, cv).map(({ text }) => wordsOf(text)),
  );
  const added = refusedSkills(changes, cv).flatMap(({ text }) => {
    const words = wordsOf(text);
    if (seen.has(words)) return [];
    seen.add(words);
    return [text];
  });
  return added.length === 0 ? changes : { ...changes, added };
}

function changeSheet(
  changes: Changes,
  change: Exclude<ApplicationChange, { do: "send" }>,
  cv: Cv,
): Cv | null {
  const sheet = adaptAnyway(cv, changes);
  switch (change.do) {
    case "set":
    case "add":
    case "move":
    case "remove":
      // The words of the page are written in one language, which is the one of the CV.
      return "field" in change && change.field === "language"
        ? null
        : changeCv(sheet, change);
    case "restore":
      return restorePart(sheet, change.what, cv);
    case "restoreText": {
      const { texts } = compareSheets(cv, sheet);
      const text = texts.find(({ field }) => field === change.field);
      return text === undefined || text.isSame || text.before === null
        ? null
        : putIn(sheet, text.field, text.before);
    }
    case "putBack": {
      const { left } = compareSheets(cv, sheet);
      const found = left.find(({ field }) => field === change.field);
      if (found === undefined) return null;
      const { to, at, value } = found;
      return at === null
        ? putIn(sheet, to, value)
        : insertIn(sheet, { list: to, at }, value);
    }
    default: {
      const next = changeSkills(changes, change, cv);
      return next && adaptAnyway(cv, next);
    }
  }
}

function restorePart(sheet: Cv, asked: string, cv: Cv): Cv | null {
  const what = differingParts(cv, sheet).find((it) => it.what === asked)?.what;
  if (what === undefined) return null;
  if (what === "scale") return { ...sheet, scale: cv.scale };
  if (what === "order") {
    const own = cv.sections.map(({ type }) => type);
    const placeOf = ({ type }: Cv["sections"][number]) =>
      own.includes(type) ? own.indexOf(type) : own.length;
    return {
      ...sheet,
      sections: sheet.sections.toSorted((a, b) => placeOf(a) - placeOf(b)),
    };
  }
  const section = cv.sections.find(({ type }) => type === what);
  if (section === undefined) {
    const value = cv.basics[what as keyof Cv["basics"]];
    return putIn(sheet, `basics.${what}`, value);
  }
  const sections = sheet.sections.map((it) => (it.type === what ? section : it));
  return { ...sheet, sections };
}
```

In `src/core/jobs/edit/session.ts`, replace:

```ts
import {
  changeApplication,
  type ApplicationChange,
} from "./change-application.ts";
```

with:

```ts
import {
  changeApplication,
  finishApplication,
  type ApplicationChange,
} from "./change-application.ts";
```

In `src/core/jobs/edit/session.ts`, replace:

```ts
      finish: (draft) => readApplication(writeApplication(draft)),
      change: (draft, asked) => changeApplication(draft, asked, cv),
      typedIn: (asked) => {
        if (asked.do === "write") return asked.field;
        return asked.do === "resize" ? "scale" : null;
      },
```

with:

```ts
      finish: (draft) => finishApplication(draft, cv),
      change: (draft, asked) => changeApplication(draft, asked, cv),
      typedIn: (asked) => (asked.do === "set" ? asked.field : null),
```

In `src/core/jobs/edit/view.ts`, replace:

```ts
import type { Changing } from "./change-application.ts";
import type { ShownSkills } from "./skills.ts";
```

with:

```ts
import type { Text } from "../../cv/format.ts";
import type { Part } from "./compare.ts";
import type { ShownSkills } from "./skills.ts";
```

In `src/core/jobs/edit/view.ts`, replace:

```ts
  /** What is not the same in the CV. */
  readonly differs: readonly Changing[];
```

with:

```ts
  /** The parts that are not the same in the CV. In one that is moved, only the order changed. */
  readonly differs: readonly {
    readonly what: Part;
    readonly isMoved: boolean;
  }[];
  /** Each text of the sheet that is not the one of the CV, or null when the CV has none. */
  readonly changed: readonly {
    readonly field: string;
    readonly before: Text | null;
  }[];
  /** What the CV holds and not the sheet, by its field in the CV. */
  readonly left: readonly { readonly field: string; readonly text: string }[];
  /** The field in the CV of each text of the sheet that has another one there. */
  readonly places: Readonly<Record<string, string>>;
```

In `src/core/jobs/edit/view.ts`, replace:

```ts
  readonly changing: Readonly<Record<Changing, string>>;
```

with:

```ts
  readonly changing: Readonly<Record<Part, string>>;
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
import type { EditProblem } from "../../cv/edit/session.ts";
import {
  plainKeys,
  type Report,
  type ShownProblem,
} from "../../cv/edit/view.ts";
```

with:

```ts
import { finishCv } from "../../cv/edit/change-cv.ts";
import type { EditProblem } from "../../cv/edit/session.ts";
import { plainKeys, type Report } from "../../cv/edit/view.ts";
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
import {
  applicationChange,
  differences,
  writableFields,
} from "./change-application.ts";
```

with:

```ts
import { applicationChange } from "./change-application.ts";
import { compareSheets, differingParts } from "./compare.ts";
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
/** A letter that is longer is seldom read to its end. */
```

with:

```ts
/** What the page writes on the sheet. */
const writableFields = [
  "basics.label",
  "basics.summary.title",
  "basics.summary.text",
];

/** A letter that is longer is seldom read to its end. */
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
    const { on, state: step } = lastStep(steps);
    return {
      ...{ ...state, accepted, cv: adapted() },
      sheet: writeEditedPage(adapted(), theme).sheet,
      problem: problem && onSheet(showProblem(problem, describe.problem)),
      skills: showSkills(own, changes.skills),
      differs: differences(changes, own),
```

with:

```ts
    const { on, state: step } = lastStep(steps);
    const cv = adapted();
    const { texts, left } = compareSheets(own, cv);
    return {
      ...{ ...state, accepted, cv },
      sheet: writeEditedPage(cv, theme).sheet,
      problem: problem && showProblem(problem, describe.problem),
      skills: showSkills(own, changes.skills),
      differs: differingParts(own, cv),
      changed: texts
        .filter((it) => !it.isSame)
        .map(({ field, before }) => ({ field, before })),
      left: left.map(({ field, text }) => ({ field, text })),
      places: Object.fromEntries(
        texts.flatMap(({ field, own: place }) =>
          place === null || place === field ? [] : [[field, place]],
        ),
      ),
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
      if (!all.ok) return onSheet(refusalOf(all.problem, describe.problem));
```

with:

```ts
      if (!all.ok) return refusalOf(all.problem, describe.problem);
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
  /** Whether the title and the profile can be drawn: an empty one has no size. */
  const isReady = () =>
    application.state().problem?.name !== "application-invalid";

```

with:

```ts
  /** The sheet without its empty texts, or null when one of them has to be written first. */
  function finished() {
    const cv = finishCv(adapted());
    return cv.ok ? cv.value : null;
  }

```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
      measure: async () => ({
        report: isReady() ? reportOf(await measurer.check(adapted())) : null,
      }),
      fit: async () => {
        const { revision } = application.state();
        const fit = isReady() ? await measurer.fit(adapted()) : null;
        if (fit === null) return view();
        const change = { do: "resize", scale: fit.scale } as const;
```

with:

```ts
      measure: async () => {
        const cv = finished();
        return { report: cv && reportOf(await measurer.check(cv)) };
      },
      fit: async () => {
        const { revision } = application.state();
        const cv = finished();
        const fit = cv && (await measurer.fit(cv));
        if (fit === null) return view();
        const { scale: value } = fit;
        const change = { do: "set", field: "scale", value } as const;
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts

/** With the fields of the file as the sheet names them, which has no others. */
function onSheet<T extends Pick<ShownProblem, "fields">>(shown: T): T {
  const fields = shown.fields.map((it) => it.replace(/^changes\./u, "basics."));
  const isOnSheet = (field: string) =>
    writableFields.some((it) => it === field);
  return { ...shown, fields: fields.filter(isOnSheet) };
}
```

with:

```ts
```

In `src/messages/en.ts`, replace:

```ts
  changing: {
    label: "Job title",
    summary: "Profile",
    skills: "Skills",
    scale: "Size",
  },
```

with:

```ts
  changing: {
    ...editorWords.parts,
    ...{ firstName: "First name", lastName: "Last name", label: "Job title" },
    ...{ contactsTitle: "Title of the contacts", contacts: "Contacts" },
    ...{ order: "Order of the parts", scale: "Size" },
  },
```

In `src/editor/page/application.js`, replace:

```js
    const { field, value } = asked;
    const writable = /** @type {"basics.label"} */ (field);
    change({ do: "write", field: writable, value });
```

with:

```js
    change(asked);
```

In `src/editor/page/application.js`, replace:

```js
  choose: (scale) => {
    change({ do: "resize", scale }, { draws: true });
  },
```

with:

```js
  choose: (value) => {
    change({ do: "set", field: "scale", value }, { draws: true });
  },
```

In `src/editor/page/application.js`, replace:

```js
    ...differs.map((what) => {
```

with:

```js
    ...differs.map(({ what }) => {
```

In `src/editor/page/application.js`, replace:

```js
    change({ do: "addSummary" }, { draws: true, focus });
```

with:

```js
    change({ do: "add", list: focus }, { draws: true, focus });
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/edit/session.test.ts src/core/jobs/edit/calls.test.ts src/cli/run.test.ts src/cli/main.test.ts
node --test src/editor/application.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Change the whole sheet of an application"
```
