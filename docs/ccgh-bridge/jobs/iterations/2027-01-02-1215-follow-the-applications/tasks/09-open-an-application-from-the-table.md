---
title: Open an application from the table
order: 9
issue: 150
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:09.998Z
---

# Open an application from the table

A click on a row now opens the editor of this application in the same window, **Your CV** opens the one of the CV, and **All applications**
goes back to the table. Each page receives a key when it opens, and keeps it for its whole life: loaded again, or found again with the
arrows of the browser, it still speaks of the same application. The key is in no address.

**Files**

- Create: `src/cli/dashboard.ts`
- Modify: `src/editor/page/program.js`, `src/editor/page/panel.js`, `src/editor/page/application.js`, `src/editor/page/application.html`,
  `src/editor/page/editor.js`, `src/editor/page/index.html`, `src/editor/page/dashboard.js`, `src/editor/page/dashboard.html`,
  `src/editor/page/dashboard.css`, `src/editor/page/row.js`, `src/core/cv/edit/view.ts`, `src/core/jobs/dashboard/view.ts`,
  `src/messages/en.ts`
- Test: `src/cli/dashboard.test.ts`, `src/editor/pages-of-the-table.test.ts`, `src/editor/application.test.ts`

**Interfaces**

- Consumes: `openPages`, `openCv`, `openApplicationPage`, `EditorStudio` and the header `x-page`, from "Open several applications in one
  program"; the call `table/page`.
- Produces: `openTable(studio)` in `src/cli/dashboard.ts`, with `calls`, `callsOf` and `unsaved`; `isFromTable` and `load(path, key)` in
  `program.js`; `showWayBack(settle)` in `panel.js`.

- [ ] **Write the failing test**

Create `src/cli/dashboard.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { dataPaths } from "../core/cv/data-paths.ts";
import { openBenches } from "../core/cv/edit/benches.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Application } from "../core/jobs/application.ts";
import { exampleApplication } from "../testing/application.ts";
import { inventedBrowser, readInventedPdf } from "../testing/browser.ts";
import { memoryDisk } from "../testing/memory-disk.ts";
import { themeIn } from "../testing/theme.ts";
import { openTable } from "./dashboard.ts";

const fileOf = (name: string) => `/data/applications/${name}/application.json`;

function opened() {
  const disk = memoryDisk({
    ...themeIn("/tool/theme"),
    "/data/cvs/web.json": JSON.stringify(exampleCv),
    [fileOf("one")]: JSON.stringify(exampleApplication),
    [fileOf("two")]: JSON.stringify(exampleApplication),
    "/data/secret/application.json": JSON.stringify(exampleApplication),
  });
  const exporter = {
    ...{ disk, paths: dataPaths("/data", "linux") },
    ...{ defaultTheme: "/tool/theme", readPdf: readInventedPdf },
    openBrowser: inventedBrowser(),
    now: () => new Date(2027, 0, 8, 9, 5, 3),
    describeTool: () =>
      Promise.resolve({
        ...{ version: "1.0.0", commit: null, hasUncommittedChanges: null },
      }),
  };
  const table = openTable({ ...exporter, benches: openBenches(exporter) });
  const open = async (kind: string, name: string) =>
    (await table.calls["table/page"]?.({ kind, name })) as {
      readonly key: string | null;
      readonly problem: { readonly message: string } | null;
    };
  return {
    ...{ disk, table, open },
    /** The calls of a page that is opened now. */
    page: async (kind: string, name: string) => {
      const { key } = await open(kind, name);
      assert.ok(key);
      const calls = table.callsOf(key) ?? assert.fail();
      return (call: string, body: object = {}) =>
        calls[call]?.(body) ?? assert.fail(call);
    },
    saved: (name: string) =>
      JSON.parse(String(disk.files.get(fileOf(name)))) as Application,
  };
}

const setLabel = (value: string, revision = 0) => ({
  change: { do: "set", field: "basics.label", value },
  revision,
});

test("with two applications open, each one only receives its own changes", async () => {
  const { page, saved, disk } = opened();
  const one = await page("application", "one");
  const two = await page("application", "two");
  await Promise.all([
    one("application/change", setLabel("First")),
    two("application/change", setLabel("Second")),
    two("letter/change", { change: "Dear team", revision: 0 }),
  ]);
  await one("application/change", setLabel("First again", 1));
  const labels = ["one", "two"].map((it) => saved(it).changes.label);
  assert.deepEqual(labels, ["First again", "Second"]);
  assert.equal(disk.files.has("/data/applications/one/letter.txt"), false);
});

test("what could not be saved is still there when the application is opened again", async () => {
  const { page, table } = opened();
  const one = await page("application", "one");
  await one("application/change", setLabel(""));
  assert.equal((await table.unsaved()).length, 1);
  const again = await page("application", "one");
  const { problem } = (await again("application/open")) as {
    readonly problem: object | null;
  };
  assert.notEqual(problem, null);
  await again("application/undo");
  assert.deepEqual(await table.unsaved(), []);
});

test("a page that would be somewhere else is never opened", async () => {
  const { open, disk } = opened();
  const before = new Map(disk.files);
  for (const name of ["../secret", "..", "", "ONE", "one/../two", "absent"]) {
    for (const kind of ["application", "cv"]) {
      const { key, problem } = await open(kind, name);
      assert.equal(key, null, `${kind} ${name}`);
      assert.ok(problem?.message);
    }
  }
  assert.deepEqual(disk.files, before);
});

test("an application that goes to the trash is no longer written by its page", async () => {
  const { page, table, disk } = opened();
  const one = await page("application", "one");
  await table.calls["table/trash"]?.({ name: "one" });
  await one("application/change", setLabel("Lost"));
  assert.equal(disk.files.has(fileOf("one")), false);
  const [problem] = await table.unsaved();
  assert.equal(problem?.name, "application-not-found");
});
```

