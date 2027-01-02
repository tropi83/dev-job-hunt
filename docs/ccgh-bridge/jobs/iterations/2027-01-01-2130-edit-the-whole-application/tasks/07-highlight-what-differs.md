---
title: Highlight what differs from the CV
order: 7
issue: 129
github:
  state: closed
  pr: 137
  merged_at: 2027-01-01T22:49:31Z
  synced_at: 2027-01-02T11:47:37.105Z
---

# Highlight what differs from the CV

Everything can now be changed in an application, by the person or by Claude, and the person reads it all again before it is sent. This task
shows where to look. Each text that is not the one of the CV is highlighted on the sheet, and the text of the CV appears under the mouse. A
button goes from one change to the next, a box hides the highlight, and what was left out is listed, with a button that puts it back.
Nothing of it blocks the export, and the PDF never has it.

**Files**

- Create: `src/editor/page/differences.js`
- Modify: `src/editor/page/application.js`, `src/editor/page/application.html`, `src/editor/page/sheet.js`, `src/editor/page/editor.css`,
  `src/core/jobs/edit/view.ts`, `src/messages/en.ts`
- Test: `src/editor/application.test.ts`

**Interfaces**

- Consumes: `changed`, `differs` and `left` of an `ApplicationView`, and the changes `restore`, `restoreText` and `putBack`.
- Produces: `openDifferences(page)`, with `draw()`, `select(field)` and `hide()`; in `sheet.js`, `showChanged(fields)`, `showMarks(isShown)`,
  `changedFields()`, `textWith(field)` and `fieldAt(target)`.

- [ ] **Write the failing test**

In `src/editor/application.test.ts`, replace:

```ts
  const { page } = await edit(t, { changes });
```

with:

```ts
  const { page, sheet } = await edit(t, { changes });
  await sheet.locator("[data-changed]").nth(1).waitFor();
```

In `src/editor/application.test.ts`, add at the end:

```ts
const jobs = exampleCv.sections.find((it) => it.type === "work");
assert.ok(jobs);
const [firstJob, ...otherJobs] = jobs.items;
assert.ok(firstJob);
/** A title, a line that is written in another way, and a new line. */
const adapted: Changes = {
  label: "Tester",
  sections: [
    {
      ...jobs,
      items: [
        {
          ...firstJob,
          highlights: [
            "Cut the build from 12 to 3 minutes",
            ...(firstJob.highlights ?? []).slice(1),
            "Invented line",
          ],
        },
        ...otherJobs,
      ],
    },
  ],
};
const reworded = `${job}.highlights[0]`;

test("what differs is highlighted, and the mouse shows the text of the CV", async (t) => {
  const { page, sheet, text } = await edit(t, { changes: adapted });
  await sheet.locator("[data-changed]").nth(2).waitFor();
  assert.equal(await sheet.locator("[data-changed]").count(), 3);
  const bubble = page.locator("#bubble");
  assert.equal(await bubble.isVisible(), false);
  await text(reworded).hover();
  await bubble.getByText(words.inYourCv).waitFor();
  assert.equal(await bubble.locator("strong").innerText(), "12 to 3 minutes");
  assert.match(await bubble.innerText(), /on every branch/u);
  await text(`${job}.highlights[2]`).hover();
  await bubble.getByText(words.notInCv).waitFor();
  await text("basics.firstName").hover();
  await bubble.waitFor({ state: "hidden" });
});

test("the text of the CV leaves when somebody writes, and with the tab", async (t) => {
  const { page, sheet, text } = await edit(t, { changes: adapted });
  const bubble = page.locator("#bubble");
  await text("basics.label").click();
  await bubble.waitFor();
  await page.keyboard.type("x");
  await bubble.waitFor({ state: "hidden" });
  await text("basics.firstName").click();
  await page.keyboard.press("End");
  await page.keyboard.type("-Lou");
  await sheet.locator("[data-changed]", { hasText: "-Lou" }).waitFor();
  await text(reworded).hover();
  await bubble.waitFor();
  await openTab(page, words.letterTab);
  await bubble.waitFor({ state: "hidden" });
});

test("the panel shows the text of the CV too, and one button takes it", async (t) => {
  const { page, text, saved, press } = await edit(t, { changes: adapted });
  const here = page.locator("#here");
  await text("basics.firstName").click();
  assert.equal(await here.isVisible(), false);
  await text(reworded).click();
  await here.getByText(/on every branch/u).waitFor();
  await press(words.restore);
  await here.waitFor({ state: "hidden" });
  await until(
    () => linesOf(saved())[0]?.[0]?.includes("every branch") === true,
    "the line of the CV",
  );
  assert.equal(saved().changes.label, "Tester");
  await text(`${job}.highlights[2]`).click();
  await here.getByText(words.notInCv).waitFor();
  assert.equal(await here.getByRole("button").count(), 0);
});

test("one button goes from a change to the next, and starts again", async (t) => {
  const { page, sheet, press } = await edit(t, { changes: adapted });
  const isOn = (field: string) =>
    sheet
      .locator(`[data-field="${field}"]`)
      .and(sheet.locator(":focus"))
      .waitFor();
  await openTab(page, words.offerTab);
  for (const field of [
    ...["basics.label", reworded, `${job}.highlights[2]`, "basics.label"],
  ]) {
    await press(words.nextChange);
    await isOn(field);
  }
});

test("the highlight can be hidden, and nothing else changes", async (t) => {
  const { page, text, press, disk } = await edit(t, { changes: adapted });
  const before = [...disk.files];
  // The theme may give a colour to this text: the highlight is over it, and does not replace it.
  const colour = () =>
    page.evaluate(`{
      const sheet = document.querySelector("#frame").contentDocument;
      const label = sheet.querySelector('[data-field="basics.label"]');
      getComputedStyle(label).backgroundImage;
    }`);
  const none = "none";
  await page.locator("#next").waitFor();
  assert.notEqual(await colour(), none);
  const box = page.locator("#panel").getByLabel(words.showMarks);
  await box.click();
  assert.equal(await colour(), none);
  await text(reworded).hover();
  assert.equal(await page.locator("#bubble").isVisible(), false);
  await press(words.nextChange);
  await box.click();
  assert.notEqual(await colour(), none);
  assert.deepEqual([...disk.files], before);
});

test("what was left out is listed, and goes back where it was", async (t) => {
  const [, second = assert.fail()] = firstJob.highlights ?? [];
  const highlights = [firstJob.highlights?.[0] ?? assert.fail()];
  const changes: Changes = {
    order: exampleCv.sections
      .map(({ type }) => type)
      .filter((type) => type !== "projects"),
    sections: [{ ...jobs, items: [{ ...firstJob, highlights }, ...otherJobs] }],
  };
  const { page, text, saved, press } = await edit(t, { changes });
  const left = page.locator("#left");
  await left.getByText(words.leftOut).waitFor();
  await press(`${lettersOf(second)}: ${words.putBack}`);
  await text(`${job}.highlights[1]`).waitFor();
  await until(() => saved().changes.sections === undefined, "the line");
  await press(`Projects: ${words.putBack}`);
  await left.waitFor({ state: "hidden" });
  await until(() => Object.keys(saved().changes).length === 0, "the part");
  assert.equal(await page.locator("#differences").isVisible(), false);
});

test("a part where only the order changed says so", async (t) => {
  const changes: Changes = {
    sections: [{ ...jobs, items: jobs.items.toReversed() }],
  };
  const { page, sheet } = await edit(t, { changes });
  await page.locator("#restore").getByText(words.onlyMoved).waitFor();
  assert.equal(await sheet.locator("[data-changed]").count(), 0);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/editor/application.test.ts
```

Nothing is highlighted, and the panel has no list of what was left out.

- [ ] **Write the implementation**

Create `src/editor/page/differences.js`:

