---
title: Make the PDF with Chrome
order: 7
issue: 39
github:
  state: closed
  pr: 50
  merged_at: 2026-12-30T16:49:29Z
  synced_at: 2026-12-30T19:40:46.973Z
---

# Make the PDF with Chrome

The installed Chrome measures the page, then prints it. It receives no JavaScript of the page and nothing from the network: Playwright
blocks every request. The engine decides from the measures: a text that leaves its area, or a running text smaller than 7.2 pt, stops
everything, with the largest scale that would fit when there is one. No command uses it yet.

This task needs Google Chrome on the machine, and so does CI: the images `ubuntu-latest` of GitHub hold it.

**Files**

- Create: `src/core/browser.ts`, `src/core/cv/length.ts`, `src/adapters/chrome.ts`
- Modify: `src/core/cv/format.ts`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `README.md`, `docs/ARCHITECTURE.md`
- Test: `src/core/cv/length.test.ts`, `src/adapters/chrome.test.ts`

**Interfaces**

- Consumes: `writePage(cv, theme)`; `Area` of `src/core/theme/manifest.ts`; `exampleCv`; `loadDefaultTheme()` of
  `src/testing/default-theme.ts`; the class `cv-line`, which every line of running text bears.
- Produces:
  - `Browser { version, open(html), close() }`, `Sheet { measure(scale), print(scale) }` and `TextBox`, the port
  - `checkLength(sheet, scale, area): Promise<LengthProblem | null>`, where `LengthProblem` is `cv-too-long` with `fit`, or
    `cv-text-too-small` with `points`
  - `openChrome(channel?): Promise<Browser | null>`, `null` when it is not installed

- [ ] **Write the failing test**

First the dependency that the owner approved, at its exact version ([decision 004](../../../../app/decisions/004-the-first-dependencies-at-run-time.md)):

```
pnpm add --save-exact playwright-core@1.66.1
```

Create `src/core/cv/length.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Sheet, TextBox } from "../browser.ts";
import type { Area } from "../theme/manifest.ts";
import { checkLength } from "./length.ts";

const area: Area = { left: 40, right: 500, top: 30, bottom: [[0, 800]] };

const box = (changes: Partial<TextBox> = {}): TextBox => ({
  ...{ left: 50, right: 100, top: 100, bottom: 110 },
  ...{ size: 10, running: true },
  ...changes,
});

/** A page whose texts depend on the scale. */
function sheet(measure: (scale: number) => TextBox[]): Sheet {
  return {
    measure: (scale) => Promise.resolve(measure(scale)),
    print: () => Promise.reject(new Error("nothing is printed here")),
  };
}

/** A running text of 10 pt at the scale 1, which ends at this height. */
const growing = (height: number) =>
  sheet((scale) => [box({ bottom: height * scale, size: 10 * scale })]);

test("a text that fits is accepted", async () => {
  assert.equal(await checkLength(growing(800), 1, area), null);
});

test("a text that fits once reduced gives the largest scale, and its size", async () => {
  assert.deepEqual(await checkLength(growing(900), 1, area), {
    name: "cv-too-long",
    fit: { scale: 0.88, points: 8.8 },
  });
});

test("a text that would have to be smaller than 7.2 pt has to be shortened", async () => {
  // 0.72 fits, 0.71 would be too small.
  assert.deepEqual(await checkLength(growing(1111), 1, area), {
    name: "cv-too-long",
    fit: { scale: 0.72, points: 7.2 },
  });
  assert.deepEqual(await checkLength(growing(1112), 1, area), {
    name: "cv-too-long",
    fit: null,
  });
});

test("a scale that gives less than 7.2 pt is refused, even when all fits", async () => {
  assert.equal(await checkLength(growing(100), 0.72, area), null);
  assert.deepEqual(await checkLength(growing(100), 0.71, area), {
    name: "cv-text-too-small",
    points: 7.1,
  });
});

test("only the running text has a smallest size, unless there is none", async () => {
  const small = box({ running: false, size: 6 });
  assert.equal(
    await checkLength(
      sheet(() => [small, box()]),
      1,
      area,
    ),
    null,
  );
  assert.deepEqual(
    await checkLength(
      sheet(() => [small]),
      1,
      area,
    ),
    { name: "cv-text-too-small", points: 6 },
  );
});

test("a text may leave its area by any side", async () => {
  for (const out of [{ left: 39 }, { right: 501 }, { top: 29 }]) {
    const problem = await checkLength(
      sheet(() => [box(), box(out)]),
      1,
      area,
    );
    assert.equal(problem?.name, "cv-too-long", JSON.stringify(out));
  }
});

test("the bottom edge is followed from point to point", async () => {
  const slope: Area = {
    ...area,
    bottom: [
      [100, 700],
      [200, 600],
      [300, 800],
    ],
  };
  const fits = async (left: number, right: number, bottom: number) =>
    (await checkLength(
      sheet(() => [box({ left, right, bottom })]),
      1,
      slope,
    )) === null;
  assert.deepEqual(
    [await fits(50, 60, 700), await fits(50, 60, 701)],
    [true, false],
  );
  assert.deepEqual(
    [await fits(110, 150, 650), await fits(110, 150, 651)],
    [true, false],
  );
  // The lowest point is between the two ends of this text.
  assert.deepEqual(
    [await fits(150, 250, 600), await fits(150, 250, 601)],
    [true, false],
  );
  assert.deepEqual(
    [await fits(400, 450, 800), await fits(400, 450, 801)],
    [true, false],
  );
});
```

