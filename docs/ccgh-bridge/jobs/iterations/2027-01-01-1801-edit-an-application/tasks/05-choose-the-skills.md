---
title: Choose the skills in the panel
order: 5
issue: 110
github:
  state: closed
  pr: 117
  merged_at: 2027-01-01T20:52:23Z
  synced_at: 2027-01-01T21:23:57.484Z
---

# Choose the skills in the panel

The skills of an application are chosen among those of its CV, and never typed. This task shows them in the panel: those of the application
in the order of the sheet, then those that are left out, with boxes to tick and buttons to move them. A skill that the CV no longer holds
comes first, with the button that removes it. All the rules are in the program already: the page only asks.

**Files**

- Create: `src/editor/page/skills.js`
- Modify: `src/editor/page/application.js`, `src/editor/page/application.html`, `src/editor/page/editor.css`
- Test: `src/editor/application.test.ts`

**Interfaces**

- Consumes: `skills` of an `ApplicationView`, which is `{ unknown, groups, left }`, as `src/core/jobs/edit/skills.ts` describes it, and the
  actions `tick`, `leave`, `moveSkill` and `moveGroup` of `application/change`. From `application.js`: `change(asked, then)` and
  `choose(field)`.
- Produces, in `skills.js`: `openSkills({ words, skillsOf, change })`, which has `draw()` and `focus(group, skill)`.

- [ ] **Write the failing test**

In `src/editor/application.test.ts`, replace:

```ts
import { adaptAnyway } from "../core/jobs/adapt-cv.ts";
```

with:

```ts
import { adaptAnyway, lettersOf } from "../core/jobs/adapt-cv.ts";
```

In `src/editor/application.test.ts`, add at the end:

```ts
const keywordsOf = ({ changes }: Application) =>
  changes.skills?.map(({ keywords = [] }) => keywords.map(lettersOf));

test("a skill is ticked and left out, in the file and on the sheet", async (t) => {
  const changes = { skills: [{ name: "Tools", keywords: ["Git", "Node.js"] }] };
  const { page, sheet, saved } = await edit(t, { changes });
  const skills = page.locator("#skills");
  const keywords = sheet.locator(".cv-keyword");
  assert.deepEqual(await keywords.allInnerTexts(), ["Git", "Node.js"]);
  await skills.getByLabel("PostgreSQL", { exact: true }).click();
  await until(() => keywordsOf(saved())?.[0]?.length === 3, "in its group");
  await skills.getByLabel("SQL", { exact: true }).click();
  await until(() => keywordsOf(saved())?.length === 2, "a group comes back");
  await skills.getByLabel("Git", { exact: true }).click();
  await until(() => keywordsOf(saved())?.[0]?.length === 2, "left out");
  assert.deepEqual(saved().changes.skills, [
    { name: "Tools", keywords: ["Node.js", "PostgreSQL"] },
    { name: "Languages", keywords: ["SQL"] },
  ]);
  await sheet.getByText("SQL", { exact: true }).waitFor();
  assert.deepEqual(await keywords.allInnerTexts(), [
    ...["Node.js", "PostgreSQL", "SQL"],
  ]);
  // The box that was clicked keeps the focus where it went.
  const git = skills.getByLabel("Git", { exact: true });
  await git.and(page.locator(":focus")).waitFor();
  assert.equal(await git.isChecked(), false);
});

test("a skill and a group move, and the keyboard stays on them", async (t) => {
  const { page, saved, press } = await edit(t);
  await press(`HTML and CSS: ${words.up}`);
  await until(
    () => keywordsOf(saved())?.[0]?.join() === "TypeScript,HTML and CSS,SQL",
    "moved once",
  );
  await page.keyboard.press("Enter");
  await until(
    () => keywordsOf(saved())?.[0]?.join() === "HTML and CSS,TypeScript,SQL",
    "moved twice",
  );
  await press(`Tools: ${words.up}`);
  await until(() => saved().changes.skills?.[0]?.name === "Tools", "a group");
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

test("a click on a skill of the sheet goes to this skill in the panel", async (t) => {
  const { page, text } = await edit(t);
  await text("sections[0].items[1].keywords[1]").click();
  const skills = page.locator("#skills");
  const box = skills.getByLabel("PostgreSQL", { exact: true });
  await box.and(page.locator(":focus")).waitFor();
  assert.equal(await page.getByText(words.ofCv).isVisible(), false);
  await text("sections[0].items[1].name").click();
  const group = skills.getByRole("button", {
    name: `Tools: ${words.leaveGroup}`,
  });
  await group.and(page.locator(":focus")).waitFor();
  await text("sections[0].title").click();
  await page.getByText(words.ofCv).waitFor();
});
```

