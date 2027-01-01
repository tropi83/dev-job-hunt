---
title: Show an application on its sheet
order: 4
issue: 109
github:
  state: closed
  pr: 116
  merged_at: 2027-01-01T20:37:56Z
  synced_at: 2027-01-01T21:23:57.483Z
---

# Show an application on its sheet

The person sees the sheet that will be sent, writes its title and its profile on it, and cannot write the rest, which is greyed. This task
makes the page of an application, with its size, its export and the button that marks it as sent. What the page of a CV already does, asking
one thing after the other, saying what is wrong, waiting for the end of a click, goes in two files that both pages use. The skills, the
letter and the CV come in the next tasks.

**Files**

- Create: `src/editor/page/application.html`, `src/editor/page/application.js`, `src/editor/page/file.js`, `src/editor/page/panel.js`,
  `src/testing/editor-page.ts`
- Modify: `src/editor/page/editor.js`, `src/editor/page/sheet.js`, `src/editor/page/making.js`, `src/editor/page/program.js`,
  `src/editor/page/editor.css`, `src/core/cv/edit/page-server.ts`, `src/adapters/page-server.ts`
- Test: `src/editor/application.test.ts`, `src/editor/editor.test.ts`, `src/adapters/page-server.test.ts`

**Interfaces**

- Consumes, from the program: `application/open`, which gives an `ApplicationOpening`, then `application/change`, `undo`, `redo`, `save`,
  `keep`, `take`, `fit` and `send`, which give an `ApplicationView`, and `application/measure` and `export`, which give `{ report }`. From
  `src/testing/application-editor.ts`: `openWorkshop({ disk, theme, openBrowser, exportAll })`.
- Produces: `servePage` takes `first`, the file of the folder that the address opens, `index.html` without it.
- Produces, in `file.js`: `openFile({ first, folder, flush, start, receive, show, fail, end })`, which has `view()`, `isBusy()`, `settle()` and
  `ask(name, body, then): Promise<boolean>`.
- Produces, in `panel.js`: `showWords(words)`, `showState(state, text)`, `nameIn(words, cv, field)`, `problemRows(problem, page)`,
  `whenReleased(draw)` and `watch(page)`, whose `goTo(path)` leaves the page without a question.
- Produces, in `sheet.js`: `openSheet` takes `canWrite(field)`, and the sheet has `mark(field)`.
- Produces, in `application.js`: `change(asked, then)` and `choose(field)`, which the next tasks use.

- [ ] **Write the failing test**

Create `src/testing/editor-page.ts`:

```ts
import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import type { TextBox } from "../core/browser.ts";

/** Waits until this holds, and no more than some seconds. */
export async function until(isTrue: () => boolean, what: string) {
  for (let count = 0; !isTrue(); count++) {
    assert.ok(count < 100, what);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Compares where the sheet of an editor shows each line with where the PDF has it, in points. */
export async function assertSamePlaces(page: Page, boxes: readonly TextBox[]) {
  const seen = await page.evaluate<[number, number, number][]>(`(() => {
    const { contentDocument: page } = document.querySelector("#frame");
    const texts = page.createTreeWalker(page.querySelector(".cv"), 4);
    const boxes = [];
    while (texts.nextNode()) {
      if (texts.currentNode.data.trim() === "") continue;
      const range = page.createRange();
      range.selectNodeContents(texts.currentNode);
      for (const { left, top, right } of range.getClientRects())
        boxes.push([left, top, right].map((it) => it * 0.75));
    }
    return boxes;
  })()`);
  assert.equal(seen.length, boxes.length);
  boxes.forEach(({ left, top, right }, index) => {
    const [x = 0, y = 0, end = 0] = seen[index] ?? [];
    const gap = Math.max(
      ...[x - left, y - top, end - right].map((it) => Math.abs(it)),
    );
    assert.ok(gap < 0.1, `line ${String(index)} is ${String(gap)} pt away`);
  });
}
```

In `src/editor/editor.test.ts`, replace:

```ts
/** Waits until this holds, and no more than some seconds. */
async function until(isTrue: () => boolean, what: string) {
  for (let count = 0; !isTrue(); count++) {
    assert.ok(count < 100, what);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

```

with:

```ts
```

In `src/editor/editor.test.ts`, replace:

```ts
  const seen = await page.evaluate<[number, number, number][]>(`(() => {
    const { contentDocument: page } = document.querySelector("#frame");
    const texts = page.createTreeWalker(page.querySelector(".cv"), 4);
    const boxes = [];
    while (texts.nextNode()) {
      if (texts.currentNode.data.trim() === "") continue;
      const range = page.createRange();
      range.selectNodeContents(texts.currentNode);
      for (const { left, top, right } of range.getClientRects())
        boxes.push([left, top, right].map((it) => it * 0.75));
    }
    return boxes;
  })()`);
  assert.equal(seen.length, boxes.length);
  boxes.forEach(({ left, top, right }, index) => {
    const [x = 0, y = 0, end = 0] = seen[index] ?? [];
    const gap = Math.max(
      ...[x - left, y - top, end - right].map((it) => Math.abs(it)),
    );
    assert.ok(gap < 0.1, `line ${String(index)} is ${String(gap)} pt away`);
  });
});
```

