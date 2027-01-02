---
title: Write anywhere on the sheet of an application
order: 6
issue: 128
github:
  state: closed
  pr: 136
  merged_at: 2027-01-01T22:46:45Z
  synced_at: 2027-01-02T11:47:37.107Z
---

# Write anywhere on the sheet of an application

The program already accepts any change of the sheet of an application, and the page still greys most of it. This task gives this page the
tools of the editor of a CV: each text is written where it is, lines, experiences and parts are added, moved and removed with the same keys
and the same buttons, and the panel has the fields that the sheet does not show. Nothing is grey any more.

**Files**

- Modify: `src/core/jobs/edit/calls.ts`, `src/core/jobs/edit/view.ts`, `src/editor/page/application.js`,
  `src/editor/page/application.html`, `src/editor/page/items.js`, `src/editor/page/sheet.js`, `src/editor/page/skills.js`,
  `src/messages/en.ts`
- Test: `src/editor/application.test.ts`, `src/core/jobs/edit/calls.test.ts`

**Interfaces**

- Consumes: the changes `set`, `add`, `move` and `remove` of `application/change`, and `places` and `changed` of the view.
- Produces: an `ApplicationOpening` with `itemFields`, `panelFields`, `contactTypes` and `sectionTypes`, and without `writable`; in
  `items.js`, `hide()`. `sheet.js` has no text that cannot be written any more: `canWrite` and `mark` are gone.

- [ ] **Write the failing test**

In `src/core/jobs/edit/calls.test.ts`, replace:

```ts
  assert.equal(opening.cv.basics.label, "Full stack developer");
```

with:

```ts
  assert.equal(opening.cv.basics.label, "Full stack developer");
  // The language belongs to the CV.
  assert.deepEqual(opening.panelFields, ["basics.contactsTitle"]);
```

In `src/editor/application.test.ts`, replace:

```ts
test("the rest belongs to the CV: a click says it, and a key writes nothing", async (t) => {
  const { disk, page, text, sheet } = await edit(t);
  const before = [...disk.files];
  const writable = sheet.locator("[contenteditable]");
  assert.equal(await writable.count(), 3);
  await text("basics.label").click();
  const position = text("sections[1].items[0].position");
  await position.click();
  await page.keyboard.type("x");
  await page.getByText(words.ofCv).waitFor();
  assert.equal(await position.getAttribute("data-chosen"), "");
  await text("basics.label").click();
  await page.getByText(words.ofCv).waitFor({ state: "hidden" });
  assert.equal(await position.getAttribute("data-chosen"), null);
  assert.deepEqual([...disk.files], before);
});
```

with:

```ts
const job = "sections[1].items[0]";
const linesOf = ({ changes }: Application) =>
  (changes.sections ?? [])
    .flatMap((it) => (it.type === "work" ? it.items : []))
    .map(({ highlights = [] }) => highlights.map(lettersOf));

test("any text of the sheet is written here, for this application only", async (t) => {
  const { disk, page, text, sheet, saved, state } = await edit(t);
  const before = disk.files.get(cvPath);
  await page.getByText(words.ofApplication).waitFor();
  assert.equal(await page.locator("#cv").innerText(), "web");
  assert.equal(
    await sheet.locator("[contenteditable]").count(),
    await sheet.locator("[data-field]").count(),
  );
  await text(`${job}.position`).click();
  await page.keyboard.press("End");
  await page.keyboard.type(", mostly tests");
  await until(() => saved().changes.sections !== undefined, "a job");
  await text("basics.firstName").click();
  await page.keyboard.press("End");
  await page.keyboard.type("-Lou");
  await until(() => saved().changes.firstName === "Camille-Lou", "a name");
  await state(words.saved);
  assert.deepEqual(Object.keys(saved().changes), ["firstName", "sections"]);
  assert.equal(disk.files.get(cvPath), before);
});

test("lines and parts are added, moved and removed as in a CV", async (t) => {
  const { page, text, sheet, saved, press } = await edit(t);
  await text(`${job}.highlights[0]`).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await text(`${job}.highlights[1]`).and(sheet.locator(":focus")).waitFor();
  await page.keyboard.type("Invented line");
  await until(() => linesOf(saved())[0]?.[1] === "Invented line", "added");
  await page.keyboard.press("Alt+ArrowUp");
  await until(() => linesOf(saved())[0]?.[0] === "Invented line", "moved");
  await text(`${job}.highlights[0]`)
    .and(sheet.locator(":focus", { hasText: "Invented line" }))
    .waitFor();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await until(() => linesOf(saved()).length === 0, "the same as in the CV");
  await text("sections[1].items[1].position").hover();
  await page.locator("#tools").getByTitle(words.remove).click();
  await until(() => linesOf(saved()).length === 1, "without an experience");

  await text("sections[2].title").click();
  const part = page.locator("#selected .row", { hasText: words.parts.projects });
  await part.getByRole("button", { name: words.remove }).click();
  await until(() => saved().changes.order?.length === 7, "without a part");
  await press(`+ ${words.parts.projects}`);
  await sheet.locator(":focus").waitFor();
  await page.keyboard.type("My work");
  await text("sections[7].items[0].name").click();
  await page.keyboard.type("Invented Map");
  const isOwn = ({ title }: { title: string }) => title === "My work";
  await until(
    () => saved().changes.sections?.some(isOwn) === true,
    "a part of its own",
  );
});

test("the panel has what the sheet does not show, except what belongs to the CV", async (t) => {
  const { page, text, saved } = await edit(t);
  const named = (name: string) =>
    page.locator("#panel").getByLabel(name, { exact: true });
  await text("sections[2].items[0].name").click();
  await named("Link").fill("https://map.example.com/");
  await named("Link").press("Tab");
  await until(() => saved().changes.sections?.[0]?.type === "projects", "a link");
  assert.match(JSON.stringify(saved().changes), /map\.example\.com/u);
  assert.equal(await named("Title of the contacts").count(), 1);
  assert.equal(await named("Language").count(), 0);
});

test("the buttons of a line leave with its tab", async (t) => {
  const { page, text } = await edit(t);
  await text(`${job}.highlights[0]`).hover();
  await page.locator("#tools").waitFor();
  await openTab(page, words.letterTab);
  await page.locator("#tools").waitFor({ state: "hidden" });
});
```

In `src/editor/application.test.ts`, replace:

```ts
test("the grey moves nothing: each line is where the PDF has it", async (t) => {
```

with:

```ts
test("each line is where the PDF has it", async (t) => {
```

In `src/editor/application.test.ts`, replace:

```ts
  const { page, sheet } = await edit(t, { changes });
  assert.ok((await sheet.locator("[data-locked]").count()) > 20);
```

with:

```ts
  const { page } = await edit(t, { changes });
```

In `src/editor/application.test.ts`, replace:

```ts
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

with:

```ts
test("a skill that is written on the sheet is one that the person adds", async (t) => {
  const { page, text, saved } = await edit(t);
  await text("sections[0].items[1].keywords[1]").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and more");
  await until(() => addedTo(saved()) === "PostgreSQL and more", "added");
  const skills = page.locator("#skills");
  await skills.getByText(words.notInCv).waitFor();
  const own = skills.getByLabel("PostgreSQL", { exact: true });
  assert.equal(await own.isChecked(), false);
});
```

In `src/editor/application.test.ts`, add at the end:

```ts
test("the CV opens at the text that was chosen, wherever it is here", async (t) => {
  const [, work] = exampleCv.sections;
  assert.ok(work?.type === "work");
  const changes: Changes = {
    sections: [{ ...work, items: work.items.toReversed() }],
  };
  const { page, text, press } = await edit(t, { changes });
  await text(`${job}.position`).click();
  await press(words.openCv);
  await page.getByText(words.shared).waitFor();
  await text("sections[1].items[1].position")
    .and(page.frameLocator("#frame").locator(":focus"))
    .waitFor();
});
```

- [ ] **Run it to verify it fails**

```
node --test src/editor/application.test.ts src/core/jobs/edit/calls.test.ts
```

Most texts are grey, and the panel does not have the fields.

- [ ] **Write the implementation**

In `src/core/jobs/edit/view.ts`, replace:

```ts
export interface ApplicationOpening
  extends ApplicationView, Pick<Opening, "html" | "plainKeys" | "scales"> {
  /** The fields of the sheet that can be written. */
  readonly writable: readonly string[];
```

with:

```ts
export interface ApplicationOpening
  extends
    ApplicationView,
    Pick<
      Opening,
      | "html"
      | "plainKeys"
      | "scales"
      | "itemFields"
      | "panelFields"
      | "contactTypes"
      | "sectionTypes"
    > {
  /** The name of its CV. */
  readonly cvName: string;
```

In `src/core/jobs/edit/view.ts`, replace:

```ts
  /** Said of a text that the application cannot change. */
  readonly ofCv: string;
```

with:

```ts
  /** Says that a change is not one of the CV. */
  readonly ofApplication: string;
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
/** What the page writes on the sheet. */
const writableFields = [
  "basics.label",
  "basics.summary.title",
  "basics.summary.text",
];

```

with:

```ts
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
      ...{ ...view(), plainKeys, scales, words, writable: writableFields },
```

with:

```ts
      ...{ ...view(), plainKeys, scales, words, itemFields },
      ...{ contactTypes, sectionTypes },
      // The language is the one of the CV.
      panelFields: panelFields.filter((it) => it !== "language"),
      cvName: application.state().value.cv,
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
import { finishCv } from "../../cv/edit/change-cv.ts";
```

with:

```ts
import { sectionTypes } from "../../cv/edit/blanks.ts";
import { finishCv } from "../../cv/edit/change-cv.ts";
import { itemFields, panelFields } from "../../cv/edit/item-fields.ts";
```

In `src/core/jobs/edit/calls.ts`, replace:

```ts
import { writeEditedPage } from "../../cv/page.ts";
```

with:

```ts
import { contactTypes } from "../../cv/format.ts";
import { writeEditedPage } from "../../cv/page.ts";
```

In `src/messages/en.ts`, replace:

```ts
  ofCv: "This text belongs to your CV. Change it there, for all your applications.",
```

with:

```ts
  ofApplication:
    "What you change here is for this application only. Your CV stays as it is:",
```

In `src/editor/page/application.html`, replace:

```html
        <p id="company"></p>
      </header>
```

with:

```html
        <p id="company"></p>
      </header>
      <p class="note">
        <span data-word="ofApplication"></span> <strong id="cv"></strong>
      </p>
```

In `src/editor/page/application.html`, replace:

```html
      <section>
        <h2 data-word="yourCv"></h2>
        <div>
          <p id="chosen" role="status" data-word="ofCv" hidden></p>
          <div id="missing" class="row"></div>
          <button type="button" id="open" data-word="openCv"></button>
        </div>
      </section>
```

with:

```html
      <section hidden>
        <h2 data-word="selected"></h2>
        <div id="selected"></div>
      </section>
      <section>
        <h2 data-word="yourCv"></h2>
        <div>
          <button type="button" id="open" data-word="openCv"></button>
        </div>
      </section>
```

In `src/editor/page/application.html`, replace:

```html
        <div id="skills"></div>
      </section>
```

with:

```html
        <div id="skills"></div>
      </section>
      <section hidden>
        <h2 data-word="missing"></h2>
        <div id="parts"></div>
      </section>
      <section>
        <h2 data-word="document"></h2>
        <div id="document"></div>
      </section>
```

In `src/editor/page/application.html`, replace:

```html
      <iframe id="frame" sandbox="allow-same-origin"></iframe>
```

with:

```html
      <div id="tools" class="row" hidden></div>
      <iframe id="frame" sandbox="allow-same-origin"></iframe>
```

In `src/editor/page/items.js`, replace:

```js
 * @param {Opening} page.opening
```

with:

```js
 * @param {Pick<Opening, "words" | "itemFields" | "contactTypes" | "sectionTypes" | "panelFields">} page.opening
```

In `src/editor/page/items.js`, replace:

```js
  return {
    draw,

```

with:

```js
  return {
    draw,

    /** Takes away the buttons that are over the sheet. */
    hide() {
      showTools("");
    },

```

In `src/editor/page/sheet.js`, replace:

```js
 * @property {(field: string) => void} select The caret comes in this text, or a click on one that
 *   cannot be written.
```

with:

```js
 * @property {(field: string) => void} select The caret comes in this text.
```

In `src/editor/page/sheet.js`, replace:

```js
 * @property {(field: string) => string} nameOf What to show in an empty text.
 * @property {(field: string) => boolean} [canWrite] Without it, each text can be written.
```

with:

```js
 * @property {(field: string) => string} nameOf What to show in an empty text.
```

In `src/editor/page/sheet.js`, replace:

```js
[data-field][data-locked] { cursor: pointer; opacity: 0.45 }
[data-field][data-chosen] { outline: 2px solid #5b6b8c }
```

with:

```js
```

In `src/editor/page/sheet.js`, replace:

```js
  { html, plainKeys, nameOf, canWrite = () => true },
```

with:

```js
  { html, plainKeys, nameOf },
```

In `src/editor/page/sheet.js`, replace:

```js
      if (!canWrite(fieldOf(text))) {
        text.toggleAttribute("data-locked", true);
        continue;
      }
```

with:

```js
```

In `src/editor/page/sheet.js`, replace:

```js
    if (text === undefined || !canWrite(fieldOf(text))) return false;
```

with:

```js
    if (text === undefined) return false;
```

In `src/editor/page/sheet.js`, replace:

```js
    event.preventDefault();
    const field = fieldOf(textOf(event.target));
    if (field !== "" && !canWrite(field)) orders.select(field);
  });
```

with:

```js
    event.preventDefault();
  });
```

In `src/editor/page/sheet.js`, replace:

```js
    /** @param {string} chosen The field of a text that cannot be written, or nothing. */
    mark(chosen) {
      for (const text of texts()) {
        text.toggleAttribute("data-chosen", fieldOf(text) === chosen);
      }
    },

```

with:

```js
```

In `src/editor/page/skills.js`, replace:

```js
      const leaveButton = actionOn(leave, leave, own, leaveGroup(find));
      leaveButton.dataset.place = String(at);
      title.push(...movesOf(own, (step) => moveGroup(find, step)), leaveButton);
```

with:

```js
      title.push(
        ...movesOf(own, (step) => moveGroup(find, step)),
        actionOn(leave, leave, own, leaveGroup(find)),
      );
```

In `src/editor/page/skills.js`, replace:

```js
      ...skills.map((skill) => skillRow(skill, at)),
      addField(name),
    ];
  }

  /**
   * @param {Skill} skill
   * @param {number | null} group
   */
  function skillRow(skill, group) {
```

with:

```js
      ...skills.map(skillRow),
      addField(name),
    ];
  }

  /** @param {Skill} skill */
  function skillRow(skill) {
```

In `src/editor/page/skills.js`, replace:

```js
    name.dataset.place = `${String(group)}.${String(skill.at)}`;
```

with:

```js
```

In `src/editor/page/skills.js`, replace:

```js
    const all = box.querySelectorAll("[data-key], [data-place]");
```

with:

```js
    const all = box.querySelectorAll("[data-key]");
```

In `src/editor/page/skills.js`, replace:

```js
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
```

with:

```js
      if (key !== undefined) goTo(find((it) => it.dataset.key === key));
    },