```js
import { button, byId } from "./elements.js";

/**
 * @typedef {import("../../core/cv/format.ts").Text} Text
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationView} ApplicationView
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationWords} ApplicationWords
 * @typedef {import("../../core/jobs/edit/change-application.ts").ApplicationChange} ApplicationChange
 * @typedef {Awaited<ReturnType<typeof import("./sheet.js").openSheet>>} Sheet
 */

const gap = 4;

/**
 * What is not the same in an application and in its CV: on the sheet, over it and in the panel.
 *
 * @param {object} page
 * @param {HTMLIFrameElement} page.frame
 * @param {Sheet} page.sheet
 * @param {ApplicationWords} page.words
 * @param {() => ApplicationView} page.viewOf
 * @param {(change: ApplicationChange, focus?: string) => void} page.change
 * @param {(field: string) => void} page.goTo
 */
export function openDifferences(page) {
  const { frame, sheet, words, viewOf, change, goTo } = page;
  const box = byId("differences", HTMLElement);
  const marks = byId("marks", HTMLInputElement);
  const next = byId("next", HTMLButtonElement);
  const here = byId("here", HTMLElement);
  const bubble = byId("bubble", HTMLElement);
  /** The field of the text that is under the mouse, or nothing. */
  let pointed = "";
  /** The one where the caret was last. */
  let chosen = "";
  // Without a change, the panel is left alone: somebody may be using it.
  let drawn = "";

  /** @param {string} field */
  const changeOf = (field) =>
    viewOf().changed.find((it) => it.field === field) ?? null;

  /** @param {Text | null} before What the CV has there. */
  function linesOf(before) {
    const title = paragraph([before === null ? words.notInCv : words.inYourCv]);
    title.className = "note";
    return before === null ? [title] : [title, paragraph(nodesOf(before))];
  }

  /** @param {string} field */
  function point(field) {
    pointed = field;
    const found = marks.checked ? changeOf(field) : null;
    const text = found === null ? null : sheet.textWith(field);
    bubble.hidden = text === null;
    if (found === null || text === null) return;
    bubble.replaceChildren(...linesOf(found.before));
    const place = text.getBoundingClientRect();
    const isLow = place.bottom + bubble.offsetHeight > frame.offsetHeight;
    const top = isLow
      ? place.top - bubble.offsetHeight - gap
      : place.bottom + gap;
    const left = Math.min(place.left, frame.offsetWidth - bubble.offsetWidth);
    bubble.style.top = `${String(frame.offsetTop + top)}px`;
    bubble.style.left = `${String(frame.offsetLeft + left)}px`;
  }

  /** What the CV has for the text with the caret. */
  function drawHere() {
    const found = changeOf(chosen);
    here.hidden = found === null;
    if (found === null) return;
    const { field, before } = found;
    const restore = button(words.restore, () => {
      change({ do: "restoreText", field }, field);
    });
    here.replaceChildren(
      ...linesOf(before),
      ...(before === null ? [] : [restore]),
    );
  }

  function drawLists() {
    const { changed, differs, left } = viewOf();
    const now = JSON.stringify([changed, differs, left]);
    if (now === drawn) return;
    drawn = now;
    box.hidden = changed.length + differs.length + left.length === 0;
    next.disabled = changed.length === 0;
    byId("restore", HTMLElement).replaceChildren(
      ...differs.map(({ what, isMoved }) => {
        const name = words.changing[what];
        const isNoted = isMoved && what !== "order";
        return rowOf(
          { name, note: isNoted ? words.onlyMoved : "" },
          words.restore,
          () => {
            change({ do: "restore", what });
          },
        );
      }),
    );
    byId("left", HTMLElement).hidden = left.length === 0;
    byId("put", HTMLElement).replaceChildren(
      ...left.map(({ field, text }) =>
        rowOf({ name: text, note: "" }, words.putBack, () => {
          change({ do: "putBack", field });
        }),
      ),
    );
  }

  function goToNext() {
    const fields = sheet.changedFields();
    const at = fields.indexOf(chosen);
    const from = at < 0 ? sheet.textWith(chosen) : null;
    // From a text that did not change, the next one is after it on the sheet.
    const after = fields.find((field) => {
      const position = from?.compareDocumentPosition(
        /** @type {HTMLElement} */ (sheet.textWith(field)),
      );
      return ((position ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
    const field = at < 0 ? (after ?? fields[0]) : fields[(at + 1) % fields.length];
    if (field !== undefined) goTo(field);
  }

  next.addEventListener("click", goToNext);
  marks.addEventListener("change", () => {
    sheet.showMarks(marks.checked);
    point("");
  });
  // A browser may keep the last state of a box when the page is loaded again.
  marks.checked = true;
  sheet.showMarks(true);
  sheet.document.addEventListener("mousemove", (event) => {
    const field = sheet.fieldAt(event.target);
    if (field !== pointed) point(field);
  });
  sheet.document.addEventListener("input", () => {
    bubble.hidden = true;
  });
  byId("desk", HTMLElement).addEventListener("mouseleave", () => {
    point("");
  });

  return {
    /** Marks the sheet, which may be a new one. */
    mark() {
      sheet.showChanged(viewOf().changed.map(({ field }) => field));
      // What is under the mouse may be another text now.
      if (!bubble.hidden) point(pointed);
    },

    draw() {
      drawLists();
      drawHere();
    },

    /** @param {string} field The one of the text where the caret is. */
    select(field) {
      chosen = field;
      drawHere();
    },

    /** Takes away what is over the sheet. */
    hide() {
      point("");
    },
  };
}

/** @param {Text} text */
function nodesOf(text) {
  const pieces = typeof text === "string" ? [text] : text;
  return pieces.map((piece) => {
    if (typeof piece === "string") return piece;
    if ("break" in piece) return document.createElement("br");
    const bold = document.createElement("strong");
    bold.textContent = piece.bold;
    return bold;
  });
}

/** @param {readonly (Node | string)[]} nodes */
function paragraph(nodes) {
  const element = document.createElement("p");
  element.append(...nodes);
  return element;
}

/**
 * Something of the CV, with its button.
 *
 * @param {{ name: string, note: string }} said
 * @param {string} does
 * @param {() => void} act
 */
function rowOf({ name, note }, does, act) {
  const row = document.createElement("div");
  row.className = "row";
  const text = document.createElement("span");
  text.textContent = note === "" ? name : `${name} (${note})`;
  text.title = name;
  const element = button(does, act);
  element.ariaLabel = `${name}: ${does}`;
  row.append(text, element);
  return row;
}
```

