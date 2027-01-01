---
title: Add the letter, the offer and the CV
order: 6
issue: 111
github:
  state: closed
  pr: 118
  merged_at: 2027-01-01T20:58:34Z
  synced_at: 2027-01-01T21:23:57.483Z
---

# Add the letter, the offer and the CV

The page of an application gets its two other tabs: the letter, which is written there and copied with one button, and the offer, which is
only read. It also gets the way to the CV and back. The offer comes from a site, so its text is only ever put in the page as text. The letter
is a file of its own: it has its own history, and one of the two files that waits for an answer does not stop the other.

**Files**

- Create: `src/editor/page/letter.js`
- Modify: `src/editor/page/application.html`, `src/editor/page/application.js`, `src/editor/page/index.html`, `src/editor/page/editor.js`,
  `src/editor/page/panel.js`, `src/editor/page/sheet.js`, `src/editor/page/editor.css`
- Test: `src/editor/application.test.ts`

**Interfaces**

- Consumes, from the program: `letter/open`, `letter/change`, `undo`, `redo`, `save`, `keep` and `take`, which give a `LetterView`; `offer`
  of an `ApplicationOpening`; and `isOfApplication` of an `Opening`.
- Consumes, in the page: `openFile` of `file.js`, and `problemRows`, `showState`, `watch` of `panel.js`.
- Produces, in `letter.js`: `openLetter({ words, first, start, show, fail, save })`, the file of the letter as `openFile` gives it, with
  `isWaiting()`.
- Produces, in `panel.js`: `goTo(path, field)` of `watch` keeps the field that is selected, and `takeField()` gives it to the next page.

- [ ] **Write the failing test**

In `src/editor/application.test.ts`, add at the end:

```ts
const letterPath = `${source}/letter.txt`;
const offerPath = `${source}/offer.md`;

const openTab = (page: Page, name: string) =>
  page.locator("#tabs").getByRole("button", { name, exact: true }).click();

test("the letter is saved as it is written, with its own history", async (t) => {
  const { disk, page, text, saved, state, press } = await edit(t);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await openTab(page, words.letterTab);
  await state(words.saved);
  assert.equal(disk.files.has(letterPath), false);
  await page.locator("#text").click();
  await page.keyboard.type("Dear team,");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Hello");
  await until(
    () => disk.files.get(letterPath) === "Dear team,\nHello",
    "a letter",
  );
  await page.locator("#count").getByText(letterReport(3, 300)).waitFor();
  await state(words.saved);
  await page.keyboard.press("Control+z");
  await until(() => disk.files.get(letterPath) !== "Dear team,\nHello", "back");
  await page.click("#redo");
  await until(
    () => disk.files.get(letterPath) === "Dear team,\nHello",
    "again",
  );
  assert.equal(saved().changes.label, "Web developer!");
  // An export does not wait for the next pause.
  await state(words.saved);
  await page.locator("#text").press("Control+End");
  await page.keyboard.type(" you");
  await press(words.export);
  await page.locator("#exported").getByText("/data/exports/CV.pdf").waitFor();
  assert.equal(disk.files.get(letterPath), "Dear team,\nHello you");
  await page.reload();
  await openTab(page, words.letterTab);
  assert.equal(
    await page.locator("#text").inputValue(),
    "Dear team,\nHello you",
  );
});

test("one button copies the letter, or selects it when the browser refuses", async (t) => {
  const files = { [letterPath]: "Dear team" };
  const { page } = await edit(t, { files });
  await openTab(page, words.letterTab);
  // The clipboard of the developer is left alone.
  await page.evaluate(`navigator.clipboard.writeText = (text) => {
    window.copied = text;
    return Promise.resolve();
  }`);
  await page.click("#copy");
  await page.getByText(words.copied, { exact: true }).waitFor();
  assert.equal(await page.evaluate("window.copied"), "Dear team");
  await page.evaluate(
    "navigator.clipboard.writeText = () => Promise.reject(new Error())",
  );
  await page.click("#copy");
  await page.getByText(words.notCopied).waitFor();
  assert.equal(await page.evaluate("getSelection().toString()"), "Dear team");
  await page.locator("#text").fill("");
  await page.locator("#copy:disabled").waitFor();
});

test("the offer is shown as text, whatever it holds", async (t) => {
  const offer = `# The job\n\n<img src="x" onerror="document.title = 'run'">`;
  const { page } = await edit(t, { files: { [offerPath]: offer } });
  await openTab(page, words.offerTab);
  assert.equal(await page.locator("#description").innerText(), offer);
  assert.equal(await page.locator("#offer img").count(), 0);
  const link = page.getByRole("link", { name: words.openOffer });
  assert.deepEqual(
    [await link.getAttribute("href"), await link.getAttribute("rel")],
    ["https://jobs.example.com/42", "noopener noreferrer"],
  );
  assert.equal(await page.title(), words.title);
  for (const id of ["#undo", "#redo", "#bold"]) {
    assert.ok(await page.locator(id).isDisabled());
  }
});