with:

```ts
  await assertSamePlaces(page, boxes);
});
```

In `src/editor/editor.test.ts`, replace:

```ts
import { loadDefaultTheme } from "../testing/default-theme.ts";
```

with:

```ts
import { loadDefaultTheme } from "../testing/default-theme.ts";
import { assertSamePlaces, until } from "../testing/editor-page.ts";
```

Create `src/editor/application.test.ts`:

```ts
import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { openChrome } from "../adapters/chrome.ts";
import { servePage } from "../adapters/page-server.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Cv } from "../core/cv/format.ts";
import { writePage } from "../core/cv/page.ts";
import { adaptAnyway } from "../core/jobs/adapt-cv.ts";
import type { Application, Changes } from "../core/jobs/application.ts";
import { succeed } from "../core/result.ts";
import { applicationWords as words, pageReport } from "../messages/en.ts";
import { openWorkshop } from "../testing/application-editor.ts";
import { exampleApplication } from "../testing/application.ts";
import { loadDefaultTheme } from "../testing/default-theme.ts";
import { assertSamePlaces, until } from "../testing/editor-page.ts";
import { memoryDisk } from "../testing/memory-disk.ts";

const theme = await loadDefaultTheme();
const folder = fileURLToPath(new URL("page", import.meta.url));
const source = "/data/applications/workshop";
const path = `${source}/application.json`;
const cvPath = "/data/cvs/web.json";
const chrome = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
});
after(() => chrome.close());
const engine = await openChrome();
assert.ok(engine);
after(() => engine.close());
/** One engine for all the tests: none of them closes it. */
const openEngine = () =>
  Promise.resolve({ ...engine, close: () => Promise.resolve() });

/** The editor of an application in a real Chrome, with a disk in memory. */
async function edit(
  t: TestContext,
  {
    changes = {},
    cv = exampleCv,
    files = {},
  }: { changes?: Changes; cv?: Cv; files?: Record<string, string> } = {},
) {
  const disk = memoryDisk({
    [path]: JSON.stringify({ ...exampleApplication, changes }),
    [cvPath]: JSON.stringify(cv),
    ...files,
  });
  const calls = await openWorkshop({
    ...{ disk, theme, openBrowser: openEngine },
    exportAll: () => Promise.resolve(succeed("/data/exports/CV.pdf")),
  });
  const server = await servePage({ folder, calls, first: "application.html" });
  const page = await chrome.newPage({ viewport: { width: 1200, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(async () => {
    await page.close({ runBeforeUnload: false });
    await server.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(server.address);
  const sheet = page.frameLocator("#frame");
  await sheet.locator("[contenteditable]").first().waitFor();
  return {
    ...{ disk, page, server, sheet },
    saved: () => JSON.parse(String(disk.files.get(path))) as Application,
    text: (field: string) => sheet.locator(`[data-field="${field}"]`),
    state: (text: string) =>
      page
        .locator("#state", { hasText: new RegExp(`^${RegExp.escape(text)}$`) })
        .waitFor({ timeout: 5000 }),
    press: (name: string) =>
      page.locator("#panel").getByRole("button", { name, exact: true }).click(),
  };
}

const ownSummary = exampleCv.basics.summary ?? assert.fail();

test("the title and the profile are written in the application, and never in the CV", async (t) => {
  const { disk, page, text, saved, state } = await edit(t);
  const before = disk.files.get(cvPath);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and tester");
  await until(
    () => saved().changes.label === "Web developer and tester",
    "a title",
  );
  await text("basics.summary.text").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("At ease");
  const { title } = ownSummary;
  const summary = { title, text: [{ bold: "At ease" }] };
  await until(
    () => JSON.stringify(saved().changes.summary) === JSON.stringify(summary),
    "a profile in bold",
  );
  await state(words.saved);
  assert.equal(disk.files.get(cvPath), before);
  await page.reload();
  await text("basics.label").waitFor();
  assert.equal(await text("basics.label").innerText(), saved().changes.label);
});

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

test("what differs from the CV is said, and one button takes the CV again", async (t) => {
  const changes = { label: "Tester", scale: 0.9 };
  const { page, text, saved, press } = await edit(t, { changes });
  const differs = page.locator("#differences");
  await differs.getByText(words.differs).waitFor();
  await press(`${words.changing.label}: ${words.restore}`);
  await text("basics.label").getByText("Web developer").waitFor();
  assert.deepEqual(saved().changes, { scale: 0.9 });
  await press(`${words.changing.scale}: ${words.restore}`);
  await differs.waitFor({ state: "hidden" });
  await page.click("#undo");
  await until(() => saved().changes.scale === 0.9, "undone");
  await page.click("#redo");
  await until(() => saved().changes.scale === undefined, "redone");
});

test("an emptied title is shown, and the file keeps the last one", async (t) => {
  const { page, text, saved, state } = await edit(t, {
    changes: { label: "Tester" },
  });
  await text("basics.label").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await state(words.notSaved);
  assert.equal(saved().changes.label, "Tester");
  await text("basics.summary.text").click();
  await page.locator("#problem button").click();
  await page.keyboard.type("Developer");
  await state(words.saved);
  assert.equal(saved().changes.label, "Developer");
});

test("a profile is added when the CV has none", async (t) => {
  const { summary, ...basics } = exampleCv.basics;
  assert.ok(summary);
  const cv = { ...exampleCv, basics };
  const { page, text, saved, press } = await edit(t, { cv });
  await press(`+ ${words.parts.summary}`);
  await page.keyboard.type("Profile");
  await text("basics.summary.text").click();
  await page.keyboard.type("At ease");
  await until(() => saved().changes.summary !== undefined, "a profile");
  assert.deepEqual(saved().changes.summary, {
    ...{ title: "Profile", text: "At ease" },
  });
});

test("the grey moves nothing: each line is where the PDF has it", async (t) => {
  const long = `One ${"w".repeat(150)} and some more words`;
  const changes = {
    ...{ label: "A very long job title", scale: 0.95 },
    summary: { title: "Profile", text: long },
  };
  const { page, sheet } = await edit(t, { changes });
  assert.ok((await sheet.locator("[data-locked]").count()) > 20);
  const { html } = writePage(adaptAnyway(exampleCv, changes), theme);
  const boxes = await (await engine.open(html)).measure(0.95);
  await assertSamePlaces(page, boxes);
});

test("the size changes for this application only, and one button makes the text fit", async (t) => {
  const text = "A sentence that takes some room on the page. ".repeat(60);
  const changes = { summary: { title: "Profile", text } };
  const { disk, page, saved } = await edit(t, { changes });
  const before = disk.files.get(cvPath);
  const says = (text: string) =>
    page.locator("#length", { hasText: text }).waitFor({ timeout: 8000 });
  await says("does not fit");
  await page.click("#fit");
  await says(pageReport(null));
  const { scale = 1 } = saved().changes;
  assert.ok(scale < 1);
  await page.locator("#size").focus();
  await page.keyboard.press("ArrowLeft");
  await until(() => (saved().changes.scale ?? 1) < scale, "smaller");
  assert.equal(disk.files.get(cvPath), before);
});

test("a file changed elsewhere asks which version to keep", async (t) => {
  const { disk, page, text, saved, state, press } = await edit(t);
  const other = { ...exampleApplication, changes: { label: "From Claude" } };
  disk.files.set(path, JSON.stringify(other));
  await text("basics.label").click();
  await page.keyboard.type("x");
  await state(words.notSaved);
  await page.locator("#problem").getByText("application.json").waitFor();
  assert.deepEqual(saved(), other);
  await press(words.take);
  await text("basics.label").getByText("From Claude").waitFor();
  await state(words.saved);
});

test("what was corrected in the CV is shown when the page gets the focus back", async (t) => {
  const { disk, page, text } = await edit(t);
  const basics = { ...exampleCv.basics, firstName: "Dominique" };
  disk.files.set(cvPath, JSON.stringify({ ...exampleCv, basics }));
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await text("basics.firstName").getByText("Dominique").waitFor();
  disk.files.set(cvPath, "{");
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await page.locator("#problem").getByText("valid JSON").waitFor();
  await text("basics.firstName").getByText("Dominique").waitFor();
});

test("an application is marked as sent after its export, and Undo takes it back", async (t) => {
  const { page, saved, press } = await edit(t);
  const send = page.locator("#send");
  assert.equal(await send.isVisible(), false);
  await press(words.export);
  await page.locator("#exported").getByText("/data/exports/CV.pdf").waitFor();
  await press(words.send);
  await page.getByText(`${words.sentOn} 2027-01-05`).waitFor();
  assert.deepEqual(saved().steps.at(-1), { on: "2027-01-05", state: "sent" });
  assert.equal(await send.isVisible(), false);
  await page.click("#undo");
  await send.waitFor();
  assert.deepEqual(saved().steps, exampleApplication.steps);
});

test("no text of the page is missing", async (t) => {
  const { page } = await edit(t);
  const shown = await page.locator("body").innerText();
  assert.doesNotMatch(shown, /undefined/u);
  assert.match(shown, /Full stack developer\s+Fictional Workshop/u);
  assert.equal(await page.title(), words.title);
});
```