Create `src/editor/pages-of-the-table.test.ts`:

```ts
import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { servePage } from "../adapters/page-server.ts";
import { openTable } from "../cli/dashboard.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { openBenches } from "../core/cv/edit/benches.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Cv } from "../core/cv/format.ts";
import type { Application } from "../core/jobs/application.ts";
import { applicationWords as words } from "../messages/en.ts";
import { exampleApplication } from "../testing/application.ts";
import { inventedBrowser, readInventedPdf } from "../testing/browser.ts";
import { until } from "../testing/editor-page.ts";
import { memoryDisk } from "../testing/memory-disk.ts";
import { themeIn } from "../testing/theme.ts";

const folder = fileURLToPath(new URL("page", import.meta.url));
const chrome = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
});
after(() => chrome.close());

const fileOf = (name: string) => `/data/applications/${name}/application.json`;
const cvPath = "/data/cvs/web.json";

const applicationTo = (company: string, title: string) =>
  JSON.stringify({ ...exampleApplication, offer: { company, title } });

/** The table and its editors in a real Chrome. The engine that measures is invented. */
async function show(t: TestContext, files: Record<string, string> = {}) {
  const disk = memoryDisk({
    ...themeIn("/tool/theme"),
    [cvPath]: JSON.stringify(exampleCv),
    [fileOf("bakery")]: applicationTo("Invented Bakery", "Baker of pages"),
    [fileOf("clock")]: applicationTo("Clock & Co", "Tester"),
    ...files,
  });
  const exporter = {
    ...{ disk, paths: dataPaths("/data", "linux") },
    ...{ defaultTheme: "/tool/theme", readPdf: readInventedPdf },
    openBrowser: inventedBrowser(),
    now: () => new Date(2027, 0, 8, 9, 5, 3),
    describeTool: () =>
      Promise.resolve({
        ...{ version: "1.0.0", commit: null, hasUncommittedChanges: null },
      }),
  };
  const { calls, callsOf } = openTable({
    ...{ ...exporter, benches: openBenches(exporter) },
  });
  const first = "dashboard.html";
  const server = await servePage({ folder, calls, callsOf, first });
  const context = await chrome.newContext({
    viewport: { width: 1200, height: 900 },
  });
  const errors: string[] = [];
  const openWindow = async () => {
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(server.address);
    return windowOf(page);
  };
  t.after(async () => {
    await context.close();
    await server.close();
    assert.deepEqual(errors, []);
  });
  return {
    ...{ disk, openWindow, window: await openWindow() },
    saved: (name: string) =>
      JSON.parse(String(disk.files.get(fileOf(name)))) as Application,
  };
}

/** What a person does in one window. */
function windowOf(page: Page) {
  const label = page
    .frameLocator("#frame")
    .locator('[data-field="basics.label"]');
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  return {
    ...{ page, label, press },
    row: (name: string) => page.locator(`#table tbody[data-name="${name}"]`),
    /** Waits for the editor of the application of this company. */
    editorOf: async (company: string) => {
      await page.locator("#company", { hasText: company }).waitFor();
      await label.waitFor();
    },
    write: async (text: string) => {
      await label.click();
      await page.keyboard.press("Control+a");
      await page.keyboard.type(text);
    },
    goBack: async () => {
      await press("All applications");
      await page.locator("#table tbody").first().waitFor();
    },
  };
}

