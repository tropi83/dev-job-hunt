---
title: Write on the sheet
order: 4
issue: 94
github:
  state: closed
  pr: 100
  merged_at: 2027-01-01T17:15:04Z
  synced_at: 2027-01-01T17:29:11.814Z
---

# Write on the sheet

This is the first version that a person can use. `cv edit web` opens the CV in their Chrome: they click on a text, change it, and the file
follows. Bold, line breaks, new lines, Undo and the question about a file that changed elsewhere are there too. Adding and moving the other
things comes next, then the length of the page and the PDF.

**Files**

- Create: `src/core/cv/edit/view.ts`, `src/core/cv/edit/calls.ts`, `src/cli/edit.ts`, `src/editor/page/index.html`,
  `src/editor/page/editor.css`, `src/editor/page/editor.js`, `src/editor/page/elements.js`, `src/editor/page/sheet.js`,
  `src/editor/page/program.js`, `src/editor/page/tsconfig.json`
- Modify: `src/core/cv/make-cv.ts`, `src/core/error-names.ts`, `src/messages/en.ts`, `src/cli/cv.ts`, `src/cli/run.ts`, `src/cli/main.ts`,
  `package.json`, `eslint.config.js`, `docs/CLI.md`, `docs/ARCHITECTURE.md`, `README.md`
- Test: `src/core/cv/edit/calls.test.ts`, `src/cli/run.test.ts`, `src/cli/main.test.ts`, `src/editor/editor.test.ts`

**Interfaces**

- Consumes, from `src/core/cv/edit/session.ts`: `openSession(name, store)`, `Session`, `EditProblem`. From `src/core/cv/edit/change-cv.ts`:
  `changeFormat`, `Change`. From `src/core/cv/edit/page-server.ts`: `Calls`, `ServePage`. From `src/core/cv/page.ts`:
  `writeEditedPage(cv, theme)`. From the adapters: `servePage`, `openPage(address)`.
- Produces, in `src/core/cv/edit/view.ts`: `View`, what each call gives back; `Opening`, what the first one gives; `EditorWords`, the texts
  of the page; `plainKeys`, the names of the fields without bold nor break.
- Produces, in `src/core/cv/edit/calls.ts`: `editorCalls({ session, theme, words, describe }): Calls`, with `open`, `change`, `undo`, `redo`,
  `save`, `keep` and `take`.
- Produces, in `src/cli/edit.ts`: `runEdit(name, ports): Promise<Outcome>` and `EditorPorts`, which `Ports` of `src/cli/run.ts` holds as
  `editor`.
- Produces, in `src/core/cv/make-cv.ts`: `loadThemeOf(cv, { disk, paths, defaultTheme })`.
- Produces, in `src/editor/page/sheet.js`: `openSheet(frame, opening, orders)`, which gives `{ document, draw, flush, isWaiting, hold, release,
  bold, focus, showWrong }`.

- [ ] **Write the failing test**

Create `src/core/cv/edit/calls.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { editorWords } from "../../../messages/en.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { inventedTheme } from "../../../testing/theme.ts";
import { readTheme } from "../../theme/theme.ts";
import { dataPaths } from "../data-paths.ts";
import { exampleCv } from "../example.ts";
import { writePage } from "../page.ts";
import { editorCalls } from "./calls.ts";
import { changeCv } from "./change-cv.ts";
import { openSession } from "./session.ts";
import { plainKeys, type Opening, type View } from "./view.ts";

const loaded = readTheme(inventedTheme());
assert.ok(loaded.ok);
const theme = loaded.value;
const path = "/data/cvs/web.json";

async function opened() {
  const disk = memoryDisk({ [path]: JSON.stringify(exampleCv) });
  const paths = dataPaths("/data", "linux");
  const session = await openSession("web", { disk, paths });
  assert.ok(session.ok);
  const calls = editorCalls({
    ...{ session: session.value, theme, words: editorWords },
    describe: ({ name }) => `About ${name}`,
  });
  const ask = async (name: string, body: unknown = {}) =>
    (await calls[name]?.(body)) as View;
  return { disk, ask };
}

const label = (value: string, revision: number) => ({
  change: { do: "set", field: "basics.label", value },
  revision,
});

const keyOf = (field: string) =>
  /([a-zA-Z]+)(?:\[\d+\])?$/u.exec(field)?.[1] ?? "";

test("the page receives the sheet, the CV and its own texts", async () => {
  const { ask } = await opened();
  const opening = (await ask("open")) as Opening;
  assert.ok(opening.html.includes(opening.sheet));
  assert.deepEqual(opening.cv, exampleCv);
  assert.deepEqual(opening.words, editorWords);
  assert.deepEqual(
    [opening.accepted, opening.revision, opening.problem],
    [true, 0, null],
  );
});

test("a change gives back the new sheet, and a late one the last sheet", async () => {
  const { ask } = await opened();
  const view = await ask("change", label("Tester", 0));
  assert.deepEqual([view.accepted, view.revision], [true, 1]);
  assert.match(view.sheet, />Tester</u);
  const late = await ask("change", label("Late", 0));
  assert.deepEqual([late.accepted, late.revision], [false, 1]);
  assert.match(late.sheet, />Tester</u);
  assert.match((await ask("undo")).sheet, />Web developer</u);
  assert.match((await ask("redo")).sheet, />Tester</u);
});

test("what is not a change is refused", async () => {
  const { ask } = await opened();
  for (const body of [null, {}, { change: {}, revision: 0 }, label("a", 0.5)]) {
    assert.equal(await ask("change", body), null);
  }
});

test("a problem comes with its sentence, its fields, and whether the file can be taken", async () => {
  const { ask, disk } = await opened();
  assert.deepEqual((await ask("change", label("", 0))).problem, {
    ...{ name: "cv-invalid", message: "About cv-invalid" },
    ...{ fields: ["basics.label"], canTake: false },
  });
  disk.files.set(path, JSON.stringify({ ...exampleCv, scale: 0.9 }));
  assert.deepEqual((await ask("save")).problem, {
    ...{ name: "cv-changed-elsewhere", fields: [], canTake: true },
    message: "About cv-changed-elsewhere",
  });
  assert.equal((await ask("take")).cv.scale, 0.9);
  disk.files.set(path, "{");
  assert.equal((await ask("save")).problem?.canTake, false);
  assert.equal((await ask("keep")).problem, null);
});

test("each text of the sheet has a name to show, and takes bold when the format does", () => {
  const { texts } = writePage(exampleCv, theme);
  for (const field of new Set(texts.map((it) => it.field))) {
    const key = keyOf(field);
    assert.ok(key in editorWords.names, field);
    const value = [{ bold: "a" }];
    const takesBold = changeCv(exampleCv, { do: "set", field, value }) !== null;
    assert.equal(plainKeys.includes(key), !takesBold, field);
  }
});
```

In `src/cli/run.test.ts`, replace:

```ts
    environment: {
      platform: "linux",
```

with:

```ts
    editor: editorWith(),
    environment: {
      platform: "linux",
```

In `src/cli/run.test.ts`, replace:

```ts
/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
```

with:

