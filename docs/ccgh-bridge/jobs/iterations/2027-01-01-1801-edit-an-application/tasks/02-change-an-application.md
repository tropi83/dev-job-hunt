---
title: Change an application
order: 2
issue: 107
github:
  state: closed
  pr: 114
  merged_at: 2027-01-01T20:29:33Z
  synced_at: 2027-01-01T21:23:57.485Z
---

# Change an application

An application may only differ from its CV by its title, its profile, its skills and its size. This task writes what a page may ask of it, so
that nothing else can change whatever the page sends, and holds the application that is open, with the CV that it starts from. All the rules
on the skills are here: a skill is taken from the CV or left out, and never typed. It has no page yet.

**Files**

- Create: `src/core/jobs/edit/skills.ts`, `src/core/jobs/edit/change-application.ts`, `src/core/jobs/edit/session.ts`,
  `src/core/jobs/load-application.ts`
- Modify: `src/core/jobs/application.ts`, `src/core/jobs/adapt-cv.ts`, `src/core/jobs/make-application.ts`,
  `src/core/jobs/list-applications.ts`, `src/core/cv/format.ts`, `src/core/cv/history.ts`, `src/core/cv/edit/change-cv.ts`
- Test: `src/core/jobs/edit/skills.test.ts`, `src/core/jobs/edit/session.test.ts`, `src/core/jobs/application.test.ts`,
  `src/core/jobs/adapt-cv.test.ts`, `src/core/cv/history.test.ts`

**Interfaces**

- Consumes, from `src/core/cv/edit/file-session.ts`: `openFileSession(file, kind)`, `FileKind` and `FileSession`. From
  `src/core/jobs/edit/problems.ts`: `ApplicationEditProblem`. From `src/core/cv/edit/clean-text.ts`: `cleanText(text)`.
- Produces: `changes.scale` in `application.json`, a number between 0.5 and 1.5, which `adaptCv` follows.
- Produces, in `src/core/jobs/load-application.ts`: `loadApplication`, which leaves `application.ts`, and `loadApplicationFile`. The types of an
  application can then be read by the page, which knows nothing of Node, as those of a CV are.
- Produces, in `src/core/jobs/adapt-cv.ts`: `adaptAnyway(cv, changes): Cv`, which also draws a skill that the CV does not hold.
- Produces, in `src/core/jobs/edit/skills.ts`: `showSkills(cv, skills): ShownSkills`, which is `{ unknown, groups, left }`, and
  `changeSkills(changes, action, cv): Changes | null`.
- Produces, in `src/core/jobs/edit/change-application.ts`: `applicationChange`, the format of what a page asks, `ApplicationChange`, which has
  one more, `{ do: "send", on }`, that no page can ask, `changeApplication(draft, change, cv)`, and `differences(changes, cv)`.
- Produces, in `src/core/jobs/edit/session.ts`: `openApplication(name, store): Promise<Result<ApplicationSession, …>>`. An
  `ApplicationSession` is a `FileSession` with `cv(): Cv`, `cvProblem(): CvProblem | null` and `readCv(): Promise<void>`.
- Produces, in `src/core/cv/history.ts`: `dayOf(date): string`, the date of the machine.

- [ ] **Write the failing test**