Create `src/adapters/chrome.test.ts`:

```ts
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import type { Browser } from "../core/browser.ts";
import { exampleCv } from "../core/cv/example.ts";
import type { Cv } from "../core/cv/format.ts";
import { checkLength } from "../core/cv/length.ts";
import { writePage } from "../core/cv/page.ts";
import { loadDefaultTheme } from "../testing/default-theme.ts";
import { openChrome } from "./chrome.ts";

const theme = await loadDefaultTheme();
const browser = await openedChrome();
after(() => browser.close());

async function openedChrome(): Promise<Browser> {
  const chrome = await openChrome();
  assert.ok(chrome, "Google Chrome has to be installed to run the tests");
  return chrome;
}

/** The example, with this number of lines in its last section. */
const cvOf = (lines: number): Cv => ({
  ...exampleCv,
  sections: [
    ...exampleCv.sections.filter(({ type }) => type !== "other"),
    {
      type: "other",
      title: "Other",
      lines: Array.from({ length: lines }, (_, it) => `Line ${String(it)}`),
    },
  ],
});

const lengthOf = async (cv: Cv) =>
  checkLength(
    await browser.open(writePage(cv, theme).html),
    cv.scale,
    theme.area,
  );

test("Chrome gives its version, and a browser that is missing is not replaced", async () => {
  assert.match(browser.version, /^\d+\./u);
  assert.equal(await openChrome("msedge-canary"), null);
});

test("the measures are in points, and follow the scale", async () => {
  // 12 pt are 16 pixels: whole numbers are not rounded.
  const html = `<style>* { margin: 0 } p { font-size: calc(12pt * var(--cv-scale)) }</style>
    <main class="cv"><h1 style="margin: 30pt 0 0 20pt">a</h1><p class="cv-line">b<strong>c</strong></p></main>`;
  const sheet = await browser.open(html);
  const [title, line, bold] = await sheet.measure(1);
  assert.ok(title && line && bold);
  assert.ok(Math.abs(title.left - 20) < 0.1);
  assert.ok(title.top >= 30 && title.bottom < 70);
  assert.deepEqual(
    [title.running, line.running, bold.running],
    [false, true, true],
  );
  assert.deepEqual([line.size, bold.size], [12, 12]);
  assert.equal((await sheet.measure(0.75))[1]?.size, 9);
});

test("the example fits in the default theme", async () => {
  assert.equal(await lengthOf(exampleCv), null);
});

test("a CV that is a little too long fits once reduced", async () => {
  const cv = cvOf(20);
  const problem = await lengthOf(cv);
  assert.ok(problem?.name === "cv-too-long" && problem.fit !== null);
  const { scale, points } = problem.fit;
  assert.ok(scale < 1 && points >= 7.2);
  assert.equal(await lengthOf({ ...cv, scale }), null);
  const above = Math.round(scale * 100 + 1) / 100;
  assert.notEqual(await lengthOf({ ...cv, scale: above }), null);
});

test("a CV that is much too long has to be shortened", async () => {
  assert.deepEqual(await lengthOf(cvOf(80)), {
    name: "cv-too-long",
    fit: null,
  });
});

test("the print is a PDF", async () => {
  const sheet = await browser.open(writePage(exampleCv, theme).html);
  const pdf = await sheet.print(1);
  assert.equal(new TextDecoder().decode(pdf.slice(0, 5)), "%PDF-");
});

test("nothing leaves the machine, even without the other barriers", async (t) => {
  const asked: string[] = [];
  const server = createServer((request, response) => {
    asked.push(request.url ?? "");
    response.end();
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${String(port)}`;
  await fetch(`${url}/control`);
  // Not a page of the engine: it has no policy, and holds all that a theme may not.
  const sheet = await browser.open(`<!doctype html>
    <link rel="stylesheet" href="${url}/link">
    <style>@import "${url}/import"; p { background: url(${url}/background) }</style>
    <main class="cv"><p>a</p><img src="${url}/image"><iframe src="${url}/frame"></iframe>
    <script>fetch("${url}/script"); document.querySelector("p").textContent = "changed by a script"</script></main>`);
  await sheet.print(1);
  assert.deepEqual(asked, ["/control"]);
  // "a" is alone in its paragraph: the script did not run.
  assert.equal((await sheet.measure(1)).length, 1);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/length.test.ts src/adapters/chrome.test.ts
