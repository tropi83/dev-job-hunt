---
title: Show every application
order: 7
issue: 148
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.003Z
---

# Show every application

This task brings the page of the table: one row for each application, with its company, its job, its step, how long ago it was, and its note
under it. A click on a heading sorts, a search looks in the company, the job and the note whatever the capitals and the accents, and buttons
show one step or several, with their number. What the person chose is still there when the page is loaded again. The page only shows: the
next task acts.

**Files**

- Create: `src/editor/page/dashboard.html`, `src/editor/page/dashboard.css`, `src/editor/page/dashboard.js`, `src/editor/page/choice.js`,
  `src/editor/page/row.js`
- Modify: `src/editor/page/panel.js`
- Test: `src/editor/dashboard.test.ts`

**Interfaces**

- Consumes: the calls `table/open` and `table/read`, `TableOpening`, `TableView`, `Row` and `TableWords`, from the task before.
- Produces: `/dashboard.html`; `openChoice({ words, states, change })`, with `draw(rows)` and `apply(rows)`; `openRow({ words })`, with
  `element` and `draw(row)`; `ask(name, body)` in `dashboard.js`, which shows the whole answer.

- [ ] **Write the failing test**

Create `src/editor/dashboard.test.ts`:

```ts
import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { servePage } from "../adapters/page-server.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Application } from "../core/jobs/application.ts";
import { tableCalls } from "../core/jobs/dashboard/calls.ts";
import { fail } from "../core/result.ts";
import { tableTexts, tableWords as words } from "../messages/en.ts";
import { exampleApplication } from "../testing/application.ts";
import { memoryDisk } from "../testing/memory-disk.ts";

const folder = fileURLToPath(new URL("page", import.meta.url));
const chrome = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
});
after(() => chrome.close());

const fileOf = (name: string) => `/data/applications/${name}/application.json`;

/** An application of the invented person, whose last step is this one. */
function applicationTo(
  company: string,
  title: string,
  [on, state]: [string, Application["steps"][number]["state"]],
  others: Partial<Application> = {},
): Application {
  const { cv, version } = exampleApplication;
  const offer = { company, title };
  return {
    ...{ version, cv, offer, steps: [{ on, state }], changes: {} },
    ...others,
  };
}

const three = {
  atelier: applicationTo("Atelier Fictif", "D\u00e9veloppeur", [
    "2027-01-04",
    "sent",
  ]),
  bakery: applicationTo(
    "Invented Bakery",
    "Tester",
    ["2027-01-08", "interview"],
    { note: "Ask for \u00c9lise\nat 10" },
  ),
  clock: applicationTo("Clock & Co", "Full stack developer", [
    "2026-12-20",
    "refused",
  ]),
};

/** The table in a real Chrome, with a disk in memory, on 8 January. */
async function show(
  t: TestContext,
  applications: Record<string, unknown> = three,
  files: Record<string, string> = {},
) {
  const disk = memoryDisk({
    "/data/cvs/web.json": JSON.stringify(exampleCv),
    ...Object.fromEntries(
      Object.entries(applications).map(([name, it]) => [
        fileOf(name),
        typeof it === "string" ? it : JSON.stringify(it),
      ]),
    ),
    ...files,
  });
  const calls = tableCalls({
    ...{ disk, paths: dataPaths("/data", "linux"), words, texts: tableTexts },
    now: () => new Date(2027, 0, 8, 9, 5, 3),
    openPage: () => Promise.resolve(fail({ name: "cv-not-found" as const })),
  });
  const server = await servePage({ folder, calls, first: "dashboard.html" });
  const page = await chrome.newPage({ viewport: { width: 1200, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(async () => {
    await page.close({ runBeforeUnload: false });
    await server.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(server.address);
  await page.locator("#steps button").first().waitFor();
  return {
    ...{ disk, page, server },
    row: (name: string) => page.locator(`#table tbody[data-name="${name}"]`),
    press: (name: string | RegExp) =>
      page.getByRole("button", { name, exact: true }).click(),
    /** The names of the applications that are shown, in their order. */
    names: () =>
      page.evaluate<string[]>(
        "[...document.querySelectorAll('#table tbody')].map((it) => it.dataset.name)",
      ),
    saved: (name: string) =>
      JSON.parse(String(disk.files.get(fileOf(name)))) as Application,
  };
}