Create `src/core/jobs/edit/skills.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleCv } from "../../cv/example.ts";
import type { Cv } from "../../cv/format.ts";
import type { Skills } from "../adapt-cv.ts";
import { changeSkills, showSkills, type SkillAction } from "./skills.ts";

const chosen: Skills = [{ name: "Tools", keywords: ["Git", "Node.js"] }];

/** The example, with these skills. */
const cvWith = (items: Skills | null): Cv => ({
  ...exampleCv,
  sections: exampleCv.sections
    .filter(({ type }) => type !== "skills" || items !== null)
    .map((it) =>
      it.type === "skills" && items !== null ? { ...it, items } : it,
    ),
});

/** The skills after an action, `own` for those of the CV, or null when it is refused. */
function after(
  action: SkillAction,
  skills: Skills | null = chosen,
  cv = exampleCv,
) {
  const changes = skills === null ? {} : { skills };
  const next = changeSkills({ label: "Tester", ...changes }, action, cv);
  if (next === null) return null;
  assert.equal(next.label, "Tester");
  return next.skills ?? "own";
}

test("the skills that are left out are shown by the groups of the CV", () => {
  const { unknown, groups, left } = showSkills(exampleCv, chosen);
  assert.deepEqual(unknown, []);
  assert.deepEqual(groups, [
    {
      name: "Tools",
      skills: [
        { text: "Git", words: "git", at: 0 },
        { text: "Node.js", words: "node.js", at: 1 },
      ],
    },
  ]);
  assert.deepEqual(
    left.map(({ name, skills }) => [name, skills.map(({ text }) => text)]),
    [
      ["Languages", ["TypeScript", "SQL", "HTML and CSS"]],
      ["Tools", ["PostgreSQL"]],
    ],
  );
});

test("without a change, the skills are those of the CV, and none is left out", () => {
  const { groups, left } = showSkills(exampleCv, undefined);
  assert.deepEqual(
    groups.map(({ name }) => name),
    ["Languages", "Tools"],
  );
  assert.deepEqual(left, []);
});

test("a skill goes at the end of its group, with the exact text of the CV", () => {
  const bold = [{ bold: "Post" }, "greSQL"];
  const cv = cvWith([{ name: "Tools", keywords: ["Git", "Node.js", bold] }]);
  assert.deepEqual(after({ do: "tick", skill: "postgresql" }, chosen, cv), [
    { name: "Tools", keywords: ["Git", "Node.js", bold] },
  ]);
});

test("a group that the application does not have comes back with its skill", () => {
  assert.deepEqual(after({ do: "tick", skill: "sql" }), [
    ...chosen,
    { name: "Languages", keywords: ["SQL"] },
  ]);
  const alone = cvWith([...chosen, { name: "Accessibility" }]);
  assert.deepEqual(
    after({ do: "tick", skill: "accessibility" }, chosen, alone),
    [...chosen, { name: "Accessibility" }],
  );
});

test("a skill that the CV does not hold, or that is there already, cannot be added", () => {
  for (const skill of ["invented tool", "git", "Git", ""]) {
    assert.equal(after({ do: "tick", skill }), null, skill);
  }
  assert.equal(after({ do: "tick", skill: "sql" }, chosen, cvWith(null)), null);
});

test("a skill is left out, and a group that loses its last one goes too", () => {
  const [languages, tools] = showSkills(exampleCv, undefined).groups;
  assert.equal(languages?.skills.length, 3);
  assert.equal(tools?.skills.length, 3);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 1 }, null), [
    { name: "Languages", keywords: ["TypeScript", "HTML and CSS"] },
    { name: "Tools", keywords: ["Node.js", "PostgreSQL", "Git"] },
  ]);
  const two = [...chosen, { name: "Languages", keywords: ["SQL"] }];
  assert.deepEqual(after({ do: "leave", group: 1, skill: 0 }, two), chosen);
  assert.deepEqual(after({ do: "leave", group: 1 }, two), chosen);
});

test("the last group cannot be left out", () => {
  assert.equal(after({ do: "leave", group: 0 }), null);
  const one = [{ name: "Tools", keywords: ["Git"] }];
  assert.equal(after({ do: "leave", group: 0, skill: 0 }, one), null);
});

test("a skill moves in its group, and a group among the others", () => {
  assert.deepEqual(after({ do: "moveSkill", group: 0, from: 1, to: 0 }), [
    { name: "Tools", keywords: ["Node.js", "Git"] },
  ]);
  const moved = after({ do: "moveGroup", from: 1, to: 0 }, null);
  assert.ok(Array.isArray(moved));
  assert.deepEqual(
    moved.map(({ name }) => name),
    ["Tools", "Languages"],
  );
});

test("a place that does not exist is refused", () => {
  const wrong: SkillAction[] = [
    { do: "leave", group: 4 },
    { do: "leave", group: 0, skill: 9 },
    { do: "moveSkill", group: 0, from: 0, to: 2 },
    { do: "moveSkill", group: 3, from: 0, to: 0 },
    { do: "moveGroup", from: 1, to: 0 },
  ];
  for (const action of wrong) assert.equal(after(action), null, action.do);
});

test("a skill that the CV no longer holds is shown apart, and can be removed", () => {
  const skills = [{ name: "Tools", keywords: ["Gone", "Git"] }];
  const { unknown, groups, left } = showSkills(exampleCv, skills);
  const gone = { text: "Gone", words: "gone", group: 0, skill: 0 };
  assert.deepEqual(unknown, [gone]);
  assert.deepEqual(groups[0]?.skills, [{ text: "Git", words: "git", at: 1 }]);
  assert.equal(left.length, 2);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 0 }, skills), [
    { name: "Tools", keywords: ["Git"] },
  ]);
});

test("when nothing else is left, the skills of the CV come back", () => {
  const leave = { do: "leave", group: 0 } as const;
  assert.equal(after(leave, [{ name: "Gone", keywords: ["Git"] }]), "own");
  const last = [{ name: "Tools", keywords: ["Gone"] }];
  assert.equal(after({ ...leave, skill: 0 }, last), "own");
  assert.equal(after(leave, chosen, cvWith(null)), "own");
});

test("without skills in the CV, those of the application can only be removed", () => {
  const { unknown, groups, left } = showSkills(cvWith(null), chosen);
  assert.deepEqual(
    unknown.map(({ text }) => text),
    ["Tools", "Git", "Node.js"],
  );
  assert.deepEqual([groups, left], [[], []]);
  assert.deepEqual(showSkills(cvWith(null), undefined).groups, []);
});

test("a skill that the CV holds twice is shown once, and leaves every group", () => {
  const cv = cvWith([
    { name: "Tools", keywords: ["Git", "SQL"] },
    { name: "Data", keywords: [[{ bold: "sql" }], "R"] },
  ]);
  const texts = showSkills(cv, undefined).groups.map(({ skills }) =>
    skills.map(({ text }) => text),
  );
  assert.deepEqual(texts, [["Git", "SQL"], ["R"]]);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 1 }, null, cv), [
    { name: "Tools", keywords: ["Git"] },
    { name: "Data", keywords: ["R"] },
  ]);
  const { left } = showSkills(cv, [{ name: "Tools", keywords: ["Git"] }]);
  assert.deepEqual(
    left.map(({ skills }) => skills.map(({ text }) => text)),
    [["SQL"], ["R"]],
  );
});
```