test("an application without an offer nor an address says it", async (t) => {
  const { url, ...offer } = exampleApplication.offer;
  assert.ok(url);
  const files = {
    [path]: JSON.stringify({ ...exampleApplication, offer }),
  };
  const { page } = await edit(t, { files });
  await openTab(page, words.offerTab);
  await page.getByText(words.noOffer).waitFor();
  assert.equal(await page.getByRole("link").count(), 0);
});

test("a letter changed elsewhere asks which one to keep, and the CV is saved meanwhile", async (t) => {
  const files = { [letterPath]: "Mine" };
  const { disk, page, text, saved, state, press } = await edit(t, { files });
  disk.files.set(letterPath, "From Claude");
  await openTab(page, words.letterTab);
  await page.locator("#text").press("Control+End");
  await page.keyboard.type(" too");
  await state(words.notSaved);
  await page.locator("#problem").getByText("letter.txt").waitFor();
  await openTab(page, words.cvTab);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await until(() => saved().changes.label === "Web developer!", "the title");
  assert.equal(disk.files.get(letterPath), "From Claude");
  await press(words.take);
  await state(words.saved);
  await openTab(page, words.letterTab);
  assert.equal(await page.locator("#text").inputValue(), "From Claude");
  await page.click("#undo");
  await until(() => disk.files.get(letterPath) === "Mine too", "undone");
});

