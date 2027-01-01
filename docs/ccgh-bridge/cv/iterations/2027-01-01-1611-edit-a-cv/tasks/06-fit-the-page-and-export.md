---
title: Fit the page and export
order: 6
issue: 96
github:
  state: closed
  pr: 102
  merged_at: 2027-01-01T17:24:57Z
  synced_at: 2027-01-01T17:29:11.812Z
---

# Fit the page and export

The editor now says while one writes whether the text fits on the page, and what else would refuse the export. One button finds the largest size
that fits, and another one exports the PDF, exactly as `cv export` does. An invisible Chrome stays open to measure: it never delays what
is being saved.

**Files**

- Create: `src/core/cv/edit/measurer.ts`, `src/editor/page/making.js`
- Modify: `src/core/browser.ts`, `src/core/cv/format.ts`, `src/core/cv/length.ts`, `src/core/cv/make-cv.ts`, `src/core/cv/edit/calls.ts`,
  `src/core/cv/edit/view.ts`, `src/adapters/chrome.ts`, `src/testing/browser.ts`, `src/messages/en.ts`, `src/cli/edit.ts`,
  `src/cli/main.ts`, `src/editor/page/index.html`, `src/editor/page/editor.css`, `src/editor/page/editor.js`, `src/editor/page/sheet.js`,
  `README.md`, `docs/CLI.md`
- Test: `src/core/cv/edit/measurer.test.ts`, `src/core/cv/length.test.ts`, `src/core/cv/edit/calls.test.ts`, `src/cli/run.test.ts`, `src/editor/editor.test.ts`

**Interfaces**

- Consumes: `checkLength(sheet, scale, area)` and `Fit` of `src/core/cv/length.ts`; `exportContent(cv, origin, exporter)` of
  `src/core/cv/export-cv.ts`; `finishCv(draft)` of `src/core/cv/edit/change-cv.ts`; `session.finished()`; `editorCalls`, `View`, `Opening`
  and `EditorWords`; in the page, `call(name, body)` of `program.js`, `byId` and `button` of `elements.js`, and `ask` of `editor.js`.
- Produces, in `src/core/cv/edit/measurer.ts`: `openMeasurer(theme, openBrowser): Promise<Measurer | null>`, where `Measurer` holds
  `check(cv)`, `fit(cv)` and `close()`.
- Produces: `close()` in `Sheet` of `src/core/browser.ts`; `findFit` in `src/core/cv/length.ts`; `checkCharacters(page, theme)` in
  `src/core/cv/make-cv.ts`; `largestScale` in `src/core/cv/format.ts`; `openChrome(channel, stopsWithProgram)`.
- Produces, in `src/core/cv/edit/calls.ts`: the calls `measure`, `fit` and `export`. `Editor` also takes `measurer`, `exportCv`,
  `describePage` and `describeExport`.

- [ ] **Write the failing test**

Create `src/core/cv/edit/measurer.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { inventedBrowser } from "../../../testing/browser.ts";
import { inventedFont, inventedTheme } from "../../../testing/theme.ts";
import type { OpenBrowser } from "../../browser.ts";
import { readTheme } from "../../theme/theme.ts";
import { exampleCv } from "../example.ts";
import { openMeasurer } from "./measurer.ts";

const font = inventedFont({ characters: JSON.stringify(exampleCv) });
const loaded = readTheme(inventedTheme({ "fonts/regular.ttf": font }));
assert.ok(loaded.ok);
const theme = loaded.value;

async function measurerOf(openBrowser: OpenBrowser) {
  const measurer = await openMeasurer(theme, openBrowser);
  assert.ok(measurer);
  return measurer;
}

test("a CV is checked with the rules of the export", async () => {
  const right = await measurerOf(inventedBrowser());
  assert.equal(await right.check(exampleCv), null);
  const long = await measurerOf(inventedBrowser({ height: 900 }));
  assert.equal((await long.check(exampleCv))?.name, "cv-too-long");
  const basics = { ...exampleCv.basics, label: "\u4f60" };
  assert.deepEqual(await right.check({ ...exampleCv, basics }), {
    ...{ name: "cv-character-unsupported", fields: ["basics.label"] },
  });
});

test("the size that fits is the largest one, up to 100 %", async () => {
  const long = await measurerOf(inventedBrowser({ height: 900 }));
  const fit = await long.fit(exampleCv);
  assert.ok(fit);
  assert.equal(await long.check({ ...exampleCv, scale: fit.scale }), null);
  const above = Math.round(fit.scale * 100 + 1) / 100;
  assert.notEqual(await long.check({ ...exampleCv, scale: above }), null);

  const short = await measurerOf(inventedBrowser({ height: 300 }));
  assert.equal((await short.fit({ ...exampleCv, scale: 0.8 }))?.scale, 1);
  const endless = await measurerOf(inventedBrowser({ height: 5000 }));
  assert.equal(await endless.fit(exampleCv), null);
});

test("the browser stays open, each sheet is closed, and another browser takes over", async () => {
  const log: string[] = [];
  let isLost = false;
  const open = inventedBrowser({ log });
  const measurer = await measurerOf(async () => {
    log.push("browser");
    const browser = await open();
    assert.ok(browser);
    return {
      ...browser,
      open: async (html) => {
        if (isLost) {
          isLost = false;
          throw new Error("lost");
        }
        const sheet = await browser.open(html);
        return {
          ...sheet,
          close: () => {
            log.push("closed");
            return Promise.resolve();
          },
        };
      },
    };
  });
  await measurer.check(exampleCv);
  await measurer.check(exampleCv);
  assert.deepEqual(log.splice(0), [
    ...["browser", "open", "closed", "open", "closed"],
  ]);
  isLost = true;
  assert.equal(await measurer.check(exampleCv), null);
  assert.deepEqual(log.splice(0), ["close", "browser", "open", "closed"]);
  await measurer.close();
  assert.deepEqual(log, ["close"]);
});

test("nothing is measured without a browser", async () => {
  assert.equal(await openMeasurer(theme, () => Promise.resolve(null)), null);
});
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
async function opened() {
  const disk = memoryDisk({ [path]: JSON.stringify(exampleCv) });
```

