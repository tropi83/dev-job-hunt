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
