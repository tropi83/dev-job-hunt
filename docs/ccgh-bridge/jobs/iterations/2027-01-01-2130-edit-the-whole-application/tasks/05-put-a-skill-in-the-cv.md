---
title: Put a skill of an application in the CV
order: 5
issue: 127
github:
  state: closed
  pr: 135
  merged_at: 2027-01-01T22:43:52Z
  synced_at: 2027-01-02T11:47:37.106Z
---

# Put a skill of an application in the CV

A skill that the person adds in an application stays there. This task gives it a button, **Add to your CV**, which also puts it in the CV,
for every application. It is the only way for the page of an application to change the CV, and it adds one skill and nothing else. The change
is in the history of the CV, where it can be taken back.

**Files**

- Modify: `src/core/cv/edit/change-cv.ts`, `src/core/cv/edit/session.ts`, `src/core/jobs/edit/skills.ts`,
  `src/core/jobs/edit/cv-page.ts`, `src/core/jobs/edit/calls.ts`, `src/core/jobs/edit/view.ts`, `src/editor/page/skills.js`,
  `src/editor/page/application.js`, `src/messages/en.ts`
- Test: `src/core/jobs/edit/skills.test.ts`, `src/core/jobs/edit/calls.test.ts`, `src/editor/application.test.ts`

**Interfaces**

- Consumes: `showSkills` and the list of the panel, from the task before; `putIn` of `change-cv.ts`.
- Produces: the call `application/share` (`{ skill }`, its `words`), `canShare` in `ShownSkills`, `shareSkill(cv, sheet, words)`, and
  `put(make)` of a `CvPage`, which gives what prevented the change, or null.

- [ ] **Write the failing test**

In `src/core/jobs/edit/skills.test.ts`, replace:

```ts
import { changeSkills, showSkills, type SkillAction } from "./skills.ts";
```

with:

```ts
import {
  changeSkills,
  shareSkill,
  showSkills,
  type SkillAction,
} from "./skills.ts";
```

In `src/core/jobs/edit/skills.test.ts`, replace:

```ts
  assert.deepEqual(showSkills(cvWith(null), {}), { refused: [], groups: [] });
```

with:

```ts
  assert.deepEqual(showSkills(cvWith(null), {}), {
    ...{ refused: [], groups: [], canShare: false },
  });
```

In `src/core/jobs/edit/skills.test.ts`, add at the end:

```ts
test("a skill goes in the group of the CV that has the same name, or in a new one", () => {
  const sheet = adaptAnyway(exampleCv, {
    skills: [
      { name: "tools", keywords: ["Git", [{ bold: "Invented Tool" }]] },
      { name: "Methods", keywords: ["Pairing"] },
    ],
  });
  const share = (words: string, cv = exampleCv) => shareSkill(cv, sheet, words);
  const own = skillsOf(exampleCv) ?? assert.fail();
  const [languages, tools] = own;
  assert.deepEqual(share("invented tool"), {
    field: "sections[0].items",
    value: [
      languages,
      {
        ...{ name: "Tools" },
        keywords: [...(tools?.keywords ?? []), [{ bold: "Invented Tool" }]],
      },
    ],
  });
  assert.deepEqual(share("pairing")?.value, [
    ...own,
    { name: "Methods", keywords: ["Pairing"] },
  ]);
  assert.deepEqual([share("git"), share("unknown")], [null, null]);
  assert.equal(share("pairing", cvWith(null)), null);
});
```

In `src/core/jobs/edit/calls.test.ts`, add at the end:

```ts
const added = { do: "addSkill", group: "Tools", skill: "Invented Tool" };
const share = { skill: "invented tool" };
const toolsIn = (content: unknown) => {
  const { sections } = JSON.parse(String(content)) as typeof exampleCv;
  const [part] = sections;
  return part?.type === "skills" ? part.items[1]?.keywords : undefined;
};

test("a skill is put in the CV, and nothing else of the application", async () => {
  const { disk, change, view, ask } = await opened();
  await change(added);
  await change({ do: "set", field: "basics.label", value: "Tester" });
  const before = disk.files.get(path);
  const { skills, cvProblem } = await view("share", share);
  assert.equal(cvProblem, null);
  assert.deepEqual(toolsIn(disk.files.get(cvPath)), [
    ...["Node.js", "PostgreSQL", "Git", "Invented Tool"],
  ]);
  const { basics } = JSON.parse(
    String(disk.files.get(cvPath)),
  ) as typeof exampleCv;
  assert.deepEqual(basics, exampleCv.basics);
  assert.equal(disk.files.get(path), before);
  assert.ok(skills.groups[1]?.skills.every(({ isOwn }) => isOwn));
  // Undo belongs to the application, and the history of the CV to its own page.
  await view("undo");
  assert.equal(toolsIn(disk.files.get(cvPath))?.length, 4);
  await ask("undo");
  assert.equal(toolsIn(disk.files.get(cvPath))?.length, 3);
});

test("a skill that is there already, or that no application has, is not put in the CV", async () => {
  const { disk, ask, view } = await opened();
  const before = disk.files.get(cvPath);
  await view("share", { skill: "git" });
  await view("share", share);
  for (const body of [null, {}, { skill: 1 }, { ...share, cv: "other" }]) {
    assert.equal(await ask("application/share", body), null);
  }
  assert.equal(disk.files.get(cvPath), before);
});

test("nothing is added to a CV that waits for something, and the page says why", async () => {
  const { disk, ask, change, view } = await opened();
  await change(added);
  const { revision } = (await ask("open")) as View;
  const emptied = { do: "set", field: "basics.firstName", value: "" };
  await ask("change", { change: emptied, revision });
  const before = disk.files.get(cvPath);
  const { cvProblem } = await view("share", share);
  assert.match(cvProblem ?? "", /missing, empty or wrong/u);
  assert.equal(disk.files.get(cvPath), before);
  await ask("undo");
  disk.files.set(cvPath, "{");
  assert.ok((await view("share", share)).cvProblem);
  assert.equal(disk.files.get(cvPath), "{");
});

test("a page of the CV cannot put a whole value in it", async () => {
  const { ask } = await opened();
  const { revision } = (await ask("open")) as View;
  const change = { do: "put", field: "sections", value: [] };
  assert.equal(await ask("change", { change, revision }), null);
});
```

In `src/editor/application.test.ts`, add at the end:

```ts
test("one button puts an added skill in the CV, where every application finds it", async (t) => {
  const changes: Changes = {
    skills: [{ name: "Tools", keywords: ["Git", "Invented Tool"] }],
    added: ["Invented Tool"],
  };
  const { disk, page, press, saved } = await edit(t, { changes });
  const skills = page.locator("#skills");
  await skills.getByText(words.notInCv).waitFor();
  await press(`Invented Tool: ${words.shareSkill}`);
  const box = skills.getByLabel("Invented Tool", { exact: true });
  await box.waitFor();
  assert.ok(await box.isChecked());
  assert.equal(await skills.getByText(words.notInCv).count(), 0);
  assert.match(String(disk.files.get(cvPath)), /"Invented Tool"/u);
  assert.deepEqual(saved().changes, changes);
});

test("without skills in the CV, none can be put there", async (t) => {
  const sections = exampleCv.sections.filter(({ type }) => type !== "skills");
  const changes: Changes = {
    sections: [
      { type: "skills", title: "Skills", items: [{ name: "Git" }] },
    ],
    added: ["Git"],
  };
  const cv = { ...exampleCv, sections };
  const { page } = await edit(t, { changes, cv });
  await page.locator("#skills").getByText(words.notInCv).waitFor();
  assert.equal(await page.getByText(words.shareSkill).count(), 0);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/edit/skills.test.ts src/core/jobs/edit/calls.test.ts src/editor/application.test.ts
```

`shareSkill` does not exist, and no call answers.

- [ ] **Write the implementation**

In `src/core/cv/edit/change-cv.ts`, replace:

```ts
export type Change = z.output<typeof changeFormat>;
```

with:

```ts
export type Change = z.output<typeof changeFormat>;

/** Only the program asks for it: a whole value in a field. */
export interface Put {
  readonly do: "put";
  readonly field: string;
  readonly value: unknown;
}
```

In `src/core/cv/edit/change-cv.ts`, replace:

```ts
export function changeCv(draft: Cv, change: Change): Cv | null {
  const cv = structuredClone(draft);
```

with:

```ts
export function changeCv(draft: Cv, change: Change | Put): Cv | null {
  if (change.do === "put") return putIn(draft, change.field, change.value);
  const cv = structuredClone(draft);
```

In `src/core/cv/edit/session.ts`, replace:

```ts
import { changeCv, finishCv, type Change } from "./change-cv.ts";
```

with:

```ts
import { changeCv, finishCv, type Change, type Put } from "./change-cv.ts";
```

In `src/core/cv/edit/session.ts`, replace:

```ts
  FileSession<Cv, Change, EditProblem>,
  "state"
```

with:

```ts
  FileSession<Cv, Change | Put, EditProblem>,
  "state"
```

In `src/core/cv/edit/session.ts`, replace:

```ts
const kind: FileKind<Cv, Change, EditProblem> = {
```

with:

```ts
const kind: FileKind<Cv, Change | Put, EditProblem> = {
```

In `src/core/jobs/edit/skills.ts`, replace:

```ts
    readonly skills: readonly Shown[];
  })[];
}
```

with:

```ts
    readonly skills: readonly Shown[];
  })[];
  /** Whether the CV has a place for one more skill. */
  readonly canShare: boolean;
}
```

In `src/core/jobs/edit/skills.ts`, replace:

```ts
  return {
    refused,
    groups: [
```

with:

```ts
  return {
    refused,
    canShare: skillsOf(cv) !== null,
    groups: [
```

In `src/core/jobs/edit/skills.ts`, replace:

```ts
/** The sheet after an action on its skills, or null when it is refused. */
```

with:

```ts
/** What to put in the CV for it to hold this skill of the sheet, or null when there is nothing to do. */
export function shareSkill(cv: Cv, sheet: Cv, words: string) {
  const own = skillsOf(cv);
  const choice = leftOut(skillsOf(sheet) ?? [], own ?? []).find(
    (it) => wordsOfChoice(it) === words,
  );
  if (own === null || choice === undefined) return null;
  const at = cv.sections.findIndex(({ type }) => type === "skills");
  const field = `sections[${String(at)}].items`;
  return { field, value: withChoice(own, choice) };
}

/** The sheet after an action on its skills, or null when it is refused. */
```

Write `src/core/jobs/edit/cv-page.ts` again:

```ts
import type { Put } from "../../cv/edit/change-cv.ts";
import type { Calls } from "../../cv/edit/page-server.ts";
import {
  openSession,
  type EditProblem,
  type Session,
} from "../../cv/edit/session.ts";
import type { Cv } from "../../cv/format.ts";
import type { CvStore } from "../../cv/load-cv.ts";

/** The editor of the CV of an application. */
export interface CvPage {
  readonly calls: Calls;
  /** What would lose something that was changed in the CV, or null. */
  readonly unsaved: () => Promise<EditProblem | null>;
  /**
   * Puts something in the CV, as one more action of its history. `make` gives null when there is
   * nothing to do. Gives what prevented it, or null.
   */
  readonly put: (
    make: (cv: Cv) => Omit<Put, "do"> | null,
  ) => Promise<EditProblem | null>;
}

const names = [
  ...["open", "change", "undo", "redo", "save", "keep", "take"],
  ...["measure", "fit"],
];

/** Opens the CV once its page is asked for: until then, it is only read. */
export function openCvPage(
  name: string,
  store: CvStore,
  callsOf: (session: Session) => Calls,
): CvPage {
  let opened: { readonly session: Session; readonly calls: Calls } | null =
    null;

  /** Whether the file changed elsewhere, when nothing that was written here would be lost. */
  async function isOld(session: Session) {
    const unsaved = await session.unsaved();
    return unsaved === null && session.state().problem !== null;
  }

  /** Gives what is wrong with the file, or null. */
  async function open() {
    if (opened !== null && !(await isOld(opened.session))) return null;
    const session = await openSession(name, store);
    if (!session.ok) return session.problem;
    opened = { session: session.value, calls: callsOf(session.value) };
    return null;
  }

  const answer = (call: string) => async (body: unknown) => {
    if (call === "open") await open();
    return (await opened?.calls[call]?.(body)) ?? null;
  };
  return {
    calls: Object.fromEntries(names.map((it) => [it, answer(it)])),
    unsaved: async () => (await opened?.session.unsaved()) ?? null,
    put: async (make) => {
      const broken = await open();
      if (broken !== null || opened === null) return broken;
      const { session } = opened;
      await session.save();
      const { cv, revision, problem } = session.state();
      const wanted = problem === null ? make(cv) : null;
      if (wanted === null) return problem;
      await session.change({ do: "put", ...wanted }, revision);
      return session.state().problem;
    },
  };
}
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
import { showSkills } from "./skills.ts";
```

