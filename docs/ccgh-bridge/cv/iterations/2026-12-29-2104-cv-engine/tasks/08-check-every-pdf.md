---
title: Check every PDF
order: 8
issue: 40
github:
  state: closed
  pr: 51
  merged_at: 2026-12-30T17:00:56Z
  synced_at: 2026-12-30T19:40:46.970Z
---

# Check every PDF

The engine reads each PDF again and compares it with what it wrote: one A4 page, the same text in the same order, only the fonts of the
theme, a heading for each section, no form field, nothing outside the page. Chrome and the themes are not trusted: a text that a theme
adds, hides, moves or draws is found here. The tests make real PDFs with Chrome, good and bad.

**Files**

- Create: `src/core/pdf.ts`, `src/core/cv/pdf-check.ts`, `src/adapters/pdf.ts`
- Modify: `pnpm-workspace.yaml`, `package.json`, `pnpm-lock.yaml`
- Test: `src/core/cv/pdf-check.test.ts`, `src/adapters/pdf.test.ts`

**Interfaces**

- Consumes: `Page` and `writePage(cv, theme)`; `Theme`, `readTheme(files)`; `openChrome()`; `loadDefaultTheme()`; `exampleCv`.
- Produces:
  - `PdfContent` and `ReadPdf = (bytes) => Promise<PdfContent>`, the port, and `readPdf`, its adapter
  - `checkPdf(pdf, page, fonts): PdfCheck | null`, the first check that fails: `page`, `area`, `text`, `fonts` or `tags`

- [ ] **Write the failing test**

First the dependency that the owner approved, without the drawing module that it proposes
([decision 004](../../../../app/decisions/004-the-first-dependencies-at-run-time.md)).

In `pnpm-workspace.yaml`, add at the end:

```yaml
# pdfjs-dist only draws pages with it, and its Windows binary is not signed: app/decisions/004.
ignoredOptionalDependencies:
  - "@napi-rs/canvas"
```

```
pnpm add --save-exact pdfjs-dist@6.5.438
```

Create `src/core/cv/pdf-check.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PdfContent } from "../pdf.ts";
import { checkPdf } from "./pdf-check.ts";

const page = {
  texts: [{ text: "Camille" }, { text: "Stra\u00dfe, \u0153uvre" }],
  titles: 1,
};
const fonts = [{ postScriptName: "Invented-Regular" }];

const good: PdfContent = {
  pages: [{ width: 594.96, height: 841.92 }],
  text: "Camille Stra\u00dfe, \u0153uvre",
  boxes: [{ left: 10, right: 90, top: 20, bottom: 30 }],
  fonts: [{ name: "ABCDEF+Invented-Regular", isEmbedded: true, isType3: false }],
  roles: ["Document", "H1", "H2", "P"],
  hasFields: false,
};

const check = (changes: Partial<PdfContent> = {}) =>
  checkPdf({ ...good, ...changes }, page, fonts);

test("a PDF that holds what the engine wrote is accepted", () => {
  assert.equal(check(), null);
});

test("capitals, spaces and joined letters make no difference", () => {
  assert.equal(check({ text: "CAMILLE\nSTRASSE,\u00a0\u0152UVRE" }), null);
  const joined = { texts: [{ text: "office" }], titles: 1 };
  assert.equal(checkPdf({ ...good, text: "o\ufb03ce" }, joined, fonts), null);
});

test("a text that is added, missing or moved is refused", () => {
  for (const text of [
    "Camille Stra\u00dfe, \u0153uvre more",
    "Camille",
    "Stra\u00dfe, \u0153uvre Camille",
  ]) {
    assert.equal(check({ text }), "text", text);
  }
});

test("only one page of A4 is accepted", () => {
  const [first] = good.pages;
  assert.ok(first);
  assert.equal(check({ pages: [first, first] }), "page");
  assert.equal(check({ pages: [] }), "page");
  assert.equal(check({ pages: [{ width: 612, height: 792 }] }), "page");
});

test("a text outside the page is refused, on every side", () => {
  for (const out of [{ left: -2 }, { right: 600 }, { top: -2 }, { bottom: 900 }]) {
    const boxes = good.boxes.map((box) => ({ ...box, ...out }));
    assert.equal(check({ boxes }), "area", JSON.stringify(out));
  }
});

test("a font that is not of the theme, not embedded or of Type 3 is refused", () => {
  const [font] = good.fonts;
  assert.ok(font);
  for (const wrong of [
    { name: "ABCDEF+Other-Regular" },
    { name: null },
    { isEmbedded: false },
    { isType3: true },
  ]) {
    const both: PdfContent["fonts"] = [font, { ...font, ...wrong }];
    assert.equal(check({ fonts: both }), "fonts", JSON.stringify(wrong));
  }
});

test("the tags hold each title, no figure and no form", () => {
  assert.equal(check({ roles: [] }), "tags");
  assert.equal(check({ roles: ["Document", "H1", "P"] }), "tags");
  assert.equal(check({ roles: [...good.roles, "H2"] }), "tags");
  assert.equal(check({ roles: [...good.roles, "Figure"] }), "tags");
  assert.equal(check({ roles: [...good.roles, "Form"] }), "tags");
  assert.equal(check({ hasFields: true }), "tags");
});
```