- [ ] **Run it to verify it fails**

```
node --test src/editor/application.test.ts
```

Expected: the five new tests fail, because the panel has no skills.

- [ ] **Write the implementation**

Create `src/editor/page/skills.js`:

```js
import { button, byId } from "./elements.js";

/**
 * @typedef {import("../../core/jobs/edit/skills.ts").ShownSkills} ShownSkills
 * @typedef {import("../../core/jobs/edit/skills.ts").SkillAction} SkillAction
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationWords} ApplicationWords
 */

/**
 * What to ask for, by what the application holds now, or null when there is nothing to do. What was
 * asked just before may have moved the skill that somebody clicks.
 *
 * @typedef {(now: ShownSkills) => SkillAction | null} Wanted
 */

/**
 * The skills of an application, and those of its CV that it leaves out.
 *
 * @param {object} page
 * @param {ApplicationWords} page.words
 * @param {() => ShownSkills} page.skillsOf
 * @param {(asked: () => SkillAction | null) => void} page.change Calls `asked` once what was asked
 *   before is done.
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

  /**
   * @param {{ text: string, words: string }} skill
   * @param {boolean} isChosen
   */
  function tickOf(skill, isChosen) {
    const tick = document.createElement("input");
    tick.type = "checkbox";
    tick.checked = isChosen;
    tick.disabled = tickTo(skill.words, !isChosen)(skillsOf()) === null;
    tick.dataset.key = skill.words;
    tick.addEventListener("change", () => {
      const wanted = tickTo(skill.words, tick.checked);
      change(() => wanted(skillsOf()));
    });
    const label = document.createElement("label");
    label.append(tick, skill.text);
    return label;
  }

  /** @param {ShownSkills} skills */
  function unknownRows({ unknown }) {
    if (unknown.length === 0) return [];
    const message = document.createElement("p");
    message.className = "wrong";
    message.textContent = words.unknownSkills;
    return [
      message,
      ...unknown.map((skill) => {
        const name = document.createElement("span");
        name.textContent = skill.text;
        const isGroup = skill.skill === null;
        const remove = removeUnknown(skill.words, isGroup);
        return rowOf([
          name,
          actionOn(words.remove, words.remove, skill, remove),
        ]);
      }),
    ];
  }

  /** @param {ShownSkills} skills */
  function groupRows({ groups }) {
    return groups.flatMap(({ name, skills }, group) => {
      const title = document.createElement("strong");
      title.textContent = name;
      const own = { text: name, words: `group ${name}` };
      const find = groupAt(name, group);
      const leave = actionOn(
        words.leaveGroup,
        words.leaveGroup,
        own,
        leaveGroup(find),
      );
      leave.dataset.place = String(group);
      const moves = movesOf(own, (step) => moveGroup(find, step));
      const rows = skills.map((skill) => {
        const tick = tickOf(skill, true);
        tick.dataset.place = `${String(group)}.${String(skill.at)}`;
        const move = (/** @type {-1 | 1} */ step) =>
          moveSkill(skill.words, step);
        return rowOf([tick, ...movesOf(skill, move)]);
      });
      return [rowOf([title, ...moves, leave]), ...rows];
    });
  }

  /** @param {ShownSkills} skills */
  function leftRows({ left }) {
    if (left.length === 0) return [];
    const title = document.createElement("p");
    title.className = "note";
    title.textContent = words.leftSkills;
    return [
      title,
      ...left.flatMap(({ name, skills }) => {
        const group = document.createElement("strong");
        group.textContent = name;
        return [group, ...skills.map((skill) => tickOf(skill, false))];
      }),
    ];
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
      box.replaceChildren(
        ...unknownRows(skills),
        ...groupRows(skills),
        ...leftRows(skills),
      );
      box.parentElement?.toggleAttribute("hidden", box.childElementCount === 0);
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
 * Where a skill is, by its words.
 *
 * @param {ShownSkills} now
 * @param {string} words
 */
function placeOf({ groups }, words) {
  for (const [group, { skills }] of groups.entries()) {
    const index = skills.findIndex((it) => it.words === words);
    const at = skills[index]?.at;
    if (at !== undefined) return { group, skills, index, at };
  }
  return null;
}

/**
 * @param {string} words
 * @param {boolean} isChosen What the box shows once it is clicked.
 * @returns {Wanted}
 */
function tickTo(words, isChosen) {
  return (now) => {
    const place = placeOf(now, words);
    if (isChosen) return place === null ? { do: "tick", skill: words } : null;
    if (place === null) return null;
    const { group, skills, at } = place;
    const isLast =
      now.groups.length === 1 && skills.length === 1 && !now.unknown.length;
    return isLast ? null : { do: "leave", group, skill: at };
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
    const to = place?.skills[place.index + step]?.at;
    if (place === null || to === undefined) return null;
    return { do: "moveSkill", group: place.group, from: place.at, to };
  };
}

/**
 * Finds a group where it was, or else by its name: two groups may have the same.
 *
 * @param {string} name
 * @param {number} last
 */
function groupAt(name, last) {
  return (/** @type {ShownSkills} */ { groups }) =>
    groups[last]?.name === name
      ? last
      : groups.findIndex((it) => it.name === name);
}

/**
 * @param {(now: ShownSkills) => number} find
 * @returns {Wanted}
 */
function leaveGroup(find) {
  return (now) => {
    const group = find(now);
    return group < 0 || now.groups.length === 1 ? null : { do: "leave", group };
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
    const isOut = from < 0 || to < 0 || to >= now.groups.length;
    return isOut ? null : { do: "moveGroup", from, to };
  };
}

/**
 * @param {string} words
 * @param {boolean} isGroup
 * @returns {Wanted}
 */
function removeUnknown(words, isGroup) {
  return ({ unknown }) => {
    const found = unknown.find(
      (it) => it.words === words && (it.skill === null) === isGroup,
    );
    if (found === undefined) return null;
    const { group, skill } = found;
    return { do: "leave", group, ...(skill === null ? {} : { skill }) };
  };
}

/** @param {readonly HTMLElement[]} elements */
function rowOf(elements) {
  const row = document.createElement("div");
  row.className = "row skill";
  row.append(...elements);
  return row;
}
```