```ts
/** An editor without a browser: `use` does what the person would, then it is stopped. */
function editorWith(
  use: (ask: (name: string, body: unknown) => Promise<unknown>) => unknown = () =>
    undefined,
  said: string[] = [],
): Ports["editor"] {
  return {
    folder: "/tool/page",
    servePage: async ({ folder, calls }) => {
      assert.equal(folder, "/tool/page");
      await use((name, body) => calls[name]?.(body) ?? assert.fail());
      return {
        address: "http://127.0.0.1:1/#secret",
        close: () => {
          said.push("closed");
          return Promise.resolve();
        },
      };
    },
    openPage: (address) => {
      said.push(`opened ${address}`);
    },
    untilStopped: () => Promise.resolve(),
    say: (text) => {
      said.push(text);
    },
  };
}

/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
```

In `src/cli/run.test.ts`, replace:

```ts
// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet.
const scenarios: Record<Exclude<ErrorName, "unexpected">, Scenario> = {
```

with:

```ts
// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet. "cv-changed-elsewhere" has its own below:
// only `cv edit` gives it, and it has no JSON.
const scenarios: Record<
  Exclude<ErrorName, "unexpected" | "cv-changed-elsewhere">,
  Scenario
> = {
```

In `src/cli/run.test.ts`, replace:

```ts
test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

with:

```ts
const setLabel = (value: string) => ({
  change: { do: "set", field: "basics.label", value },
  revision: 0,
});

test("cv edit shows the address, saves what is changed, and stops when it is asked", async () => {
  const said: string[] = [];
  const editor = editorWith((ask) => ask("change", setLabel("Tester")), said);
  const ports = machineWith(web(), { editor });
  assert.deepEqual(await run(["cv", "edit", "web"], ports), {
    ...{ exitCode: exitCodes.ok, stdout: "Everything is saved.\n", stderr: "" },
  });
  const [address = "", ...after] = said;
  assert.match(address, /^Editing web: http:\/\/127\.0\.0\.1:1\/#secret\n/u);
  assert.deepEqual(after, ["opened http://127.0.0.1:1/#secret", "closed"]);
  const saved = await ports.disk.readText("/data/cvs/web.json");
  assert.match(String(saved), /"label": "Tester"/u);
});

test("cv edit says what it could not save, and ends with the code of a problem", async () => {
  const ports: Ports = machineWith(web(), {
    editor: editorWith((ask) => ask("change", setLabel(""))),
  });
  const empty = await run(["cv", "edit", "web"], ports);
  assert.equal(empty.exitCode, exitCodes.problemFound);
  assert.match(empty.stderr, /^Some fields.*\n {2}basics\.label\n$/u);

  const changed: Ports = machineWith(web(), {
    editor: editorWith(async (ask) => {
      await changed.disk.replaceFile("/data/cvs/web.json", "{");
      await ask("change", setLabel("Tester"));
    }),
  });
  const { exitCode, stderr } = await run(["cv", "edit", "web"], changed);
  assert.equal(exitCode, exitCodes.problemFound);
  assert.match(stderr, /^Another program changed the file/u);
  assert.equal(await changed.disk.readText("/data/cvs/web.json"), "{");
});

test("cv edit opens nothing for a CV or a theme that it cannot read", async () => {
  const said: string[] = [];
  const editor = editorWith(() => undefined, said);
  for (const cvs of [{}, { web: "{" }, web({ theme: "absent" })]) {
    const ports = machineWith(cvs, { editor });
    const { exitCode, stderr } = await run(["cv", "edit", "web"], ports);
    assert.equal(exitCode, exitCodes.problemFound);
    assert.notEqual(stderr, "");
  }
  assert.deepEqual(said, []);
});

test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
```

In `src/cli/run.test.ts`, replace:

```ts
    [["application"], "command-unknown"],
```

with:

```ts
    [["cv", "edit", "web"], "arguments-invalid"],
    [["cv", "edit"], "arguments-invalid"],
    [["cv", "edit", "web", "other"], "arguments-invalid"],
    [["cv", "edit", "web", "--from", "other"], "arguments-invalid"],
    [["application"], "command-unknown"],
```

In `src/cli/main.test.ts`, replace:

```ts
import { spawnSync } from "node:child_process";
```

with:

```ts
import { spawn, spawnSync } from "node:child_process";
```

In `src/cli/main.test.ts`, replace:

```ts
test("doctor shows the version of the real Chrome", (t) => {
```

with:

```ts
// Opens no window on the screen, and takes a line of the standard input for Ctrl+C.
const withoutWindow =
  "data:text/javascript," +
  encodeURIComponent(
    'import child from "node:child_process"; import { syncBuiltinESMExports } from "node:module";' +
      "const { spawn } = child;" +
      "child.spawn = (command, args, options) => args.some((it) => it.includes('/#'))" +
      " ? spawn(process.execPath, ['-e', ''], options) : spawn(command, args, options);" +
      "syncBuiltinESMExports();" +
      "process.stdin.once('data', () => { process.stdin.destroy(); process.emit('SIGINT'); });" +
      "process.stdin.unref();",
  );

test("cv edit serves the real page until it is stopped", async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), "cv-edit-"));
  t.after(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
  const env = { ...process.env, DEV_JOB_HUNT_DATA_DIR: dataDir };
  start(["cv", "new", "web"], { env });
  const child = spawn(
    process.execPath,
    ["--import", withoutWindow, main, "cv", "edit", "web"],
    { env, stdio: "pipe" },
  );
  t.after(() => child.kill());
  let output = "";
  child.stderr.on("data", (part) => (output += String(part)));
  const address = await new Promise<string>((resolve, reject) => {
    child.stdout.on("data", (part) => {
      output += String(part);
      const [found] = /http:\S+/u.exec(output) ?? [];
      if (found !== undefined) resolve(found);
    });
    child.on("exit", () => {
      reject(new Error(output));
    });
  });
  const { origin, hash } = new URL(address);
  assert.match(await (await fetch(origin)).text(), /editor\.js/u);
  const change = { do: "set", field: "basics.label", value: "Tester" };
  const answer = await fetch(`${origin}/change`, {
    method: "POST",
    headers: { "x-secret": hash.slice(1) },
    body: JSON.stringify({ change, revision: 0 }),
  });
  assert.equal(answer.status, 200);
  const cv = readFileSync(join(dataDir, "cvs", "web.json"), "utf8");
  assert.match(cv, /"label": "Tester"/u);

  const ended = new Promise((resolve) => child.on("exit", resolve));
  child.stdin.write("\n");
  assert.equal(await ended, 0, output);
  assert.match(output, /Everything is saved\.\n$/u);
});

test("doctor shows the version of the real Chrome", (t) => {
```

Create `src/editor/editor.test.ts`:

```ts
import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { openChrome } from "../adapters/chrome.ts";
import { servePage } from "../adapters/page-server.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { editorCalls } from "../core/cv/edit/calls.ts";
import { openSession } from "../core/cv/edit/session.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Cv } from "../core/cv/format.ts";
import { writePage } from "../core/cv/page.ts";
import { editorWords as words, editProblem } from "../messages/en.ts";
import { loadDefaultTheme } from "../testing/default-theme.ts";
import { memoryDisk } from "../testing/memory-disk.ts";

const theme = await loadDefaultTheme();
const folder = fileURLToPath(new URL("page", import.meta.url));
const path = "/data/cvs/web.json";
const chrome = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
});
after(() => chrome.close());