In `src/adapters/page-server.test.ts`, add at the end:

```ts
test("the address opens another page of the folder when it is asked", async () => {
  const other = await servePage({ folder, calls: {}, first: "page.js" });
  try {
    const { pathname: path, hash: own } = new URL(other.address);
    assert.equal(path, "/page.js");
    assert.match(own, /^#[\da-f]{64}$/u);
  } finally {
    await other.close();
  }
});
```

- [ ] **Run it to verify it fails**

```
node --test src/editor/application.test.ts src/adapters/page-server.test.ts
```

Expected: the tests of an application fail, because its page does not exist, and the address of the server still ends with `/`.

- [ ] **Write the implementation**

In `src/core/cv/edit/page-server.ts`, replace:

```ts
  readonly folder: string;
  readonly calls: Calls;
}) => Promise<PageServer>;
```

with:

```ts
  readonly folder: string;
  readonly calls: Calls;
  /** The file that the address opens, `index.html` without it. */
  readonly first?: string;
}) => Promise<PageServer>;
```

In `src/adapters/page-server.ts`, replace:

```ts
export const servePage: ServePage = async ({ folder, calls }) => {
```

with:

```ts
export const servePage: ServePage = async ({ folder, calls, first = "" }) => {
```

In `src/adapters/page-server.ts`, replace:

```ts
    address: `http://${host}/#${secret}`,
```

with:

```ts
    address: `http://${host}/${first}#${secret}`,
```

In `src/editor/page/program.js`, replace:

```js
history.replaceState(null, "", "/");
```

with:

```js
history.replaceState(null, "", location.pathname);
```

Create `src/editor/page/file.js`:

```js
import { call } from "./program.js";

/**
 * What the page does with an answer.
 *
 * @typedef {object} Then
 * @property {boolean} [draws] The sheet is drawn again.
 * @property {boolean} [checks] It is drawn again if something else changed it.
 * @property {string} [focus] The caret goes in this field.
 */

/**
 * Asks the program about one file. What is asked goes one after the other: each change needs the
 * revision that the last one gave.
 *
 * @template {object} V What the program gives each time.
 * @param {object} file
 * @param {V} file.first
 * @param {string} [file.folder] What the names of its calls start with.
 * @param {() => void} file.flush Sends what was typed: it goes first.
 * @param {(then: Then) => void} file.start
 * @param {(view: V, then: Then) => void} file.receive
 * @param {() => void} file.show Shows the last view.
 * @param {(hasStopped: boolean) => void} file.fail
 * @param {(then: Then) => void} [file.end]
 */
export function openFile({ first, folder = "", flush, ...page }) {
  let view = first;
  /** How many calls have no answer yet. */
  let asked = 0;
  let last = Promise.resolve(true);

  return {
    view: () => view,
    isBusy: () => asked > 0,

    /** Ends once all that was written is sent. Gives false when the last call had no answer. */
    settle: () => {
      flush();
      return last;
    },

    /**
     * @param {string} name
     * @param {() => object | null} [body] Called once what was asked before is done. Null when there
     *   is nothing to ask any more.
     * @param {Then} [then]
     * @returns {Promise<boolean>} False when the program did not answer.
     */
    ask: (name, body = () => ({}), then = {}) => {
      flush();
      asked++;
      page.start(then);
      const answer = last.then(async () => {
        /** @type {unknown} */
        let failure = null;
        try {
          const sent = body();
          if (sent !== null) {
            view = /** @type {V} */ (await call(folder + name, sent));
            page.receive(view, then);
          }
        } catch (error) {
          failure = error;
        }
        asked--;
        if (failure === null) page.show();
        // A browser gives this error when nothing answers.
        else page.fail(failure instanceof TypeError);
        page.end?.(then);
        return failure === null;
      });
      last = answer;
      return answer;
    },
  };
}
```

Create `src/editor/page/panel.js`:

```js
import { button, byId } from "./elements.js";
import { keyOf } from "./sheet.js";

/**
 * @typedef {import("../../core/cv/format.ts").Cv} Cv
 * @typedef {import("../../core/cv/edit/view.ts").EditorWords} EditorWords
 * @typedef {import("../../core/cv/edit/view.ts").ShownProblem} ShownProblem
 * @typedef {import("./file.js").Then} Then
 */

/** @param {EditorWords} words */
export function showWords(words) {
  document.title = words.title;
  for (const element of document.querySelectorAll("[data-word]")) {
    const word = element.getAttribute("data-word");
    element.textContent = words[/** @type {"undo"} */ (word)];
  }
}

/**
 * @param {"busy" | "right" | "wrong"} state
 * @param {string} text
 */
export function showState(state, text) {
  const line = byId("state", HTMLElement);
  line.dataset.state = state;
  line.textContent = text;
}

/**
 * The name of a field, which its part can change: the name of a job is a company.
 *
 * @param {EditorWords} words
 * @param {Cv} cv
 * @param {string} field
 */
export function nameIn(words, cv, field) {
  const part = /^sections\[(\d+)\]/u.exec(field)?.[1];
  const type = part === undefined ? "" : cv.sections[Number(part)]?.type;
  const key = keyOf(field);
  return words.names[`${type ?? ""}.${key}`] ?? words.names[key] ?? key;
}

/**
 * The sentence of a problem, and what puts it right.
 *
 * @param {ShownProblem} problem
 * @param {object} page
 * @param {EditorWords} page.words
 * @param {(field: string) => HTMLElement} page.buttonTo Goes to a field.
 * @param {(name: string, body?: () => object, then?: Then) => unknown} page.ask
 */
