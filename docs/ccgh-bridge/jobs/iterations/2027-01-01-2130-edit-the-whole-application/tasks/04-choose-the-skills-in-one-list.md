---
title: Choose and add skills in one list
order: 4
issue: 126
github:
  state: closed
  pr: 134
  merged_at: 2027-01-01T22:40:44Z
  synced_at: 2027-01-02T11:47:37.105Z
---

# Choose and add skills in one list

The panel shows the skills of the sheet, then a second list with those that are left out. This task makes one list of it, with every skill of
the CV, ticked or not, in its group. A skill, or a group, can be added there. One that neither the CV nor the person gave is still refused,
and the person can now keep it. The last skill can be left out: the part then leaves the sheet.

**Files**

- Modify: `src/core/jobs/edit/skills.ts`, `src/core/jobs/edit/change-application.ts`, `src/core/jobs/edit/calls.ts`,
  `src/core/jobs/edit/view.ts`, `src/editor/page/skills.js`, `src/editor/page/application.html`, `src/editor/page/editor.css`,
  `src/messages/en.ts`
- Test: `src/core/jobs/edit/skills.test.ts`, `src/core/jobs/edit/session.test.ts`, `src/editor/application.test.ts`

**Interfaces**

- Consumes: `compareSheets`, `insertIn`, `refusedSkills` and `keepChanges` of the tasks before.
- Produces: `showSkills(cv, changes): ShownSkills`, which is `{ refused, groups }`, where a group and a skill have `at`, their place on the
  sheet or null, and `isOwn`, whether the CV holds them; `changeSkills(sheet, action, cv): Cv | null`; the actions `addSkill` (`group`,
  `skill`) and `keep` (`skill`).

- [ ] **Write the failing test**

Write `src/core/jobs/edit/skills.test.ts` again:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleCv } from "../../cv/example.ts";
import type { Cv } from "../../cv/format.ts";
import { adaptAnyway, skillsOf, type Skills } from "../adapt-cv.ts";
import { changeSkills, showSkills, type SkillAction } from "./skills.ts";

const chosen: Skills = [{ name: "Tools", keywords: ["Git", "Node.js"] }];
const typesOf = ({ sections }: Cv) => sections.map(({ type }) => type);

/** The example, with these skills. */
const cvWith = (items: Skills | null): Cv => ({
  ...exampleCv,
  sections: exampleCv.sections
    .filter(({ type }) => type !== "skills" || items !== null)
    .map((it) =>
      it.type === "skills" && items !== null ? { ...it, items } : it,
    ),
});

/** The skills of the sheet after an action, "gone" without them, or null when it is refused. */
function after(action: SkillAction, skills: Skills | null = chosen, cv = exampleCv) {
  const sheet = adaptAnyway(cv, skills === null ? {} : { skills });
  const next = changeSkills(sheet, action, cv);
  return next && (skillsOf(next) ?? "gone");
}

/** Each group, and its skills: in brackets those that the sheet does not show, with a star the added ones. */
function listed(cv: Cv, skills?: Skills, added: string[] = []) {
  const changes = skills === undefined ? {} : { skills, added };
  const write = (it: { text: string; at: number | null; isOwn: boolean }) =>
    `${it.at === null ? `[${it.text}]` : it.text}${it.isOwn ? "" : "*"}`;
  return showSkills(cv, changes).groups.map(({ name, skills: all, ...group }) => [
    write({ text: name, ...group }),
    ...all.map(write),
  ]);
}

test("every skill of the CV is in the list, in its group, whether it is shown or not", () => {
  assert.deepEqual(listed(exampleCv), [
    ["Languages", "TypeScript", "SQL", "HTML and CSS"],
    ["Tools", "Node.js", "PostgreSQL", "Git"],
  ]);
  assert.deepEqual(listed(exampleCv, chosen), [
    ["Tools", "Git", "Node.js", "[PostgreSQL]"],
    ["[Languages]", "[TypeScript]", "[SQL]", "[HTML and CSS]"],
  ]);
  const { groups } = showSkills(exampleCv, { skills: chosen });
  assert.deepEqual(groups[0]?.skills, [
    { text: "Git", words: "git", at: 0, isOwn: true },
    { text: "Node.js", words: "node.js", at: 1, isOwn: true },
    { text: "PostgreSQL", words: "postgresql", at: null, isOwn: true },
  ]);
});

test("the skills stay in the list when their part has left the sheet", () => {
  const order = typesOf(exampleCv).filter((type) => type !== "skills");
  const { groups } = showSkills(exampleCv, { order });
  assert.deepEqual(
    groups.map(({ name, at, skills }) => [name, at, skills.length]),
    [
      ["Languages", null, 3],
      ["Tools", null, 3],
    ],
  );
});

test("a skill goes at the end of its group, with the exact text of the CV", () => {
  const bold = [{ bold: "Post" }, "greSQL"];
  const cv = cvWith([{ name: "Tools", keywords: ["Git", "Node.js", bold] }]);
  assert.deepEqual(after({ do: "tick", skill: "postgresql" }, chosen, cv), [
    { name: "Tools", keywords: ["Git", "Node.js", bold] },
  ]);
});