/** The editor in a real Chrome, with a disk in memory. */
async function edit(t: TestContext, cv: Cv = exampleCv) {
  const disk = memoryDisk({ [path]: JSON.stringify(cv) });
  const store = { disk, paths: dataPaths("/data", "linux") };
  const session = await openSession("web", store);
  assert.ok(session.ok);
  const calls = editorCalls({
    ...{ session: session.value, theme, words, describe: editProblem },
  });
  const server = await servePage({ folder, calls });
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
    saved: () => JSON.parse(String(disk.files.get(path))) as Cv,
    text: (field: string) => sheet.locator(`[data-field="${field}"]`),
    state: (text: string) =>
      page
        .locator("#state", { hasText: new RegExp(`^${RegExp.escape(text)}$`) })
        .waitFor({ timeout: 5000 }),
  };
}

/** Waits until this holds, and no more than some seconds. */
async function until(isTrue: () => boolean, what: string) {
  for (let count = 0; !isTrue(); count++) {
    assert.ok(count < 100, what);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Selects the first word of the text that has the focus. */
async function selectFirstWord(page: Page) {
  await page.keyboard.press("Home");
  await page.keyboard.press("Control+Shift+ArrowRight");
}

const line = "sections[1].items[0].highlights[1]";
const linesOf = (cv: Cv) =>
  cv.sections.flatMap((it) =>
    it.type === "work" ? (it.items[0]?.highlights ?? []) : [],
  );

test("what is typed is in the file, and the secret is not in the address bar", async (t) => {
  const { page, text, saved, state } = await edit(t);
  assert.equal(new URL(page.url()).hash, "");
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and tester ");
  await until(
    () => saved().basics.label === "Web developer and tester",
    "typed",
  );
  await state(words.saved);
  await page.reload();
  await text("basics.label").waitFor();
  assert.equal(await text("basics.label").innerText(), saved().basics.label);
});

test("bold is put and taken off, by the button and by the keyboard", async (t) => {
  const { page, text, saved } = await edit(t);
  await text(line).click();
  await selectFirstWord(page);
  await page.click("#bold");
  const bold = [
    { bold: "Wrote" },
    " the end-to-end tests of the customer area",
  ];
  const isBold = () =>
    JSON.stringify(linesOf(saved())[1]) === JSON.stringify(bold);
  await until(isBold, "bold by the button");
  await selectFirstWord(page);
  await page.keyboard.press("Control+b");
  await until(() => !isBold(), "no longer bold");
  assert.deepEqual(saved(), exampleCv);

  await text("basics.label").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("Tester");
  await until(() => saved().basics.label === "Tester", "a label has no bold");
});

test("Enter adds a line, Shift+Enter breaks it, and Backspace removes an empty one", async (t) => {
  const { page, text, saved } = await edit(t);
  await text(line).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("One");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await until(() => linesOf(saved()).length === 3, "a third line");
  await until(
    () =>
      JSON.stringify(linesOf(saved())[2]) ===
      JSON.stringify(["One", { break: true }, "two"]),
    "a break",
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await until(() => linesOf(saved()).length === 2, "an empty line is not kept");
  await page.keyboard.press("Backspace");
  await text("sections[1].items[0].highlights[2]").waitFor({
    state: "detached",
  });
  assert.deepEqual(saved(), exampleCv);
  await page.keyboard.type("x");
  await until(() => linesOf(saved())[1] !== linesOf(exampleCv)[1], "the caret");
});

test("only the words are pasted, and Enter elsewhere leaves the text", async (t) => {
  const { page, text, saved } = await edit(t);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.evaluate(`{
    const { contentDocument } = document.querySelector("#frame");
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", " and\\n\\ttester");
    clipboardData.setData("text/html", "<h1>and tester</h1>");
    contentDocument.activeElement.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
    );
  }`);
  await page.keyboard.press("Enter");
  await until(
    () => saved().basics.label === "Web developer and tester",
    "pasted",
  );
  const focused = 'document.querySelector("#frame").contentDocument.activeElement.tagName';
  assert.equal(await page.evaluate(focused), "BODY");
});

test("Ctrl+Z takes back the typing in a text, and the last action elsewhere", async (t) => {
  const { page, text, saved } = await edit(t);
  await text("basics.label").click();
  await page.keyboard.press("End");
  await page.keyboard.type("s");
  await until(() => saved().basics.label === "Web developers", "typed");
  await page.keyboard.press("Control+z");
  await until(() => saved().basics.label === "Web developer", "typing undone");
  await page.keyboard.type("!");
  await until(() => saved().basics.label === "Web developer!", "typed again");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await until(() => saved().basics.label === "Web developer", "action undone");
  await page.click("#redo");
  await until(() => saved().basics.label === "Web developer!", "redone");
  await text("basics.label").getByText("Web developer!").waitFor();
});

test("a required text that is empty is shown, and the file keeps the last one", async (t) => {
  const { page, text, saved, state } = await edit(t);
  await text("basics.label").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await state(words.notSaved);
  assert.equal(saved().basics.label, "Web developer");
  assert.equal(await text("basics.label").getAttribute("data-wrong"), "");
  await text("basics.firstName").click();
  await page.locator("#problem button").click();
  await page.keyboard.type("Tester");
  await state(words.saved);
  assert.equal(saved().basics.label, "Tester");
});

test("a file changed elsewhere asks which version to keep", async (t) => {
  const { disk, page, text, saved, state } = await edit(t);
  const other = { ...exampleCv, scale: 0.9 };
  const changeElsewhere = async () => {
    disk.files.set(path, JSON.stringify(other));
    await text("basics.label").click();
    await page.keyboard.type("x");
    await state(words.notSaved);
    assert.deepEqual(saved(), other);
  };
  await changeElsewhere();
  await page.getByText(words.take).click();
  await state(words.saved);
  await text("basics.label").getByText("Web developer", { exact: true }).waitFor();
  await page.click("#undo");
  await until(() => saved().scale === 1, "undone");
  await changeElsewhere();
  await page.getByText(words.keep).click();
  await until(() => saved().scale === 1, "kept");
});

test("the click that brings the window back is not lost", async (t) => {
  const { disk, page, text, saved, state } = await edit(t);
  disk.files.set(path, JSON.stringify({ ...exampleCv, scale: 0.9 }));
  await text("basics.label").click();
  await state(words.notSaved);
  await page.getByText(words.keep).hover();
  await page.mouse.down();
  await page.evaluate('window.dispatchEvent(new Event("focus"))');
  await state(words.notSaved);
  await page.mouse.up();
  await state(words.saved);
  assert.equal(saved().scale, 1);
});

test("each line is where the PDF has it", async (t) => {
  const label = "A very long job title";
  const long = "w".repeat(150);
  const cv: Cv = {
    ...exampleCv,
    basics: {
      ...{ ...exampleCv.basics, label },
      summary: { title: "Profile", text: `One ${long} and some more words` },
    },
  };
  const { page } = await edit(t, cv);
  const engine = await openChrome();
  assert.ok(engine);
  t.after(() => engine.close());
  const boxes = await (await engine.open(writePage(cv, theme).html)).measure(1);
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

test("once the program is stopped, the page says that nothing is saved any more", async (t) => {
  const { page, server, text, state } = await edit(t);
  await server.close();
  await text("basics.label").click();
  await page.keyboard.type("x");
  await state(words.stopped);
  assert.match(await text("basics.label").innerText(), /x/u);
});

test("no text of the page is missing", async (t) => {
  const { page } = await edit(t);
  assert.doesNotMatch(await page.locator("body").innerText(), /undefined/u);
  assert.equal(await page.title(), words.title);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/edit/calls.test.ts src/cli/run.test.ts src/cli/main.test.ts src/editor/editor.test.ts
```

Expected: `calls.test.ts` and `editor.test.ts` fail, because their modules do not exist. In the two others, the tests of `cv edit` fail, because the
command is unknown.

- [ ] **Write the implementation**

Create `src/core/cv/edit/view.ts`:

```ts
import type { Cv } from "../format.ts";

/** What the page shows after each call. */
export interface View {
  /** False when the change was refused: the page then shows the last sheet again. */
  readonly accepted: boolean;
  readonly revision: number;
  /** The draft: its texts may be empty. */
  readonly cv: Cv;
  readonly sheet: string;
  /** Null when all is in the file. */
  readonly problem: ShownProblem | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export interface ShownProblem {
  readonly name: string;
  readonly message: string;
  /** The fields to put right. */
  readonly fields: readonly string[];
  /** Whether the version of the file can take the place of the draft. */
  readonly canTake: boolean;
}

/** What the page receives once, when it opens. */
export interface Opening extends View {
  /** The whole page of the sheet, with its fonts. */
  readonly html: string;
  readonly plainKeys: readonly string[];
  readonly words: EditorWords;
}

/** The texts of the page. */
export interface EditorWords {
  readonly title: string;
  readonly saved: string;
  readonly saving: string;
  readonly notSaved: string;
  readonly failed: string;
  readonly stopped: string;
  readonly undo: string;
  readonly redo: string;
  readonly bold: string;
  readonly keep: string;
  readonly take: string;
  readonly retry: string;
  /** The name of a field, by its key, or by the type of its part and its key. */
  readonly names: Readonly<Record<string, string>>;
}

/** The fields that the format keeps without bold nor break. */
export const plainKeys: readonly string[] = [
  "firstName",
  "lastName",
  "label",
  "title",
  "contactsTitle",
  "dates",
];
```

Create `src/core/cv/edit/calls.ts`:

```ts
import { z } from "zod";
import type { Theme } from "../../theme/theme.ts";
import { writeEditedPage } from "../page.ts";
import { changeFormat } from "./change-cv.ts";
import type { Calls } from "./page-server.ts";
import type { EditProblem, Session } from "./session.ts";
import {
  plainKeys,
  type EditorWords,
  type Opening,
  type ShownProblem,
  type View,
} from "./view.ts";

const askedChange = z.strictObject({ change: changeFormat, revision: z.int() });

export interface Editor {
  readonly session: Session;
  readonly theme: Theme;
  readonly words: EditorWords;
  /** The sentence of a problem. */
  readonly describe: (problem: EditProblem) => string;
}

/** What the page of the editor may ask. */
export function editorCalls({
  session,
  theme,
  words,
  describe,
}: Editor): Calls {
  function view(accepted = true): View {
    const { problem, ...state } = session.state();
    const { sheet } = writeEditedPage(state.cv, theme);
    const shown = problem === null ? null : show(problem);
    return { ...state, accepted, sheet, problem: shown };
  }

  function show(problem: EditProblem): ShownProblem {
    return {
      name: problem.name,
      message: describe(problem),
      fields: "fields" in problem ? problem.fields : [],
      canTake: "refused" in problem && problem.refused === null,
    };
  }

  const after = (act: () => Promise<void>) => async () => {
    await act();
    return view();
  };

  return {
    open: () => {
      const { html } = writeEditedPage(session.state().cv, theme);
      const opening: Opening = { ...view(), html, plainKeys, words };
      return Promise.resolve(opening);
    },
    change: async (body) => {
      const { success, data } = askedChange.safeParse(body);
      if (!success) return null;
      return view(await session.change(data.change, data.revision));
    },
    undo: after(session.undo),
    redo: after(session.redo),
    save: after(session.save),
    keep: after(session.keepMine),
    take: after(session.takeFile),
  };
}
```

Create `src/cli/edit.ts`:

```ts
import { editorCalls } from "../core/cv/edit/calls.ts";
import type { ServePage } from "../core/cv/edit/page-server.ts";
import { openSession } from "../core/cv/edit/session.ts";
import { loadThemeOf } from "../core/cv/make-cv.ts";
import {
  allSaved,
  editing,
  editorWords,
  editProblem,
} from "../messages/en.ts";
import { problemOutcome } from "./cv.ts";
import { inDataFolder } from "./data-folder.ts";
import { exitCodes, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

export interface EditorPorts {
  /** The folder of the page that the tool brings. */
  readonly folder: string;
  readonly servePage: ServePage;
  /** Opens an address in the Chrome of the person. */
  readonly openPage: (address: string) => void;
  /** Ends when the person stops the command. */
  readonly untilStopped: () => Promise<void>;
  /** Writes in the terminal at once: the command goes on. */
  readonly say: (text: string) => void;
}

/** Shows a CV in the browser, and saves it there until the person stops the command. */
export async function runEdit(name: string, ports: Ports): Promise<Outcome> {
  return await inDataFolder(ports, false, async (paths) => {
    const store = { ...ports, paths };
    const opened = await openSession(name, store);
    if (!opened.ok) return problemOutcome(opened.problem, false);
    const session = opened.value;
    const theme = await loadThemeOf(session.state().cv, store);
    if (!theme.ok) return problemOutcome(theme.problem, false);

    const { folder, servePage, openPage, untilStopped, say } = ports.editor;
    const calls = editorCalls({
      ...{ session, theme: theme.value, words: editorWords },
      describe: editProblem,
    });
    const server = await servePage({ folder, calls });
    say(editing(name, server.address));
    openPage(server.address);
    await untilStopped();
    await server.close();
    const finished = await session.finished();
    return finished.ok
      ? { exitCode: exitCodes.ok, stdout: `${allSaved}\n`, stderr: "" }
      : problemOutcome(finished.problem, false);
  });
}
```

Create `src/editor/page/tsconfig.json`:

```json
{
  // The page runs in a browser, without a build step: JavaScript, with its types in comments.
  "extends": "../../../tsconfig.json",
  "compilerOptions": {
    "lib": ["esnext", "dom", "dom.iterable"],
    "types": [],
    "allowJs": true,
    "checkJs": true
  },
  "include": ["*.js"]
}
```

Create `src/editor/page/index.html`:

```html
<!doctype html>
<html lang="en" translate="no">
  <head>
    <meta charset="utf-8" />
    <title></title>
    <link rel="icon" href="data:," />
    <link rel="stylesheet" href="/editor.css" />
    <script type="module" src="/editor.js"></script>
  </head>
  <body>
    <aside id="panel">
      <p id="state" role="status"></p>
      <div id="problem" hidden></div>
      <div class="row">
        <button type="button" id="undo" data-word="undo"></button>
        <button type="button" id="redo" data-word="redo"></button>
        <button type="button" id="bold" data-word="bold"></button>
      </div>
    </aside>
    <main id="desk">
      <iframe id="frame" sandbox="allow-same-origin"></iframe>
    </main>
  </body>
</html>
```

Create `src/editor/page/editor.css`:

```css
* {
  box-sizing: border-box;
}

body {
  display: grid;
  grid-template-columns: 17rem 1fr;
  height: 100vh;
  margin: 0;
  background: #e7eaf0;
  color: #16203a;
  font:
    0.9rem/1.45 system-ui,
    sans-serif;
}

#panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  overflow-y: auto;
  background: #fff;
  border-right: 1px solid #cfd6e4;
}

#panel p {
  margin: 0;
}

#state {
  font-weight: 600;
}

#state[data-state="wrong"] {
  color: #b42318;
}

#problem {
  display: grid;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid #f0b4ae;
  border-radius: 0.4rem;
  background: #fef3f2;
}

#problem[hidden] {
  display: none;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

button {
  padding: 0.35rem 0.7rem;
  border: 1px solid #b8c2d6;
  border-radius: 0.4rem;
  background: #fff;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

button:hover:enabled {
  background: #eef3ff;
}

button:disabled {
  opacity: 0.45;
  cursor: default;
}

:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 1px;
}

#desk {
  overflow: auto;
  padding: 2rem;
}

/* A4, as the sheet. The script makes it longer when the text leaves the page. */
#frame {
  display: block;
  width: 210mm;
  height: 297mm;
  margin: 0 auto;
  border: 0;
  background: #fff;
  box-shadow: 0 2px 12px rgb(22 32 58 / 20%);
}
```

Create `src/editor/page/elements.js`:

```js
/**
 * @template {HTMLElement} T
 * @param {string} id
 * @param {new () => T} type
 * @returns {T}
 */
export function byId(id, type) {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`no #${id}`);
  return element;
}

/**
 * @param {string} text
 * @param {() => unknown} act
 */
export function button(text, act) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = text;
  element.addEventListener("click", () => void act());
  return element;
}
```

Create `src/editor/page/program.js`:

```js
/** @typedef {import("../../core/cv/edit/view.ts").View} View */