test("each application has its row, the latest first, with its note under it", async (t) => {
  const { page, names, row } = await show(t);
  assert.deepEqual(await names(), ["bakery", "atelier", "clock"]);
  assert.equal(await page.title(), "Applications");
  const text = await row("bakery").innerText();
  for (const it of ["Invented Bakery", "Tester", "Interview", "today"]) {
    assert.ok(text.includes(it), it);
  }
  assert.ok(text.includes("Ask for \u00c9lise\nat 10"));
  const since = row("atelier").getByText("4 days");
  assert.equal(await since.getAttribute("title"), "2027-01-04");
});

test("a heading sorts by its column, then the other way", async (t) => {
  const { press, names, page } = await show(t);
  const sorted = async (column: string) => {
    await press(column);
    return await names();
  };
  assert.deepEqual(await sorted("Company"), ["atelier", "clock", "bakery"]);
  assert.deepEqual(await sorted("Company"), ["bakery", "clock", "atelier"]);
  assert.deepEqual(await sorted("Job"), ["atelier", "clock", "bakery"]);
  assert.deepEqual(await sorted("Step"), ["atelier", "bakery", "clock"]);
  assert.deepEqual(await sorted("Since"), ["bakery", "atelier", "clock"]);
  assert.deepEqual(await sorted("Since"), ["clock", "atelier", "bakery"]);
  const heading = page.getByRole("columnheader", { name: "Since" });
  assert.equal(await heading.getAttribute("aria-sort"), "ascending");
});

test("the search looks in the company, the job and the note, whatever the accents and the capitals", async (t) => {
  const { page, names } = await show(t);
  const search = page.getByRole("searchbox", { name: "Search" });
  for (const [text, expected] of [
    ["DEVELOPPEUR", ["atelier"]],
    ["elise", ["bakery"]],
    ["d\u00e9velop", ["atelier", "clock"]],
    ["developer clock", ["clock"]],
    ["& co", ["clock"]],
    ["interview", []],
    ["  ", ["bakery", "atelier", "clock"]],
  ] as const) {
    await search.fill(text);
    assert.deepEqual(await names(), expected, text);
  }
  await search.fill("nothing");
  await page.getByText("No application matches.").waitFor();
});

test("the buttons show one step or several, with their number", async (t) => {
  const { press, names, page } = await show(t);
  const refused = page.getByRole("button", { name: "Refused 1", exact: true });
  await refused.click();
  assert.deepEqual(await names(), ["clock"]);
  assert.equal(await refused.getAttribute("aria-pressed"), "true");
  await press("Sent 1");
  assert.deepEqual(await names(), ["atelier", "clock"]);
  await refused.click();
  assert.deepEqual(await names(), ["atelier"]);
  await press("Accepted 0");
  await press("Sent 1");
  assert.deepEqual(await names(), []);
  await press("All 3");
  assert.equal((await names()).length, 3);
});

test("the sort, the search and the steps are still there when the page comes back", async (t) => {
  const { press, names, page } = await show(t);
  await press("Company");
  await press("Sent 1");
  await press("Refused 1");
  await page.getByRole("searchbox").fill("develop");
  const before = await names();
  assert.deepEqual(before, ["atelier", "clock"]);
  await page.reload();
  await page.locator("#table tbody").first().waitFor();
  assert.deepEqual(await names(), before);
  assert.equal(await page.getByRole("searchbox").inputValue(), "develop");
  await press("Company");
  assert.deepEqual(await names(), before.toReversed());
});

test("an application that cannot be read is shown above the others", async (t) => {
  const { page, names } = await show(t, { ...three, wrong: "{" });
  assert.equal((await names()).length, 3);
  const box = page.locator("#broken");
  assert.match(await box.innerText(), /^wrong: The file application\.json/u);
});

test("what another program wrote appears when the window gets the focus", async (t) => {
  const { page, names, disk, row } = await show(t);
  const added = applicationTo("New One", "Tester", ["2027-01-08", "prepared"]);
  disk.files.set(fileOf("new"), JSON.stringify(added));
  const clock = { ...three.clock, note: "From Claude" };
  disk.files.set(fileOf("clock"), JSON.stringify(clock));
  disk.files.delete(fileOf("atelier"));
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await row("new").waitFor();
  assert.deepEqual((await names()).toSorted(), ["bakery", "clock", "new"]);
  await row("clock").getByText("From Claude").waitFor();
});