test("a group that the sheet does not have comes back with its skill", () => {
  assert.deepEqual(after({ do: "tick", skill: "sql" }), [
    ...chosen,
    { name: "Languages", keywords: ["SQL"] },
  ]);
  const alone = cvWith([...chosen, { name: "Accessibility" }]);
  assert.deepEqual(listed(alone, chosen)[1], [
    ...["[Accessibility]", "[Accessibility]"],
  ]);
  assert.deepEqual(
    after({ do: "tick", skill: "accessibility" }, chosen, alone),
    [...chosen, { name: "Accessibility" }],
  );
});

test("only a skill of the CV can be ticked, and only once", () => {
  for (const skill of ["invented tool", "git", "Git", ""]) {
    assert.equal(after({ do: "tick", skill }), null, skill);
  }
});

test("a skill is left out, and a group that loses its last one goes too", () => {
  assert.deepEqual(after({ do: "leave", group: 0, skill: 1 }, null), [
    { name: "Languages", keywords: ["TypeScript", "HTML and CSS"] },
    { name: "Tools", keywords: ["Node.js", "PostgreSQL", "Git"] },
  ]);
  const two = [...chosen, { name: "Languages", keywords: ["SQL"] }];
  assert.deepEqual(after({ do: "leave", group: 1, skill: 0 }, two), chosen);
  assert.deepEqual(after({ do: "leave", group: 1 }, two), chosen);
});

test("without its last skill the part leaves the sheet, and a ticked one brings it back", () => {
  const one = [{ name: "Tools", keywords: ["Git"] }];
  assert.equal(after({ do: "leave", group: 0 }), "gone");
  const sheet = changeSkills(
    adaptAnyway(exampleCv, { skills: one }),
    { do: "leave", group: 0, skill: 0 },
    exampleCv,
  );
  assert.ok(sheet);
  assert.equal(typesOf(sheet)[0], "work");
  const back = changeSkills(sheet, { do: "tick", skill: "git" }, exampleCv);
  assert.ok(back);
  assert.deepEqual(back.sections[0], {
    ...{ type: "skills", title: "Skills", items: one },
  });
});

test("a skill is added at the end of a group, and a group at the end of the part", () => {
  const add = (group: string, skill: string) =>
    after({ do: "addSkill", group, skill });
  assert.deepEqual(add("tools", "  Invented  Tool "), [
    { name: "Tools", keywords: ["Git", "Node.js", "Invented Tool"] },
  ]);
  // The name of a group that is left out is the one of the CV.
  assert.deepEqual(add("languages", "Rust"), [
    ...chosen,
    { name: "Languages", keywords: ["Rust"] },
  ]);
  assert.deepEqual(add("Methods", "Pairing"), [
    ...chosen,
    { name: "Methods", keywords: ["Pairing"] },
  ]);
  for (const [group, skill] of [
    ["Tools", " "],
    ["", "Rust"],
    ["Tools", "GIT"],
  ] as const) {
    assert.equal(add(group, skill), null);
  }
});

test("adding a skill of the CV ticks it, as the CV writes it", () => {
  const add = { do: "addSkill", group: "Tools", skill: "sql" } as const;
  assert.deepEqual(after(add), [
    ...chosen,
    { name: "Languages", keywords: ["SQL"] },
  ]);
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

test("a skill that was added is marked, and one that is refused is apart", () => {
  const skills = [{ name: "Tools", keywords: ["Gone", "Git", "New"] }];
  assert.deepEqual(listed(exampleCv, skills, ["new"])[0], [
    ...["Tools", "Git", "New*", "[Node.js]", "[PostgreSQL]"],
  ]);
  const { refused } = showSkills(exampleCv, { skills, added: ["new"] });
  assert.deepEqual(refused, [
    { text: "Gone", words: "gone", group: 0, skill: 0 },
  ]);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 0 }, skills), [
    { name: "Tools", keywords: ["Git", "New"] },
  ]);
  const renamed = [{ name: "My tools", keywords: ["Git"] }];
  assert.equal(listed(exampleCv, renamed, ["My tools"])[0]?.[0], "My tools*");
});

test("without skills in the CV nor on the sheet, there is no list", () => {
  assert.deepEqual(showSkills(cvWith(null), {}), { refused: [], groups: [] });
  const add = { do: "addSkill", group: "Tools", skill: "Git" } as const;
  assert.equal(after(add, null, cvWith(null)), null);
  const { refused } = showSkills(cvWith(null), { skills: chosen });
  assert.equal(refused.length, 3);
});