Create `src/core/jobs/edit/session.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../../testing/application.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { exampleCv } from "../../cv/example.ts";
import type { Cv } from "../../cv/format.ts";
import type { Application, Changes } from "../application.ts";
import {
  applicationChange,
  differences,
  type ApplicationChange,
} from "./change-application.ts";
import { openApplication } from "./session.ts";

const path = "/data/applications/workshop/application.json";
const cvPath = "/data/cvs/web.json";
const paths = dataPaths("/data", "linux");
const { label, summary, skills } = exampleApplication.changes;

async function opened(changes: Changes = {}, cv: Cv = exampleCv) {
  const content = JSON.stringify({ ...exampleApplication, changes });
  const disk = memoryDisk({ [path]: content, [cvPath]: JSON.stringify(cv) });
  const session = await openApplication("workshop", { disk, paths });
  assert.ok(session.ok);
  const saved = () => JSON.parse(String(disk.files.get(path))) as Application;
  const { change, state } = session.value;
  const ask = (asked: ApplicationChange) => change(asked, state().revision);
  const write = (
    field: Extract<ApplicationChange, { do: "write" }>["field"],
    value: string,
  ) => ask({ do: "write", field, value });
  return { ...session.value, disk, content, saved, ask, write };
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

test("the file is left alone until something changes", async () => {
  const { disk, content, save, state } = await opened();
  await save();
  assert.equal(disk.files.get(path), content);
  assert.deepEqual([state().problem, state().canUndo], [null, false]);
});

test("the first change of the profile copies it, and the title is written alone", async () => {
  const { write, saved } = await opened();
  await write("basics.summary.text", " At  ease ");
  const { title } = exampleCv.basics.summary ?? assert.fail();
  assert.deepEqual(saved().changes, { summary: { title, text: "At ease" } });
  await write("basics.label", "Tester");
  assert.deepEqual(saved().changes, {
    ...{ summary: { title, text: "At ease" }, label: "Tester" },
  });
});

test("all that is not the changes stays as it was, whatever is asked", async () => {
  const { ask, write, saved } = await opened();
  const actions: ApplicationChange[] = [
    { do: "write", field: "basics.summary.title", value: "About me" },
    { do: "resize", scale: 0.9 },
    { do: "leave", group: 0 },
    { do: "tick", skill: "sql" },
    { do: "moveGroup", from: 0, to: 1 },
    { do: "restore", what: "summary" },
  ];
  await write("basics.label", "Tester");
  for (const action of actions) assert.ok(await ask(action), action.do);
  const { changes } = saved();
  assert.deepEqual(saved(), { ...exampleApplication, changes });
  assert.deepEqual(Object.keys(changes).toSorted(), [
    ...["label", "scale", "skills"],
  ]);
});

test("a page cannot ask for anything else", () => {
  const wrong = [
    { do: "write", field: "basics.firstName", value: "x" },
    { do: "write", field: "sections[1].title", value: "x" },
    { do: "write", field: "basics.label", value: 1 },
    { do: "restore", what: "steps" },
    { do: "resize", scale: 2 },
    { do: "tick", skill: ["Git"] },
    { do: "send", on: "2027-01-04" },
    { do: "set", field: "basics.label", value: "x" },
  ];
  for (const asked of wrong) {
    assert.ok(
      !applicationChange.safeParse(asked).success,
      JSON.stringify(asked),
    );
  }
});

test("a title that is emptied is a problem, and the file keeps the last one", async () => {
  const { write, state, saved } = await opened();
  await write("basics.label", "Tester");
  await write("basics.label", "");
  assert.deepEqual(state().problem, {
    name: "application-invalid",
    fields: ["changes.label"],
  });
  assert.equal(saved().changes.label, "Tester");
});

test("a profile is added to an application whose CV has none, and only then", async () => {
  const { summary: own, ...basics } = exampleCv.basics;
  assert.ok(own);
  const it = await opened({}, { ...exampleCv, basics });
  const text = { do: "write", field: "basics.summary.text" } as const;
  assert.equal(await it.ask({ ...text, value: "x" }), false);
  assert.equal(await it.ask({ do: "addSummary" }), true);
  assert.equal(it.state().problem?.name, "application-invalid");
  await it.write("basics.summary.title", "Profile");
  await it.write("basics.summary.text", "At ease");
  assert.deepEqual(it.saved().changes.summary, {
    ...{ title: "Profile", text: "At ease" },
  });
  const other = await opened();
  assert.equal(await other.ask({ do: "addSummary" }), false);
});

test("what differs from the CV is known, and can be taken back", async () => {
  const all = { label, summary, skills, scale: 0.9 };
  const { ask, state } = await opened(all);
  const now = () => differences(state().value.changes, exampleCv);
  assert.deepEqual(now(), ["label", "summary", "skills", "scale"]);
  for (const what of now()) await ask({ do: "restore", what });
  assert.deepEqual([now(), state().value.changes], [[], {}]);
  const same = { label: exampleCv.basics.label, scale: 1 };
  assert.deepEqual(differences(same, exampleCv), []);
});

test("Undo brings back the exact application before", async () => {
  const { ask, undo, saved } = await opened({ skills });
  const before = saved();
  await ask({ do: "tick", skill: "sql" });
  await ask({ do: "restore", what: "skills" });
  await undo();
  assert.equal(saved().changes.skills?.length, 2);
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

In `src/core/jobs/application.test.ts`, replace:

```ts
import { loadApplication, readApplication } from "./application.ts";
```

with:

```ts
import { readApplication } from "./application.ts";
import { loadApplication } from "./load-application.ts";
```

In `src/core/jobs/application.test.ts`, replace:

```ts
    [{ changes: { skills: [] } }, "changes.skills"],