test("without an application, the page says what to do", async (t) => {
  const { page } = await show(t, {});
  await page.getByText(words.none).waitFor();
  assert.equal(await page.locator("#broken").isVisible(), false);
});

test("a company, a job and a note are only ever text", async (t) => {
  const evil = '<img src="x" onerror="document.title = 1"><b>Bold</b>';
  const { page, row } = await show(t, {
    evil: applicationTo(evil, evil, ["2027-01-08", "sent"], { note: evil }),
    "not a name": "{",
  });
  const text = await row("evil").innerText();
  assert.equal(text.split(evil).length, 4);
  assert.equal(await page.locator("img, b").count(), 0);
  assert.equal(await page.title(), "Applications");
});

test("the page says that the program has stopped", async (t) => {
  const { page, server } = await show(t);
  await server.close();
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await page.locator("#state", { hasText: words.stopped }).waitFor();
});
```

- [ ] **Run it to verify it fails**

```
node --test src/editor/dashboard.test.ts
```

Expected: every test fails, because `/dashboard.html` does not exist.

- [ ] **Write the implementation**

In `src/editor/page/panel.js`, replace:

```js
/** @param {EditorWords} words */
export function showWords(words) {
  document.title = words.title;
  for (const element of document.querySelectorAll("[data-word]")) {
    const word = element.getAttribute("data-word");
    element.textContent = words[/** @type {"undo"} */ (word)];
  }
}
```

with:

```js
/** @param {{ readonly title: string }} words Those of the page, by the names that its HTML gives. */
export function showWords(words) {
  document.title = words.title;
  for (const element of document.querySelectorAll("[data-word]")) {
    const word = element.getAttribute("data-word");
    element.textContent = words[/** @type {"title"} */ (word)];
  }
}
```

Create `src/editor/page/dashboard.html`:

```html
<!doctype html>
<html lang="en" translate="no">
  <head>
    <meta charset="utf-8" />
    <title></title>
    <link rel="icon" href="data:," />
    <link rel="stylesheet" href="/editor.css" />
    <link rel="stylesheet" href="/dashboard.css" />
    <script type="module" src="/dashboard.js"></script>
  </head>
  <body id="dashboard">
    <header>
      <h1 data-word="title"></h1>
      <label>
        <span data-word="search"></span>
        <input type="search" id="search" />
      </label>
    </header>
    <p id="state" role="status" hidden></p>
    <div id="broken" hidden></div>
    <div id="steps" class="row"></div>
    <table id="table">
      <thead>
        <tr id="headings"></tr>
      </thead>
    </table>
    <p id="empty" hidden></p>
  </body>
</html>
```

Create `src/editor/page/dashboard.css`:

```css
#dashboard {
  display: block;
  height: auto;
  max-width: 72rem;
  margin: 0 auto;
  padding: 1.5rem 1.5rem 5rem;
}

#dashboard header {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 1rem;
  margin-bottom: 1rem;
}

h1 {
  flex: 1;
  margin: 0;
  font-size: 1.4rem;
}

#search {
  width: 18rem;
}

#broken {
  display: grid;
  gap: 0.3rem;
  margin-bottom: 1rem;
  padding: 0.75rem;
  border: 1px solid #f0b4ae;
  border-radius: 0.4rem;
  background: #fef3f2;
}

#broken p {
  margin: 0;
}

#steps {
  margin-bottom: 1rem;
}

#steps [aria-pressed="true"] {
  border-color: #16203a;
  background: #16203a;
  color: #fff;
}

#table {
  width: 100%;
  border-collapse: collapse;
  background: #fff;
  box-shadow: 0 2px 12px rgb(22 32 58 / 10%);
}

#table th,
#table td {
  padding: 0.5rem 0.75rem;
  text-align: left;
  vertical-align: middle;
  overflow-wrap: anywhere;
}

#table th {
  padding: 0.25rem;
}

#table th button {
  border-color: transparent;
  font-weight: 600;
}

/*
 * The arrow takes its place even when it is not there: the headings do not move. It is not read aloud:
 * aria-sort says the same.
 */
#table th button::after {
  content: "\2191" / "";
  margin-left: 0.4rem;
  visibility: hidden;
}

#table th[aria-sort] button::after {
  visibility: visible;
}

#table th[aria-sort="descending"] button::after {
  content: "\2193" / "";
}

#table tbody {
  border-top: 1px solid #cfd6e4;
}

