import assert from "node:assert/strict";
import { test } from "node:test";
import {
  inventedFont,
  inventedManifest,
  inventedTheme,
} from "../../testing/theme.ts";
import { visibleText } from "../../testing/visible-text.ts";
import { readTheme } from "../theme/theme.ts";
import { findUnsupported } from "./characters.ts";
import { exampleCv } from "./example.ts";
import type { Cv } from "./format.ts";
import { changeCv } from "./edit/change-cv.ts";
import { writeEditedPage, writePage } from "./page.ts";

function themeWith(changes: Parameters<typeof inventedTheme>[0] = {}) {
  const theme = readTheme(inventedTheme(changes));
  assert.ok(theme.ok);
  return theme.value;
}

const theme = themeWith();

function cvWith(
  sections: Cv["sections"],
  basics: Partial<Cv["basics"]> = {},
): Cv {
  return { ...exampleCv, sections, basics: { ...exampleCv.basics, ...basics } };
}

const textsOf = (cv: Cv) => writePage(cv, theme).texts.map(({ text }) => text);

test("the texts come in the order of reading, and are all of the page", () => {
  const { html, texts } = writePage(exampleCv, theme);
  assert.deepEqual(
    texts.slice(0, 9).map(({ text }) => text),
    [
      "Camille",
      "EXEMPLE",
      "Web developer",
      "Example City",
      "camille@example.com",
      "camille.example.com",
      "Profile",
      texts[7]?.text,
      "Skills",
    ],
  );
  assert.equal(
    visibleText(html),
    texts
      .map(({ text }) => text)
      .join("")
      .replace(/\s/gu, ""),
  );
});

test("the dates come before what they date, and the lines after", () => {
  const work = exampleCv.sections.filter(({ type }) => type === "work");
  assert.deepEqual(textsOf(cvWith(work)).slice(8, 16), [
    "Experience",
    "2023 - 2026",
    "Full stack developer",
    "Fictional Workshop",
    "Example City",
    "Cut the build from ",
    "12 to 3 minutes",
    "on every branch",
  ]);
});

test("in education, the first column comes before the second", () => {
  const cv = cvWith([
    {
      type: "education",
      title: "Education",
      items: [
        { studyType: "Right", column: 2 },
        { studyType: "Left", column: 1 },
        { studyType: "Left too" },
      ],
    },
  ]);
  const { html, texts } = writePage(cv, theme);
  assert.deepEqual(
    texts.slice(-3).map(({ text }) => text),
    ["Left", "Left too", "Right"],
  );
  assert.equal(texts.at(-1)?.field, "sections[0].items[0].studyType");
  assert.equal(html.match(/class="cv-column"/gu)?.length, 2);
});

test("a hostile text is shown as it is written", () => {
  const hostile = `</p><script>run('a')</script><img src="x"> & **bold**`;
  const cv = cvWith([
    { type: "other", title: "Other", lines: [hostile, [{ bold: hostile }]] },
  ]);
  const { html, texts } = writePage(cv, theme);
  assert.doesNotMatch(html, /<script|<img/u);
  assert.equal(html.split("&lt;script&gt;run(&#39;a&#39;)").length, 3);
  assert.equal(texts.at(-1)?.text, hostile);
  assert.ok(visibleText(html).endsWith(hostile.replace(/\s/gu, "")));
});

test("bold and line breaks are the only marks", () => {
  const cv = cvWith([
    {
      type: "other",
      title: "Other",
      lines: [["a", { bold: "b" }, { break: true }, "c"]],
    },
  ]);
  assert.match(
    writePage(cv, theme).html,
    /<li class="cv-line">a<strong class="cv-bold">b<\/strong><br>c<\/li>/u,
  );
});

const linksOf = (html: string) =>
  [...html.matchAll(/<a class="cv-link" href="([^"]*)">(.*?)<\/a>/gu)].map(
    ([, address, text]) => [text, address],
  );

test("a contact has the link of its text, or the one that is written", () => {
  const cv = cvWith([], {
    contacts: [
      { type: "location", text: "Example City" },
      { type: "email", text: "camille@example.com" },
      { type: "phone", text: "123 4567", url: "tel:+01234567" },
      { type: "url", text: "camille.example.com", url: "https://a.example/" },
    ],
  });
  const { html, links } = writePage(cv, theme);
  assert.deepEqual(linksOf(html), [
    ["camille@example.com", "mailto:camille@example.com"],
    ["123 4567", "tel:+01234567"],
    ["camille.example.com", "https://a.example/"],
  ]);
  assert.deepEqual(
    links,
    linksOf(html).map(([, address]) => address),
  );
  assert.match(html, /<span class="cv-contact-text"><a class="cv-link" /u);
});

test("the link of an item is on its place, or on its title when it has none", () => {
  const url = "https://example.com/";
  const cv = cvWith([
    {
      type: "work",
      title: "Work",
      items: [
        { position: "Developer", name: "Workshop", location: "City", url },
        { position: "Tester", url },
      ],
    },
    {
      type: "projects",
      title: "Projects",
      items: [{ name: "Atlas", description: "A map", url }],
    },
    {
      type: "education",
      title: "Education",
      items: [
        { studyType: "Degree", institution: "University", url },
        { studyType: "Diploma", url },
      ],
    },
    {
      type: "certificates",
      title: "Certificates",
      items: [{ name: "Web", issuer: "Institute", url }],
    },
  ]);
  const { html } = writePage(
    { ...cv, basics: { ...cv.basics, contacts: [] } },
    theme,
  );
  assert.deepEqual(
    linksOf(html).map(([text]) => text),
    ["Workshop", "Tester", "Atlas", "University", "Diploma", "Web"],
  );
});