test("a skill that the CV holds twice is shown once, and leaves every group", () => {
  const cv = cvWith([
    { name: "Tools", keywords: ["Git", "SQL"] },
    { name: "Data", keywords: [[{ bold: "sql" }], "R"] },
  ]);
  assert.deepEqual(listed(cv), [
    ["Tools", "Git", "SQL"],
    ["Data", "R"],
  ]);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 1 }, null, cv), [
    { name: "Tools", keywords: ["Git"] },
    { name: "Data", keywords: ["R"] },
  ]);
  assert.deepEqual(listed(cv, [{ name: "Tools", keywords: ["Git"] }]), [
    ["Tools", "Git", "[SQL]"],
    ["[Data]", "[R]"],
  ]);
});

test("a skill that is being written has no line in the list", () => {
  assert.deepEqual(listed(exampleCv, [{ name: "Tools", keywords: ["", "Git"] }])[0], [
    ...["Tools", "Git", "[Node.js]", "[PostgreSQL]"],
  ]);
});
```

In `src/core/jobs/edit/session.test.ts`, add at the end:

```ts
test("a skill that is refused is kept by the person, and then it is theirs", async () => {
  const gone = [{ name: "Tools", keywords: ["Gone", "Lost", "Git"] }];
  const { ask, saved } = await opened({ skills: gone });
  assert.equal(await ask({ do: "keep", skill: "git" }), false);
  assert.equal(await ask({ do: "keep", skill: "gone" }), true);
  assert.deepEqual(saved().changes, { skills: gone, added: ["Gone"] });
  assert.equal(await ask({ do: "keep", skill: "gone" }), false);
  await ask({ do: "leave", group: 0, skill: 0 });
  assert.deepEqual(saved().changes, {
    skills: [{ name: "Tools", keywords: ["Lost", "Git"] }],
  });
  await ask({ do: "addSkill", group: "Tools", skill: "Invented Tool" });
  assert.deepEqual(saved().changes.added, ["Invented Tool"]);
});
```

In `src/editor/application.test.ts`, replace:

```ts
  await press(`Tools: ${words.leaveGroup}`);
  await until(() => saved().changes.skills?.length === 1, "without it");
  await page
    .getByRole("button", { name: `Languages: ${words.leaveGroup}` })
    .and(page.locator(":disabled"))
    .waitFor();
  await page.click("#undo");
  await until(() => saved().changes.skills?.length === 2, "undone");
});

test("the last skill cannot be left out", async (t) => {
  const changes = { skills: [{ name: "Tools", keywords: ["Git"] }] };
  const { page } = await edit(t, { changes });
  const git = page.locator("#skills").getByLabel("Git", { exact: true });
  assert.deepEqual(
    [await git.isChecked(), await git.isDisabled()],
    [true, true],
  );
});

test("a skill that the CV no longer holds is shown first, and removed by its button", async (t) => {
  const changes = { skills: [{ name: "Tools", keywords: ["Gone", "Git"] }] };
  const { page, sheet, saved, press } = await edit(t, { changes });
  await page.getByText(words.unknownSkills).waitFor();
  await sheet.getByText("Gone").waitFor();
  await press(`Gone: ${words.remove}`);
  await page.getByText(words.unknownSkills).waitFor({ state: "detached" });
  assert.deepEqual(keywordsOf(saved()), [["Git"]]);
});
```

with:

```ts
  await press(`Tools: ${words.leaveGroup}`);
  await until(() => saved().changes.skills?.length === 1, "without it");
  await page.click("#undo");
  await until(() => saved().changes.skills?.length === 2, "undone");
});

test("the last skill can be left out, and brings its part back", async (t) => {
  const changes = { skills: [{ name: "Tools", keywords: ["Git"] }] };
  const { page, sheet, saved } = await edit(t, { changes });
  const git = page.locator("#skills").getByLabel("Git", { exact: true });
  await git.click();
  await until(() => saved().changes.order?.length === 7, "without its part");
  assert.equal(await sheet.locator(".cv-keyword").count(), 0);
  assert.equal(await git.isChecked(), false);
  await git.click();
  await until(() => keywordsOf(saved())?.[0]?.join() === "Git", "it is back");
  assert.equal(saved().changes.order, undefined);
});

const addedTo = ({ changes }: Application) =>
  (changes.added ?? []).map(lettersOf).join();

test("a refused skill is shown first, and its buttons keep it or remove it", async (t) => {
  const changes = {
    skills: [{ name: "Tools", keywords: ["Gone", "Lost", "Git"] }],
  };
  const { page, sheet, saved, press } = await edit(t, { changes });
  await page.getByText(words.unknownSkills).waitFor();
  await sheet.getByText("Gone").waitFor();
  await press(`Gone: ${words.remove}`);
  await until(() => keywordsOf(saved())?.[0]?.join() === "Lost,Git", "removed");
  await press(`Lost: ${words.keepSkill}`);
  await page.getByText(words.unknownSkills).waitFor({ state: "detached" });
  await until(() => addedTo(saved()) === "Lost", "kept");
  await page.locator("#skills").getByText(words.notInCv).waitFor();
});