```

with:

```ts
    [{ changes: { skills: [] } }, "changes.skills"],
    [{ changes: { scale: 1.6 } }, "changes.scale"],
```

In `src/core/jobs/adapt-cv.test.ts`, add at the end:

```ts
test("an application may have a size of its own", () => {
  assert.equal(adapted({ scale: 0.9 }).scale, 0.9);
  assert.equal(adapted({ label }).scale, exampleCv.scale);
});

test("the editor draws a skill that the CV does not hold", () => {
  const unknown = [{ name: "Tools", keywords: ["Invented Tool"] }];
  const { sections } = adaptAnyway(exampleCv, { skills: unknown });
  assert.deepEqual(sections[0], {
    ...{ type: "skills", title: "Skills", items: unknown },
  });
});
```

In `src/core/jobs/adapt-cv.test.ts`, replace:

```ts
import { adaptCv } from "./adapt-cv.ts";
```

with:

```ts
import { adaptAnyway, adaptCv } from "./adapt-cv.ts";
```

In `src/core/cv/history.test.ts`, replace:

```ts
import { fingerprint, folderName, jsonName, pdfName } from "./history.ts";
```

with:

```ts
import {
  dayOf,
  fingerprint,
  folderName,
  jsonName,
  pdfName,
} from "./history.ts";
```

In `src/core/cv/history.test.ts`, add at the end:

```ts
test("a day is the one of the machine, on both sides of midnight", () => {
  assert.equal(dayOf(new Date(2027, 0, 4, 23, 57)), "2027-01-04");
  assert.equal(dayOf(new Date(2027, 0, 5, 0, 3)), "2027-01-05");
});
```

- [ ] **Run it to verify it fails**

```
node --test "src/core/jobs/**/*.test.ts" src/core/cv/history.test.ts
```

Expected: the new files and the files that import a new name fail, because these names do not exist, and `changes.scale` is refused as an
unknown field where its limits are tested.

- [ ] **Write the implementation**

In `src/core/cv/format.ts`, replace:

```ts
export const largestScale = 1.5;
```

with:

```ts
export const largestScale = 1.5;

/** The size of the text, where 1 is the one that the theme was drawn with. */
export const scale = z.number().min(smallestScale).max(largestScale);
```

In `src/core/cv/format.ts`, replace:

```ts
  scale: z.number().min(smallestScale).max(largestScale).default(1),
```

with:

```ts
  scale: scale.default(1),