In `src/editor/page/sheet.js`, replace:

```js
[data-field]:hover { outline: 1px dashed #7c9ad6 }
```

with:

```js
[data-marked] [data-changed] { background-image: linear-gradient(rgb(255 212 0 / 32%) 0 0) }
[data-marked] [data-changed]:hover { background-image: linear-gradient(rgb(255 212 0 / 50%) 0 0) }
[data-field]:hover { outline: 1px dashed #7c9ad6 }
```

In `src/editor/page/sheet.js`, replace:

```js
    /** @param {number} scale */
    resize(scale) {
```

with:

```js
    /** @param {EventTarget | null} target */
    fieldAt: (target) => fieldOf(textOf(target)),

    /** @param {string} field */
    textWith: (field) =>
      [...texts()].find((it) => fieldOf(it) === field) ?? null,

    /** @param {readonly string[]} fields Those that are not the same in the CV. */
    showChanged(fields) {
      for (const text of texts()) {
        text.toggleAttribute("data-changed", fields.includes(fieldOf(text)));
      }
    },

    /** The fields that are marked as changed, in the order of the sheet. */
    changedFields: () =>
      [...texts()].filter((it) => "changed" in it.dataset).map(fieldOf),

    /** @param {boolean} isShown */
    showMarks(isShown) {
      page.documentElement.toggleAttribute("data-marked", isShown);
    },

    /** @param {number} scale */
    resize(scale) {
```

In `src/editor/page/application.html`, replace:

```html
        <div id="selected"></div>
      </section>
```

with:

```html
        <div id="selected"></div>
      </section>
      <div id="here" hidden></div>
```

In `src/editor/page/application.html`, replace:

```html
        <h2 data-word="differs"></h2>
        <div id="restore"></div>
      </section>
```

with:

```html
        <h2 data-word="differs"></h2>
        <div>
          <label class="tick">
            <input type="checkbox" id="marks" checked />
            <span data-word="showMarks"></span>
          </label>
          <button type="button" id="next" data-word="nextChange"></button>
          <div id="restore"></div>
          <div id="left" hidden>
            <p class="note" data-word="leftOut"></p>
            <div id="put"></div>
          </div>
        </div>
      </section>
```

In `src/editor/page/application.html`, replace:

```html
      <div id="tools" class="row" hidden></div>
```

with:

```html
      <div id="tools" class="row" hidden></div>
      <div id="bubble" hidden></div>
```

In `src/editor/page/editor.css`, replace:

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
```

with:

```css
#selected .row,
#restore .row,
#put .row,
.skill {
  align-items: center;
}