#table tbody:hover {
  background: #f6f8fc;
}

#table .note td {
  padding-top: 0;
  color: #43506e;
  white-space: pre-wrap;
}

[data-state="wrong"] {
  color: #b42318;
}
```

Create `src/editor/page/choice.js`:

```js
import { button, byId } from "./elements.js";

/**
 * @typedef {import("../../core/jobs/application.ts").State} State
 * @typedef {import("../../core/jobs/dashboard/view.ts").Row} Row
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableWords} TableWords
 * @typedef {keyof TableWords["columns"]} Column
 */

/** The columns, in their order on the page. */
const columns = /** @type {const} */ (["company", "title", "state", "on"]);

const key = "choice";

/** @type {{ search: string; by: Column; isUp: boolean; steps: State[] }} */
const first = { search: "", by: "on", isUp: false, steps: [] };

/**
 * What the person chose to see: the sort, the search and the steps. It stays in this window.
 *
 * @param {object} page
 * @param {TableWords} page.words
 * @param {readonly State[]} page.states
 * @param {() => void} page.change Shows the rows again.
 */
export function openChoice({ words, states, change }) {
  const kept = sessionStorage.getItem(key);
  const choice =
    kept === null ? first : /** @type {typeof first} */ (JSON.parse(kept));
  const search = byId("search", HTMLInputElement);
  search.value = choice.search;
  search.placeholder = words.searchHint;

  /** @param {Partial<typeof first>} changes */
  function choose(changes) {
    Object.assign(choice, changes);
    sessionStorage.setItem(key, JSON.stringify(choice));
    change();
  }

  /** @param {Column} by */
  function sortBy(by) {
    // The latest first is the one that serves. For a text, it is the order of the letters.
    const isUp = choice.by === by ? !choice.isUp : by !== "on";
    choose({ by, isUp });
  }

  const headings = columns.map((by) => {
    const cell = document.createElement("th");
    cell.scope = "col";
    const heading = button(words.columns[by], () => {
      sortBy(by);
    });
    cell.append(heading);
    return { by, cell };
  });
  byId("headings", HTMLElement).append(...headings.map(({ cell }) => cell));

  const all = button("", () => {
    choose({ steps: [] });
  });
  const buttons = states.map((state) => ({
    state,
    element: button("", () => {
      const others = choice.steps.filter((it) => it !== state);
      const isShown = others.length < choice.steps.length;
      choose({ steps: isShown ? others : [...others, state] });
    }),
  }));
  byId("steps", HTMLElement).append(all, ...buttons.map((it) => it.element));

  search.addEventListener("input", () => {
    choose({ search: search.value });
  });

  /** @type {Record<Column, (one: Row, other: Row) => number>} */
  const compare = {
    company: (one, other) => inLetters(one.company, other.company),
    title: (one, other) => inLetters(one.title, other.title),
    state: (one, other) =>
      states.indexOf(lastOf(one).state) - states.indexOf(lastOf(other).state),
    on: (one, other) => inLetters(lastOf(one).on, lastOf(other).on),
  };

  return {
    /**
     * Shows what is chosen, with the number of applications of each step.
     *
     * @param {readonly Row[]} rows
     */
    draw(rows) {
      for (const { by, cell } of headings) {
        cell.ariaSort =
          by !== choice.by ? null : choice.isUp ? "ascending" : "descending";
      }
      all.textContent = `${words.all} ${String(rows.length)}`;
      all.ariaPressed = String(choice.steps.length === 0);
      for (const { state, element } of buttons) {
        const count = rows.filter((it) => lastOf(it).state === state).length;
        element.textContent = `${words.states[state]} ${String(count)}`;
        element.ariaPressed = String(choice.steps.includes(state));
      }
    },

    /**
     * The rows that are chosen, in their order.
     *
     * @param {readonly Row[]} rows
     */
    apply(rows) {
      const wanted = plain(choice.search).split(/\s+/u).filter(Boolean);
      const chosen = rows.filter((row) => {
        const text = plain([row.company, row.title, row.note].join("\n"));
        const { steps } = choice;
        const isStep = steps.length === 0 || steps.includes(lastOf(row).state);
        return isStep && wanted.every((word) => text.includes(word));
      });
      const sign = choice.isUp ? 1 : -1;
      return chosen.toSorted((a, b) => sign * compare[choice.by](a, b));
    },
  };
}