```

In `src/core/cv/history.ts`, replace:

```ts
/** The folder of an export. In the order of the names, it is in the order of time. */
export function folderName(date: Date, name: string, label: string): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const day = [
    String(date.getFullYear()),
    two(date.getMonth() + 1),
    two(date.getDate()),
  ].join("-");
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(two)
    .join("");
  return [day, time, name, slug([label])].filter(Boolean).join("_");
}
```

with:

```ts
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
```

In `src/core/cv/edit/change-cv.ts`, replace:

```ts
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
```

with:

```ts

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
```

In `src/core/jobs/application.ts`, replace:

```ts
import { plain, skillItems, summary } from "../cv/format.ts";
```

with:

```ts
import { plain, scale, skillItems, summary } from "../cv/format.ts";
```

In `src/core/jobs/application.ts`, replace:

```ts
    skills: skillItems.optional(),
  }),
```

with:

```ts
    skills: skillItems.optional(),
    /** Another profile may need another size to fit on the page. */
    scale: scale.optional(),
  }),
```

In `src/core/jobs/application.ts`, replace:

```ts
export async function loadApplication(
  name: string,
  { disk, paths }: CvStore,
): Promise<Result<Application, ApplicationProblem>> {
  if (!isName(name)) return fail({ name: "application-name-invalid" });
  const content = await disk.readText(paths.application(name));
  return content === null
    ? fail({ name: "application-not-found" })
    : readApplication(content);
}
```

with:

```ts
/** The text of a file, as `readApplication` reads it. */
export function writeApplication(application: Application): string {
  return `${JSON.stringify(application, null, 2)}\n`;
}
```

In `src/core/jobs/application.ts`, replace:

```ts
import type { CvStore } from "../cv/load-cv.ts";
import { isName } from "../cv/name.ts";
```

with:

```ts
import { isName } from "../cv/name.ts";
```

Create `src/core/jobs/load-application.ts`:

```ts
import type { CvStore } from "../cv/load-cv.ts";
import { isName } from "../cv/name.ts";
import { fail, succeed, type Result } from "../result.ts";
import {
  readApplication,
  type Application,
  type ApplicationProblem,
} from "./application.ts";

export async function loadApplication(
  name: string,
  store: CvStore,
): Promise<Result<Application, ApplicationProblem>> {
  const loaded = await loadApplicationFile(name, store);
  return loaded.ok ? succeed(loaded.value.application) : loaded;
}

/** The same, with the text of the file. */
export async function loadApplicationFile(
  name: string,
  { disk, paths }: CvStore,
): Promise<
  Result<{ content: string; application: Application }, ApplicationProblem>
> {
  if (!isName(name)) return fail({ name: "application-name-invalid" });
  const content = await disk.readText(paths.application(name));
  if (content === null) return fail({ name: "application-not-found" });
  const read = readApplication(content);
  return read.ok ? succeed({ content, application: read.value }) : read;
}
```

In `src/core/jobs/make-application.ts`, replace:

```ts
import { loadApplication, type ApplicationProblem } from "./application.ts";
```

with:

```ts
import type { ApplicationProblem } from "./application.ts";
import { loadApplication } from "./load-application.ts";
```

In `src/core/jobs/list-applications.ts`, replace:

```ts
import {
  lastStep,
  loadApplication,
  type Application,
  type ApplicationProblem,
} from "./application.ts";
```

with:

```ts
import {
  lastStep,
  type Application,
  type ApplicationProblem,
} from "./application.ts";
import { loadApplication } from "./load-application.ts";
```

Write `src/core/jobs/adapt-cv.ts` again:

```ts
import type { Cv, Text } from "../cv/format.ts";
import { fieldPath } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import type { Changes } from "./application.ts";

/** The application asks for skills that its CV does not hold. */
export interface UnknownSkills {
  readonly name: "cv-skill-unknown";
  readonly fields: readonly string[];
}

export type Skills = NonNullable<Changes["skills"]>;

/** The CV, with the changes of an application. All the rest is its own. */
export function adaptCv(cv: Cv, changes: Changes): Result<Cv, UnknownSkills> {
  const unknown = unknownSkills(changes.skills ?? [], cv);
  if (unknown.length === 0) return succeed(adaptAnyway(cv, changes));
  const fields = unknown.map(({ group, skill }) => {
    const place = skill === null ? ["name"] : ["keywords", skill];
    return fieldPath(["changes", "skills", group, ...place]);
  });
  return fail({ name: "cv-skill-unknown", fields });
}

/** The same, with the skills that the CV does not hold: the editor shows them to remove them. */
export function adaptAnyway(
  cv: Cv,
  { label, summary, skills, scale }: Changes,
): Cv {
  const { basics, sections } = cv;
  return {
    ...cv,
    scale: scale ?? cv.scale,
    basics: {
      ...basics,
      label: label ?? basics.label,
      ...(summary === undefined ? {} : { summary }),
    },
    sections: sections.map((section) =>
      section.type === "skills" && skills !== undefined
        ? { ...section, items: skills }
        : section,
    ),
  };
}

/** A skill, and where it is: a group that has no place in its keywords is the name of the group. */
export interface PlacedSkill {
  readonly text: Text;
  readonly group: number;
  readonly skill: number | null;
}