export function problemRows(problem, { words, buttonTo, ask }) {
  const message = document.createElement("p");
  message.textContent = problem.message;
  const row = document.createElement("div");
  row.className = "row";
  row.append(...problem.fields.map(buttonTo));
  if (problem.name.endsWith("-changed-elsewhere")) {
    row.append(button(words.keep, () => ask("keep")));
    if (problem.canTake) {
      row.append(
        button(words.take, () => ask("take", undefined, { draws: true })),
      );
    }
  }
  if (problem.name === "output-locked") {
    row.append(button(words.retry, () => ask("save")));
  }
  return [message, row];
}

/**
 * Gives a function that draws the panel, and waits for the end of a click: the button under the
 * mouse would be another one.
 *
 * @param {() => void} draw
 */
export function whenReleased(draw) {
  let isPressed = false;
  let isLate = false;
  const drawNow = () => {
    isLate = isPressed;
    if (!isPressed) draw();
  };
  document.addEventListener("pointerdown", () => {
    isPressed = true;
  });
  for (const name of ["pointerup", "pointercancel"]) {
    document.addEventListener(name, () => {
      // The click comes just after.
      setTimeout(() => {
        isPressed = false;
        if (isLate) drawNow();
      });
    });
  }
  return drawNow;
}

/**
 * Looks at the files when the page gets the focus back, since somebody may have changed them, and
 * asks before leaving a page that has something to lose.
 *
 * @param {object} page
 * @param {() => void} page.check
 * @param {() => boolean} page.isBusy Whether something is typed, or being saved.
 * @param {() => boolean} page.isWrong Whether something cannot be saved.
 * @param {Window | null} page.frame
 */
export function watch({ check, isBusy, isWrong, frame }) {
  let isLeaving = false;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
  for (const shown of [window, frame]) {
    shown?.addEventListener("focus", () => {
      if (!isBusy()) check();
    });
  }
  window.addEventListener("beforeunload", (event) => {
    if (!isLeaving && (isBusy() || isWrong())) event.preventDefault();
  });
  return {
    /**
     * Goes to the other page. The program keeps what could not be saved.
     *
     * @param {string} path
     */
    goTo(path) {
      isLeaving = true;
      location.assign(path);
    },
  };
}
```

Write `src/editor/page/editor.js` again:

```js
import { button, byId } from "./elements.js";
import { openFile } from "./file.js";
import { openItems } from "./items.js";
import { openMaking } from "./making.js";
import {
  nameIn,
  problemRows,
  showState,
  showWords,
  watch,
  whenReleased,
} from "./panel.js";
import { call } from "./program.js";
import { openSheet, takeBack } from "./sheet.js";

/** @typedef {import("../../core/cv/edit/view.ts").Opening} Opening */

const problemBox = byId("problem", HTMLElement);
const undoButton = byId("undo", HTMLButtonElement);
const redoButton = byId("redo", HTMLButtonElement);
const boldButton = byId("bold", HTMLButtonElement);

const opening = /** @type {Opening} */ (await call("open"));
const { words } = opening;
showWords(words);

const file = openFile({
  /** @type {import("../../core/cv/edit/view.ts").View} */
  first: opening,
  flush: () => {
    sheet.flush();
  },
  start: ({ draws }) => {
    if (draws === true) sheet.hold();
    showState("busy", words.saving);
  },
  receive: (view, { draws, focus = "" }) => {
    if (draws === true || !view.accepted) sheet.draw(view.sheet);
    if (focus !== "") sheet.focus(focus);
  },
  show: showView,
  fail: (hasStopped) => {
    showState("wrong", hasStopped ? words.stopped : words.failed);
  },
  end: ({ draws }) => {
    if (draws === true) sheet.release();
  },
});
const { ask } = file;

const orders = {
  /** @type {import("./sheet.js").Orders["change"]} */
  change: (change, then) => {
    const body = () => ({ change, revision: file.view().revision });
    void ask(
      "change",
      body,
      then === undefined ? {} : { ...then, draws: true },
    );
  },
  undo: () => {
    void ask("undo", undefined, { draws: true });
  },
  redo: () => {
    void ask("redo", undefined, { draws: true });
  },
  save: () => {
    void ask("save");
  },
  leave: () => {
    items.enter();
  },
  /** @param {string} field */
  select: (field) => {
    items.select(field);
  },
  /** @type {import("./sheet.js").Orders["move"]} */
  move: (field, step) => {
    items.step(field, step);
  },
};

const drawPanel = whenReleased(() => {
  const { problem } = file.view();
  problemBox.hidden = problem === null;
  if (problem !== null) {
    problemBox.replaceChildren(
      ...problemRows(problem, { words, buttonTo, ask }),
    );
  }
  items.draw();
});

const frame = byId("frame", HTMLIFrameElement);
const sheet = await openSheet(
  frame,
  { html: opening.html, plainKeys: opening.plainKeys, nameOf },
  orders,
);
const items = openItems({
  ...{ frame, sheet, opening, nameOf, change: orders.change },
  cvOf: () => file.view().cv,
});
const making = openMaking({
  ...{ opening, buttonTo, check: orders.save, settle: file.settle },
  viewOf: file.view,
  resize: (scale) => {
    sheet.resize(scale);
  },
  choose: (value) => {
    orders.change({ do: "set", field: "scale", value }, {});
  },
  fit: () => {
    void ask("fit", undefined, { draws: true });
  },
});
showView();

