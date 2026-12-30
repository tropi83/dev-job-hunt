import assert from "node:assert/strict";
import { test } from "node:test";
import type { PdfContent } from "../pdf.ts";
import { checkPdf } from "./pdf-check.ts";

const [mail, site] = ["mailto:camille@example.com", "https://example.com/"];
const page = {
  texts: [{ text: "Camille" }, { text: "Stra\u00dfe, \u0153uvre" }],
  titles: 1,
  links: [mail, site],
};
const fonts = [{ postScriptName: "Invented-Regular" }];

const good: PdfContent = {
  pages: [{ width: 594.96, height: 841.92 }],
  text: "Camille Stra\u00dfe, \u0153uvre",
  boxes: [{ left: 10, right: 90, top: 20, bottom: 30 }],
  fonts: [
    { name: "ABCDEF+Invented-Regular", isEmbedded: true, isType3: false },
  ],
  roles: ["Document", "H1", "H2", "P"],
  hasFields: false,
  links: [mail, site],
};

const check = (changes: Partial<PdfContent> = {}) =>
  checkPdf({ ...good, ...changes }, page, fonts);

test("a PDF that holds what the engine wrote is accepted", () => {
  assert.equal(check(), null);
});

test("capitals, spaces and joined letters make no difference", () => {
  assert.equal(check({ text: "CAMILLE\nSTRASSE,\u00a0\u0152UVRE" }), null);
  const joined = { ...page, texts: [{ text: "office" }] };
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
  for (const out of [
    { left: -2 },
    { right: 600 },
    { top: -2 },
    { bottom: 900 },
  ]) {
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

test("a link that is missing, added, changed or moved is refused", () => {
  for (const links of [
    [],
    [mail],
    [mail, site, "https://other.example.com/"],
    [mail, "https://example.com/other"],
    [mail, "javascript:alert(1)"],
    [site, mail],
    [mail, site, mail],
  ]) {
    assert.equal(check({ links }), "links", JSON.stringify(links));
  }
});

test("the zones of one link that follow each other are one link", () => {
  assert.equal(check({ links: [mail, site, site, site] }), null);
  const twice = { ...page, links: [mail, site, site] };
  assert.equal(checkPdf(good, twice, fonts), null);
});