const key = "secret";

// It is after the # of the address, which a browser sends to nobody. It leaves the address bar, and
// stays in this tab, so that the page can be loaded again.
const secret = location.hash.slice(1) || (sessionStorage.getItem(key) ?? "");
sessionStorage.setItem(key, secret);
history.replaceState(null, "", "/");

/**
 * Asks something of the program that saves the CV. Fails with a TypeError when it has stopped.
 *
 * @param {string} name
 * @param {object} [body]
 * @returns {Promise<unknown>}
 */
export async function call(name, body = {}) {
  const answer = await fetch(`/${name}`, {
    method: "POST",
    headers: { "x-secret": secret },
    body: JSON.stringify(body),
  });
  if (!answer.ok) throw new Error(String(answer.status));
  /** @type {unknown} */
  const value = await answer.json();
  return value;
}
```

Create `src/editor/page/sheet.js`:

```js
/**
 * @typedef {import("../../core/cv/format.ts").Text} Text
 * @typedef {import("../../core/cv/edit/change-cv.ts").Change} Change
 *
 * @typedef {object} Orders What the sheet asks for.
 * @property {(change: Change, then?: { focus?: string }) => void} change With `focus`, the sheet is
 *   drawn again, and the caret goes in this field.
 * @property {() => void} undo
 * @property {() => void} redo
 * @property {() => void} save
 * @property {(field: string) => void} leave The person leaves this text with Escape.
 *
 * @typedef {object} Writing
 * @property {string} html The whole page of the sheet.
 * @property {readonly string[]} plainKeys
 * @property {(field: string) => string} nameOf What to show in an empty text.
 */