with:

```ts
import { shareSkill, showSkills } from "./skills.ts";
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
/** A letter that is longer is seldom read to its end. */
```

with:

```ts
/** The `words` of a skill of the application. */
const shared = z.strictObject({ skill: z.string() });

/** A letter that is longer is seldom read to its end. */
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
      export: async () => ({ report: await exportFile() }),
```

with:

```ts
      share: async (body) => {
        const { success, data } = shared.safeParse(body);
        if (!success) return null;
        const problem = await cvPage.put((cv) =>
          shareSkill(cv, adapted(), data.skill),
        );
        await application.readCv();
        const shown = view();
        return problem === null
          ? shown
          : { ...shown, cvProblem: describe.problem(problem) };
      },
      export: async () => ({ report: await exportFile() }),
```

In `src/core/jobs/edit/view.ts`, replace:

```ts
  readonly keepSkill: string;
```

with:

```ts
  readonly keepSkill: string;
  readonly shareSkill: string;
```

In `src/messages/en.ts`, replace:

```ts
  keepSkill: "Keep it",
```

with:

```ts
  keepSkill: "Keep it",
  shareSkill: "Add to your CV",
```

In `src/editor/page/skills.js`, replace:

```js
 * @param {(asked: () => ApplicationChange | null) => void} page.change Calls `asked` once what was
 *   asked before is done.
 */
export function openSkills({ words, skillsOf, change }) {
```

with:

```js
 * @param {(asked: () => ApplicationChange | null) => void} page.change Calls `asked` once what was
 *   asked before is done.
 * @param {(skill: string) => void} page.share Puts a skill in the CV, by its `words`.
 */
export function openSkills({ words, skillsOf, change, share }) {
```

In `src/editor/page/skills.js`, replace:

```js
      ...(skill.isOwn
        ? []
        : [actionOn(remove, remove, skill, tickTo(skill.words, false))]),
    ]);
  }
```

with:

```js
      ...(skill.isOwn
        ? []
        : [
            ...(skillsOf().canShare ? [shareButton(skill)] : []),
            actionOn(remove, remove, skill, tickTo(skill.words, false)),
          ]),
    ]);
  }

  /** @param {Skill} skill */
  function shareButton(skill) {
    const element = button(words.shareSkill, () => {
      share(skill.words);
    });
    element.ariaLabel = `${skill.text}: ${words.shareSkill}`;
    // Once it is done, the box of this skill takes the focus.
    element.dataset.key = skill.words;
    return element;
  }
```

In `src/editor/page/application.js`, replace:

```js
  change: (asked) => {
    change(asked, { draws: true });
  },
});
```

with:

```js
  change: (asked) => {
    change(asked, { draws: true });
  },
  share: (skill) => {
    void application.ask("share", () => ({ skill }), { checks: true });
  },
});
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/edit/skills.test.ts src/core/jobs/edit/calls.test.ts src/core/cv/edit/session.test.ts
node --test src/editor/application.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Put a skill of an application in the CV"
```