```

Expected: both files fail with `ERR_MODULE_NOT_FOUND`.

- [ ] **Write the implementation**

Create `src/core/browser.ts`:

```ts
/** A line of text on the page, in points, from the top left corner of the page. */
export interface TextBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** The size of its letters. */
  readonly size: number;
  /** Whether it is running text, rather than a title or a label. */
  readonly running: boolean;
}

/** A page that is open. Nothing of what it asks for leaves the machine. */
export interface Sheet {
  readonly measure: (scale: number) => Promise<readonly TextBox[]>;
  /** The bytes of a PDF. */
  readonly print: (scale: number) => Promise<Uint8Array>;
}

export interface Browser {
  readonly version: string;
  readonly open: (html: string) => Promise<Sheet>;
  readonly close: () => Promise<void>;
}

/** Gives null when the browser is not installed. */
export type OpenBrowser = () => Promise<Browser | null>;
```

Create `src/core/cv/length.ts`:

```ts
import type { Sheet, TextBox } from "../browser.ts";
import type { Area } from "../theme/manifest.ts";
import { smallestScale } from "./format.ts";

/** Under this size, in points, a running text is too small to be read on paper. */
export const smallestPoints = 7.2;

export interface Fit {
  readonly scale: number;
  /** The size of the running text at this scale. */
  readonly points: number;
}

export type LengthProblem =
  /** `fit` is the largest scale that would do, or null when the text has to be shortened. */
  | { readonly name: "cv-too-long"; readonly fit: Fit | null }
  | { readonly name: "cv-text-too-small"; readonly points: number };

/** Whether every text is in its area, and large enough to be read. */
export async function checkLength(
  sheet: Sheet,
  scale: number,
  area: Area,
): Promise<LengthProblem | null> {
  const boxes = await sheet.measure(scale);
  if (!isInside(boxes, area)) {
    return { name: "cv-too-long", fit: await findFit(sheet, scale, area) };
  }
  const points = runningSize(boxes);
  return points < smallestPoints ? { name: "cv-text-too-small", points } : null;
}