// Only in the editor: the page to print never has it. An outline moves nothing. A browser breaks
// the words of a text that can be edited in its own way: the last rule gives back the one of the
// theme, over which it has no weight.
const style = `
[data-field] { cursor: text; outline-offset: 2px }
[data-field]:hover { outline: 1px dashed #7c9ad6 }
[data-field]:focus { outline: 2px solid #2563eb }
[data-field][data-wrong] { outline: 2px solid #d92d20 }
[data-field]:empty::before { content: attr(data-name); opacity: 0.55 }
:where([data-field]) { overflow-wrap: inherit; line-break: inherit; white-space: inherit }
`;

const delay = 300;
const ofList = /^(.*)\[(\d+)\]$/u;

/** @param {string} field */
export function keyOf(field) {
  return /([a-zA-Z]+)(?:\[\d+\])?$/u.exec(field)?.[1] ?? "";
}

/**
 * Shows the sheet in a frame, where a person writes.
 *
 * @param {HTMLIFrameElement} frame
 * @param {Writing} writing
 * @param {Orders} orders
 */
export async function openSheet(frame, { html, plainKeys, nameOf }, orders) {
  const isLoaded = new Promise((resolve) => {
    frame.addEventListener("load", resolve, { once: true });
  });
  frame.srcdoc = html;
  await isLoaded;
  const page = frame.contentDocument;
  if (page === null) throw new Error("the frame is closed");
  page.head.append(Object.assign(page.createElement("style"), { textContent: style }));
  await page.fonts.ready;

  /** The text that was typed, and not sent yet. @type {HTMLElement | null} */
  let waiting = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  /** Whether something was typed since the caret came in this text. */
  let isTyping = false;
  /**
   * What is typed while a new sheet is on its way: it goes where the caret will be.
   *
   * @type {string | null}
   */
  let held = null;

  const texts = () =>
    /** @type {NodeListOf<HTMLElement>} */ (page.querySelectorAll("[data-field]"));

  /**
   * The text of a field, or the first text in it.
   *
   * @param {string} field
   */
  const find = (field) =>
    [...texts()].find((it) => {
      const own = fieldOf(it);
      return own.startsWith(field) && /^(?:$|[.[])/u.test(own.slice(field.length));
    });

  /** @param {HTMLElement} text */
  const isPlain = (text) => plainKeys.includes(keyOf(fieldOf(text)));

  function prepare() {
    for (const text of texts()) {
      const name = nameOf(fieldOf(text));
      text.contentEditable = "true";
      text.spellcheck = true;
      text.dataset.name = name;
      text.setAttribute("role", "textbox");
      text.setAttribute("aria-label", name);
    }
    fitFrame();
  }

  /** A text that leaves the page has to be seen too. */
  function fitFrame() {
    frame.style.height = "";
    const { scrollHeight, clientHeight } = /** @type {Document} */ (page)
      .documentElement;
    if (scrollHeight > clientHeight) {
      frame.style.height = `${String(scrollHeight)}px`;
    }
  }

  /** Sends what was typed, without waiting any longer. */
  function flush() {
    clearTimeout(timer);
    if (waiting === null) return;
    const text = waiting;
    waiting = null;
    const value = isPlain(text) ? text.textContent : readText(text);
    orders.change({ do: "set", field: fieldOf(text), value });
  }

  /**
   * Writes as the person would, so that Ctrl+Z can take it back. Nothing else does, and no browser
   * plans to remove it.
   *
   * @param {"bold" | "insertText" | "insertLineBreak"} name
   * @param {string} [value]
   */
  function write(name, value) {
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    page?.execCommand(name, false, value);
  }

  function bold() {
    const text = textOf(page?.activeElement);
    if (text !== null && !isPlain(text)) write("bold");
  }

  /** @param {string} field */
  function focus(field) {
    const text = find(field);
    if (text === undefined) return false;
    text.focus();
    page?.getSelection()?.selectAllChildren(text);
    page?.getSelection()?.collapseToEnd();
    return true;
  }

  page.addEventListener("input", (event) => {
    const text = textOf(event.target);
    if (text === null) return;
    // What a browser leaves in an empty text would hide its name.
    const isEmpty = text.textContent.trim() === "";
    if (isEmpty && !(/** @type {InputEvent} */ (event).isComposing)) {
      text.replaceChildren();
    }
    isTyping = true;
    waiting = text;
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
    fitFrame();
  });

  page.addEventListener("focusout", () => {
    flush();
    isTyping = false;
  });

  page.addEventListener("beforeinput", (event) => {
    const text = textOf(event.target);
    const { inputType } = event;
    const isLook = inputType.startsWith("format");
    const isRefused =
      ["insertParagraph", "insertFromDrop", "insertLink"].includes(inputType) ||
      (isLook && inputType !== "formatBold") ||
      (text !== null &&
        isPlain(text) &&
        (isLook || inputType === "insertLineBreak"));
    if (isRefused) event.preventDefault();
  });

  page.addEventListener("paste", (event) => {
    event.preventDefault();
    const words = event.clipboardData?.getData("text/plain") ?? "";
    write("insertText", words.replace(/\s+/gu, " "));
  });

  // A link is a text like the others.
  page.addEventListener("click", (event) => {
    event.preventDefault();
  });

  page.addEventListener("keydown", (event) => {
    const text = textOf(event.target);
    const isControl = event.ctrlKey || event.metaKey;
    if (held !== null) {
      event.preventDefault();
      if (event.key.length === 1 && !isControl) held += event.key;
      if (event.key === "Enter" && event.shiftKey) held += "\n";
      return;
    }
    if (!isTyping && takeBack(event, orders)) return;
    if (isControl && event.key.toLowerCase() === "s") {
      event.preventDefault();
      flush();
      orders.save();
      return;
    }
    if (text === null) return;
    const field = fieldOf(text);
    if (event.key === "Escape") {
      event.preventDefault();
      text.blur();
      orders.leave(field);
    } else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      const [, list, index] = ofList.exec(field) ?? [];
      if (list === undefined) {
        text.blur();
        return;
      }
      flush();
      const at = Number(index) + 1;
      const next = `${list}[${String(at)}]`;
      orders.change({ do: "add", list, at }, { focus: next });
    } else if (event.key === "Backspace" && text.textContent === "") {
      event.preventDefault();
      flush();
      const [, list, index] = ofList.exec(field) ?? [];
      const before = Math.max(Number(index) - 1, 0);
      const next = list === undefined ? "" : `${list}[${String(before)}]`;
      orders.change({ do: "remove", field }, { focus: next });
    }
  });

  prepare();

  return {
    document: page,
    flush,
    bold,
    focus,
    isWaiting: () => waiting !== null,

    /** Keeps what is typed until `release`. */
    hold() {
      held ??= "";
    },

    release() {
      const lines = (held ?? "").split("\n");
      held = null;
      const text = textOf(page.activeElement);
      if (text === null) return;
      lines.forEach((letters, index) => {
        if (index > 0 && !isPlain(text)) write("insertLineBreak");
        if (letters !== "") write("insertText", letters);
      });
    },

    /**
     * Puts the sheet that the program gave in the place of the one that is shown.
     *
     * @param {string} sheet
     */
    draw(sheet) {
      const shown = page.querySelector(".cv");
      const field = fieldOf(textOf(page.activeElement));
      const isHere = document.activeElement === frame;
      if (shown !== null) shown.outerHTML = sheet;
      prepare();
      if (field !== "" && isHere) focus(field);
    },

    /** @param {readonly string[]} fields */
    showWrong(fields) {
      for (const text of texts()) {
        const field = fieldOf(text);
        const isWrong = fields.some(
          (it) => field === it || field.startsWith(`${it}[`),
        );
        text.toggleAttribute("data-wrong", isWrong);
      }
    },
  };
}