/** @param {string} field */
function nameOf(field) {
  return nameIn(words, file.view().cv, field);
}

function showView() {
  const { problem, canUndo, canRedo } = file.view();
  undoButton.disabled = !canUndo;
  redoButton.disabled = !canRedo;
  sheet.showWrong(problem?.fields ?? []);
  drawPanel();
  if (file.isBusy()) return;
  making.draw();
  if (problem === null) showState("right", words.saved);
  else showState("wrong", words.notSaved);
}

/** @param {string} field */
function buttonTo(field) {
  return button(nameOf(field), () => {
    if (!sheet.focus(field)) items.focus(field);
  });
}

undoButton.addEventListener("click", orders.undo);
redoButton.addEventListener("click", orders.redo);
// The text keeps its selection.
boldButton.addEventListener("mousedown", (event) => {
  event.preventDefault();
});
boldButton.addEventListener("click", sheet.bold);

document.addEventListener("keydown", (event) => takeBack(event, orders));

watch({
  check: orders.save,
  isBusy: () => file.isBusy() || sheet.isWaiting(),
  isWrong: () => file.view().problem !== null,
  frame: sheet.document.defaultView,
});
```

In `src/editor/page/making.js`, replace:

```js
 * @param {Opening} page.opening
 * @param {() => View} page.viewOf
```

with:

```js
 * @param {Pick<Opening, "words" | "scales">} page.opening
 * @param {string} [page.folder] What the names of its calls start with.
 * @param {() => View} page.viewOf
```

In `src/editor/page/making.js`, replace:

```js
 * @param {() => Promise<void>} page.settle Ends once all that was written is sent.
```

with:

```js
 * @param {() => Promise<unknown>} page.settle Ends once all that was written is sent.
```

In `src/editor/page/making.js`, replace:

```js
export function openMaking({ opening, viewOf, buttonTo, ...orders }) {
```

with:

```js
export function openMaking({
  opening,
  folder = "",
  viewOf,
  buttonTo,
  ...orders
}) {
```

In `src/editor/page/making.js`, replace:

```js
  /** The revision that was measured last. */
  let measured = -1;
```

with:

```js
  /** The sheet that was measured last. */
  let measured = "";
```

In `src/editor/page/making.js`, replace:

```js
    const { revision } = viewOf();
    if (isMeasuring || revision === measured) return;
    isMeasuring = true;
    try {
      const report = await reportOf("measure");
      if (viewOf().revision === revision) show(lengthBox, report);
```

with:

```js
    const { sheet } = viewOf();
    if (isMeasuring || sheet === measured) return;
    isMeasuring = true;
    try {
      const report = await reportOf("measure");
      if (viewOf().sheet === sheet) show(lengthBox, report);
```

In `src/editor/page/making.js`, replace:

```js
    measured = revision;
```

with:

```js
    measured = sheet;
```

In `src/editor/page/making.js`, replace:

```js
  async function exportFile() {
```

with:

```js
  /** @param {string} name */
  async function reportOf(name) {
    const answer = await call(folder + name);
    return /** @type {{ report: Report | null }} */ (answer).report;
  }

  async function exportFile() {
```

In `src/editor/page/making.js`, replace:

```js
      void measure();
    },
  };
}

/** @param {string} name */
async function reportOf(name) {
  const answer = await call(name);
  return /** @type {{ report: Report | null }} */ (answer).report;
}
```

with:

```js
      void measure();
    },
  };
}
```

In `src/editor/page/sheet.js`, replace:

```js
 * @property {(field: string) => void} select The caret comes in this text.
```

with:

```js
 * @property {(field: string) => void} select The caret comes in this text, or a click on one that
 *   cannot be written.
```

In `src/editor/page/sheet.js`, replace:

```js
 * @property {(field: string) => string} nameOf What to show in an empty text.
 */
```

with:

```js
 * @property {(field: string) => string} nameOf What to show in an empty text.
 * @property {(field: string) => boolean} [canWrite] Without it, each text can be written.
 */