Create `src/adapters/pdf.test.ts`:

```ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, test, type TestContext } from "node:test";
import type { Browser } from "../core/browser.ts";
import { exampleCv } from "../core/cv/example.ts";
import { writePage } from "../core/cv/page.ts";
import { checkPdf } from "../core/cv/pdf-check.ts";
import type { PdfContent } from "../core/pdf.ts";
import type { Theme } from "../core/theme/theme.ts";
import { loadDefaultTheme } from "../testing/default-theme.ts";
import { openChrome } from "./chrome.ts";
import {
  gradientWarning,
  isGradientWarning,
  isStartWarning,
  readPdf,
  withoutWarnings,
} from "./pdf.ts";

const theme = await loadDefaultTheme();
const browser = await openedChrome();
after(() => browser.close());

async function openedChrome(): Promise<Browser> {
  const chrome = await openChrome();
  assert.ok(chrome, "Google Chrome has to be installed to run the tests");
  return chrome;
}

const page = writePage(exampleCv, theme);

async function pdfOf(html: string): Promise<PdfContent> {
  const sheet = await browser.open(html);
  return await readPdf(await sheet.print(1));
}

/** The example with a theme that no reading has checked: the PDF has to be enough to refuse it. */
async function checkWith(changes: Partial<Theme>) {
  const { html } = writePage(exampleCv, { ...theme, ...changes });
  return checkPdf(await pdfOf(html), page, theme.fonts);
}

const styled = (css: string) => checkWith({ style: `${theme.style}\n${css}` });

test("the default theme passes every check", async () => {
  assert.equal(await checkWith({}), null);
});

test("the text is in the order of the engine, with the dates beside what they date", async () => {
  const { text } = await pdfOf(page.html);
  const flat = text.replace(/\s+/gu, "");
  assert.equal(
    flat,
    page.texts.map((it) => it.text.replace(/\s+/gu, "")).join(""),
  );
  assert.ok(flat.includes("2023-2026Fullstackdeveloper"));
  assert.ok(flat.includes("2020-2023Webdeveloper"));
});

test("a hostile text is in the PDF as it was written", async () => {
  const hostile = `</p><script>document.body.remove()</script> & **bold** <b>`;
  const hostilePage = writePage(
    {
      ...exampleCv,
      sections: [{ type: "other", title: "Other", lines: [hostile] }],
    },
    theme,
  );
  const pdf = await pdfOf(hostilePage.html);
  assert.ok(pdf.text.includes("<script>document.body.remove()</script>"));
  assert.equal(checkPdf(pdf, hostilePage, theme.fonts), null);
});

test("the drawings and the icons change neither the text nor the tags", async () => {
  const icons = Object.fromEntries(
    Object.keys(theme.icons).map((type) => [type, ""]),
  ) as Record<keyof Theme["icons"], string>;
  const bare = writePage(exampleCv, { ...theme, drawings: [], icons });
  const [withAll, without] = [await pdfOf(page.html), await pdfOf(bare.html)];
  assert.equal(withAll.text, without.text);
  assert.deepEqual(withAll.roles, without.roles);
  assert.ok(withAll.roles.includes("H1"));
});

test("a text that the style sheet adds, hides or moves is refused", async () => {
  assert.equal(await styled('.cv-label::after { content: "more" }'), "text");
  assert.equal(await styled(".cv-label { display: none }"), "text");
  assert.equal(await styled(".cv-label { position: static }"), "text");
});

test("a text in a drawing is refused", async () => {
  const svg =
    '<svg aria-hidden="true" viewBox="0 0 210 297"><text x="20" y="200" font-size="5">more</text></svg>';
  const drawings = [{ place: "page", of: null, svg }] as const;
  assert.equal(await checkWith({ drawings }), "text");
});

test("another font, a text outside the page and a second page are refused", async () => {
  assert.equal(await styled(".cv-label { font-family: serif }"), "fonts");
  // Chrome leaves out what is wholly outside: here, a part of the text still shows.
  assert.equal(await styled(".cv-label { left: -20mm }"), "area");
  assert.equal(await styled(".cv { height: 400mm }"), "page");
});

test("a form field is seen", async () => {
  const { roles, hasFields } = await pdfOf(
    '<main class="cv"><p>a</p><input value="b"></main>',
  );
  assert.ok(roles.includes("Form") || hasFields);
});

/** What is written with console.warn from now on, which no longer reaches the output. */
function warningsOf(t: TestContext): unknown[] {
  const shown: unknown[] = [];
  t.mock.method(console, "warn", (message: unknown) => {
    shown.push(message);
  });
  return shown;
}

test("a gradient with transparency passes every check, with the same text and no warning", async (t) => {
  const style = `${theme.style}\n.cv { background: linear-gradient(#0000, #00f) }`;
  const { html } = writePage(exampleCv, { ...theme, style });
  const bytes = await (await browser.open(html)).print(1);
  const plain = await pdfOf(page.html);
  const shown = warningsOf(t);

  const pdf = await readPdf(bytes);
  assert.equal(checkPdf(pdf, page, theme.fonts), null);
  assert.equal(pdf.text, plain.text);
  assert.deepEqual(shown, []);

  // pdfjs-dist alone does give this warning for this PDF: the silence above proves something.
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes) });
  await (await (await task.promise).getPage(1)).getOperatorList();
  await task.destroy();
  assert.deepEqual(shown, [gradientWarning]);
});