/**
 * Takes the last action back, or makes it again, when these keys ask for it.
 *
 * @param {KeyboardEvent} event
 * @param {Pick<Orders, "undo" | "redo">} orders
 */
export function takeBack(event, { undo, redo }) {
  if (!event.ctrlKey && !event.metaKey) return false;
  const key = event.key.toLowerCase();
  if (key !== "z" && key !== "y") return false;
  event.preventDefault();
  if (key === "y" || event.shiftKey) redo();
  else undo();
  return true;
}

/**
 * The text of the CV that holds this, or null. The frame has its own classes: `instanceof` would not
 * know them.
 *
 * @param {EventTarget | null | undefined} target
 * @returns {HTMLElement | null}
 */
function textOf(target) {
  const element = /** @type {HTMLElement | null | undefined} */ (target);
  return typeof element?.closest === "function"
    ? element.closest("[data-field]")
    : null;
}

/** @param {HTMLElement | null} text */
function fieldOf(text) {
  return text?.dataset.field ?? "";
}

/**
 * What a person wrote, as the format says it. The program cleans it.
 *
 * @param {HTMLElement} text
 * @returns {Text}
 */
function readText(text) {
  /** @type {Exclude<Text, string>} */
  const pieces = [];
  /**
   * @param {Node} node
   * @param {boolean} isBold
   */
  const read = (node, isBold) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const letters = node.textContent ?? "";
      pieces.push(isBold ? { bold: letters } : letters);
    } else if (node.nodeName === "BR") pieces.push({ break: true });
    else {
      const isStrong = ["B", "STRONG"].includes(node.nodeName);
      for (const it of node.childNodes) read(it, isBold || isStrong);
    }
  };
  for (const node of text.childNodes) read(node, false);
  return pieces;
}
```

Create `src/editor/page/editor.js`:

```js
import { button, byId } from "./elements.js";
import { call } from "./program.js";
import { keyOf, openSheet, takeBack } from "./sheet.js";

/**
 * @typedef {import("../../core/cv/edit/view.ts").Opening} Opening
 * @typedef {import("../../core/cv/edit/view.ts").View} View
 * @typedef {{ draws?: boolean, focus?: string }} Then
 */

const stateLine = byId("state", HTMLElement);
const problemBox = byId("problem", HTMLElement);
const undoButton = byId("undo", HTMLButtonElement);
const redoButton = byId("redo", HTMLButtonElement);
const boldButton = byId("bold", HTMLButtonElement);

const opening = /** @type {Opening} */ (await call("open"));
const { words } = opening;
/** @type {View} */
let view = opening;
/** How many calls have no answer yet. */
let asked = 0;
/** What is asked goes one after the other: each change needs the revision that the last one gave. */
let last = Promise.resolve();
/** Whether a button of the mouse is down, and whether the panel waits for it. */
let isPressed = false;
let isLate = false;

document.title = words.title;
for (const element of document.querySelectorAll("[data-word]")) {
  const word = element.getAttribute("data-word");
  element.textContent = words[/** @type {"undo"} */ (word)];
}