test("a text of the CV is changed in the CV, and the way back shows it", async (t) => {
  const { disk, page, text, saved, state, press } = await edit(t);
  const field = "sections[1].items[0].position";
  await text(field).click();
  await press(words.openCv);
  await page.getByText(words.shared).waitFor();
  assert.equal(await page.locator("#export").isVisible(), false);
  await text(field)
    .and(page.frameLocator("#frame").locator(":focus"))
    .waitFor();
  await page.keyboard.type(" again");
  await press(words.back);
  await text(field)
    .getByText(/ again$/u)
    .waitFor();
  await state(words.saved);
  assert.match(String(disk.files.get(cvPath)), / again"/u);
  assert.deepEqual(saved().changes, {});
});

test("a CV that waits for a text lets go back, and its last right version is shown", async (t) => {
  const { page, text, state, press } = await edit(t);
  await press(words.openCv);
  await text("basics.firstName").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await state(words.notSaved);
  await press(words.back);
  await page.locator("#tabs").waitFor();
  const { firstName } = exampleCv.basics;
  await text("basics.firstName").getByText(firstName).waitFor();
  await press(words.export);
  await page.locator('#exported[data-state="wrong"]').waitFor();
});

test("a CV that cannot be read is not opened", async (t) => {
  const { disk, page, press } = await edit(t);
  disk.files.set(cvPath, "{");
  await press(words.openCv);
  await page.locator("#problem").getByText("valid JSON").waitFor();
  assert.equal(new URL(page.url()).pathname, "/application.html");
});
```

In `src/editor/application.test.ts`, replace:

```ts
import { chromium } from "playwright-core";
```

with:

```ts
import { chromium, type Page } from "playwright-core";
```

In `src/editor/application.test.ts`, replace:

```ts
import { applicationWords as words, pageReport } from "../messages/en.ts";
```

with:

```ts
import {
  letterReport,
  pageReport,
  applicationWords as words,
} from "../messages/en.ts";
```

- [ ] **Run it to verify it fails**

```
node --test src/editor/application.test.ts
```

Expected: the eight new tests fail, because the page has no tabs and no way to the CV.

- [ ] **Write the implementation**

Create `src/editor/page/letter.js`:

```js
import { byId } from "./elements.js";
import { openFile } from "./file.js";

/**
 * @typedef {import("../../core/jobs/edit/view.ts").ApplicationWords} ApplicationWords
 * @typedef {import("../../core/jobs/edit/view.ts").LetterView} LetterView
 */

const delay = 300;

/**
 * The letter: a plain text that is sent whole at each pause.
 *
 * @param {object} page
 * @param {ApplicationWords} page.words
 * @param {LetterView} page.first
 * @param {() => void} page.start
 * @param {() => void} page.show
 * @param {(hasStopped: boolean) => void} page.fail
 * @param {() => void} page.save
 */
export function openLetter({ words, first, ...page }) {
  const area = byId("text", HTMLTextAreaElement);
  const count = byId("count", HTMLElement);
  const copyButton = byId("copy", HTMLButtonElement);
  const copied = byId("copied", HTMLElement);
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  /** How many other texts are on their way: what would be typed now would be lost. */
  let coming = 0;

  const file = openFile({
    ...{ first, folder: "letter/", flush, fail: page.fail },
    start: ({ draws }) => {
      if (draws === true) coming++;
      area.readOnly = coming > 0;
      page.start();
    },
    receive: (view, { draws }) => {
      if (draws === true || !view.accepted) area.value = view.text;
    },
    show: () => {
      draw();
      page.show();
    },
    end: ({ draws }) => {
      if (draws === true) coming--;
      area.readOnly = coming > 0;
    },
  });

  /** Sends what was typed, without waiting any longer. */
  function flush() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    const body = () => ({
      change: area.value,
      revision: file.view().revision,
    });
    void file.ask("change", body);
  }

  function draw() {
    const { isRight, message } = file.view().length;
    count.textContent = message;
    count.dataset.state = isRight ? "right" : "wrong";
    copyButton.disabled = area.value.trim() === "";
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(area.value);
      copied.textContent = words.copied;
    } catch {
      area.focus();
      area.select();
      copied.textContent = words.notCopied;
    }
  }

  area.ariaLabel = words.letterTab;
  area.value = first.text;
  draw();
  area.addEventListener("input", () => {
    copied.textContent = "";
    copyButton.disabled = area.value.trim() === "";
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  });
  area.addEventListener("keydown", (event) => {
    const isControl = event.ctrlKey || event.metaKey;
    if (!isControl || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    page.save();
  });
  copyButton.addEventListener("click", () => void copy());

  return { ...file, isWaiting: () => timer !== undefined };
}
```

In `src/editor/page/panel.js`, replace:

```js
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

with:

```js
  return {
    /**
     * Goes to the other page. The program keeps what could not be saved.
     *
     * @param {string} path
     * @param {string} [field] Where the other page puts the caret.
     */
    goTo: (path, field = "") => {
      isLeaving = true;
      sessionStorage.setItem(fieldKey, field);
      location.assign(path);
    },
  };
}

const fieldKey = "field";

/** The field that the page before asks for, once, or nothing. */
export function takeField() {
  const field = sessionStorage.getItem(fieldKey) ?? "";
  sessionStorage.removeItem(fieldKey);
  return field;
}
```

In `src/editor/page/index.html`, replace:

```html
    <aside id="panel">
```

with:

```html
    <aside id="panel">
      <div id="shared" hidden>
        <p data-word="shared"></p>
        <button type="button" id="back" data-word="back"></button>
      </div>
```

In `src/editor/page/editor.js`, replace:

```js
  showState,
  showWords,
  watch,
```

with:

```js
  showState,
  showWords,
  takeField,
  watch,
```

In `src/editor/page/editor.js`, replace:

```js
watch({
  check: orders.save,
  isBusy: () => file.isBusy() || sheet.isWaiting(),
  isWrong: () => file.view().problem !== null,
  frame: sheet.document.defaultView,
});
```

with:

```js
const { goTo } = watch({
  check: orders.save,
  isBusy: () => file.isBusy() || sheet.isWaiting(),
  isWrong: () => file.view().problem !== null,
  frame: sheet.document.defaultView,
});

if (opening.isOfApplication) {
  byId("shared", HTMLElement).hidden = false;
  byId("export", HTMLButtonElement).hidden = true;
  byId("back", HTMLButtonElement).addEventListener("click", () => {
    void file.settle().then((isDone) => {
      if (isDone) goTo("/application.html");
    });
  });
}
const wanted = takeField();
if (wanted !== "" && !sheet.focus(wanted)) items.focus(wanted);
```