/** One scale after the other, downwards: a text that wraps does not shrink evenly. */
async function findFit(
  sheet: Sheet,
  from: number,
  area: Area,
): Promise<Fit | null> {
  // In hundredths, because 0.01 cannot be added without an error.
  for (let step = Math.ceil(from * 100) - 1; step >= smallestScale * 100; step--) {
    const scale = step / 100;
    const boxes = await sheet.measure(scale);
    const points = runningSize(boxes);
    if (points < smallestPoints) return null;
    if (isInside(boxes, area)) return { scale, points };
  }
  return null;
}

/** The smallest running text, or the smallest text when none is running. */
function runningSize(boxes: readonly TextBox[]): number {
  const running = boxes.filter((it) => it.running);
  const sizes = (running.length > 0 ? running : boxes).map(({ size }) => size);
  return Math.round(Math.min(...sizes) * 100) / 100;
}

function isInside(boxes: readonly TextBox[], area: Area): boolean {
  return boxes.every(
    ({ left, right, top, bottom }) =>
      left >= area.left &&
      right <= area.right &&
      top >= area.top &&
      bottom <= lowestBottom(area.bottom, left, right),
  );
}

/** The highest place that the bottom edge reaches between two sides. */
function lowestBottom(
  edge: Area["bottom"],
  left: number,
  right: number,
): number {
  const between = edge.filter(([x]) => x > left && x < right);
  return Math.min(
    bottomAt(edge, left),
    bottomAt(edge, right),
    ...between.map(([, y]) => y),
  );
}

/** The edge is flat before its first point and after its last one. */
function bottomAt(edge: Area["bottom"], x: number): number {
  const next = edge.find((point) => point[0] >= x);
  const previous = edge.findLast((point) => point[0] < x);
  if (next === undefined) return previous?.[1] ?? 0;
  if (previous === undefined) return next[1];
  const part = (x - previous[0]) / (next[0] - previous[0]);
  return previous[1] + part * (next[1] - previous[1]);
}
```

In `src/core/cv/format.ts`, replace:

```ts
  scale: z.number().min(0.5).max(1.5).default(1),
```

with:

```ts
  scale: z.number().min(smallestScale).max(1.5).default(1),
```

In `src/core/cv/format.ts`, replace:

```ts
/** Version 1 of the format, with the names of JSON Resume where they mean the same thing. */
```

with:

```ts
export const smallestScale = 0.5;

/** Version 1 of the format, with the names of JSON Resume where they mean the same thing. */
```

Create `src/adapters/chrome.ts`:

```ts
import type { Browser as RunningBrowser, Page } from "playwright-core";
import type { Browser, Sheet, TextBox } from "../core/browser.ts";

/**
 * Opens the Google Chrome of the machine, or gives null when there is none. Never another browser
 * instead: the page could change without a word.
 */
export async function openChrome(channel = "chrome"): Promise<Browser | null> {
  const browser = await launch(channel);
  if (browser === null) return null;
  return {
    version: browser.version(),
    open: (html) => openSheet(browser, html),
    close: () => browser.close(),
  };
}

async function launch(channel: string): Promise<RunningBrowser | null> {
  // Loaded here, because most commands do not need it.
  const { chromium } = await import("playwright-core");
  try {
    return await chromium.launch({ channel, chromiumSandbox: true });
  } catch (error) {
    // Playwright gives no code to this error.
    const isMissing =
      error instanceof Error &&
      /distribution '[\w-]+' is not (?:found|supported)/u.test(error.message);
    if (isMissing) return null;
    throw error;
  }
}