with:

```ts
async function opened(openBrowser = inventedBrowser()) {
  const measurer = await openMeasurer(theme, openBrowser);
  assert.ok(measurer);
  const exported: Cv[] = [];
  const disk = memoryDisk({ [path]: JSON.stringify(exampleCv) });
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
    describe: ({ name }) => `About ${name}`,
  });
  const ask = async (name: string, body: unknown = {}) =>
    (await calls[name]?.(body)) as View;
  return { disk, ask };
}
```

with:

```ts
    describe: ({ name }) => `About ${name}`,
    measurer,
    exportCv: (cv) => {
      exported.push(cv);
      return Promise.resolve(succeed("/data/exports/CV.pdf"));
    },
    describePage: (problem) => `Page: ${problem?.name ?? "right"}`,
    describeExport: (file) => `Exported: ${file}`,
  });
  const ask = async (name: string, body: unknown = {}) =>
    (await calls[name]?.(body)) as View;
  const report = async (name: string) =>
    ((await calls[name]?.({})) as { report: Report | null }).report;
  return { disk, ask, report, exported };
}
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
import { plainKeys, type Opening, type View } from "./view.ts";
```

with:

```ts
import { plainKeys, type Opening, type Report, type View } from "./view.ts";
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
import { memoryDisk } from "../../../testing/memory-disk.ts";
```

with:

```ts
import { inventedBrowser } from "../../../testing/browser.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
import { inventedTheme } from "../../../testing/theme.ts";
```

with:

```ts
import { inventedFont, inventedTheme } from "../../../testing/theme.ts";
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
const loaded = readTheme(inventedTheme());
```

with:

```ts
const font = inventedFont({ characters: JSON.stringify(exampleCv) });
const loaded = readTheme(inventedTheme({ "fonts/regular.ttf": font }));
```

In `src/core/cv/length.test.ts`, replace:

```ts
    print: () => Promise.reject(new Error("nothing is printed here")),
```

with:

```ts
    print: () => Promise.reject(new Error("nothing is printed here")),
    close: () => Promise.resolve(),
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
import { readTheme } from "../../theme/theme.ts";
```

with:

```ts
import { succeed } from "../../result.ts";
import { readTheme } from "../../theme/theme.ts";
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
import { exampleCv } from "../example.ts";
```

with:

```ts
import { exampleCv } from "../example.ts";
import type { Cv } from "../format.ts";
```

In `src/core/cv/edit/calls.test.ts`, replace:

```ts
import { openSession } from "./session.ts";
```

with:

```ts
import { openMeasurer } from "./measurer.ts";
import { openSession } from "./session.ts";
```

In `src/core/cv/edit/calls.test.ts`, add at the end:

```ts
test("the page is measured, and put at the size that fits", async () => {
  const { ask, report } = await opened(inventedBrowser({ height: 900 }));
  assert.deepEqual(await report("measure"), {
    ...{ isRight: false, message: "Page: cv-too-long", fields: [] },
  });
  const fitted = await ask("fit");
  assert.ok(fitted.cv.scale < 1);
  assert.deepEqual(await report("measure"), {
    ...{ isRight: true, message: "Page: right", fields: [] },
  });
  assert.equal((await ask("undo")).cv.scale, 1);
});

test("a text that no size makes fit is left as it is", async () => {
  const { ask } = await opened(inventedBrowser({ height: 5000 }));
  const view = await ask("fit");
  assert.deepEqual([view.cv, view.revision], [exampleCv, 0]);
});

test("only what the file holds is exported", async () => {
  const { ask, report, exported } = await opened();
  await ask("change", label("Tester", 0));
  assert.deepEqual(await report("export"), {
    ...{ isRight: true, message: "Exported: /data/exports/CV.pdf", fields: [] },
  });
  assert.deepEqual(
    exported.map((it) => it.basics.label),
    ["Tester"],
  );
  await ask("change", label("", 1));
  assert.equal(await report("measure"), null);
  assert.deepEqual(await report("export"), {
    ...{ isRight: false, message: "About cv-invalid" },
    fields: ["basics.label"],
  });
  assert.equal(exported.length, 1);
});
```

In `src/cli/run.test.ts`, replace:

```ts
    folder: "/tool/page",
```

with:

```ts
    folder: "/tool/page",
    openBrowser: inventedBrowser(),
```

In `src/cli/run.test.ts`, replace:

```ts
test("cv edit opens nothing for a CV or a theme that it cannot read", async () => {
```

with:

```ts
test("an export made from the editor is the one of cv export", async () => {
  const filesAfter = async (args: string[], changes: Partial<Ports> = {}) => {
    const disk = memoryDisk({
      ...themeIn("/tool/theme"),
      "/data/cvs/web.json": web().web,
    });
    const outcome = await run(args, machineWith({}, { ...changes, disk }));
    assert.equal(outcome.exitCode, exitCodes.ok, outcome.stderr);
    return [...disk.files].filter(([path]) => path.includes("/exports/"));
  };
  const editor = editorWith((ask) => ask("export", {}));
  const exported = await filesAfter(["cv", "export", "web"]);
  assert.equal(exported.length, 3);
  assert.deepEqual(await filesAfter(["cv", "edit", "web"], { editor }), exported);
});

test("cv edit opens nothing without Chrome, and closes its own at the end", async () => {
  const said: string[] = [];
  const none = { openBrowser: () => Promise.resolve(null) };
  const without = { ...editorWith(() => undefined, said), ...none };
  const ports = machineWith(web(), { editor: without });
  const { exitCode, stderr } = await run(["cv", "edit", "web"], ports);
  assert.equal(exitCode, exitCodes.problemFound);
  assert.match(stderr, /Google Chrome/u);
  assert.deepEqual(said, []);

  const log: string[] = [];
  const editor = { ...editorWith(), openBrowser: inventedBrowser({ log }) };
  await run(["cv", "edit", "web"], machineWith(web(), { editor }));
  assert.deepEqual(log, ["close"]);
});

test("cv edit opens nothing for a CV or a theme that it cannot read", async () => {
```

In `src/editor/editor.test.ts`, replace:

```ts
after(() => chrome.close());
```

with:

```ts
after(() => chrome.close());
const engine = await openChrome();
assert.ok(engine);
after(() => engine.close());
/** One engine for all the tests: none of them closes it. */
const openEngine = () =>
  Promise.resolve({ ...engine, close: () => Promise.resolve() });
```

In `src/editor/editor.test.ts`, replace:

```ts
    ...{ session: session.value, theme, words, describe: editProblem },
  });
```

with:

```ts
    ...{ session: session.value, theme, words, describe: editProblem },
    measurer: (await openMeasurer(theme, openEngine)) ?? assert.fail(),
    exportCv: () => Promise.resolve(succeed("/data/exports/CV.pdf")),
    describePage: pageReport,
    describeExport: exportReport,
  });
```

In `src/editor/editor.test.ts`, replace:

```ts
import { openSession } from "../core/cv/edit/session.ts";
```

with:

```ts
import { openMeasurer } from "../core/cv/edit/measurer.ts";
import { openSession } from "../core/cv/edit/session.ts";
```

In `src/editor/editor.test.ts`, replace:

```ts
import { editorWords as words, editProblem } from "../messages/en.ts";
```

with:

```ts
import { succeed } from "../core/result.ts";
import {
  editorWords as words,
  editProblem,
  exportReport,
  pageReport,
} from "../messages/en.ts";
```

In `src/editor/editor.test.ts`, replace:

```ts
  const { page } = await edit(t, cv);
  const engine = await openChrome();
  assert.ok(engine);
  t.after(() => engine.close());
```

with:

```ts
  const { page } = await edit(t, cv);
```

In `src/editor/editor.test.ts`, add at the end:

```ts
test("the page says whether the text fits, and one button makes it fit", async (t) => {
  const lines = Array.from({ length: 20 }, (_, it) => `Line ${String(it)}`);
  const other = { type: "other", title: "Other", lines } as const;
  const sections = exampleCv.sections.map((it) =>
    it.type === "other" ? { ...other, lines: [...lines] } : it,
  );
  const { page, saved } = await edit(t, { ...exampleCv, sections });
  const says = (text: string) =>
    page.locator("#length", { hasText: text }).waitFor({ timeout: 8000 });
  await says("does not fit");
  await page.click("#fit");
  await says(pageReport(null));
  assert.ok(saved().scale < 1);
  assert.equal(
    await page.locator("#percent").innerText(),
    `${String(Math.round(saved().scale * 100))} %`,
  );
});

test("the size changes by one hundredth, and Undo brings it back", async (t) => {
  const { page, saved } = await edit(t);
  await page.locator("#size").focus();
  await page.keyboard.press("ArrowLeft");
  await until(() => saved().scale === 0.99, "smaller");
  await page.click("#undo");
  await until(() => saved().scale === 1, "back");
  await page.locator("#percent", { hasText: "100 %" }).waitFor();
});

test("the export says where the PDF is, or what is wrong", async (t) => {
  const { page, text, state } = await edit(t);
  const exported = page.locator("#exported");
  await page.click("#export");
  await exported.getByText("/data/exports/CV.pdf").waitFor();
  await text("basics.label").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.click("#export");
  await exported.getByRole("button", { name: nameOf("label") }).click();
  await page.keyboard.type("Tester");
  await state(words.saved);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/edit/measurer.test.ts src/core/cv/edit/calls.test.ts src/cli/run.test.ts src/editor/editor.test.ts
```

Expected: the files that import `measurer.ts` fail because it does not exist, and the two new tests of `run.test.ts` because nothing is
exported and no browser is opened.

- [ ] **Write the implementation**

Create `src/core/cv/edit/measurer.ts`:

```ts
import type { OpenBrowser, Sheet } from "../../browser.ts";
import type { Theme } from "../../theme/theme.ts";
import type { Cv } from "../format.ts";
import { checkLength, findFit, type Fit } from "../length.ts";
import { checkCharacters } from "../make-cv.ts";
import { writePage } from "../page.ts";
import type { MakingProblem } from "../problems.ts";

/** Measures a CV as the export does, again and again. */
export interface Measurer {
  /** What would refuse the export, or null. */
  readonly check: (cv: Cv) => Promise<MakingProblem | null>;
  /** The largest size that fits, 100 % at most, or null when the text has to be shortened. */
  readonly fit: (cv: Cv) => Promise<Fit | null>;
  readonly close: () => Promise<void>;
}

/** Keeps a browser open, or gives null when there is none. */
export async function openMeasurer(
  theme: Theme,
  openBrowser: OpenBrowser,
): Promise<Measurer | null> {
  const first = await openBrowser();
  if (first === null) return null;
  let browser = first;
  let last: Promise<unknown> = Promise.resolve();

  async function open(html: string): Promise<Sheet> {
    try {
      return await browser.open(html);
    } catch {
      // It has stopped: another one takes its place.
      await browser.close();
      const next = await openBrowser();
      if (next === null) throw new Error("the browser is no longer there");
      browser = next;
      return await browser.open(html);
    }
  }

  /** One sheet at a time. */
  function withSheet<T>(cv: Cv, use: (sheet: Sheet) => Promise<T>): Promise<T> {
    const result = last.then(async () => {
      const sheet = await open(writePage(cv, theme).html);
      try {
        return await use(sheet);
      } finally {
        await sheet.close();
      }
    });
    last = result.catch(() => undefined);
    return result;
  }

  return {
    check: async (cv) =>
      checkCharacters(writePage(cv, theme), theme) ??
      (await withSheet(cv, (it) => checkLength(it, cv.scale, theme.area))),
    fit: (cv) => withSheet(cv, (it) => findFit(it, 1.01, theme.area)),
    close: async () => {
      await last;
      await browser.close();
    },
  };
}
```

In `src/core/browser.ts`, replace:

```ts
  readonly print: (scale: number) => Promise<Uint8Array>;
```

with:

```ts
  readonly print: (scale: number) => Promise<Uint8Array>;
  /** Closing the browser does it too. */
  readonly close: () => Promise<void>;
```

In `src/testing/browser.ts`, replace:

```ts
            return Promise.resolve(new TextEncoder().encode(html));
          },
```

with:

```ts
            return Promise.resolve(new TextEncoder().encode(html));
          },
          close: () => Promise.resolve(),
```

In `src/adapters/chrome.ts`, replace:

```ts
 * instead: the page could change without a word.
 */
export async function openChrome(channel = "chrome"): Promise<Browser | null> {
  const browser = await launch(channel);
```

with:

```ts
 * instead: the page could change without a word. Ctrl+C stops it and the whole program at once, unless
 * `stopsWithProgram` is false: whoever opens it then closes it.
 */
export async function openChrome(
  channel = "chrome",
  stopsWithProgram = true,
): Promise<Browser | null> {
  const browser = await launch(channel, stopsWithProgram);
```

In `src/adapters/chrome.ts`, replace:

```ts
async function launch(channel: string): Promise<RunningBrowser | null> {
```

with:

```ts
async function launch(
  channel: string,
  handlesSignals: boolean,
): Promise<RunningBrowser | null> {
```

In `src/adapters/chrome.ts`, replace:

```ts
    return await chromium.launch({ channel, chromiumSandbox: true });
```

with:

```ts
    return await chromium.launch({
      ...{ channel, chromiumSandbox: true },
      handleSIGINT: handlesSignals,
      handleSIGTERM: handlesSignals,
      handleSIGHUP: handlesSignals,
    });
```

In `src/adapters/chrome.ts`, replace:

```ts
    print: (scale) => print(page, scale),
```

with:

```ts
    print: (scale) => print(page, scale),
    close: () => context.close(),
```

In `src/core/cv/format.ts`, replace:

```ts
export const smallestScale = 0.5;
```

with:

```ts
export const smallestScale = 0.5;
export const largestScale = 1.5;
```

In `src/core/cv/format.ts`, replace:

```ts
  scale: z.number().min(smallestScale).max(1.5).default(1),
```

with:

```ts
  scale: z.number().min(smallestScale).max(largestScale).default(1),
```

In `src/core/cv/length.ts`, replace:

```ts
/** One scale after the other, downwards: a text that wraps does not shrink evenly. */
async function findFit(
```

with:

```ts
/**
 * The largest scale under `from` that would do. One after the other, downwards: a text that wraps
 * does not shrink evenly.
 */
export async function findFit(
```

In `src/core/cv/make-cv.ts`, replace:

```ts
  const fields = findUnsupported(page.texts, theme.fonts);
  if (fields.length > 0) {
    return fail({ name: "cv-character-unsupported", fields });
  }
```

with:

```ts
  const unsupported = checkCharacters(page, theme);
  if (unsupported !== null) return fail(unsupported);
```

In `src/core/cv/make-cv.ts`, replace:

```ts
/** Makes the PDF of a CV in memory. What costs nothing is checked before the browser opens. */
```

with:

```ts
/** What the fonts of the theme cannot write, or null. */
export function checkCharacters(
  page: Page,
  theme: Theme,
): MakingProblem | null {
  const fields = findUnsupported(page.texts, theme.fonts);
  return fields.length > 0
    ? { name: "cv-character-unsupported", fields }
    : null;
}

/** Makes the PDF of a CV in memory. What costs nothing is checked before the browser opens. */
```

In `src/core/cv/make-cv.ts`, replace:

```ts
import { writePage } from "./page.ts";
```

with:

```ts
import { writePage, type Page } from "./page.ts";
```

In `src/core/cv/edit/view.ts`, replace:

```ts
/** What the page receives once, when it opens. */
```

with:

```ts
/** What the page says of the length, or of an export. */
export interface Report {
  readonly isRight: boolean;
  readonly message: string;
  /** The fields to put right. */
  readonly fields: readonly string[];
}

/** What the page receives once, when it opens. */
```

In `src/core/cv/edit/view.ts`, replace:

```ts
  readonly panelFields: readonly string[];
```

with:

```ts
  readonly panelFields: readonly string[];
  readonly scales: { readonly smallest: number; readonly largest: number };
```

In `src/core/cv/edit/view.ts`, replace:

```ts
  readonly document: string;
```

with:

```ts
  readonly document: string;
  readonly page: string;
  readonly size: string;
  readonly fit: string;
  readonly export: string;
  readonly exporting: string;
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
  /** The sentence of a problem. */
  readonly describe: (problem: EditProblem) => string;
}
```

with:

```ts
  /** The sentence of a problem. */
  readonly describe: (problem: EditProblem) => string;
  readonly measurer: Measurer;
  /** Gives the path of the PDF. */
  readonly exportCv: (cv: Cv) => Promise<Result<string, MakingProblem>>;
  /** What the page says of what would refuse the export, or of nothing. */
  readonly describePage: (problem: MakingProblem | null) => string;
  readonly describeExport: (path: string) => string;
}
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
  words,
  describe,
}: Editor): Calls {
```

with:

```ts
  words,
  describe,
  measurer,
  exportCv,
  describePage,
  describeExport,
}: Editor): Calls {
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
      fields: "fields" in problem ? problem.fields : [],
      canTake: "refused" in problem && problem.refused === null,
    };
  }
```

with:

```ts
      fields: fieldsOf(problem),
      canTake: "refused" in problem && problem.refused === null,
    };
  }

  const reportOf = (problem: MakingProblem | null): Report => ({
    isRight: problem === null,
    message: describePage(problem),
    fields: fieldsOf(problem),
  });

  /** What an export would do with the draft. */
  async function measure(): Promise<Report | null> {
    const cv = finishCv(session.state().cv);
    return cv.ok ? reportOf(await measurer.check(cv.value)) : null;
  }

  async function exportFile(): Promise<Report> {
    const cv = await session.finished();
    if (!cv.ok) {
      const { message, fields } = show(cv.problem);
      return { isRight: false, message, fields };
    }
    const exported = await exportCv(cv.value);
    return exported.ok
      ? { ...reportOf(null), message: describeExport(exported.value) }
      : reportOf(exported.problem);
  }
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
        ...{ contactTypes, sectionTypes },
      };
```

with:

```ts
        ...{ contactTypes, sectionTypes },
        scales: { smallest: smallestScale, largest: largestScale },
      };
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
    undo: after(session.undo),
```

with:

```ts
    measure: async () => ({ report: await measure() }),
    fit: async () => {
      const { cv: draft, revision } = session.state();
      const cv = finishCv(draft);
      const fit = cv.ok ? await measurer.fit(cv.value) : null;
      // The page already says what has to be done first.
      if (fit === null) return view();
      const change = { do: "set", field: "scale", value: fit.scale } as const;
      return view(await session.change(change, revision));
    },
    export: async () => ({ report: await exportFile() }),
    undo: after(session.undo),
```

In `src/core/cv/edit/calls.ts`, add at the end:

```ts
function fieldsOf(problem: EditProblem | MakingProblem | null) {
  return problem !== null && "fields" in problem ? problem.fields : [];
}
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
import type { Theme } from "../../theme/theme.ts";
import { contactTypes } from "../format.ts";
import { writeEditedPage } from "../page.ts";
import { sectionTypes } from "./blanks.ts";
import { changeFormat } from "./change-cv.ts";
import { itemFields, panelFields } from "./item-fields.ts";
```

with:

```ts
import type { Result } from "../../result.ts";
import type { Theme } from "../../theme/theme.ts";
import {
  contactTypes,
  largestScale,
  smallestScale,
  type Cv,
} from "../format.ts";
import { writeEditedPage } from "../page.ts";
import type { MakingProblem } from "../problems.ts";
import { sectionTypes } from "./blanks.ts";
import { changeFormat, finishCv } from "./change-cv.ts";
import { itemFields, panelFields } from "./item-fields.ts";
import type { Measurer } from "./measurer.ts";
```

In `src/core/cv/edit/calls.ts`, replace:

```ts
  type Opening,
```

with:

```ts
  type Opening,
  type Report,
```

In `src/messages/en.ts`, replace:

```ts
/** What the page of the editor shows. */
```

with:

```ts
/** What the page says of the length of the CV, and of what else would refuse the export. */
export function pageReport(problem: MakingProblem | null): string {
  if (problem === null) return "The text fits on the page.";
  switch (problem.name) {
    case "cv-too-long": {
      if (problem.fit === null) {
        return "The text does not fit on the page, and no size that can be read makes it fit. Shorten it.";
      }
      const percent = String(Math.round(problem.fit.scale * 100));
      return `The text does not fit on the page. It would at ${percent} %.`;
    }
    case "cv-character-unsupported":
      return errorMessages[problem.name];
    default:
      return problemReport(problem);
  }
}

export function exportReport(path: string): string {
  return `Exported: ${path}`;
}

/** What the page of the editor shows. */
```

In `src/messages/en.ts`, replace:

```ts
  document: "The CV",
```

with:

```ts
  document: "The CV",
  page: "The page",
  size: "Size",
  fit: "Fit to one page",
  export: "Export the PDF",
  exporting: "Exporting...",
```

In `src/messages/en.ts`, replace:

```ts
import { smallestPoints } from "../core/cv/length.ts";
```

with:

```ts
import { smallestPoints } from "../core/cv/length.ts";
import type { MakingProblem } from "../core/cv/problems.ts";
```

In `src/cli/edit.ts`, replace:

```ts
  readonly servePage: ServePage;
```

with:

```ts
  readonly servePage: ServePage;
  /** The browser that measures and exports. Ctrl+C does not stop it: the command closes it. */
  readonly openBrowser: OpenBrowser;
```

In `src/cli/edit.ts`, replace:

```ts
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
```

with:

```ts
    const { folder, servePage, openPage, untilStopped, say } = ports.editor;
    const { openBrowser } = ports.editor;
    const measurer = await openMeasurer(theme.value, openBrowser);
    if (measurer === null) {
      return problemOutcome({ name: "browser-not-found" }, false);
    }
    try {
      const origin = { name, source: { cv: name }, files: [] };
      const calls = editorCalls({
        ...{ session, theme: theme.value, words: editorWords, measurer },
        exportCv: (cv) => exportContent(cv, origin, { ...store, openBrowser }),
        describe: editProblem,
        describePage: pageReport,
        describeExport: exportReport,
      });
      const server = await servePage({ folder, calls });
      say(editing(name, server.address));
      openPage(server.address);
      await untilStopped();
      await server.close();
    } finally {
      await measurer.close();
    }
    const finished = await session.finished();
```

In `src/cli/edit.ts`, replace:

```ts
import { editorCalls } from "../core/cv/edit/calls.ts";
import type { ServePage } from "../core/cv/edit/page-server.ts";
import { openSession } from "../core/cv/edit/session.ts";
import { loadThemeOf } from "../core/cv/make-cv.ts";
import { allSaved, editing, editorWords, editProblem } from "../messages/en.ts";
```

with:

```ts
import type { OpenBrowser } from "../core/browser.ts";
import { editorCalls } from "../core/cv/edit/calls.ts";
import { openMeasurer } from "../core/cv/edit/measurer.ts";
import type { ServePage } from "../core/cv/edit/page-server.ts";
import { openSession } from "../core/cv/edit/session.ts";
import { exportContent } from "../core/cv/export-cv.ts";
import { loadThemeOf } from "../core/cv/make-cv.ts";
import {
  allSaved,
  editing,
  editorWords,
  editProblem,
  exportReport,
  pageReport,
} from "../messages/en.ts";
```

In `src/cli/main.ts`, replace:

```ts
        ...{ servePage, openPage, untilStopped },
```

with:

```ts
        ...{ servePage, openPage, untilStopped },
        openBrowser: () => openChrome("chrome", false),
```

Create `src/editor/page/making.js`:

```js
import { byId } from "./elements.js";
import { call } from "./program.js";

/**
 * @typedef {import("../../core/cv/edit/view.ts").Opening} Opening
 * @typedef {import("../../core/cv/edit/view.ts").Report} Report
 * @typedef {import("../../core/cv/edit/view.ts").View} View
 */

/**
 * The size of the text, whether it fits on the page, and the export.
 *
 * @param {object} page
 * @param {Opening} page.opening
 * @param {() => View} page.viewOf
 * @param {(scale: number) => void} page.resize Shows this size on the sheet, before it is chosen.
 * @param {(scale: number) => void} page.choose
 * @param {() => void} page.fit
 * @param {() => Promise<void>} page.settle Ends once all that was written is sent.
 * @param {() => void} page.check Asks for what the editor says of the file.
 * @param {(field: string) => HTMLElement} page.buttonTo Goes to a field.
 */
export function openMaking({ opening, viewOf, buttonTo, ...orders }) {
  const { words, scales } = opening;
  const size = byId("size", HTMLInputElement);
  const percent = byId("percent", HTMLElement);
  const lengthBox = byId("length", HTMLElement);
  const exportButton = byId("export", HTMLButtonElement);
  const exportedBox = byId("exported", HTMLElement);
  /** The revision that was measured last. */
  let measured = -1;
  let isMeasuring = false;

  size.min = String(scales.smallest * 100);
  size.max = String(scales.largest * 100);

  function showPercent() {
    percent.textContent = `${size.value} %`;
  }

  /** One measure at a time, and another one when the CV changed meanwhile. Saving never waits for it. */
  async function measure() {
    const { revision } = viewOf();
    if (isMeasuring || revision === measured) return;
    isMeasuring = true;
    try {
      const report = await reportOf("measure");
      if (viewOf().revision === revision) show(lengthBox, report);
    } catch {
      // The state of the page already says that the program has stopped.
      show(lengthBox, null);
    }
    measured = revision;
    isMeasuring = false;
    await measure();
  }

  /**
   * @param {HTMLElement} box
   * @param {Report | null} report
   */
  function show(box, report) {
    if (report === null) {
      box.replaceChildren();
      return;
    }
    const message = document.createElement("p");
    message.textContent = report.message;
    box.dataset.state = report.isRight ? "right" : "wrong";
    box.replaceChildren(message, ...report.fields.map(buttonTo));
  }

  async function exportFile() {
    exportButton.disabled = true;
    show(exportedBox, { isRight: true, message: words.exporting, fields: [] });
    try {
      await orders.settle();
      show(exportedBox, await reportOf("export"));
    } catch {
      show(exportedBox, { isRight: false, message: words.failed, fields: [] });
    }
    exportButton.disabled = false;
    orders.check();
  }

  size.addEventListener("input", () => {
    showPercent();
    orders.resize(Number(size.value) / 100);
  });
  size.addEventListener("change", () => {
    orders.choose(Number(size.value) / 100);
  });
  byId("fit", HTMLButtonElement).addEventListener("click", orders.fit);
  exportButton.addEventListener("click", () => void exportFile());

  return {
    /** Once nothing is being saved. */
    draw() {
      size.value = String(Math.round(viewOf().cv.scale * 100));
      showPercent();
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

In `src/editor/page/sheet.js`, replace:

```js
    /** @param {readonly string[]} fields */
    showWrong(fields) {
```

with:

```js
    /** @param {number} scale */
    resize(scale) {
      /** @type {HTMLElement | null} */
      const shown = page.querySelector(".cv");
      shown?.style.setProperty("--cv-scale", String(scale));
      fitFrame();
    },

    /** @param {readonly string[]} fields */
    showWrong(fields) {
```

In `src/editor/page/editor.js`, replace:

```js
import { openItems } from "./items.js";
```

with:

```js
import { openItems } from "./items.js";
import { openMaking } from "./making.js";
```

In `src/editor/page/editor.js`, replace:

```js
  cvOf: () => view.cv,
});
```

with:

```js
  cvOf: () => view.cv,
});
const making = openMaking({
  ...{ opening, buttonTo, check: orders.save },
  viewOf: () => view,
  resize: (scale) => {
    sheet.resize(scale);
  },
  choose: (value) => {
    orders.change({ do: "set", field: "scale", value }, {});
  },
  fit: () => {
    void ask("fit", undefined, { draws: true });
  },
  settle: () => {
    sheet.flush();
    return last;
  },
});
```

In `src/editor/page/editor.js`, replace:

```js
  if (asked > 0) return;
  if (problem === null) showState("right", words.saved);