In `src/editor/page/application.html`, replace:

```html
          <p id="chosen" role="status" data-word="ofCv" hidden></p>
          <div id="missing" class="row"></div>
```

with:

```html
          <p id="chosen" role="status" data-word="ofCv" hidden></p>
          <div id="missing" class="row"></div>
          <button type="button" id="open" data-word="openCv"></button>
```

In `src/editor/page/application.html`, replace:

```html
    <main id="desk">
      <iframe id="frame" sandbox="allow-same-origin"></iframe>
    </main>
```

with:

```html
    <main id="desk">
      <div id="tabs" class="row">
        <button type="button" data-tab="frame" data-word="cvTab"></button>
        <button type="button" data-tab="letter" data-word="letterTab"></button>
        <button type="button" data-tab="offer" data-word="offerTab"></button>
      </div>
      <iframe id="frame" sandbox="allow-same-origin"></iframe>
      <div id="letter" class="paper" hidden>
        <div class="row">
          <button type="button" id="copy" data-word="copy"></button>
          <span id="copied" role="status"></span>
        </div>
        <textarea id="text" rows="24" spellcheck="true"></textarea>
        <p id="count" role="status"></p>
      </div>
      <div id="offer" class="paper" hidden>
        <p id="source"></p>
        <p id="description"></p>
      </div>
    </main>
```

In `src/editor/page/editor.css`, replace:

```css
/* A4, as the sheet. The script makes it longer when the text leaves the page. */
```

with:

```css
#shared {
  display: grid;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid #e6c87a;
  border-radius: 0.4rem;
  background: #fffaeb;
}

#tabs {
  width: 210mm;
  margin: 0 auto 1rem;
}

#tabs [aria-pressed="true"] {
  border-color: #16203a;
  background: #16203a;
  color: #fff;
}

.paper {
  display: grid;
  gap: 1rem;
  width: 210mm;
  margin: 0 auto;
  padding: 2rem;
  background: #fff;
  box-shadow: 0 2px 12px rgb(22 32 58 / 20%);
}

.paper p {
  margin: 0;
}

.paper .row {
  align-items: center;
}

#text {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid #b8c2d6;
  border-radius: 0.4rem;
  color: inherit;
  font: inherit;
  resize: vertical;
}

#count[data-state="wrong"] {
  color: #b42318;
}

#description {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

/* A4, as the sheet. The script makes it longer when the text leaves the page. */
```

In `src/editor/page/sheet.js`, replace:

```js
    isWaiting: () => waiting !== null,
```

with:

```js
    isWaiting: () => waiting !== null,
    /** Once the frame is shown again: one that is hidden has no height. */
    fit: fitFrame,
```

In `src/editor/page/application.js`, replace:

```js
import { openFile } from "./file.js";
import { openMaking } from "./making.js";
```

with:

```js
import { openFile } from "./file.js";
import { openLetter } from "./letter.js";
import { openMaking } from "./making.js";
```

In `src/editor/page/application.js`, replace:

```js
/** The field of the text of the CV that was clicked last, or nothing. */
let chosen = "";
```

with:

```js
/** The field of the text of the CV that was clicked last, or nothing. */
let chosen = "";
/** The tab that is shown, by what it shows. */
let shown = "frame";
```

In `src/editor/page/application.js`, replace:

```js
  show: showView,
  fail: (hasStopped) => {
    showState("wrong", hasStopped ? words.stopped : words.failed);
  },
  end: ({ draws }) => {
    if (draws === true) sheet.release();
  },
});
```

with:

```js
  show: showView,
  fail: showFailure,
  end: ({ draws }) => {
    if (draws === true) sheet.release();
  },
});
const letter = openLetter({
  words,
  first: /** @type {import("../../core/jobs/edit/view.ts").LetterView} */ (
    await call("letter/open")
  ),
  start: () => {
    showState("busy", words.saving);
  },
  show: () => {
    drawPanel();
    showSaving();
  },
  fail: showFailure,
  save: () => {
    orders.save();
  },
});
const settle = () => Promise.all([application.settle(), letter.settle()]);
```

In `src/editor/page/application.js`, replace:

```js
  undo: () => {
    void application.ask("undo", undefined, { draws: true });
  },
  redo: () => {
    void application.ask("redo", undefined, { draws: true });
  },
  save: () => {
    void application.ask("save", undefined, { checks: true });
  },
```