export function unknownSkills(skills: Skills, cv: Cv): PlacedSkill[] {
  const known = new Set(
    placed(skillsOf(cv) ?? []).map(({ text }) => wordsOf(text)),
  );
  return placed(skills).filter(({ text }) => !known.has(wordsOf(text)));
}

/** The skills of a CV, or null when it has no section for them. */
export function skillsOf({ sections }: Cv): Skills | null {
  return sections.find((it) => it.type === "skills")?.items ?? null;
}

/** Each text of these skills, the names of the groups too: one of them may be a skill. */
function placed(skills: Skills): PlacedSkill[] {
  return skills.flatMap(({ name, keywords = [] }, group) => [
    { text: name, group, skill: null },
    ...keywords.map((text, skill) => ({ text, group, skill })),
  ]);
}

/** Two texts that only differ by their bold, their capitals or their spaces are the same skill. */
export function wordsOf(text: Text): string {
  return lettersOf(text)
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

/** A text without its bold. */
export function lettersOf(text: Text): string {
  const pieces = typeof text === "string" ? [text] : text;
  return pieces
    .map((it) => (typeof it === "string" ? it : "bold" in it ? it.bold : " "))
    .join("");
}
```

Create `src/core/jobs/edit/skills.ts`:

```ts
import { z } from "zod";
import type { Cv, Text } from "../../cv/format.ts";
import {
  lettersOf,
  skillsOf,
  unknownSkills,
  wordsOf,
  type Skills,
} from "../adapt-cv.ts";
import type { Changes } from "../application.ts";

const index = z.int().min(0);

/** What a page may ask of the skills. It never sends the text of one: the CV gives it. */
export const skillActions = [
  /** `skill` is the `words` of one that is left out. */
  z.strictObject({ do: z.literal("tick"), skill: z.string() }),
  /** Without `skill`, the whole group. */
  z.strictObject({
    do: z.literal("leave"),
    group: index,
    skill: index.optional(),
  }),
  z.strictObject({
    do: z.literal("moveSkill"),
    group: index,
    from: index,
    to: index,
  }),
  z.strictObject({ do: z.literal("moveGroup"), from: index, to: index }),
] as const;

export type SkillAction = z.output<(typeof skillActions)[number]>;

interface NamedSkill {
  readonly text: string;
  /** The same for two texts that are the same skill. */
  readonly words: string;
}

/** What the panel shows, without bold. */
export interface ShownSkills {
  /** Those of the application that the CV does not hold. `skill` is null for the name of a group. */
  readonly unknown: readonly (NamedSkill & {
    readonly group: number;
    readonly skill: number | null;
  })[];
  /** The groups of the application, in the order of the sheet. */
  readonly groups: readonly {
    readonly name: string;
    /** `at` is the place in the group. */
    readonly skills: readonly (NamedSkill & { readonly at: number })[];
  }[];
  /** Those of the CV that the application leaves out, by the groups of the CV. */
  readonly left: readonly {
    readonly name: string;
    readonly skills: readonly NamedSkill[];
  }[];
}

const named = (text: Text): NamedSkill => ({
  text: lettersOf(text),
  words: wordsOf(text),
});

/** The skills of an application, where `undefined` means those of its CV. */
export function showSkills(cv: Cv, skills: Skills | undefined): ShownSkills {
  const own = skillsOf(cv);
  const chosen = skills ?? own ?? [];
  const unknown = unknownSkills(chosen, cv).map(({ text, ...place }) => ({
    ...named(text),
    ...place,
  }));
  if (own === null) return { unknown, groups: [], left: [] };
  const shown = new Set(unknown.map(({ words }) => words));
  const groups = chosen.map(({ name, keywords = [] }) => ({
    name: lettersOf(name),
    skills: keywords.flatMap((text, at) => {
      const skill = named(text);
      if (shown.has(skill.words)) return [];
      shown.add(skill.words);
      return [{ ...skill, at }];
    }),
  }));
  const left = Map.groupBy(leftOut(own, chosen), ({ group }) => group);
  return {
    ...{ unknown, groups },
    left: [...left].map(([group, choices]) => ({
      name: lettersOf(group),
      skills: choices.map(({ skill }) => named(skill ?? group)),
    })),
  };
}

/** The changes after an action on the skills, or null when it is refused. */
export function changeSkills(
  changes: Changes,
  action: SkillAction,
  cv: Cv,
): Changes | null {
  const own = skillsOf(cv);
  const skills = changes.skills ?? own;
  if (skills === null) return null;
  switch (action.do) {
    case "tick": {
      const left = leftOut(own ?? [], skills);
      const choice = left.find((it) => wordsOfChoice(it) === action.skill);
      return choice === undefined
        ? null
        : { ...changes, skills: withChoice(skills, choice) };
    }
    case "leave":
      return leave({ ...changes, skills }, action, cv);
    case "moveSkill": {
      const keywords = skills[action.group]?.keywords ?? [];
      const moved = move(keywords, action);
      const inGroup = (it: Skills[number], at: number) =>
        at === action.group && moved !== null ? { ...it, keywords: moved } : it;
      return moved && { ...changes, skills: skills.map(inGroup) };
    }
    case "moveGroup": {
      const moved = move(skills, action);
      return moved && { ...changes, skills: moved };
    }
  }
}

/** A skill, and the name of its group. It is null for a group without keywords, which is one itself. */
interface Choice {
  readonly group: Text;
  readonly skill: Text | null;
}

/** The skills of the first list that the second one does not have, each one once. */
function leftOut(own: Skills, chosen: Skills): Choice[] {
  const seen = new Set(choicesOf(chosen).map(wordsOfChoice));
  return choicesOf(own).filter((choice) => {
    const words = wordsOfChoice(choice);
    if (seen.has(words)) return false;
    seen.add(words);
    return true;
  });
}

function choicesOf(skills: Skills): Choice[] {
  return skills.flatMap(({ name, keywords }): Choice[] =>
    keywords === undefined
      ? [{ group: name, skill: null }]
      : keywords.map((skill) => ({ group: name, skill })),
  );
}

function wordsOfChoice({ group, skill }: Choice): string {
  return wordsOf(skill ?? group);
}

function withChoice(skills: Skills, { group, skill }: Choice): Skills {
  if (skill === null) return [...skills, { name: group }];
  const at = skills.findIndex(({ name }) => wordsOf(name) === wordsOf(group));
  if (at < 0) return [...skills, { name: group, keywords: [skill] }];
  return skills.map((it, index) =>
    index === at ? { ...it, keywords: [...(it.keywords ?? []), skill] } : it,
  );
}

function leave(
  changes: Changes & { readonly skills: Skills },
  { group, skill }: Extract<SkillAction, { do: "leave" }>,
  cv: Cv,
): Changes | null {
  const { skills, ...others } = changes;
  const place = skills[group];
  const text = skill === undefined ? place?.name : place?.keywords?.[skill];
  if (text === undefined) return null;
  const words = wordsOf(text);
  const left =
    skill === undefined
      ? skills.toSpliced(group, 1)
      : skills.flatMap((it) => {
          if (it.keywords === undefined) return [it];
          const keywords = it.keywords.filter((own) => wordsOf(own) !== words);
          return keywords.length === 0 ? [] : [{ ...it, keywords }];
        });
  if (left.length > 0) return { ...others, skills: left };
  // The format refuses an empty list: nothing is left but the skills of the CV.
  const isUnknown = unknownSkills([{ name: text }], cv).length > 0;
  return isUnknown ? others : null;
}

function move<T>(
  list: readonly T[],
  { from, to }: { readonly from: number; readonly to: number },
): T[] | null {
  if (from >= list.length || to >= list.length) return null;
  const moved = list.slice(from, from + 1);
  return list.toSpliced(from, 1).toSpliced(to, 0, ...moved);
}
```

Create `src/core/jobs/edit/change-application.ts`:

```ts
import { z } from "zod";
import { writtenText } from "../../cv/edit/change-cv.ts";
import { cleanText } from "../../cv/edit/clean-text.ts";
import { scale, type Cv } from "../../cv/format.ts";
import { skillsOf } from "../adapt-cv.ts";
import { lastStep, type Application, type Changes } from "../application.ts";
import { changeSkills, skillActions } from "./skills.ts";

/** What of the sheet an application may write, as paths of the CV. */
export const writableFields = [
  "basics.label",
  "basics.summary.title",
  "basics.summary.text",
] as const;

/** What an application may change, in the order of the panel. */
const changing = ["label", "summary", "skills", "scale"] as const;
export type Changing = (typeof changing)[number];

/** All that a page may ask of an application. An experience has no place here. */
export const applicationChange = z.discriminatedUnion("do", [
  z.strictObject({
    do: z.literal("write"),
    field: z.enum(writableFields),
    value: writtenText,
  }),
  /** For a CV that has no profile. */
  z.strictObject({ do: z.literal("addSummary") }),
  z.strictObject({ do: z.literal("resize"), scale }),
  /** Takes the one of the CV again. */
  z.strictObject({ do: z.literal("restore"), what: z.enum(changing) }),
  ...skillActions,
]);

export type ApplicationChange =
  | z.output<typeof applicationChange>
  /** Only the program asks for it, with the date of today. */
  | { readonly do: "send"; readonly on: string };

/** The draft after a change, or null when it is refused. Its title and its profile may be empty. */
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
  const changes = makeChange(draft.changes, change, cv);
  return changes && { ...draft, changes };
}