/** @param {Row} row */
export function lastOf({ steps }) {
  return steps.reduce((_, step) => step);
}

/**
 * @param {string} one
 * @param {string} other
 */
function inLetters(one, other) {
  return one.localeCompare(other, undefined, { sensitivity: "base" });
}

/**
 * Without accents nor capitals.
 *
 * @param {string} text
 */
function plain(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
```

Create `src/editor/page/row.js`:

```js
import { lastOf } from "./choice.js";

/**
 * @typedef {import("../../core/jobs/dashboard/view.ts").Row} Row
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableWords} TableWords
 */

/**
 * The lines of one application. They are made once, and drawn again each time something changes.
 *
 * @param {object} page
 * @param {TableWords} page.words
 */
export function openRow({ words }) {
  const element = document.createElement("tbody");
  const line = element.insertRow();
  const company = line.insertCell();
  const title = line.insertCell();
  const state = line.insertCell();
  const since = line.insertCell();
  const noteLine = element.insertRow();
  noteLine.className = "note";
  const note = noteLine.insertCell();
  note.colSpan = 4;

  return {
    element,
    /** @param {Row} row */
    draw(row) {
      const last = lastOf(row);
      element.dataset.name = row.name;
      company.textContent = row.company;
      title.textContent = row.title;
      state.textContent = words.states[last.state];
      since.textContent = row.since;
      since.title = last.on;
      note.textContent = row.note;
      noteLine.hidden = row.note === "";
    },
  };
}
```

Create `src/editor/page/dashboard.js`:

```js
import { openChoice } from "./choice.js";
import { byId } from "./elements.js";
import { showState, showWords, watch, whenReleased } from "./panel.js";
import { call } from "./program.js";
import { openRow } from "./row.js";

/**
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableOpening} TableOpening
 * @typedef {import("../../core/jobs/dashboard/view.ts").TableView} TableView
 */

const opening = /** @type {TableOpening} */ (await call("table/open"));
const { words, states } = opening;
showWords(words);

/** @type {TableView} */
let view = opening;
/** @type {Map<string, ReturnType<typeof openRow>>} */
const rows = new Map();
const table = byId("table", HTMLTableElement);
const stateLine = byId("state", HTMLElement);

const choice = openChoice({
  ...{ words, states },
  change: () => {
    drawNow();
  },
});

/** Under the mouse, a button would be another one: what comes from the program waits for its end. */
const draw = whenReleased(drawNow);

function drawNow() {
  choice.draw(view.rows);
  const shown = choice.apply(view.rows);
  for (const name of rows.keys()) {
    if (!view.rows.some((it) => it.name === name)) rows.delete(name);
  }
  const elements = shown.map((it) => {
    const row = rows.get(it.name) ?? openRow({ words });
    rows.set(it.name, row);
    row.draw(it);
    return row.element;
  });
  const isSame =
    elements.length === table.tBodies.length &&
    elements.every((it, index) => it === table.tBodies[index]);
  if (!isSame) {
    for (const it of [...table.tBodies]) it.remove();
    table.append(...elements);
  }
  const empty = byId("empty", HTMLElement);
  empty.hidden = shown.length > 0;
  empty.textContent = view.rows.length === 0 ? words.none : words.noMatch;
  drawBroken();
}

function drawBroken() {
  const box = byId("broken", HTMLElement);
  box.hidden = view.broken.length === 0;
  box.replaceChildren(
    ...view.broken.map(({ name, message }) => {
      const line = document.createElement("p");
      line.textContent = `${name}: ${message}`;
      return line;
    }),
  );
}

let last = Promise.resolve();

/**
 * Asks the program, one call after the other, and shows the table that it gives.
 *
 * @param {string} name
 * @param {object} [body]
 */
function ask(name, body) {
  last = last.then(async () => {
    try {
      view = /** @type {TableView} */ (await call(`table/${name}`, body));
      stateLine.hidden = true;
      draw();
    } catch (error) {
      // A browser gives this error when nothing answers.
      const hasStopped = error instanceof TypeError;
      stateLine.hidden = false;
      showState("wrong", hasStopped ? words.stopped : words.failed);
    }
  });
  return last;
}

drawNow();

watch({
  check: () => void ask("read"),
  isBusy: () => false,
  isWrong: () => false,
  frame: null,
});
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/editor/dashboard.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Show every application"
```