test("skills are added one after the other with the keyboard, and a group too", async (t) => {
  const { page, sheet, saved, press, disk } = await edit(t);
  const before = disk.files.get(cvPath);
  const skills = page.locator("#skills");
  const field = skills.getByLabel(`Tools: ${words.addSkill}`, { exact: true });
  await field.fill("Invented Tool");
  await field.press("Enter");
  await sheet.getByText("Invented Tool", { exact: true }).waitFor();
  await field.and(page.locator(":focus")).waitFor();
  assert.equal(await field.inputValue(), "");
  await page.keyboard.type("Another Tool");
  await page.keyboard.press("Enter");
  await until(() => saved().changes.added?.length === 2, "two skills");
  await skills.getByText(words.notInCv).nth(1).waitFor();
  await press(`Another Tool: ${words.remove}`);
  await until(() => addedTo(saved()) === "Invented Tool", "one");

  await skills.getByLabel(words.groupName, { exact: true }).fill("Methods");
  await skills.getByLabel(words.firstSkill, { exact: true }).fill("Pairing");
  await press(words.addGroup);
  await until(() => saved().changes.skills?.length === 3, "a group");
  assert.deepEqual(saved().changes.skills?.at(-1), {
    ...{ name: "Methods", keywords: ["Pairing"] },
  });
  assert.equal(disk.files.get(cvPath), before);
});