```

with:

```js
  if (asked > 0) return;
  making.draw();
  if (problem === null) showState("right", words.saved);
```

In `src/editor/page/editor.js`, replace:

```js
    const show = () => {
      if (!sheet.focus(field)) items.focus(field);
    };
    row.append(button(nameOf(field), show));
```

with:

```js
    row.append(buttonTo(field));
```

In `src/editor/page/editor.js`, replace:

```js
undoButton.addEventListener("click", orders.undo);
```

with:

```js
/** @param {string} field */
function buttonTo(field) {
  return button(nameOf(field), () => {
    if (!sheet.focus(field)) items.focus(field);
  });
}

undoButton.addEventListener("click", orders.undo);
```

In `src/editor/page/index.html`, replace:

```html
      <section hidden>
        <h2 data-word="selected"></h2>
```

with:

```html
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
        </div>
      </section>
      <section hidden>
        <h2 data-word="selected"></h2>
```

In `src/editor/page/editor.css`, replace:

```css
#selected .row {
```

with:

```css
#size {
  flex: 1;
  min-width: 0;
  padding: 0;
}

/* The path of a PDF is long. */
#length,
#exported {
  overflow-wrap: anywhere;
}

#length[data-state="wrong"] p,
#exported[data-state="wrong"] p {
  color: #b42318;
}

#selected .row {
```

In `docs/CLI.md`, replace:

```md
- A required text that is empty is shown, and the file keeps its last right version until you fill it.
```

with:

```md
- The panel says whether the text fits on the page, and what else would refuse the export. **Fit to one page** takes the largest size that
  does, 100 % at most.
- **Export the PDF** does the same as `cv export`, and shows the path of the file.
- A required text that is empty is shown, and the file keeps its last right version until you fill it.
```

In `README.md`, replace:

```md
offers, and another one adapts a CV to an offer and writes the letter. Next: the rest of the editor, the France Travail API and the
dashboard.
```

with:

```md
offers, and another one adapts a CV to an offer and writes the letter. Next: the applications in the editor, the France Travail API and
the dashboard.
```

In `README.md`, replace:

```md
## With Claude Code
```

with:

````md
## Edit your CV

```
node src/cli/main.ts cv new web
node src/cli/main.ts cv edit web
```

The CV opens in your Google Chrome. Click on a text and write: everything is saved on your machine as you go. Press Ctrl+C in the terminal
to stop.

**Your browser sees your CV.** Its extensions may read any page, and its enhanced spell check, when you turned it on, sends what you type
to Google: look at it in `chrome://settings/languages`.

## With Claude Code
````

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/*.test.ts src/core/cv/edit/*.test.ts src/cli/*.test.ts src/adapters/chrome.test.ts src/editor/editor.test.ts
pnpm run format
git add README.md docs/CLI.md src
pnpm run check
```

Then try the whole by hand in a visible Chrome, in an invented data folder, with the CV of an invented person: write, move, add, change the
size, export, open the PDF, then Ctrl+C. Look at the running programs: no Chrome of the tool may be left.

- [ ] **Commit**

```
git commit -m "Fit the page and export from the editor"
```