async function openSheet(
  browser: RunningBrowser,
  html: string,
): Promise<Sheet> {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    offline: true,
    serviceWorkers: "block",
    // A4, in pixels.
    viewport: { width: 794, height: 1123 },
  });
  await context.route("**/*", (route) => route.abort());
  const page = await context.newPage();
  await page.emulateMedia({ media: "print" });
  await page.setContent(html);
  await page.evaluate(loadFonts);
  return {
    measure: (scale) => page.evaluate(measureTexts, scale),
    print: (scale) => print(page, scale),
  };
}

async function print(page: Page, scale: number): Promise<Uint8Array> {
  await page.evaluate(measureTexts, scale);
  return await page.pdf({
    format: "A4",
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
  });
}

/*
 * The two functions below run inside Chrome, where nothing else of this file exists. Playwright
 * runs them even though the page itself may not run anything.
 */

/** The little of a page that they use. The project does not know the types of a browser. */
declare const document: {
  readonly fonts: Iterable<{ readonly load: () => Promise<unknown> }>;
  readonly querySelector: (selector: string) => PageElement | null;
  readonly createTreeWalker: (
    root: PageElement,
    show: number,
  ) => { readonly nextNode: () => PageText | null };
  readonly createRange: () => {
    readonly selectNodeContents: (node: PageText) => void;
    readonly getClientRects: () => Iterable<
      Pick<TextBox, "left" | "right" | "top" | "bottom">
    >;
  };
};
declare const getComputedStyle: (element: PageElement) => {
  readonly fontSize: string;
};
interface PageElement {
  readonly style: {
    readonly setProperty: (name: string, value: string) => void;
  };
  readonly closest: (selector: string) => PageElement | null;
}
interface PageText {
  readonly data: string;
  readonly parentElement: PageElement | null;
}

async function loadFonts(): Promise<void> {
  await Promise.all(Array.from(document.fonts, (font) => font.load()));
}

/** Puts the page at this scale, then gives each line of each text. */
function measureTexts(scale: number): TextBox[] {
  const sheet = document.querySelector(".cv");
  if (sheet === null) throw new Error("the page holds no CV");
  sheet.style.setProperty("--cv-scale", String(scale));
  const points = (pixels: number) => pixels * 0.75;
  const onlyTexts = 4;
  const texts = document.createTreeWalker(sheet, onlyTexts);
  const boxes: TextBox[] = [];
  for (let text = texts.nextNode(); text !== null; text = texts.nextNode()) {
    const parent = text.parentElement;
    if (parent === null || text.data.trim() === "") continue;
    const size = points(Number.parseFloat(getComputedStyle(parent).fontSize));
    const running = parent.closest(".cv-line") !== null;
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const { left, right, top, bottom } of range.getClientRects()) {
      boxes.push({
        left: points(left),
        right: points(right),
        top: points(top),
        bottom: points(bottom),
        size,
        running,
      });
    }
  }
  return boxes;
}
```

The types of `playwright-core` speak of a browser, which the program does not have: `tsc` must not check them.

In `tsconfig.json`, replace:

```json
    "noEmit": true
```

with:

```json
    // The types of the packages speak of a browser, whose names the code of the project must not see.
    "skipLibCheck": true,
    "noEmit": true
```

In `README.md`, replace:

```md
You need git, [Node 26](https://nodejs.org) and pnpm 11:
```

with:

```md
You need git, [Node 26](https://nodejs.org), [Google Chrome](https://www.google.com/chrome/), which makes the PDF, and pnpm 11:
```

In `docs/ARCHITECTURE.md`, replace:

```md
They are beside the code, in `*.test.ts`. Those of `core` and `cli` invent a machine in memory. Those of the adapters and of
`main.ts` work in a temporary folder. People, companies and paths are invented.
```

with:

```md
They are beside the code, in `*.test.ts`. Those of `core` and `cli` invent a machine in memory. Those of the adapters and of
`main.ts` work in a temporary folder, and with the Google Chrome of the machine. People, companies and paths are invented.
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/length.test.ts src/adapters/chrome.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src package.json pnpm-lock.yaml tsconfig.json README.md docs/ARCHITECTURE.md
```

```
git commit -m "Make the PDF with Chrome"
```