```

In `src/editor/page/application.js`, replace:

```js
import { openFile } from "./file.js";
```

with:

```js
import { openFile } from "./file.js";
import { openItems } from "./items.js";
```

In `src/editor/page/application.js`, replace:

```js
byId("company", HTMLElement).textContent = offer.company;
```

with:

```js
byId("company", HTMLElement).textContent = offer.company;
byId("cv", HTMLElement).textContent = opening.cvName;
```

In `src/editor/page/application.js`, replace:

```js
/** The field of the text of the CV that was clicked last, or nothing. */
let chosen = "";
```

with:

```js
/** The field where the caret was last, or nothing. */
let chosen = "";
```

In `src/editor/page/application.js`, replace:

```js
  change: (asked) => {
    // A text is written. Nothing is added to an application from its sheet, nor removed.
    if (asked.do !== "set" || typeof asked.value === "number") return;
    change(asked);
  },
```

with:

```js
  change: (asked, then) => {
    change(asked, then === undefined ? {} : { ...then, draws: true });
  },
```

In `src/editor/page/application.js`, replace:

```js
  leave: () => undefined,
  select: choose,
  move: () => undefined,
};
```

with:

```js
  leave: () => {
    items.enter();
  },
  /** @param {string} field */
  select: (field) => {
    chosen = field;
    items.select(field);
  },
  /** @type {import("./sheet.js").Orders["move"]} */
  move: (field, step) => {
    items.step(field, step);
  },
};
```

In `src/editor/page/application.js`, replace:

```js
  drawDifferences();
  drawCv();