type Asked<T extends ApplicationChange["do"]> = Extract<
  ApplicationChange,
  { do: T }
>;

function makeChange(
  changes: Changes,
  change: Exclude<ApplicationChange, { do: "send" }>,
  cv: Cv,
): Changes | null {
  switch (change.do) {
    case "write":
      return write(changes, change, cv);
    case "addSummary": {
      const isThere = (changes.summary ?? cv.basics.summary) !== undefined;
      return isThere ? null : { ...changes, summary: { title: "", text: "" } };
    }
    case "resize":
      return { ...changes, scale: change.scale };
    case "restore": {
      const left = { ...changes };
      Reflect.deleteProperty(left, change.what);
      return left;
    }
    default:
      return changeSkills(changes, change, cv);
  }
}

function write(
  changes: Changes,
  { field, value }: Asked<"write">,
  { basics }: Cv,
): Changes | null {
  const text = cleanText(value);
  const isPlain = typeof text === "string";
  if (field === "basics.label") {
    return isPlain ? { ...changes, label: text } : null;
  }
  const summary = changes.summary ?? basics.summary;
  if (summary === undefined) return null;
  if (field === "basics.summary.text") {
    return { ...changes, summary: { ...summary, text } };
  }
  return isPlain ? { ...changes, summary: { ...summary, title: text } } : null;
}