test("a click on a row opens its application, and the table comes back as it was", async (t) => {
  const { window, saved } = await show(t);
  const { page, row, editorOf, write, goBack } = window;
  await page.getByRole("searchbox").fill("CLOCK");
  await row("clock").getByText("Clock & Co").click();
  await editorOf("Clock & Co");
  assert.equal(new URL(page.url()).pathname, "/application.html");
  assert.doesNotMatch(page.url(), /clock|#/u);
  await write("Tester of clocks");
  // At once: what was typed is waited for.
  await goBack();
  assert.equal(saved("clock").changes.label, "Tester of clocks");
  assert.equal(await page.getByRole("searchbox").inputValue(), "CLOCK");
  assert.equal(await page.locator("#table tbody").count(), 1);
});

test("the keyboard opens an application too, and the menus of a row open nothing", async (t) => {
  const { window } = await show(t);
  const { page, row, editorOf } = window;
  await row("bakery").getByRole("combobox").selectOption("sent");
  await row("bakery").getByRole("button", { name: "Details" }).click();
  await row("bakery").getByLabel("Company").click();
  await page.waitForTimeout(200);
  assert.equal(new URL(page.url()).pathname, "/dashboard.html");
  await row("bakery").getByRole("button", { name: "Baker of pages" }).focus();
  await page.keyboard.press("Enter");
  await editorOf("Invented Bakery");
});

test("two windows never mix their applications, even loaded again or found again with the arrows", async (t) => {
  const { window: one, openWindow, saved } = await show(t);
  const two = await openWindow();
  await one.press("Baker of pages");
  await one.editorOf("Invented Bakery");
  await two.press("Tester");
  await two.editorOf("Clock & Co");
  await one.page.reload();
  await one.editorOf("Invented Bakery");
  await one.write("First");
  await two.write("Second");
  await until(() => saved("bakery").changes.label === "First", "the first");
  await until(() => saved("clock").changes.label === "Second", "the second");

  await one.goBack();
  await one.press("Tester");
  await one.editorOf("Clock & Co");
  await one.page.goBack();
  await one.page.locator("#table tbody").first().waitFor();
  await one.page.goBack();
  await one.editorOf("Invented Bakery");
  await one.write("Third");
  await until(() => saved("bakery").changes.label === "Third", "the third");
  assert.equal(saved("clock").changes.label, "Second");
});

test("a note that was just typed is saved before its application opens", async (t) => {
  const { window, saved } = await show(t);
  const { page, row, press, editorOf } = window;
  await row("clock").getByRole("button", { name: "Add a note" }).click();
  await page.keyboard.type("Call");
  await press("Tester");
  await editorOf("Clock & Co");
  assert.equal(saved("clock").note, "Call");
});

test("what cannot be saved is said before leaving, and is still there after", async (t) => {
  const { window } = await show(t);
  const { page, press, editorOf, write, goBack, label } = window;
  await press("Tester");
  await editorOf("Clock & Co");
  await write(" ");
  await page.locator("#state", { hasText: words.notSaved }).waitFor();
  const asked: string[] = [];
  page.once("dialog", (dialog) => {
    asked.push(dialog.type());
    void dialog.accept();
  });
  await goBack();
  assert.deepEqual(asked, ["beforeunload"]);
  await press("Tester");
  await editorOf("Clock & Co");
  await page.locator("#state", { hasText: words.notSaved }).waitFor();
  assert.equal((await label.innerText()).trim(), "");
  await press("Undo");
  await page.locator("#state", { hasText: words.saved }).waitFor();
});

test("what prevents an application from opening is said in the table", async (t) => {
  const broken = JSON.stringify({ ...exampleApplication, cv: "broken" });
  const { window } = await show(t, {
    "/data/cvs/broken.json": "{",
    [fileOf("wrong")]: broken,
  });
  const { page, row } = window;
  await row("wrong").getByText("Fictional Workshop").click();
  await page.locator("#notice", { hasText: "JSON" }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/dashboard.html");
});

test("Your CV opens the editor of the CV, with its export", async (t) => {
  const { window, disk } = await show(t);
  const { page, press, label, write, goBack } = window;
  await press("Your CV");
  await label.waitFor();
  assert.equal(new URL(page.url()).pathname, "/");
  assert.equal(await page.locator("#export").isVisible(), true);
  await write("Developer");
  await goBack();
  const cv = JSON.parse(String(disk.files.get(cvPath))) as Cv;
  assert.equal(cv.basics.label, "Developer");
});

test("with several CVs, each one has its button", async (t) => {
  const mobile = JSON.stringify({
    ...exampleCv,
    basics: { ...exampleCv.basics, label: "Mobile developer" },
  });
  const files = { "/data/cvs/mobile.json": mobile };
  const { window } = await show(t, files);
  await window.press("Your CV: mobile");
  await window.label.waitFor();
  assert.equal(await window.label.innerText(), "Mobile developer");
});

test("the CV that is opened from an application goes back to this application", async (t) => {
  const { window, saved } = await show(t);
  const { page, press, editorOf, label, write, goBack } = window;
  await press("Tester");
  await editorOf("Clock & Co");
  await press(words.openCv);
  await page.locator("#back").waitFor();
  await label.waitFor();
  assert.equal(await page.locator("#all").isVisible(), false);
  await press(words.back);
  await editorOf("Clock & Co");
  await write("Mine");
  await goBack();
  assert.equal(saved("clock").changes.label, "Mine");
  assert.deepEqual(saved("bakery").changes, exampleApplication.changes);
});
```

In `src/editor/application.test.ts`, add at the end:

```ts
test("the page of application edit has no table to go back to", async (t) => {
  const { page } = await edit(t);
  assert.equal(await page.locator("#all").count(), 1);
  assert.equal(await page.locator("#all").isVisible(), false);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/cli/dashboard.test.ts src/editor/pages-of-the-table.test.ts
```

Expected: both fail, because `src/cli/dashboard.ts` does not exist.

- [ ] **Write the implementation**

Create `src/cli/dashboard.ts`:

```ts
import { tableCalls } from "../core/jobs/dashboard/calls.ts";
import { openPages } from "../core/jobs/dashboard/open-pages.ts";
import { tableTexts, tableWords, type AnyProblem } from "../messages/en.ts";
import { openApplicationPage } from "./edit-application.ts";
import { openCv, type EditorStudio } from "./edit.ts";

/** What the page of the table may ask, and the pages that it opens. */
export function openTable(studio: EditorStudio) {
  const pages = openPages<AnyProblem>(({ kind, name }) => {
    const open = kind === "cv" ? openCv : openApplicationPage;
    return open(name, studio);
  });
  const calls = tableCalls({
    ...{ ...studio, words: tableWords, texts: tableTexts },
    openPage: pages.open,
  });
  return { calls, callsOf: pages.callsOf, unsaved: pages.unsaved };
}
```

In `src/core/cv/edit/view.ts`, replace:

```ts
export interface EditorWords {
```

with:

```ts
export interface EditorWords {
  /** The button that goes back to the table. */
  readonly allApplications: string;
```

In `src/core/jobs/dashboard/view.ts`, replace:

```ts
  readonly noMatch: string;
```

with:

```ts
  readonly noMatch: string;
  /** Said while a page is being opened. */
  readonly opening: string;
  readonly yourCv: string;
```

In `src/messages/en.ts`, replace:

```ts
  title: "CV editor",
```

with:

```ts
  title: "CV editor",
  allApplications: "All applications",
```

In `src/messages/en.ts`, replace:

```ts
  noMatch: "No application matches.",
```

with:

```ts
  noMatch: "No application matches.",
  ...{ opening: "Opening...", yourCv: "Your CV" },
```

In `src/editor/page/program.js`, replace:

```js
const secret = location.hash.slice(1) || (sessionStorage.getItem(key) ?? "");
sessionStorage.setItem(key, secret);
history.replaceState(null, "", location.pathname);
```

with:

```js
const secret = location.hash.slice(1) || (sessionStorage.getItem(key) ?? "");
sessionStorage.setItem(key, secret);

const nextKey = "next";
/** @type {unknown} */
const known = history.state;
// The key that the table gave for this page, or nothing. The history of the tab keeps it: this page
// speaks of the same application when it is loaded again, and when the person comes back to it.
const own =
  typeof known === "string" ? known : (sessionStorage.getItem(nextKey) ?? "");
sessionStorage.removeItem(nextKey);
history.replaceState(own, "", location.pathname);

export const isFromTable = own !== "";

/**
 * Goes to another page of the program.
 *
 * @param {string} path
 * @param {string} [page] The key of this other page. It is the one of this page without it.
 */
export function load(path, page = own) {
  sessionStorage.setItem(nextKey, page);
  location.assign(path);
}
```

In `src/editor/page/program.js`, replace:

```js
    headers: { "x-secret": secret },
```

with:

```js
    headers: { "x-secret": secret, ...(isFromTable ? { "x-page": own } : {}) },
```

In `src/editor/page/panel.js`, replace:

```js
import { keyOf } from "./sheet.js";
```

with:

```js
import { isFromTable, load } from "./program.js";
import { keyOf } from "./sheet.js";
```

In `src/editor/page/panel.js`, replace:

```js
  window.addEventListener("beforeunload", (event) => {
```

with:

```js
  // A browser may give back the page as it was left.
  window.addEventListener("pageshow", ({ persisted }) => {
    isLeaving = false;
    if (persisted) check();
  });
  window.addEventListener("beforeunload", (event) => {
```

In `src/editor/page/panel.js`, replace:

```js
      location.assign(path);
    },
  };
}
```

with:

```js
      load(path);
    },
  };
}

/**
 * Shows the button that goes back to the table, in a page that was opened from it.
 *
 * @param {() => Promise<boolean>} settle Ends once all that was written is sent.
 */
export function showWayBack(settle) {
  const all = byId("all", HTMLButtonElement);
  all.hidden = !isFromTable;
  all.addEventListener("click", () => {
    // When something cannot be saved, the browser asks before leaving.
    void settle().then((isDone) => {
      if (isDone) load("/dashboard.html", "");
    });
  });
}
```

In `src/editor/page/application.html`, replace:

```html
    <aside id="panel">
```

with:

```html
    <aside id="panel">
      <button
        type="button"
        id="all"
        data-word="allApplications"
        hidden
      ></button>
```

In `src/editor/page/index.html`, replace:

```html
    <aside id="panel">
```

with:

```html
    <aside id="panel">
      <button
        type="button"
        id="all"
        data-word="allApplications"
        hidden
      ></button>
```

In `src/editor/page/application.js`, replace:

```js
  showState,
  showWords,
```

with:

```js
  showState,
  showWayBack,
  showWords,
```

In `src/editor/page/application.js`, add at the end:

```js
showWayBack(async () => !(await settle()).includes(false));
```

In `src/editor/page/editor.js`, replace:

```js
  showState,
  showWords,
```

with:

```js
  showState,
  showWayBack,
  showWords,
```

In `src/editor/page/editor.js`, replace:

```js
  });
}
const wanted = takeField();
```

with:

```js
  });
} else showWayBack(file.settle);
const wanted = takeField();
```

In `src/editor/page/dashboard.html`, replace:

```html
      <button type="button" id="add" data-word="add"></button>