test("an address adds nothing to the page, whatever it holds", () => {
  const url = `https://example.com/?a='b'&c="><script>run()</script>`;
  const cv = cvWith([], { contacts: [{ type: "url", text: "Site", url }] });
  const { html, links } = writePage(cv, theme);
  assert.deepEqual(links, [url]);
  assert.doesNotMatch(html, /<script/u);
  assert.equal(linksOf(html).length, 1);
});

test("the links change neither the texts nor the titles", () => {
  const contacts = exampleCv.basics.contacts.map(({ text }) => ({
    type: "location" as const,
    text,
  }));
  const { texts, titles } = writePage(exampleCv, theme);
  const bare = writePage(cvWith(exampleCv.sections, { contacts }), theme);
  assert.deepEqual(texts, bare.texts);
  assert.equal(titles, bare.titles);
});

test("the page is in the language of the CV, and allows nothing but itself", () => {
  const { html } = writePage({ ...exampleCv, language: "fr-FR" }, theme);
  assert.match(html, /^<!doctype html>\n<html lang="fr-FR">/u);
  assert.match(
    html,
    /content="default-src 'none'; style-src 'unsafe-inline'; font-src data:"/u,
  );
  // The address of a link is only followed by a person: the page itself asks for nothing.
  const own = html.replace(/ href="[^"]*"/gu, "");
  assert.doesNotMatch(own, /https?:\/\/(?!www\.w3\.org)/u);
  assert.match(html, /@font-face\{font-family:"Invented";font-weight:400;/u);
  assert.match(html, /style="--cv-scale:1"/u);
});

test("each title is a heading of the second level", () => {
  const contactsTitle = "Contact";
  const cv = cvWith(exampleCv.sections, { contactsTitle });
  const { html, titles } = writePage(cv, theme);
  assert.equal(titles, 10);
  assert.equal(html.match(/<h2 /gu)?.length, 10);
  assert.equal(html.match(/<h1 /gu)?.length, 1);
  assert.equal(writePage(exampleCv, theme).titles, 9);
});

test("a drawing goes in its place, and an icon beside its contact", () => {
  const icon = '<svg><path d="M1 1h1"/></svg>';
  const drawn = themeWith({ "icons/email.svg": icon });
  const { html } = writePage(exampleCv, drawn);
  assert.equal(html.match(/class="cv-drawing cv-drawing-page"/gu)?.length, 1);
  // The invented theme only draws under the title of the section "work".
  assert.equal(html.match(/class="cv-drawing cv-drawing-title"/gu)?.length, 1);
  assert.match(
    html,
    /<section class="cv-section cv-work"><h2 class="cv-title"><span class="cv-drawing cv-drawing-title"><svg /u,
  );
  assert.match(
    html,
    /<li class="cv-contact cv-contact-email"><span class="cv-icon"><svg aria-hidden="true"><path d="M1 1h1">/u,
  );
});

test("a drawing without a list of titles goes under each of them", () => {
  const drawings = [{ place: "title", file: "drawings/title.svg" }];
  const drawn = themeWith({
    "theme.json": JSON.stringify({ ...inventedManifest, drawings }),
  });
  const { html, titles } = writePage(exampleCv, drawn);
  assert.equal(html.split("cv-drawing cv-drawing-title").length - 1, titles);
});

test("a character that one of the fonts lacks is found, by its field", () => {
  const known = inventedFont({
    characters: "abcdefghijklmnopqrstuvwxyzACDELMPWX .'@",
  });
  const { fonts } = themeWith({ "fonts/regular.ttf": known });
  const cv = cvWith(
    [{ type: "other", title: "a", lines: ["b", ["c", { bold: "\u2192 d" }]] }],
    { label: "\u0416" },
  );
  assert.deepEqual(findUnsupported(writePage(cv, theme).texts, fonts), [
    "basics.label",
    "basics.summary.text",
    "sections[0].lines[1]",
  ]);
});

const marks = (html: string, name: string) =>
  [...html.matchAll(new RegExp(` data-${name}="([^"]*)"`, "gu"))].map(
    ([, value]) => value,
  );

test("without its marks, the sheet of the editor is the page to print", () => {
  const { html, sheet } = writeEditedPage(exampleCv, theme);
  const printed = writePage(exampleCv, theme).html;
  assert.equal(html.replace(/ data-(?:field|item)="[^"]*"/gu, ""), printed);
  assert.ok(html.includes(sheet));
  assert.match(sheet, /^<main class="cv" style="--cv-scale:1">.*<\/main>$/u);
  assert.doesNotMatch(printed, /data-/u);
});

test("each text of the sheet bears the field it comes from, once", () => {
  const { texts } = writePage(exampleCv, theme);
  const { sheet } = writeEditedPage(exampleCv, theme);
  assert.deepEqual(marks(sheet, "field"), [
    ...new Set(texts.map(({ field }) => field)),
  ]);
});

test("what can move or be removed is marked too", () => {
  const items = marks(writeEditedPage(exampleCv, theme).sheet, "item");
  assert.deepEqual(items.slice(0, 7), [
    "basics.contacts[0]",
    "basics.contacts[1]",
    "basics.contacts[2]",
    "basics.summary",
    "sections[0]",
    "sections[0].items[0]",
    "sections[0].items[1]",
  ]);
  assert.equal(items.at(-1), "sections[7]");
});

test("an empty text has its place on the sheet, and no link", () => {
  const empty = changeCv(exampleCv, {
    do: "set",
    field: "sections[2].items[0].name",
    value: "",
  });
  assert.ok(empty);
  const { sheet } = writeEditedPage(empty, theme);
  assert.match(
    sheet,
    /<span class="cv-item-title" data-field="sections\[2\]\.items\[0\]\.name"><\/span>/u,
  );
});