with:

```js
  undo: () => {
    void shownFile()?.ask("undo", undefined, { draws: true });
  },
  redo: () => {
    void shownFile()?.ask("redo", undefined, { draws: true });
  },
  save: () => {
    void application.ask("save", undefined, { checks: true });
    void letter.ask("save");
  },
```

In `src/editor/page/application.js`, replace:

```js
  fit: () => {
    void application.ask("fit", undefined, { draws: true });
  },
  settle: application.settle,
});
showView();
```

with:

```js
  fit: () => {
    void application.ask("fit", undefined, { draws: true });
  },
  settle,
});
drawOffer();
show(shown);
showView();

/** The file that the tab shows, or null for the offer. */
function shownFile() {
  if (shown === "offer") return null;
  return shown === "letter" ? letter : application;
}

/** @param {string} tab */
function show(tab) {
  shown = tab;
  /** @type {NodeListOf<HTMLElement>} */
  const tabs = document.querySelectorAll("[data-tab]");
  for (const it of tabs) {
    const { tab: name = "" } = it.dataset;
    it.ariaPressed = String(name === tab);
    byId(name, HTMLElement).hidden = name !== tab;
  }
  if (tab === "frame") sheet.fit();
  showSaving();
}

/** Its text comes from a site: it is never anything else than text. */
function drawOffer() {
  byId("description", HTMLElement).textContent = offer.text ?? words.noOffer;
  if (offer.url === null) return;
  const link = document.createElement("a");
  link.href = offer.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = words.openOffer;
  byId("source", HTMLElement).append(link);
}

/** The program reads the CV again first: one that is broken cannot be shown. */
async function openCv() {
  orders.save();
  const isDone = await settle();
  if (isDone.includes(false) || application.view().cvProblem !== null) return;
  goTo("/", chosen);
}
```

In `src/editor/page/application.js`, replace:

```js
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
```

with:

```js
  return button(nameOf(field), () => {
    show("frame");
    if (!sheet.focus(field)) choose(field);
  });
}

function showView() {
  sheet.showWrong(application.view().problem?.fields ?? []);
  sheet.mark(chosen);
  drawPanel();
  if (!application.isBusy()) making.draw();
  showSaving();
}

/** What is said of the two files together, and the buttons for the one that is shown. */
function showSaving() {
  const view = shownFile()?.view();
  undoButton.disabled = view?.canUndo !== true;
  redoButton.disabled = view?.canRedo !== true;
  boldButton.disabled = shown !== "frame";
  const files = [application, letter];
  if (files.some((it) => it.isBusy())) return;
  const isSaved = files.every((it) => it.view().problem === null);
  if (isSaved) showState("right", words.saved);
  else showState("wrong", words.notSaved);
}

/** @param {boolean} hasStopped */
function showFailure(hasStopped) {
  showState("wrong", hasStopped ? words.stopped : words.failed);
}

function drawProblems() {
  const { cvProblem } = application.view();
  /** @type {HTMLElement[]} */
  const rows = [];
  for (const { view, ask } of [application, letter]) {
    const { problem } = view();
    if (problem === null) continue;
    rows.push(...problemRows(problem, { words, buttonTo, ask }));
  }
```

In `src/editor/page/application.js`, replace:

```js
sendButton.addEventListener("click", () => {
  void application.ask("send");
});
```

with:

```js
sendButton.addEventListener("click", () => {
  void application.ask("send");
});
byId("open", HTMLButtonElement).addEventListener("click", () => void openCv());
for (const it of document.querySelectorAll("[data-tab]")) {
  it.addEventListener("click", () => {
    show(it.getAttribute("data-tab") ?? "");
  });
}
```

In `src/editor/page/application.js`, replace:

```js
watch({
  check: orders.save,
  isBusy: () => application.isBusy() || sheet.isWaiting(),
  isWrong: () => application.view().problem !== null,
  frame: sheet.document.defaultView,
});
```

with:

```js
const { goTo } = watch({
  check: orders.save,
  isBusy: () =>
    [application, letter].some((it) => it.isBusy()) ||
    [sheet, letter].some((it) => it.isWaiting()),
  isWrong: () => [application, letter].some((it) => it.view().problem !== null),
  frame: sheet.document.defaultView,
});
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/editor/*.test.ts"
pnpm run format
git add src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Add the letter, the offer and the CV to the page of an application"
```