```

with:

```html
      <button type="button" id="add" data-word="add"></button>
      <div id="cvs" class="row"></div>
```

In `src/editor/page/dashboard.css`, replace:

```css
#table tr + tr td {
```

with:

```css
#table tbody tr:first-child {
  cursor: pointer;
}

/* The job is a button for the keyboard, and looks like a text. */
#table .job {
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
}

#table tr:hover .job {
  text-decoration: underline;
}

#table tr + tr td {
```

In `src/editor/page/row.js`, replace:

```js
 * @param {Say} page.say
 */
export function openRow(first, { words, states, ask, say }) {
```

with:

```js
 * @param {Say} page.say
 * @param {() => void} page.open Opens the application.
 */
export function openRow(first, { words, states, ask, say, open }) {
```

In `src/editor/page/row.js`, replace:

```js
  const title = line.insertCell();
```

with:

```js
  const title = button("", open);
  title.className = "job";
  line.insertCell().append(title);
  line.addEventListener("click", ({ target }) => {
    const isText =
      target instanceof Element && target.closest("button, select") === null;
    // Somebody may be copying the name of the company.
    if (isText && getSelection()?.isCollapsed !== false) open();
  });
```

In `src/editor/page/dashboard.js`, replace:

```js
import { call } from "./program.js";
```

with:

```js
import { call, load } from "./program.js";
```

In `src/editor/page/dashboard.js`, replace:

```js
 * @typedef {TableView & { readonly name?: string | null; readonly folder?: string | null }} Answer
```

with:

```js
 * @typedef {TableView & { readonly [key in "name" | "folder" | "key"]?: string | null }} Answer
```

In `src/editor/page/dashboard.js`, replace:

```js
    const row = rows.get(it.name) ?? openRow(it, { words, states, ask, say });
```

with:

```js
    const open = () => {
      openPage("application", it.name);
    };
    const row =
      rows.get(it.name) ?? openRow(it, { words, states, ask, say, open });
```

In `src/editor/page/dashboard.js`, replace:

```js
  adding.draw();
  drawBroken();
```

with:

```js
  adding.draw();
  drawCvs();
  drawBroken();
```

In `src/editor/page/dashboard.js`, replace:

```js
function drawBroken() {
```

with:

```js
/**
 * Goes to the page of an application or of a CV, once all that was written is sent.
 *
 * @param {"application" | "cv"} kind
 * @param {string} name
 */
function openPage(kind, name) {
  say(words.opening);
  void ask(
    "page",
    () => ({ kind, name }),
    (answer) => {
      const key = answer?.key ?? null;
      if (key !== null) load(kind === "cv" ? "/" : "/application.html", key);
    },
  );
}

function drawCvs() {
  const { cvs } = view;
  const isAlone = cvs.length === 1;
  const buttons = cvs.map((name) => {
    const text = isAlone ? words.yourCv : `${words.yourCv}: ${name}`;
    return button(text, () => {
      openPage("cv", name);
    });
  });
  byId("cvs", HTMLElement).replaceChildren(...buttons);
}

function drawBroken() {
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/cli/dashboard.test.ts src/editor/pages-of-the-table.test.ts src/editor/dashboard.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Open an application from the table"
```