The skills come last in the panel, because their list can be long.

In `src/editor/page/application.html`, replace:

```html
        <div id="restore"></div>
      </section>
```

with:

```html
        <div id="restore"></div>
      </section>
      <section>
        <h2 data-word="skills"></h2>
        <div id="skills"></div>
      </section>
```

In `src/editor/page/editor.css`, replace:

```css
#selected .row {
  align-items: center;
}

#selected .row span {
  flex: 1;
}
```

with:

```css
#selected .row,
#restore .row,
.skill {
  align-items: center;
}

#selected .row span,
#restore .row span,
.skill > :first-child {
  flex: 1;
}

#skills {
  gap: 0.25rem;
}

#skills label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

#skills button {
  padding: 0.05rem 0.45rem;
}

#skills strong,
#skills .note {
  margin-top: 0.4rem;
}

#skills .wrong {
  color: #b42318;
}
```

In `src/editor/page/application.js`, replace:

```js
import { openSheet, takeBack } from "./sheet.js";
```

with:

```js
import { openSheet, takeBack } from "./sheet.js";
import { openSkills } from "./skills.js";
```

In `src/editor/page/application.js`, replace:

```js
const drawPanel = whenReleased(() => {
  drawProblems();
```

with:

```js
const skills = openSkills({
  words,
  skillsOf: () => application.view().skills,
  change: (asked) => {
    change(asked, { draws: true });
  },
});

const drawPanel = whenReleased(() => {
  skills.draw();
  drawProblems();
```

In `src/editor/page/application.js`, replace:

```js
/**
 * Says to whom a text belongs.
 *
 * @param {string} field
 */
function choose(field) {
  chosen = opening.writable.includes(field) ? "" : field;
  sheet.mark(chosen);
  drawPanel();
}
```

with:

```js
/**
 * Says to whom a text belongs, and goes to a skill in the panel.
 *
 * @param {string} field
 */
function choose(field) {
  const [, part, group, skill] =
    /^sections\[(\d+)\]\.items\[(\d+)\]\.(?:name|keywords\[(\d+)\])$/u.exec(
      field,
    ) ?? [];
  const { sections } = application.view().cv;
  const isSkill =
    part !== undefined && sections[Number(part)]?.type === "skills";
  chosen = isSkill || opening.writable.includes(field) ? "" : field;
  sheet.mark(chosen);
  drawPanel();
  if (!isSkill) return;
  skills.focus(Number(group), skill === undefined ? undefined : Number(skill));
}
```

- [ ] **Run the tests to verify they pass**

```
node --test src/editor/application.test.ts
pnpm run format
git add src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Choose the skills in the panel"
```