/** What an application has that is not the same in its CV. */
export function differences(changes: Changes, cv: Cv): Changing[] {
  const own = {
    label: cv.basics.label,
    summary: cv.basics.summary,
    skills: skillsOf(cv),
    scale: cv.scale,
  };
  return changing.filter(
    (it) =>
      changes[it] !== undefined &&
      JSON.stringify(changes[it]) !== JSON.stringify(own[it]),
  );
}
```

Create `src/core/jobs/edit/session.ts`:

```ts
import {
  openFileSession,
  type FileSession,
} from "../../cv/edit/file-session.ts";
import type { Cv } from "../../cv/format.ts";
import { loadCv, type CvStore } from "../../cv/load-cv.ts";
import type { CvProblem } from "../../cv/problems.ts";
import { fail, succeed, type Result } from "../../result.ts";
import {
  readApplication,
  writeApplication,
  type Application,
  type ApplicationProblem,
} from "../application.ts";
import { loadApplicationFile } from "../load-application.ts";
import {
  changeApplication,
  type ApplicationChange,
} from "./change-application.ts";
import type { ApplicationEditProblem } from "./problems.ts";

/** An application that is open, with the CV that it starts from. */
export interface ApplicationSession extends FileSession<
  Application,
  ApplicationChange,
  ApplicationEditProblem
> {
  /** The CV, as its file held it when it was last right. */
  readonly cv: () => Cv;
  /** What is wrong with this file now, or null. */
  readonly cvProblem: () => CvProblem | null;
  /** Reads the file of the CV again. */
  readonly readCv: () => Promise<void>;
}

export async function openApplication(
  name: string,
  store: CvStore,
): Promise<Result<ApplicationSession, ApplicationProblem | CvProblem>> {
  const loaded = await loadApplicationFile(name, store);
  if (!loaded.ok) return loaded;
  const { content, application } = loaded.value;
  const first = await loadCv(application.cv, store);
  if (!first.ok) return first;
  let cv = first.value;
  let cvProblem: CvProblem | null = null;

  /** What a file holds. One that starts from another CV would need to be opened again. */
  function read(found: string | null): Result<Application, ApplicationProblem> {
    if (found === null) return fail({ name: "application-not-found" });
    const result = readApplication(found);
    return result.ok && result.value.cv !== application.cv
      ? fail({ name: "application-invalid", fields: ["cv"] })
      : result;
  }

  const path = store.paths.application(name);
  const session = openFileSession<
    Application,
    ApplicationChange,
    ApplicationEditProblem
  >(
    { disk: store.disk, path, content, value: application },
    {
      read,
      write: writeApplication,
      finish: (draft) => readApplication(writeApplication(draft)),
      change: (draft, asked) => changeApplication(draft, asked, cv),
      typedIn: (asked) => {
        if (asked.do === "write") return asked.field;
        return asked.do === "resize" ? "scale" : null;
      },
      changedElsewhere: (refused) => ({
        ...{ name: "application-changed-elsewhere", file: "application.json" },
        // What reads a file gives no other problem.
        refused: refused as ApplicationProblem | null,
      }),
    },
  );
  return succeed({
    ...session,
    cv: () => cv,
    cvProblem: () => cvProblem,
    readCv: async () => {
      const found = await loadCv(application.cv, store);
      if (found.ok) cv = found.value;
      cvProblem = found.ok ? null : found.problem;
    },
  });
}
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/**/*.test.ts"
pnpm run format
git add src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Change an application"
```