#selected .row span,
#restore .row span,
#put .row span,
.skill > :first-child {
  flex: 1;
}

#restore,
#left,
#put {
  display: grid;
  gap: 0.4rem;
}

/* A whole line of the CV may be long: its start is enough to know it. */
#put .row {
  flex-wrap: nowrap;
}

#put .row span {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

#put button {
  flex: none;
}

.tick {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

/* The colour of the highlight on the sheet. */
#here,
#bubble {
  display: grid;
  gap: 0.3rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid #e0b400;
  border-radius: 0.4rem;
  background: #fffbe6;
}

/* Over the sheet, and the mouse goes through it. */
#bubble {
  position: absolute;
  z-index: 2;
  max-width: 28rem;
  box-shadow: 0 2px 12px rgb(22 32 58 / 20%);
  pointer-events: none;
}

#bubble p {
  margin: 0;
}

#bubble .note {
  color: #5b6b8c;
  font-size: 0.8rem;
}
```

In `src/core/jobs/edit/view.ts`, replace:

```ts
  readonly changing: Readonly<Record<Part, string>>;
```

with:

```ts
  readonly changing: Readonly<Record<Part, string>>;
  /** Said before the text of the CV. */
  readonly inYourCv: string;
  readonly showMarks: string;
  readonly nextChange: string;
  /** Said of a part that holds the same things in another order. */
  readonly onlyMoved: string;
  readonly leftOut: string;
  readonly putBack: string;
```

In `src/messages/en.ts`, replace:

```ts
  restore: "Use the one of the CV",
```

with:

```ts
  restore: "Use the one of the CV",
  inYourCv: "In your CV:",
  showMarks: "Show what differs",
  nextChange: "Next change",
  onlyMoved: "only the order",
  leftOut: "Left out of this application:",
  putBack: "Put back",
```

In `src/editor/page/application.js`, replace:

```js
import { button, byId } from "./elements.js";
```

with:

```js
import { openDifferences } from "./differences.js";
import { button, byId } from "./elements.js";
```

In `src/editor/page/application.js`, replace:

```js
    chosen = field;
    items.select(field);
  },
```

with:

```js
    chosen = field;
    items.select(field);
    differences.select(field);
  },
```

In `src/editor/page/application.js`, replace:

```js
  drawDifferences();
  items.draw();
```

with:

```js
  differences.draw();
  items.draw();
```

In `src/editor/page/application.js`, replace:

```js
const making = openMaking({
```

with:

```js
const differences = openDifferences({
  ...{ frame, sheet, words, viewOf: application.view },
  change: (asked, focus) => {
    change(asked, {
      ...{ draws: true },
      ...(focus === undefined ? {} : { focus }),
    });
  },
  goTo: (field) => {
    show("frame");
    sheet.focus(field);
  },
});
const making = openMaking({
```

In `src/editor/page/application.js`, replace:

```js
  if (tab === "frame") sheet.fit();
  else items.hide();
```

with:

```js
  if (tab === "frame") sheet.fit();
  else {
    items.hide();
    differences.hide();
  }
```

In `src/editor/page/application.js`, replace:

```js
  sheet.showWrong(application.view().problem?.fields ?? []);
```

with:

```js
  sheet.showWrong(application.view().problem?.fields ?? []);
  differences.mark();
```

In `src/editor/page/application.js`, replace:

```js
function drawDifferences() {
  const { differs } = application.view();
  byId("differences", HTMLElement).hidden = differs.length === 0;
  byId("restore", HTMLElement).replaceChildren(
    ...differs.map(({ what }) => {
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("span");
      name.textContent = words.changing[what];
      const restore = button(words.restore, () => {
        change({ do: "restore", what }, { draws: true });
      });
      restore.ariaLabel = `${words.changing[what]}: ${words.restore}`;
      row.append(name, restore);
      return row;
    }),
  );
}

```

with:

```js
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/editor/application.test.ts src/editor/editor.test.ts
pnpm run check
```

Then open an application of an invented person in a real browser, and check that the highlight can be read on each part of the theme, and
that the exported PDF does not have it.

- [ ] **Commit**

```
git add src
git commit -m "Highlight what differs from the CV"
```