const orders = {
  /** @type {import("./sheet.js").Orders["change"]} */
  change: (change, then) => {
    const body = () => ({ change, revision: view.revision });
    void ask("change", body, then === undefined ? {} : { ...then, draws: true });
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
  leave: () => undefined,
};

const sheet = await openSheet(
  byId("frame", HTMLIFrameElement),
  { html: opening.html, plainKeys: opening.plainKeys, nameOf },
  orders,
);
showView();

/**
 * The name of a field, which its part can change: the name of a job is a company.
 *
 * @param {string} field
 */
function nameOf(field) {
  const part = /^sections\[(\d+)\]/u.exec(field)?.[1];
  const type = part === undefined ? "" : view.cv.sections[Number(part)]?.type;
  const key = keyOf(field);
  return words.names[`${type ?? ""}.${key}`] ?? words.names[key] ?? key;
}

/**
 * Asks the program for something, then shows what it gives.
 *
 * @param {string} name
 * @param {() => object} [body] Called once what was asked before is done.
 * @param {Then} [then]
 */
function ask(name, body = () => ({}), { draws = false, focus = "" } = {}) {
  // What was typed goes first.
  sheet.flush();
  asked++;
  if (draws) sheet.hold();
  showState("busy", words.saving);
  last = last.then(async () => {
    try {
      view = /** @type {View} */ (await call(name, body()));
      if (draws || !view.accepted) sheet.draw(view.sheet);
      if (focus !== "") sheet.focus(focus);
      asked--;
      showView();
    } catch (error) {
      asked--;
      // A browser gives this error when nothing answers.
      const hasStopped = error instanceof TypeError;
      showState("wrong", hasStopped ? words.stopped : words.failed);
    }
    if (draws) sheet.release();
  });
  return last;
}

/**
 * @param {"busy" | "right" | "wrong"} state
 * @param {string} text
 */
function showState(state, text) {
  stateLine.dataset.state = state;
  stateLine.textContent = text;
}

function showView() {
  const { problem, canUndo, canRedo } = view;
  undoButton.disabled = !canUndo;
  redoButton.disabled = !canRedo;
  sheet.showWrong(problem?.fields ?? []);
  drawPanel();
  if (asked > 0) return;
  if (problem === null) showState("right", words.saved);
  else showState("wrong", words.notSaved);
}

/** Waits for the end of a click: the button under the mouse would be another one. */
function drawPanel() {
  isLate = isPressed;
  if (isPressed) return;
  showProblem();
}

function showProblem() {
  const { problem } = view;
  problemBox.hidden = problem === null;
  if (problem === null) return;
  const message = document.createElement("p");
  message.textContent = problem.message;
  const row = document.createElement("div");
  row.className = "row";
  for (const field of problem.fields) {
    row.append(button(nameOf(field), () => sheet.focus(field)));
  }
  if (problem.name === "cv-changed-elsewhere") {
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
  problemBox.replaceChildren(message, row);
}

undoButton.addEventListener("click", orders.undo);
redoButton.addEventListener("click", orders.redo);
// The text keeps its selection.
boldButton.addEventListener("mousedown", (event) => {
  event.preventDefault();
});
boldButton.addEventListener("click", sheet.bold);

document.addEventListener("keydown", (event) => takeBack(event, orders));

document.addEventListener("pointerdown", () => {
  isPressed = true;
});
for (const name of ["pointerup", "pointercancel"]) {
  document.addEventListener(name, () => {
    // The click comes just after.
    setTimeout(() => {
      isPressed = false;
      if (isLate) drawPanel();
    });
  });
}

// Somebody may have changed the file while this page was behind.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void ask("save");
});
for (const shown of [window, sheet.document.defaultView]) {
  shown?.addEventListener("focus", () => {
    if (asked === 0 && !sheet.isWaiting()) void ask("save");
  });
}

window.addEventListener("beforeunload", (event) => {
  if (asked > 0 || sheet.isWaiting() || view.problem !== null) {
    event.preventDefault();
  }
});
```

In `src/core/cv/make-cv.ts`, replace:

```ts
  { disk, paths, defaultTheme, openBrowser, readPdf }: Studio,
): Promise<Result<MadeCv, MakingProblem>> {
  const folder = cv.theme === "default" ? defaultTheme : paths.theme(cv.theme);
  const read = await loadTheme(folder, disk);
  if (!read.ok) return read;
```

with:

```ts
  studio: Studio,
): Promise<Result<MadeCv, MakingProblem>> {
  const { openBrowser, readPdf } = studio;
  const read = await loadThemeOf(cv, studio);
  if (!read.ok) return read;
```

In `src/core/cv/make-cv.ts`, replace:

```ts
/** Makes the PDF of a CV in memory. What costs nothing is checked before the browser opens. */
```

with:

```ts
/** The theme that a CV names: the one of the tool, or one of the person. */
export async function loadThemeOf(
  cv: Cv,
  {
    disk,
    paths,
    defaultTheme,
  }: Pick<Studio, "disk" | "paths" | "defaultTheme">,
): Promise<Result<Theme, ThemeProblem>> {
  const folder = cv.theme === "default" ? defaultTheme : paths.theme(cv.theme);
  return await loadTheme(folder, disk);
}

/** Makes the PDF of a CV in memory. What costs nothing is checked before the browser opens. */
```

In `src/core/cv/make-cv.ts`, replace:

```ts
import { loadTheme, type Theme } from "../theme/theme.ts";
```

with:

```ts
import type { ThemeProblem } from "../theme/problems.ts";
import { loadTheme, type Theme } from "../theme/theme.ts";
```

In `src/core/error-names.ts`, replace:

```ts
  "cv-skill-unknown",
```

with:

```ts
  "cv-skill-unknown",
  "cv-changed-elsewhere",
```

In `src/messages/en.ts`, replace:

```ts
import { smallestPoints } from "../core/cv/length.ts";
```

with:

```ts
import type { EditProblem } from "../core/cv/edit/session.ts";
import type { EditorWords } from "../core/cv/edit/view.ts";
import { smallestPoints } from "../core/cv/length.ts";
```

In `src/messages/en.ts`, replace:

```ts
} satisfies Record<ErrorName, string>;
```

with:

```ts
  "cv-changed-elsewhere":
    "Another program changed the file of the CV. Nothing was replaced.",
} satisfies Record<ErrorName, string>;
```

In `src/messages/en.ts`, replace:

```ts
  cv preview <name>  makes its PDF, always in the same file, to look at it
```

with:

```ts
  cv edit <name>     opens it in Google Chrome, to change it on its sheet
  cv preview <name>  makes its PDF, always in the same file, to look at it