```

with:

```js
  drawDifferences();
  items.draw();
```

In `src/editor/page/application.js`, replace:

```js
const sheet = await openSheet(
  byId("frame", HTMLIFrameElement),
  {
    ...{ html: opening.html, plainKeys: opening.plainKeys, nameOf },
    canWrite: (field) => opening.writable.includes(field),
  },
  orders,
);
```

with:

```js
const frame = byId("frame", HTMLIFrameElement);
const sheet = await openSheet(
  frame,
  { html: opening.html, plainKeys: opening.plainKeys, nameOf },
  orders,
);
const items = openItems({
  ...{ frame, sheet, opening, nameOf, change: orders.change },
  cvOf: () => application.view().cv,
});
```

In `src/editor/page/application.js`, replace:

```js
  if (tab === "frame") sheet.fit();
```

with:

```js
  if (tab === "frame") sheet.fit();
  else items.hide();
```

In `src/editor/page/application.js`, replace:

```js
  if (isDone.includes(false) || application.view().cvProblem !== null) return;
  goTo("/", chosen);
}
```

with:

```js
  const { cvProblem, changed, places } = application.view();
  if (isDone.includes(false) || cvProblem !== null) return;
  // The same text, where the CV has it.
  const isNew = changed.some(
    ({ field, before }) => field === chosen && before === null,
  );
  goTo("/", isNew ? "" : (places[chosen] ?? chosen));
}
```

In `src/editor/page/application.js`, replace:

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

with:

```js
```

In `src/editor/page/application.js`, replace:

```js
    if (!sheet.focus(field)) choose(field);
```

with:

```js
    if (!sheet.focus(field)) items.focus(field);
```

In `src/editor/page/application.js`, replace:

```js
  sheet.showWrong(application.view().problem?.fields ?? []);
  sheet.mark(chosen);
```

with:

```js
  sheet.showWrong(application.view().problem?.fields ?? []);
```

In `src/editor/page/application.js`, replace:

```js
function drawCv() {
  byId("chosen", HTMLElement).hidden = chosen === "";
  const hasProfile = application.view().cv.basics.summary !== undefined;
  const add = button(`+ ${words.parts.summary}`, () => {
    const focus = "basics.summary";
    change({ do: "add", list: focus }, { draws: true, focus });
  });
  byId("missing", HTMLElement).replaceChildren(...(hasProfile ? [] : [add]));
}

```

with:

```js
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/edit/calls.test.ts src/editor/editor.test.ts
node --test src/editor/application.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Write anywhere on the sheet of an application"
```