test("what is typed in the panel stays there when the list changes", async (t) => {
  const { page, saved } = await edit(t);
  const skills = page.locator("#skills");
  const field = skills.getByLabel(`Tools: ${words.addSkill}`, { exact: true });
  await field.fill("Inven");
  await skills.getByLabel("Git", { exact: true }).click();
  await until(() => saved().changes.skills !== undefined, "left out");
  await skills.locator("input:not(:checked)").first().waitFor();
  assert.equal(await field.inputValue(), "Inven");
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/edit/skills.test.ts src/core/jobs/edit/session.test.ts src/editor/application.test.ts
```

The list has another form, and the two new actions are refused.

- [ ] **Write the implementation**

Write `src/core/jobs/edit/skills.ts` again:

```ts
import { z } from "zod";
import { insertIn } from "../../cv/edit/change-cv.ts";
import { cleanText } from "../../cv/edit/clean-text.ts";
import type { Cv, Text } from "../../cv/format.ts";
import {
  adaptAnyway,
  lettersOf,
  refusedSkills,
  skillsOf,
  unknownSkills,
  wordsOf,
  type Skills,
} from "../adapt-cv.ts";
import type { Changes } from "../application.ts";
import { compareSheets } from "./compare.ts";

const index = z.int().min(0);

/** What a page may ask of the skills, beside what it writes on the sheet. */
export const skillActions = [
  /** `skill` is the `words` of one of the CV that is left out. */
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
  /** `group` is the name of a group, which is added when there is none. */
  z.strictObject({
    do: z.literal("addSkill"),
    group: z.string(),
    skill: z.string(),
  }),
] as const;

export type SkillAction = z.output<(typeof skillActions)[number]>;

/** A skill, or a group, without bold. */
interface Shown {
  readonly text: string;
  /** The same for two texts that are the same skill. */
  readonly words: string;
  /** Its place on the sheet, or null when it is left out. */
  readonly at: number | null;
  /** Whether the CV holds it. The person added the others. */
  readonly isOwn: boolean;
}

export interface ShownSkills {
  /** Those that neither the CV nor the person gave. `skill` is null for the name of a group. */
  readonly refused: readonly (Pick<Shown, "text" | "words"> & {
    readonly group: number;
    readonly skill: number | null;
  })[];
  /** The groups of the sheet, in its order, then those of the CV that it does not show. */
  readonly groups: readonly (Omit<Shown, "text" | "words"> & {
    readonly name: string;
    /** Those of the sheet, then those of the CV that are left out. */
    readonly skills: readonly Shown[];
  })[];
}

/** All the skills that an application has or could have. */
export function showSkills(cv: Cv, changes: Changes): ShownSkills {
  const own = skillsOf(cv) ?? [];
  const sheet = skillsOf(adaptAnyway(cv, changes)) ?? [];
  const named = (text: Text) => ({ text: lettersOf(text), words: wordsOf(text) });
  const refused = refusedSkills(changes, cv).map(({ text, ...place }) => ({
    ...named(text),
    ...place,
  }));
  const added = new Set(
    unknownSkills(sheet, cv).map(({ text }) => wordsOf(text)),
  );
  const isOwn = (words: string) => !added.has(words);

  const left = leftOut(own, sheet);
  const leftIn = (group: string) =>
    left
      .filter((it) => wordsOf(it.group) === group)
      .map((it) => ({
        ...{ ...named(it.skill ?? it.group), at: null, isOwn: true },
      }));
  const seen = new Set(["", ...refused.map(({ words }) => words)]);
  const names = sheet.map(({ name }) => wordsOf(name));
  const groups = sheet.map(({ name, keywords = [] }, at) => {
    const skills = keywords.flatMap((text, place) => {
      const skill = named(text);
      if (seen.has(skill.words)) return [];
      seen.add(skill.words);
      return [{ ...skill, at: place, isOwn: isOwn(skill.words) }];
    });
    const words = wordsOf(name);
    // Two groups may have the same name: a skill that is ticked goes in the first one.
    const others = names.indexOf(words) === at ? leftIn(words) : [];
    return {
      ...{ name: lettersOf(name), at, isOwn: isOwn(words) },
      skills: [...skills, ...others],
    };
  });
  const gone = new Map(
    left
      .filter(({ group }) => !names.includes(wordsOf(group)))
      .map(({ group }) => [wordsOf(group), lettersOf(group)]),
  );
  return {
    refused,
    groups: [
      ...groups,
      ...[...gone].map(([words, name]) => ({
        ...{ name, at: null, isOwn: true, skills: leftIn(words) },
      })),
    ],
  };
}

/** The sheet after an action on its skills, or null when it is refused. */
export function changeSkills(
  sheet: Cv,
  action: SkillAction,
  cv: Cv,
): Cv | null {
  const skills = changeItems(skillsOf(sheet) ?? [], action, cv);
  if (skills === null) return null;
  const { sections } = sheet;
  if (skillsOf(sheet) !== null) {
    // The format refuses an empty part.
    const isKept = ({ type }: Cv["sections"][number]) =>
      type !== "skills" || skills.length > 0;
    return {
      ...sheet,
      sections: sections
        .filter(isKept)
        .map((it) => (it.type === "skills" ? { ...it, items: skills } : it)),
    };
  }
  const own = cv.sections.find(({ type }) => type === "skills");
  const at = compareSheets(cv, sheet).left.find(({ value }) => value === own)?.at;
  return own === undefined || at === undefined || at === null
    ? null
    : insertIn(sheet, { list: "sections", at }, { ...own, items: skills });
}

function changeItems(
  skills: Skills,
  action: SkillAction,
  cv: Cv,
): Skills | null {
  const left = leftOut(skillsOf(cv) ?? [], skills);
  switch (action.do) {
    case "tick": {
      const choice = left.find((it) => wordsOfChoice(it) === action.skill);
      return choice === undefined ? null : withChoice(skills, choice);
    }
    case "addSkill": {
      const [name, skill] = [action.group, action.skill].map(cleanText) as [
        Text,
        Text,
      ];
      const words = wordsOf(skill);
      const isThere = choicesOf(skills).some((it) => wordsOfChoice(it) === words);
      if (isThere || words === "" || wordsOf(name) === "") return null;
      const choice = left.find((it) => wordsOfChoice(it) === words);
      const group = (skillsOf(cv) ?? []).find(
        (it) => wordsOf(it.name) === wordsOf(name),
      );
      return withChoice(
        skills,
        choice ?? { group: group?.name ?? name, skill },
      );
    }
    case "leave":
      return leave(skills, action);
    case "moveSkill": {
      const keywords = skills[action.group]?.keywords ?? [];
      const moved = move(keywords, action);
      return (
        moved &&
        skills.map((it, at) =>
          at === action.group ? { ...it, keywords: moved } : it,
        )
      );
    }
    case "moveGroup":
      return move(skills, action);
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
  skills: Skills,
  { group, skill }: Extract<SkillAction, { do: "leave" }>,
): Skills | null {
  const place = skills[group];
  if (place === undefined) return null;
  if (skill === undefined) return skills.toSpliced(group, 1);
  const text = place.keywords?.[skill];
  if (text === undefined) return null;
  const words = wordsOf(text);
  return skills.flatMap((it) => {
    if (it.keywords === undefined) return [it];
    const keywords = it.keywords.filter((own) => wordsOf(own) !== words);
    return keywords.length === 0 ? [] : [{ ...it, keywords }];
  });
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

In `src/core/jobs/edit/change-application.ts`, replace:

```ts
  ...skillActions,
]);
```

with:

```ts
  ...skillActions,
  /** The person confirms a skill that is refused. `skill` is its `words`. */
  z.strictObject({ do: z.literal("keep"), skill: z.string() }),
]);
```

In `src/core/jobs/edit/change-application.ts`, replace:

```ts
  const sheet = changeSheet(draft.changes, change, cv);
  return sheet && { ...draft, changes: keepChanges(cv, sheet, draft.changes) };
}
```

with:

```ts
  const before = draft.changes;
  const sheet = changeSheet(before, change, cv);
  const kept = change.do === "keep" ? change.skill : null;
  return (
    sheet && { ...draft, changes: keepChanges(cv, sheet, { before, kept }) }
  );
}
```

In `src/core/jobs/edit/change-application.ts`, replace:

```ts
    : keepChanges(cv, finished.value, draft.changes);
```

with:

```ts
    : keepChanges(cv, finished.value, { before: draft.changes });
```

In `src/core/jobs/edit/change-application.ts`, replace:

```ts
 * those that were refused before still are.
 */
export function keepChanges(cv: Cv, sheet: Cv, before: Changes): Changes {
  const changes = changesBetween(cv, sheet);
  const seen = new Set(
    refusedSkills(before, cv).map(({ text }) => wordsOf(text)),
  );
```

with:

```ts
 * those that were refused before still are, except the one that the person keeps.
 */
function keepChanges(
  cv: Cv,
  sheet: Cv,
  { before, kept = null }: { before: Changes; kept?: string | null },
): Changes {
  const changes = changesBetween(cv, sheet);
  const seen = new Set(
    refusedSkills(before, cv)
      .map(({ text }) => wordsOf(text))
      .filter((words) => words !== kept),
  );
```

In `src/core/jobs/edit/change-application.ts`, replace:

```ts
    default: {
      const next = changeSkills(changes, change, cv);
      return next && adaptAnyway(cv, next);
    }
  }
```

with:

```ts
    case "keep": {
      const refused = refusedSkills(changes, cv);
      const isRefused = refused.some(
        ({ text }) => wordsOf(text) === change.skill,
      );
      return isRefused ? sheet : null;
    }
    default:
      return changeSkills(sheet, change, cv);
  }
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
      skills: showSkills(own, changes.skills),
```

with:

```ts
      skills: showSkills(own, changes),
```

In `src/core/jobs/edit/view.ts`, replace:

```ts
  readonly skills: string;
  readonly unknownSkills: string;
  readonly leftSkills: string;
  readonly leaveGroup: string;
```

with:

```ts
  readonly skills: string;
  readonly unknownSkills: string;
  readonly keepSkill: string;
  /** Said of what the CV does not hold. */
  readonly notInCv: string;
  readonly leaveGroup: string;
  readonly addSkill: string;
  readonly addGroup: string;
  readonly groupName: string;
  readonly firstSkill: string;
```

In `src/messages/en.ts`, replace:

```ts
  skills: "Skills",
  unknownSkills: "Your CV does not hold these. Remove them to export:",
  leftSkills: "Left out",
  leaveGroup: "Leave out",
```

with:

```ts
  skills: "Your skills",
  unknownSkills:
    "Your CV does not hold these, and you did not add them. Keep them only if they are true:",
  keepSkill: "Keep it",
  notInCv: "Not in your CV",
  leaveGroup: "Leave out",
  addSkill: "Add a skill",
  addGroup: "Add a group",
  groupName: "Name of a new group",
  firstSkill: "Its first skill",
```

In `src/messages/en.ts`, replace:

```ts
    "The CV of the application does not hold these skills. Remove them, or add them to the CV if they are true:",
```

with:

```ts
    "The CV of the application does not hold these skills. Remove them, or keep them in its editor if they are true:",
```

In `src/messages/en.ts`, replace:

```ts
      return "Your CV does not hold some of these skills. Remove them in the panel.";
```

with:

```ts
      return "Your CV does not hold some of these skills. Keep them or remove them in the panel.";
```

Write `src/editor/page/skills.js` again:

```js
import { button, byId } from "./elements.js";

/**
 * @typedef {import("../../core/jobs/edit/skills.ts").ShownSkills} ShownSkills
 * @typedef {ShownSkills["groups"][number]} Group
 * @typedef {Group["skills"][number]} Skill
 * @typedef {import("../../core/jobs/edit/change-application.ts").ApplicationChange} ApplicationChange
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationWords} ApplicationWords
 */

/**
 * What to ask for, by what the application holds now, or null when there is nothing to do. What was
 * asked just before may have moved the skill that somebody clicks.
 *
 * @typedef {(now: ShownSkills) => ApplicationChange | null} Wanted
 */

/**
 * Every skill of the CV and of the application, in the groups of the sheet.
 *
 * @param {object} page
 * @param {ApplicationWords} page.words
 * @param {() => ShownSkills} page.skillsOf
 * @param {(asked: () => ApplicationChange | null) => void} page.change Calls `asked` once what was
 *   asked before is done.
 */
export function openSkills({ words, skillsOf, change }) {
  const box = byId("skills", HTMLElement);
  // Without a change, the panel is left alone: somebody may be using it.
  let drawn = "";

  /**
   * @param {string} text What the button shows.
   * @param {string} name What it does.
   * @param {{ text: string, words: string }} skill
   * @param {Wanted} wanted
   */
  function actionOn(text, name, skill, wanted) {
    const element = button(text, () => {
      change(() => wanted(skillsOf()));
    });
    element.ariaLabel = `${skill.text}: ${name}`;
    element.title = name;
    element.dataset.key = `${skill.words} ${name}`;
    element.disabled = wanted(skillsOf()) === null;
    return element;
  }

  /**
   * The two buttons that move something in its list.
   *
   * @param {{ text: string, words: string }} skill
   * @param {(step: -1 | 1) => Wanted} move
   */
  const movesOf = (skill, move) => [
    actionOn("\u2191", words.up, skill, move(-1)),
    actionOn("\u2193", words.down, skill, move(1)),
  ];

  /** @param {Skill} skill One of the CV. */
  function tickOf(skill) {
    const tick = document.createElement("input");
    tick.type = "checkbox";
    tick.checked = skill.at !== null;
    tick.dataset.key = skill.words;
    tick.addEventListener("change", () => {
      const wanted = tickTo(skill.words, tick.checked);
      change(() => wanted(skillsOf()));
    });
    const label = document.createElement("label");
    label.append(tick, skill.text);
    return label;
  }

  /** What is said of a skill, or of a group, that the CV does not hold. */
  const mark = () => textIn("span", words.notInCv, "note");

  /** @param {ShownSkills} skills */
  function refusedRows({ refused }) {
    if (refused.length === 0) return [];
    return [
      textIn("p", words.unknownSkills, "wrong"),
      ...refused.map((skill) => {
        const { keepSkill, remove } = words;
        const leave = removeRefused(skill.words, skill.skill === null);
        return rowOf([
          textIn("span", skill.text),
          actionOn(keepSkill, keepSkill, skill, keep(skill.words)),
          actionOn(remove, remove, skill, leave),
        ]);
      }),
    ];
  }

  /** @param {Group} group */
  function groupRows({ name, at, isOwn, skills }) {
    const own = { text: name, words: `group ${name}` };
    const title = [textIn("strong", name), ...(isOwn ? [] : [mark()])];
    if (at !== null) {
      const find = groupAt(name, at);
      const { leaveGroup: leave } = words;
      const leaveButton = actionOn(leave, leave, own, leaveGroup(find));
      leaveButton.dataset.place = String(at);
      title.push(
        ...movesOf(own, (step) => moveGroup(find, step)),
        leaveButton,
      );
    }
    return [
      rowOf(title),
      ...skills.map((skill) => skillRow(skill, at)),
      addField(name),
    ];
  }

  /**
   * @param {Skill} skill
   * @param {number | null} group
   */
  function skillRow(skill, group) {
    const { remove } = words;
    const name = skill.isOwn ? tickOf(skill) : textIn("span", skill.text);
    if (skill.at === null) return rowOf([name]);
    name.dataset.place = `${String(group)}.${String(skill.at)}`;
    return rowOf([
      name,
      ...(skill.isOwn ? [] : [mark()]),
      ...movesOf(skill, (step) => moveSkill(skill.words, step)),
      ...(skill.isOwn
        ? []
        : [actionOn(remove, remove, skill, tickTo(skill.words, false))]),
    ]);
  }

  /**
   * @param {string} name
   * @param {string} key
   */
  function inputOf(name, key) {
    const input = document.createElement("input");
    input.type = "text";
    input.ariaLabel = name;
    input.dataset.key = key;
    return input;
  }

  /**
   * Calls this when somebody presses Enter in one of the fields.
   *
   * @param {readonly HTMLInputElement[]} inputs
   * @param {() => void} act
   */
  function onEnter(inputs, act) {
    for (const input of inputs) {
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.isComposing) act();
      });
    }
  }

  /**
   * Adds what the fields hold, and empties them for the next one.
   *
   * @param {string} group
   * @param {readonly HTMLInputElement[]} inputs The last one holds the skill.
   */
  function add(group, inputs) {
    const skill = inputs.at(-1)?.value.trim() ?? "";
    if (group === "" || skill === "") return;
    for (const input of inputs) input.value = "";
    change(() => ({ do: "addSkill", group, skill }));
  }

  /** @param {string} group */
  function addField(group) {
    const input = inputOf(`${group}: ${words.addSkill}`, `add ${group}`);
    input.placeholder = words.addSkill;
    onEnter([input], () => {
      add(group, [input]);
    });
    return input;
  }

  function newGroup() {
    const name = inputOf(words.groupName, "new group");
    const skill = inputOf(words.firstSkill, "new skill");
    name.placeholder = words.groupName;
    skill.placeholder = words.firstSkill;
    const act = () => {
      add(name.value.trim(), [name, skill]);
    };
    onEnter([name, skill], act);
    return [name, skill, button(words.addGroup, act)];
  }

  /** @param {HTMLElement | undefined} element Or the first button beside it that can be used. */
  function goTo(element) {
    const isOff = element?.matches(":disabled") === true;
    /** @type {HTMLElement | null | undefined} */
    const other = element?.parentElement?.querySelector("button:enabled");
    (isOff ? other : element)?.focus();
  }

  /** @param {(element: HTMLElement) => boolean} isWanted */
  function find(isWanted) {
    /** @type {NodeListOf<HTMLElement>} */
    const all = box.querySelectorAll("[data-key], [data-place]");
    return [...all].find(isWanted);
  }

  /** What is typed and not sent yet, by the key of its field. */
  function typed() {
    /** @type {NodeListOf<HTMLInputElement>} */
    const inputs = box.querySelectorAll('input[type="text"]');
    return [...inputs].map((it) => ({ key: it.dataset.key, value: it.value }));
  }

  return {
    draw() {
      const skills = skillsOf();
      const now = JSON.stringify(skills);
      if (now === drawn) return;
      drawn = now;
      const active = document.activeElement;
      const key =
        active instanceof HTMLElement && box.contains(active)
          ? active.dataset.key
          : undefined;
      const kept = typed();
      const isEmpty = skills.groups.length === 0;
      box.replaceChildren(
        ...refusedRows(skills),
        ...skills.groups.flatMap(groupRows),
        ...(isEmpty ? [] : newGroup()),
      );
      box.parentElement?.toggleAttribute("hidden", box.childElementCount === 0);
      for (const { key: own, value } of kept) {
        const input = find((it) => it.dataset.key === own);
        if (input instanceof HTMLInputElement) input.value = value;
      }
      if (key !== undefined) goTo(find((it) => it.dataset.key === key));
    },

    /**
     * Goes to a skill, or to a group without `skill`, by its place in the application.
     *
     * @param {number} group
     * @param {number} [skill]
     */
    focus(group, skill) {
      const place = [group, ...(skill === undefined ? [] : [skill])].join(".");
      const found = find((it) => it.dataset.place === place);
      goTo(found?.querySelector("input") ?? found);
    },
  };
}

/**
 * Where a skill of the sheet is, by its words.
 *
 * @param {ShownSkills} now
 * @param {string} words
 */
function placeOf({ groups }, words) {
  for (const { at: group, skills } of groups) {
    const shown = skills.flatMap(({ at, ...it }) =>
      at === null ? [] : [{ ...it, at }],
    );
    const index = shown.findIndex((it) => it.words === words);
    const at = shown[index]?.at;
    if (group !== null && at !== undefined) return { group, shown, index, at };
  }
  return null;
}

/**
 * @param {string} words
 * @param {boolean} isChosen Whether the sheet shows it afterwards.
 * @returns {Wanted}
 */
function tickTo(words, isChosen) {
  return (now) => {
    const place = placeOf(now, words);
    if (isChosen) return place === null ? { do: "tick", skill: words } : null;
    return place && { do: "leave", group: place.group, skill: place.at };
  };
}

/**
 * @param {string} words
 * @param {-1 | 1} step
 * @returns {Wanted}
 */
function moveSkill(words, step) {
  return (now) => {
    const place = placeOf(now, words);
    const to = place?.shown[place.index + step]?.at;
    if (place === null || to === undefined) return null;
    return { do: "moveSkill", group: place.group, from: place.at, to };
  };
}

/** @param {ShownSkills} now Those of the sheet. */
const shownGroups = ({ groups }) => groups.filter(({ at }) => at !== null);

/**
 * Finds a group where it was, or else by its name: two groups may have the same.
 *
 * @param {string} name
 * @param {number} last
 */
function groupAt(name, last) {
  return (/** @type {ShownSkills} */ now) => {
    const groups = shownGroups(now);
    return groups[last]?.name === name
      ? last
      : groups.findIndex((it) => it.name === name);
  };
}

/**
 * @param {(now: ShownSkills) => number} find
 * @returns {Wanted}
 */
function leaveGroup(find) {
  return (now) => {
    const group = find(now);
    return group < 0 ? null : { do: "leave", group };
  };
}

/**
 * @param {(now: ShownSkills) => number} find
 * @param {-1 | 1} step
 * @returns {Wanted}
 */
function moveGroup(find, step) {
  return (now) => {
    const from = find(now);
    const to = from + step;
    const isOut = from < 0 || to < 0 || to >= shownGroups(now).length;
    return isOut ? null : { do: "moveGroup", from, to };
  };
}

/**
 * @param {string} words
 * @returns {Wanted}
 */
function keep(words) {
  return ({ refused }) =>
    refused.some((it) => it.words === words)
      ? { do: "keep", skill: words }
      : null;
}

/**
 * @param {string} words
 * @param {boolean} isGroup
 * @returns {Wanted}
 */
function removeRefused(words, isGroup) {
  return ({ refused }) => {
    const found = refused.find(
      (it) => it.words === words && (it.skill === null) === isGroup,
    );
    if (found === undefined) return null;
    const { group, skill } = found;
    return { do: "leave", group, ...(skill === null ? {} : { skill }) };
  };
}

/**
 * @param {"span" | "strong" | "p"} tag
 * @param {string} text
 * @param {string} [className]
 */
function textIn(tag, text, className = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** @param {readonly HTMLElement[]} elements */
function rowOf(elements) {
  const row = document.createElement("div");
  row.className = "row skill";
  row.append(...elements);
  return row;
}
```

In `src/editor/page/editor.css`, replace:

```css
#skills strong,
#skills .note {
  margin-top: 0.4rem;
}
```

with:

```css
#skills strong {
  margin-top: 0.4rem;
}

#skills .note {
  font-size: 0.8rem;
}

#skills input[type="text"] {
  padding: 0.15rem 0.4rem;
}
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/edit/skills.test.ts src/core/jobs/edit/session.test.ts src/editor/application.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Choose and add skills in one list"
```
