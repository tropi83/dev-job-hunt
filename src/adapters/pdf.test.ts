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

test("the links are in the PDF as they were written, each with its tag", async () => {
  const { links, roles } = await pdfOf(page.html);
  assert.deepEqual(links, [
    "mailto:camille@example.com",
    "https://camille.example.com/",
    "https://atlas.example.com/",
    "https://institute.example.com/accessible-web",
  ]);
  assert.deepEqual(links, page.links);
  assert.equal(roles.filter((role) => role === "Link").length, links.length);
});

test("a link on several lines, with bold in it, passes every check", async () => {
  const long = "a title that goes on and on ".repeat(6);
  const url = "https://example.com/%C3%A9?a=%27b%27&c=%22";
  const longPage = writePage(
    {
      ...exampleCv,
      sections: [
        {
          type: "projects",
          title: "Projects",
          items: [
            { name: [long, { bold: "with bold " }, long], url },
            { name: "Another", url: "https://example.com/" },
          ],
        },
      ],
    },
    theme,
  );
  const pdf = await pdfOf(longPage.html);
  assert.ok(pdf.links.filter((it) => it === url).length > 1);
  assert.equal(checkPdf(pdf, longPage, theme.fonts), null);
});

test("the links change neither the text nor its place", async () => {
  const bare = page.html
    .replace(/<a class="cv-link" [^>]*>/gu, "")
    .replaceAll("</a>", "");
  const [withLinks, without] = [await pdfOf(page.html), await pdfOf(bare)];
  assert.deepEqual(without.links, []);
  assert.equal(withLinks.text, without.text);
  assert.deepEqual(withLinks.boxes, without.boxes);
  assert.equal(checkPdf(without, page, theme.fonts), "links");
});

test("an address that is not the one of the engine is refused", async () => {
  const other = page.html.replace(
    "https://atlas.example.com/",
    "javascript:alert(1)",
  );
  const pdf = await pdfOf(other);
  assert.ok(pdf.links.includes("javascript:alert(1)"));
  assert.equal(checkPdf(pdf, page, theme.fonts), "links");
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