test("the warning of a gradient is only silenced when it is the exact one", async (t) => {
  const shown = warningsOf(t);
  const others = [
    `${gradientWarning}.`,
    "Warning: Failed to compile PostScript function",
  ];
  await withoutWarnings(isGradientWarning, () => {
    for (const message of [gradientWarning, ...others]) console.warn(message);
    return Promise.resolve();
  });
  assert.deepEqual(shown, others);
});

test("only the three warnings of the start are silenced, and only at the start", async (t) => {
  const shown = warningsOf(t);
  const known = [
    `Warning: Cannot load "@napi-rs/canvas" package: "Error: Cannot find module"`,
    "Warning: Cannot polyfill `DOMMatrix`, rendering may be broken.",
    "Warning: Cannot polyfill `Path2D`, rendering may be broken.",
  ];
  const others = ["Warning: another one", gradientWarning];
  const value = await withoutWarnings(isStartWarning, () => {
    for (const message of [...known, ...others]) console.warn(message);
    return Promise.resolve("loaded");
  });
  assert.equal(value, "loaded");
  console.warn(known[0]);
  assert.deepEqual(shown, [...others, known[0]]);
});

test("reading a PDF writes nothing on the outputs", async () => {
  const script = `import { buffer } from "node:stream/consumers";
    import { readPdf } from "${import.meta.resolve("./pdf.ts")}";
    await readPdf(await buffer(process.stdin));`;
  const sheet = await browser.open(page.html);
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["--input-type=module", "--eval", script],
    { input: await sheet.print(1), encoding: "utf8" },
  );
  assert.deepEqual(
    { status, stdout, stderr },
    { status: 0, stdout: "", stderr: "" },
  );
});