```

In `src/editor/page/sheet.js`, replace:

```js
[data-field]:empty::before { content: attr(data-name); opacity: 0.55 }
```

with:

```js
[data-field]:empty::before { content: attr(data-name); opacity: 0.55 }
[data-field][data-locked] { cursor: pointer; opacity: 0.45 }
[data-field][data-chosen] { outline: 2px solid #5b6b8c }
```

In `src/editor/page/sheet.js`, replace:

```js
export async function openSheet(frame, { html, plainKeys, nameOf }, orders) {
```

with:

```js
export async function openSheet(
  frame,
  { html, plainKeys, nameOf, canWrite = () => true },
  orders,
) {
```

In `src/editor/page/sheet.js`, replace:

```js
      const name = nameOf(fieldOf(text));
      text.contentEditable = "true";
```

with:

```js
      if (!canWrite(fieldOf(text))) {
        text.toggleAttribute("data-locked", true);
        continue;
      }
      const name = nameOf(fieldOf(text));
      text.contentEditable = "true";
```

In `src/editor/page/sheet.js`, replace:

```js
    const text = find(field);
    if (text === undefined) return false;
```

with:

```js
    const text = find(field);
    if (text === undefined || !canWrite(fieldOf(text))) return false;
```

In `src/editor/page/sheet.js`, replace:

```js
  // A link is a text like the others.
  page.addEventListener("click", (event) => {
    event.preventDefault();
  });
```

with:

```js
  // A link is a text like the others.
  page.addEventListener("click", (event) => {
    event.preventDefault();
    const field = fieldOf(textOf(event.target));
    if (field !== "" && !canWrite(field)) orders.select(field);
  });
```

In `src/editor/page/sheet.js`, replace:

```js
    /** @param {number} scale */
    resize(scale) {
```

with:

```js
    /** @param {string} chosen The field of a text that cannot be written, or nothing. */
    mark(chosen) {
      for (const text of texts()) {
        text.toggleAttribute("data-chosen", fieldOf(text) === chosen);
      }
    },

    /** @param {number} scale */
    resize(scale) {
```

In `src/editor/page/editor.css`, replace:

```css
#state {
  font-weight: 600;
}
```

with:

```css
#state,
#job {
  font-weight: 600;
}

#panel .note {
  color: #5b6b8c;
}
```

Create `src/editor/page/application.html`:

```html
<!doctype html>
<html lang="en" translate="no">
  <head>
    <meta charset="utf-8" />
    <title></title>
    <link rel="icon" href="data:," />
    <link rel="stylesheet" href="/editor.css" />
    <script type="module" src="/application.js"></script>
  </head>
  <body>
    <aside id="panel">
      <header>
        <p id="job"></p>
        <p id="company"></p>
      </header>
      <p id="state" role="status"></p>
      <div id="problem" hidden></div>
      <div class="row">
        <button type="button" id="undo" data-word="undo"></button>
        <button type="button" id="redo" data-word="redo"></button>
        <button type="button" id="bold" data-word="bold"></button>
      </div>
      <section>
        <h2 data-word="page"></h2>
        <div>
          <label for="size"><span data-word="size"></span></label>
          <div class="row">
            <input type="range" id="size" step="1" />
            <output id="percent" for="size"></output>
          </div>
          <div id="length" role="status"></div>
          <button type="button" id="fit" data-word="fit"></button>
          <button type="button" id="export" data-word="export"></button>
          <div id="exported" role="status"></div>
          <button type="button" id="send" data-word="send" hidden></button>
          <p id="note" class="note" data-word="sendNote" hidden></p>
          <p id="sent" role="status" hidden></p>
        </div>
      </section>
      <section>
        <h2 data-word="yourCv"></h2>
        <div>
          <p id="chosen" role="status" data-word="ofCv" hidden></p>
          <div id="missing" class="row"></div>
        </div>
      </section>
      <section id="differences" hidden>
        <h2 data-word="differs"></h2>
        <div id="restore"></div>
      </section>
    </aside>
    <main id="desk">
      <iframe id="frame" sandbox="allow-same-origin"></iframe>
    </main>
  </body>
</html>
```

Create `src/editor/page/application.js`:

```js
import { button, byId } from "./elements.js";
import { openFile } from "./file.js";
import { openMaking } from "./making.js";
import {
  nameIn,
  problemRows,
  showState,
  showWords,
  watch,
  whenReleased,
} from "./panel.js";
import { call } from "./program.js";
import { openSheet, takeBack } from "./sheet.js";

/**
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationOpening} ApplicationOpening
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationView} ApplicationView
 * @typedef {import("../../core/jobs/edit/change-application.ts").ApplicationChange} ApplicationChange
 * @typedef {import("./file.js").Then} Then
 */

const problemBox = byId("problem", HTMLElement);
const undoButton = byId("undo", HTMLButtonElement);
const redoButton = byId("redo", HTMLButtonElement);
const boldButton = byId("bold", HTMLButtonElement);
const sendButton = byId("send", HTMLButtonElement);
const sentLine = byId("sent", HTMLElement);

const opening = /** @type {ApplicationOpening} */ (
  await call("application/open")
);
const { words, offer } = opening;
showWords(words);
byId("job", HTMLElement).textContent = offer.title;
byId("company", HTMLElement).textContent = offer.company;

/** The sheet that the program gave last: another one means that the CV changed. */
let known = opening.sheet;
/** The field of the text of the CV that was clicked last, or nothing. */
let chosen = "";

const application = openFile({
  /** @type {ApplicationView} */
  first: opening,
  folder: "application/",
  flush: () => {
    sheet.flush();
  },
  start: ({ draws }) => {
    if (draws === true) sheet.hold();
    showState("busy", words.saving);
  },
  receive: (view, { draws, checks, focus = "" }) => {
    const isOther = checks === true && view.sheet !== known;
    known = view.sheet;
    if (draws === true || isOther || !view.accepted) sheet.draw(view.sheet);
    if (focus !== "") sheet.focus(focus);
  },
  show: showView,
  fail: (hasStopped) => {
    showState("wrong", hasStopped ? words.stopped : words.failed);
  },
  end: ({ draws }) => {
    if (draws === true) sheet.release();
  },
});

const orders = {
  /** @type {import("./sheet.js").Orders["change"]} */
  change: (asked) => {
    // A text is written. Nothing is added to an application from its sheet, nor removed.
    if (asked.do !== "set" || typeof asked.value === "number") return;
    const { field, value } = asked;
    const writable = /** @type {"basics.label"} */ (field);
    change({ do: "write", field: writable, value });
  },
  undo: () => {
    void application.ask("undo", undefined, { draws: true });
  },
  redo: () => {
    void application.ask("redo", undefined, { draws: true });
  },
  save: () => {
    void application.ask("save", undefined, { checks: true });
  },
  leave: () => undefined,
  select: choose,
  move: () => undefined,
};

const drawPanel = whenReleased(() => {
  drawProblems();
  drawDifferences();
  drawCv();
  const { canSend, sentOn } = application.view();
  sendButton.hidden = !canSend;
  byId("note", HTMLElement).hidden = !canSend;
  sentLine.hidden = sentOn === null;
  sentLine.textContent = `${words.sentOn} ${sentOn ?? ""}`;
});

const sheet = await openSheet(
  byId("frame", HTMLIFrameElement),
  {
    ...{ html: opening.html, plainKeys: opening.plainKeys, nameOf },
    canWrite: (field) => opening.writable.includes(field),
  },
  orders,
);
const making = openMaking({
  ...{ opening, folder: "application/", buttonTo, check: orders.save },
  viewOf: application.view,
  resize: (scale) => {
    sheet.resize(scale);
  },
  choose: (scale) => {
    change({ do: "resize", scale }, { draws: true });
  },
  fit: () => {
    void application.ask("fit", undefined, { draws: true });
  },
  settle: application.settle,
});
showView();

/**
 * @param {ApplicationChange | (() => ApplicationChange | null)} asked A function when it depends on
 *   what was asked before. It may find that there is nothing to change any more.
 * @param {Then} [then]
 */
function change(asked, then) {
  const body = () => {
    const { revision } = application.view();
    const now = typeof asked === "function" ? asked() : asked;
    return now && { change: now, revision };
  };
  void application.ask("change", body, then);
}

/** @param {string} field */
function nameOf(field) {
  return nameIn(words, application.view().cv, field);
}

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

/** @param {string} field */
function buttonTo(field) {
  return button(nameOf(field), () => {
    if (!sheet.focus(field)) choose(field);
  });
}

function showView() {
  const { problem, canUndo, canRedo } = application.view();
  undoButton.disabled = !canUndo;
  redoButton.disabled = !canRedo;
  sheet.showWrong(problem?.fields ?? []);
  sheet.mark(chosen);
  drawPanel();
  if (application.isBusy()) return;
  making.draw();
  if (problem === null) showState("right", words.saved);
  else showState("wrong", words.notSaved);
}

function drawProblems() {
  const { problem, cvProblem } = application.view();
  /** @type {HTMLElement[]} */
  const rows = [];
  if (problem !== null) {
    const { ask } = application;
    rows.push(...problemRows(problem, { words, buttonTo, ask }));
  }
  if (cvProblem !== null) {
    const message = document.createElement("p");
    message.textContent = cvProblem;
    rows.push(message);
  }
  problemBox.hidden = rows.length === 0;
  problemBox.replaceChildren(...rows);
}

function drawDifferences() {
  const { differs } = application.view();
  byId("differences", HTMLElement).hidden = differs.length === 0;
  byId("restore", HTMLElement).replaceChildren(
    ...differs.map((what) => {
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

function drawCv() {
  byId("chosen", HTMLElement).hidden = chosen === "";
  const hasProfile = application.view().cv.basics.summary !== undefined;
  const add = button(`+ ${words.parts.summary}`, () => {
    const focus = "basics.summary";
    change({ do: "addSummary" }, { draws: true, focus });
  });
  byId("missing", HTMLElement).replaceChildren(...(hasProfile ? [] : [add]));
}

undoButton.addEventListener("click", orders.undo);
redoButton.addEventListener("click", orders.redo);
// The text keeps its selection.
boldButton.addEventListener("mousedown", (event) => {
  event.preventDefault();
});
boldButton.addEventListener("click", sheet.bold);
sendButton.addEventListener("click", () => {
  void application.ask("send");
});

document.addEventListener("keydown", (event) => takeBack(event, orders));

watch({
  check: orders.save,
  isBusy: () => application.isBusy() || sheet.isWaiting(),
  isWrong: () => application.view().problem !== null,
  frame: sheet.document.defaultView,
});
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/editor/*.test.ts" src/adapters/page-server.test.ts
pnpm run format
git add src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Show an application on its sheet"
```