```

In `src/messages/en.ts`, replace:

```ts
const checkMessages = {
```

with:

```ts
export function editing(name: string, address: string): string {
  return [
    `Editing ${name}: ${address}`,
    "Keep this address for you: it opens your CV while this command runs.",
    "Press Ctrl+C here to stop.\n",
  ].join("\n");
}

export const allSaved = "Everything is saved.";

/** What the page says of a problem. It shows the fields itself. */
export function editProblem(problem: EditProblem): string {
  const sentence = errorMessages[problem.name];
  const isRefused = "refused" in problem && problem.refused !== null;
  return isRefused
    ? `${sentence} ${errorMessages[problem.refused.name]}`
    : sentence;
}

/** What the page of the editor shows. */
export const editorWords: EditorWords = {
  title: "CV editor",
  saved: "Saved",
  saving: "Saving...",
  notSaved: "Not saved",
  failed: "Not saved: the program met an unexpected error.",
  stopped:
    "The program has stopped: nothing is saved any more. Run the command again.",
  undo: "Undo",
  redo: "Redo",
  bold: "Bold",
  keep: "Keep mine",
  take: "Take the file",
  retry: "Try again",
  names: {
    firstName: "First name",
    lastName: "Last name",
    label: "Job title",
    contactsTitle: "Title of the contacts",
    title: "Title",
    text: "Text",
    name: "Name",
    "work.name": "Company",
    keywords: "Keyword",
    dates: "Dates",
    position: "Position",
    location: "Location",
    description: "Description",
    highlights: "Line",
    lines: "Line",
    studyType: "Degree",
    institution: "School",
    issuer: "Issued by",
    language: "Language",
    fluency: "Level",
  },
};

const checkMessages = {
```

In `src/messages/en.ts`, replace:

```ts
export function problemReport(problem: ApplyingProblem): string {
```

with:

```ts
export function problemReport(problem: ApplyingProblem | EditProblem): string {
```

In `src/messages/en.ts`, replace:

```ts
function detailsOf(problem: ApplyingProblem): readonly string[] {
```

with:

```ts
function detailsOf(problem: ApplyingProblem | EditProblem): readonly string[] {
```

In `src/cli/cv.ts`, replace:

```ts
function problemOutcome(problem: ApplyingProblem, json: boolean): Outcome {
```

with:

```ts
export function problemOutcome(
  problem: ApplyingProblem | EditProblem,
  json: boolean,
): Outcome {
```

In `src/cli/cv.ts`, replace:

```ts
import { createCv, type NewCv } from "../core/cv/create-cv.ts";
```

with:

```ts
import { createCv, type NewCv } from "../core/cv/create-cv.ts";
import type { EditProblem } from "../core/cv/edit/session.ts";
```

In `src/cli/run.ts`, replace:

```ts
import { findCvAction, runCv } from "./cv.ts";
```

with:

```ts
import { findCvAction, runCv } from "./cv.ts";
import { runEdit, type EditorPorts } from "./edit.ts";
```

In `src/cli/run.ts`, replace:

```ts
  readonly fileSystem: FileSystem;
}
```

with:

```ts
  readonly fileSystem: FileSystem;
  readonly editor: EditorPorts;
}
```

In `src/cli/run.ts`, replace:

```ts
  const action = findCvAction(command, actionName);
```

with:

```ts
  if (command === "cv" && actionName === "edit") {
    const isTooMuch = json || from !== undefined || others.length > 0;
    return name === undefined || isTooMuch
      ? usageError("arguments-invalid", json)
      : await runEdit(name, ports);
  }
  const action = findCvAction(command, actionName);
```

In `src/cli/main.ts`, replace:

```ts
import { fileSystem } from "../adapters/file-system.ts";
```

with:

```ts
import { fileSystem } from "../adapters/file-system.ts";
import { openPage } from "../adapters/open-page.ts";
import { servePage } from "../adapters/page-server.ts";
```

In `src/cli/main.ts`, replace:

```ts
      now: () => new Date(),
```

with:

```ts
      editor: {
        folder: join(toolFolder, "src", "editor", "page"),
        ...{ servePage, openPage, untilStopped },
        say: (text) => process.stdout.write(text),
      },
      now: () => new Date(),
```

In `src/cli/main.ts`, replace:

```ts
async function outcomeOf(): Promise<Outcome> {
```

with:

```ts
/** Ends with Ctrl+C, or when the terminal is closed. A second Ctrl+C stops the program at once. */
function untilStopped(): Promise<void> {
  return new Promise((resolve) => {
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
      process.once(signal, () => {
        resolve();
      });
    }
  });
}

async function outcomeOf(): Promise<Outcome> {
```

In `package.json`, replace:

```json
    "check:types": "tsc",
```

with:

```json
    "check:types": "tsc && tsc -p src/editor/page",
```

In `eslint.config.js`, replace:

```js
    files: ["**/*.ts"],
    extends: [tseslint.configs.strictTypeChecked],
```

with:

```js
    files: ["**/*.ts", "src/editor/page/*.js"],
    extends: [tseslint.configs.strictTypeChecked],
```

In `docs/CLI.md`, replace:

```md
node src/cli/main.ts cv preview <name> [--json]
```

with:

```md
node src/cli/main.ts cv edit <name>
node src/cli/main.ts cv preview <name> [--json]
```

In `docs/CLI.md`, replace:

```md
`cv preview` makes the PDF of a CV with the Google Chrome of the machine, always in the same file, to look at it while you write.
```

with:

```md
`cv edit` opens a CV in your Google Chrome, to change it on its sheet. Click on a text and write: each change is in the folder of your data
within a second, and there is nothing to export. The command runs until you press Ctrl+C in the terminal. It has no JSON.

- Enter adds a line after this one, Shift+Enter breaks it, and Backspace removes one that is empty. Escape leaves a text.
- Ctrl+B is for bold, Ctrl+Z takes back what you typed, or the last action once you have left the text.
- A required text that is empty is shown, and the file keeps its last right version until you fill it.
- When another program changed the file, the page asks which version to keep. Nothing is replaced without your answer.

The page is for this machine only, and only for the address that the terminal shows: do not give it to anybody. Your browser sees your CV: its
extensions may read any page, and its **enhanced spell check**, when you turned it on, sends what you type to Google. To look at it,
open `chrome://settings/languages`.

`cv preview` makes the PDF of a CV with the Google Chrome of the machine, always in the same file, to look at it while you write.
```

In `docs/CLI.md`, replace:

```md
| `cv-skill-unknown`         | `20` | an application asks for a skill that its CV does not hold      |
```

with:

```md
| `cv-skill-unknown`         | `20` | an application asks for a skill that its CV does not hold      |
| `cv-changed-elsewhere`     | `20` | `cv edit` stops, and another program had changed the file      |
```

In `docs/ARCHITECTURE.md`, replace:

```md
| `src/testing`       | what several tests share. The program never imports it                 |                                                                                        |
```

with:

```md
| `src/editor/page`   | the page of `cv edit`: JavaScript that the browser runs as it is       | anything but types                                                                     |
| `src/testing`       | what several tests share. The program never imports it                 |                                                                                        |
```

In `docs/ARCHITECTURE.md`, replace:

```md
- **An error**: its name in `src/core/error-names.ts`. `tsc` and the tests then ask for its sentence, its scenario and its line in
```

with:

```md
- **Something in the editor**: what it does to a CV in `src/core/cv/edit`, where the tests need no browser. The page only shows what the
  program gives, and sends what the person asks. Its texts come from `src/messages`.
- **An error**: its name in `src/core/error-names.ts`. `tsc` and the tests then ask for its sentence, its scenario and its line in
```

In `README.md`, replace:

```md
**State**: the CV engine is ready. `doctor` says whether the tool is ready, `cv new` creates a CV, `cv preview` shows its PDF, and
`cv export` makes and keeps the one to send. With Claude Code, one skill finds and sorts offers, and another one adapts a CV to an
offer and writes the letter. Next: the France Travail API, the editor and the dashboard.
```

with:

```md
**State**: the CV engine is ready. `doctor` says whether the tool is ready, `cv new` creates a CV, `cv edit` changes it on its sheet, in
your browser, `cv preview` shows its PDF, and `cv export` makes and keeps the one to send. With Claude Code, one skill finds and sorts
offers, and another one adapts a CV to an offer and writes the letter. Next: the rest of the editor, the France Travail API and the
dashboard.
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/edit/calls.test.ts src/cli/run.test.ts src/cli/main.test.ts src/editor/editor.test.ts
pnpm run format
git add README.md docs/ARCHITECTURE.md docs/CLI.md eslint.config.js package.json src
pnpm run check
```

Then, for real, in an invented data folder: `cv edit web` in a terminal, a few changes in the Chrome that opens, and Ctrl+C.

- [ ] **Commit**

```
git commit -m "Write on the sheet"
```