test("the drawing module of pdfjs-dist is not installed", () => {
  const { resolve } = createRequire(
    createRequire(import.meta.url).resolve("pdfjs-dist/package.json"),
  );
  assert.throws(() => resolve("@napi-rs/canvas"), { code: "MODULE_NOT_FOUND" });
  const lockfile = readFileSync(
    new URL("../../pnpm-lock.yaml", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(lockfile, /@napi-rs\/canvas[^'"\n]*@\d/u);
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/pdf-check.test.ts src/adapters/pdf.test.ts
```

Expected: both files fail with `ERR_MODULE_NOT_FOUND`.

- [ ] **Write the implementation**

Create `src/core/pdf.ts`:

```ts
/** What a PDF holds, as a program reads it. The lengths are in points, from the top left corner. */
export interface PdfContent {
  readonly pages: readonly { readonly width: number; readonly height: number }[];
  /** The text in the order of the file, which is the one that recruiting software follows. */
  readonly text: string;
  readonly boxes: readonly {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
  }[];
  readonly fonts: readonly {
    readonly name: string | null;
    readonly isEmbedded: boolean;
    readonly isType3: boolean;
  }[];
  /** The tags, in their order. None when the PDF has no tags. */
  readonly roles: readonly string[];
  readonly hasFields: boolean;
}

export type ReadPdf = (bytes: Uint8Array) => Promise<PdfContent>;
```

Create `src/core/cv/pdf-check.ts`:

```ts
import type { PdfContent } from "../pdf.ts";

export type PdfCheck = "page" | "area" | "text" | "fonts" | "tags";

interface Expected {
  readonly texts: readonly { readonly text: string }[];
  readonly titles: number;
}

/** A4, in points. */
const sheet = { width: 595.28, height: 841.89 };

/** The first check that a PDF fails, or null. It never says what the PDF holds. */
export function checkPdf(
  pdf: PdfContent,
  page: Expected,
  fonts: readonly { readonly postScriptName: string }[],
): PdfCheck | null {
  const names = fonts.map(({ postScriptName }) => postScriptName);
  const passed: readonly [PdfCheck, boolean][] = [
    ["page", isOneSheet(pdf.pages)],
    ["area", pdf.boxes.every(isOnSheet)],
    [
      "text",
      flatten(pdf.text) === flatten(page.texts.map((it) => it.text).join("")),
    ],
    ["fonts", pdf.fonts.every((font) => isAccepted(font, names))],
    ["tags", areRight(pdf, page.titles)],
  ];
  return passed.find(([, isRight]) => !isRight)?.[0] ?? null;
}

function isOneSheet(pages: PdfContent["pages"]): boolean {
  const [page] = pages;
  return (
    page !== undefined &&
    pages.length === 1 &&
    Math.abs(page.width - sheet.width) < 1 &&
    Math.abs(page.height - sheet.height) < 1
  );
}

function isOnSheet(box: PdfContent["boxes"][number]): boolean {
  return (
    box.left >= 0 &&
    box.top >= 0 &&
    box.right <= sheet.width &&
    box.bottom <= sheet.height
  );
}

/** A theme may show capitals, and a PDF does not keep every space nor every separate letter. */
function flatten(text: string): string {
  return text.normalize("NFKC").toUpperCase().replace(/\s+/gu, "");
}

/** Chrome only keeps a part of each font, and writes six letters before its name. */
function isAccepted(
  { name, isEmbedded, isType3 }: PdfContent["fonts"][number],
  names: readonly string[],
): boolean {
  const own = name?.replace(/^[A-Z]{6}\+/u, "");
  return isEmbedded && !isType3 && own !== undefined && names.includes(own);
}

function areRight({ roles, hasFields }: PdfContent, titles: number): boolean {
  return (
    roles.filter((role) => role === "H2").length === titles &&
    roles.includes("H1") &&
    !roles.includes("Figure") &&
    !roles.includes("Form") &&
    !hasFields
  );
}
```

Create `src/adapters/pdf.ts`:

```ts
import type * as Pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PdfContent, ReadPdf } from "../core/pdf.ts";

export const readPdf: ReadPdf = async (bytes) => {
  const pdfjs = await withoutWarnings(
    isStartWarning,
    () => import("pdfjs-dist/legacy/build/pdf.mjs"),
  );
  return await withoutWarnings(isGradientWarning, () => readWith(pdfjs, bytes));
};

async function readWith(
  pdfjs: typeof Pdfjs,
  bytes: Uint8Array,
): Promise<PdfContent> {
  // pdfjs-dist keeps the bytes that it receives for itself, and refuses those of Node: it gets a copy.
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    fontExtraProperties: true,
  });
  try {
    const pdf = await task.promise;
    const pages = await Promise.all(
      Array.from({ length: pdf.numPages }, async (_, index) =>
        readPage(await pdf.getPage(index + 1), pdfjs.OPS.setFont),
      ),
    );
    return {
      pages: pages.map(({ size }) => size),
      text: pages.map(({ text }) => text).join("\n"),
      boxes: pages.flatMap(({ boxes }) => boxes),
      fonts: pages.flatMap(({ fonts }) => fonts),
      roles: pages.flatMap(({ roles }) => roles),
      hasFields: (await pdf.getFieldObjects()) !== null,
    };
  } finally {
    await task.destroy();
  }
}

async function readPage(page: Pdfjs.PDFPageProxy, setFont: number) {
  const { width, height } = page.getViewport({ scale: 1 });
  // The fonts are only known once the operations of the page are read.
  const { fnArray, argsArray } = await page.getOperatorList();
  const operations: readonly unknown[][] = argsArray;
  const fontIds = new Set(
    fnArray.flatMap((operation, index) =>
      operation === setFont ? [String(operations[index]?.[0])] : [],
    ),
  );
  const { items } = await page.getTextContent();
  const texts = items.filter((item) => "str" in item);
  return {
    size: { width, height },
    text: texts.map(({ str, hasEOL }) => str + (hasEOL ? "\n" : "")).join(""),
    boxes: texts
      .filter(({ str }) => str.trim() !== "")
      .map((item) => {
        const [left = 0, baseline = 0] = (
          item.transform as readonly number[]
        ).slice(4);
        const bottom = height - baseline;
        return {
          left,
          right: left + item.width,
          top: bottom - item.height,
          bottom,
        };
      }),
    fonts: [...fontIds].map((id) => readFont(page.commonObjs.get(id))),
    roles: rolesOf((await page.getStructTree()) as Tag | null),
  };
}

/** What pdfjs-dist gives for a font, whose type it does not describe. */
function readFont(font: unknown): PdfContent["fonts"][number] {
  const { name, missingFile, isType3Font } = font as {
    readonly name?: string;
    readonly missingFile?: boolean;
    readonly isType3Font?: boolean;
  };
  return {
    name: name ?? null,
    isEmbedded: missingFile !== true,
    isType3: isType3Font === true,
  };
}

interface Tag {
  readonly role?: string;
  readonly children?: readonly Tag[];
}

function rolesOf(tag: Tag | null): string[] {
  if (tag === null) return [];
  const own = tag.role === undefined ? [] : [tag.role];
  return [...own, ...(tag.children ?? []).flatMap(rolesOf)];
}

const startWarnings = [
  'Warning: Cannot load "@napi-rs/canvas" package',
  "Warning: Cannot polyfill `DOMMatrix`",
  "Warning: Cannot polyfill `Path2D`",
];

/** When it is loaded, pdfjs-dist says that it cannot draw, which nobody asks of it. */
export function isStartWarning(text: string): boolean {
  return startWarnings.some((start) => text.startsWith(start));
}

/** Given for a gradient with transparency: pdfjs-dist computes it in another way, and nothing that is read changes. */
export const gradientWarning =
  "Warning: Failed to compile PostScript function to wasm, falling back to JS";

export function isGradientWarning(text: string): boolean {
  return text === gradientWarning;
}

/** Any other warning is shown. It changes the console for a time, so it runs once at a time. */
export async function withoutWarnings<T>(
  isKnown: (text: string) => boolean,
  work: () => Promise<T>,
): Promise<T> {
  const { warn } = console;
  console.warn = (...parts: unknown[]) => {
    if (!isKnown(String(parts[0]))) warn(...parts);
  };
  try {
    return await work();
  } finally {
    console.warn = warn;
  }
}
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/pdf-check.test.ts src/adapters/pdf.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src package.json pnpm-lock.yaml pnpm-workspace.yaml
```

```
git commit -m "Check every PDF"
```
