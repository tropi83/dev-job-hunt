---
title: Write the page
order: 5
issue: 37
github:
  state: closed
  pr: 48
  merged_at: 2026-12-30T16:42:46Z
  synced_at: 2026-12-30T19:40:46.973Z
---

# Write the page

The engine writes the page of a CV itself, always with the same elements, the same classes and the same order: a theme only changes the
look. This task turns a CV and a theme into one HTML page that loads nothing, in which every text is escaped. It also gives the text that
the PDF will have to hold, in its order, and finds the characters that the fonts of the theme do not have. It is a logic without I/O: no
command uses it yet.

**Files**

- Create: `src/core/cv/page.ts`, `src/core/cv/html.ts`, `src/core/cv/characters.ts`, `src/testing/visible-text.ts`
- Test: `src/core/cv/page.test.ts`

**Interfaces**

- Consumes: `Cv`, `Text`, `exampleCv`; `fieldPath` of `src/core/json.ts`; `Theme`, `readTheme(files)`; `Titled` of
  `src/core/theme/manifest.ts`; `inventedTheme` and `inventedFont` of `src/testing/theme.ts`.
- Produces:
  - `writePage(cv, theme): Page`, where `Page` holds `html`, `texts` (each one with its `field`, in the order of reading) and `titles`,
    the number of titles of the second level
  - `findUnsupported(texts, fonts): string[]`, the path of each field with a character that a font does not have
  - the classes that a style sheet may use, listed at the top of `src/core/cv/page.ts`

- [ ] **Write the failing test**

Create `src/testing/visible-text.ts`:

```ts
/** What a person would read in a page, without its head, its tags, its drawings nor its spaces. */
export function visibleText(html: string): string {
  return html
    .replace(/^[\s\S]*<body>/u, "")
    .replace(/<svg[\s\S]*?<\/svg>/gu, "")
    .replace(/<[^>]*>/gu, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .replace(/\s/gu, "");
}
```

Create `src/core/cv/page.test.ts`:

```ts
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
import { writePage } from "./page.ts";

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

test("the page is in the language of the CV, and allows nothing but itself", () => {
  const { html } = writePage({ ...exampleCv, language: "fr-FR" }, theme);
  assert.match(html, /^<!doctype html>\n<html lang="fr-FR">/u);
  assert.match(
    html,
    /content="default-src 'none'; style-src 'unsafe-inline'; font-src data:"/u,
  );
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/u);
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
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/page.test.ts
```

Expected: the file fails with `ERR_MODULE_NOT_FOUND`.

- [ ] **Write the implementation**

Create `src/core/cv/html.ts`:

```ts
/** A text of the CV, with the path of the field it comes from. */
export interface Leaf {
  readonly text: string;
  readonly field: string;
}

export interface Box {
  readonly tag: string;
  readonly className: string;
  readonly children: readonly Node[];
}

/** A page is a tree: its HTML and its text are two readings of it, so they cannot differ. */
export type Node =
  | Box
  | Leaf
  | { readonly svg: string }
  | { readonly mark: "break" | "space" };

export function box(
  tag: string,
  className: string,
  children: readonly Node[],
): Box {
  return { tag, className, children };
}

export function toHtml(node: Node): string {
  if ("text" in node) return escapeHtml(node.text);
  if ("svg" in node) return node.svg;
  if ("mark" in node) return node.mark === "break" ? "<br>" : " ";
  const { tag, className, children } = node;
  return `<${tag} class="${className}">${children.map(toHtml).join("")}</${tag}>`;
}

export function leavesOf(node: Node): Leaf[] {
  if ("text" in node) return [node];
  return "children" in node ? node.children.flatMap(leavesOf) : [];
}

export function countTags(node: Node, tag: string): number {
  if (!("children" in node)) return 0;
  return node.children.reduce(
    (count, child) => count + countTags(child, tag),
    node.tag === tag ? 1 : 0,
  );
}

const entities: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/gu, (it) => entities[it] ?? it);
}
```

Create `src/core/cv/characters.ts`:

```ts
import type { Font } from "../theme/font.ts";
import type { Leaf } from "./html.ts";

/**
 * The fields with a character that one of the fonts does not have. Chrome would draw it with a
 * font of the machine, and the PDF would change from one computer to another.
 */
export function findUnsupported(
  texts: readonly Leaf[],
  fonts: readonly Font[],
): string[] {
  const isKnown = (character: string) => {
    const code = character.codePointAt(0) ?? 0;
    return fonts.every(({ characters }) => characters.has(code));
  };
  const fields = texts
    .filter(({ text }) => !Array.from(text).every(isKnown))
    .map(({ field }) => field);
  return [...new Set(fields)];
}
```

Create `src/core/cv/page.ts`:

```ts
import { fieldPath } from "../json.ts";
import type { Titled } from "../theme/manifest.ts";
import type { Theme } from "../theme/theme.ts";
import type { Cv, Section, Text } from "./format.ts";
import {
  box,
  countTags,
  escapeHtml,
  leavesOf,
  toHtml,
  type Box,
  type Leaf,
  type Node,
} from "./html.ts";

/*
 * The classes of the page, for the style sheet of a theme:
 *
 * cv                       the sheet, which holds --cv-scale
 *   cv-drawing-page        a drawing of the page
 *   cv-header              cv-name (cv-first-name, cv-last-name), cv-label
 *   cv-section             and cv-contacts, cv-summary, or cv- with the type of the section
 *     cv-title             cv-drawing-title, cv-title-text
 *     cv-contact-list      cv-contact, cv-contact- with its type, cv-icon, cv-contact-text
 *     cv-columns           cv-column, in education only
 *     cv-item              cv-head (cv-dates, cv-item-title, cv-item-place, cv-item-location)
 *     cv-keywords          cv-keyword
 *     cv-lines             cv-line, which every line of running text bears
 *     cv-bold
 */

export interface Page {
  readonly html: string;
  /** What the PDF has to hold, in the order of reading. */
  readonly texts: readonly Leaf[];
  readonly titles: number;
}

/** Writes the page of a CV. It loads nothing: the fonts and the drawings are in it. */
export function writePage(cv: Cv, theme: Theme): Page {
  const sheet = box("main", "cv", [
    ...drawings(theme, "page"),
    header(cv.basics),
    ...contacts(cv.basics, theme),
    ...summary(cv.basics, theme),
    ...cv.sections.map((section, index) =>
      sectionBox(section, ["sections", index], theme),
    ),
  ]);
  const { firstName, lastName, label } = cv.basics;
  const title = `${firstName} ${lastName} - ${label}`;
  const body = toHtml(sheet).replace(
    '<main class="cv">',
    `<main class="cv" style="--cv-scale:${String(cv.scale)}">`,
  );
  const html = `<!doctype html>
<html lang="${cv.language}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<title>${escapeHtml(title)}</title>
<style>${fontFaces(theme)}${baseStyle}</style>
<style>${theme.style}</style>
</head>
<body>${body}</body>
</html>
`;
  return { html, texts: leavesOf(sheet), titles: countTags(sheet, "h2") };
}

const policy = "default-src 'none'; style-src 'unsafe-inline'; font-src data:";

// Chrome writes in the PDF what has a position after what has none. When everything has one, the
// PDF follows the order of the page, wherever a theme puts things. Bold stays inside its text.
const baseStyle = `
@page { size: A4; margin: 0 }
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0 }
.cv, .cv * { position: relative }
.cv-bold { position: static }
.cv { width: 210mm; height: 297mm; print-color-adjust: exact }
.cv ul { list-style: none }
.cv svg { display: block; width: 100%; height: 100% }
.cv-drawing { position: absolute; inset: 0; overflow: hidden }
`;

function fontFaces({ fonts }: Theme): string {
  return fonts
    .map(({ family, weight, bytes }) => {
      const source = `url(data:font/ttf;base64,${bytes.toBase64()})`;
      return `@font-face{font-family:"${family}";font-weight:${String(weight)};src:${source}}`;
    })
    .join("");
}

type Path = readonly PropertyKey[];

function header({ firstName, lastName, label }: Cv["basics"]): Box {
  const field = (name: string) => ["basics", name];
  return box("header", "cv-header", [
    box("h1", "cv-name", [
      box("span", "cv-first-name", words(firstName, field("firstName"))),
      { mark: "space" },
      box("span", "cv-last-name", words(lastName, field("lastName"))),
    ]),
    box("p", "cv-label", words(label, field("label"))),
  ]);
}

function contacts(basics: Cv["basics"], theme: Theme): Box[] {
  if (basics.contacts.length === 0) return [];
  const title = basics.contactsTitle;
  const items = basics.contacts.map(({ type, text }, index) =>
    box("li", `cv-contact cv-contact-${type}`, [
      box("span", "cv-icon", [{ svg: theme.icons[type] }]),
      box("span", "cv-contact-text", [
        ...words(text, ["basics", "contacts", index, "text"]),
      ]),
    ]),
  );
  return [
    box("section", "cv-section cv-contacts", [
      ...(title === undefined
        ? []
        : [titleBox(title, ["basics", "contactsTitle"], "contacts", theme)]),
      box("ul", "cv-contact-list", items),
    ]),
  ];
}

function summary({ summary: content }: Cv["basics"], theme: Theme): Box[] {
  if (content === undefined) return [];
  const path = ["basics", "summary"];
  return [
    box("section", "cv-section cv-summary", [
      titleBox(content.title, [...path, "title"], "summary", theme),
      box("p", "cv-line", words(content.text, [...path, "text"])),
    ]),
  ];
}

function sectionBox(section: Section, path: Path, theme: Theme): Box {
  const { type, title } = section;
  const content =
    section.type === "other"
      ? lines(section.lines, [...path, "lines"])
      : items(section, [...path, "items"]);
  return box("section", `cv-section cv-${type}`, [
    titleBox(title, [...path, "title"], type, theme),
    ...content,
  ]);
}

type ItemSection = Exclude<Section, { type: "other" }>;
type TextField =
  | "name"
  | "position"
  | "location"
  | "studyType"
  | "institution"
  | "issuer"
  | "language"
  | "fluency";

/** What the items of the sections have, all together: each section only has some of it. */
type Item = Readonly<Partial<Record<TextField, Text | undefined>>> & {
  readonly dates?: string | undefined;
  readonly description?: Text | undefined;
  readonly keywords?: readonly Text[] | undefined;
  readonly highlights?: readonly Text[] | undefined;
  readonly lines?: readonly Text[] | undefined;
  readonly column?: 1 | 2 | undefined;
};

/** The first line of an item, after its dates: its title, its place, its location. */
const headFields: Readonly<
  Record<ItemSection["type"], readonly [TextField, TextField?, TextField?]>
> = {
  skills: ["name"],
  work: ["position", "name", "location"],
  projects: ["name"],
  education: ["studyType", "institution"],
  certificates: ["name", "issuer"],
  languages: ["language", "fluency"],
  interests: ["name"],
};

const headClasses = ["cv-item-title", "cv-item-place", "cv-item-location"];

function items(section: ItemSection, path: Path): Box[] {
  const all: readonly Item[] = section.items;
  const boxes = all.map((item, index) => ({
    column: item.column ?? 1,
    item: itemBox(item, headFields[section.type], [...path, index]),
  }));
  if (section.type !== "education") return boxes.map(({ item }) => item);
  const columns = [1, 2]
    .map((column) => boxes.filter((it) => it.column === column))
    .filter((it) => it.length > 0)
    .map((it) =>
      box(
        "div",
        "cv-column",
        it.map(({ item }) => item),
      ),
    );
  return [box("div", "cv-columns", columns)];
}

function itemBox(
  item: Item,
  fields: readonly (TextField | undefined)[],
  path: Path,
): Box {
  const dates =
    item.dates === undefined
      ? []
      : [box("span", "cv-dates", words(item.dates, [...path, "dates"]))];
  const others = fields.flatMap((field, index) => {
    const text = field === undefined ? undefined : item[field];
    if (field === undefined || text === undefined) return [];
    const className = headClasses[index] ?? "";
    return [box("span", className, words(text, [...path, field]))];
  });
  const head = [...dates, ...others].flatMap((it): Node[] => [
    it,
    { mark: "space" },
  ]);
  const { description, keywords, highlights, lines: rest } = item;
  return box("div", "cv-item", [
    box("p", "cv-head", head.slice(0, -1)),
    ...(description === undefined
      ? []
      : [box("p", "cv-line", words(description, [...path, "description"]))]),
    ...list("cv-keyword", keywords, [...path, "keywords"]),
    ...lines(highlights, [...path, "highlights"]),
    ...lines(rest, [...path, "lines"]),
  ]);
}

function lines(texts: readonly Text[] | undefined, path: Path): Box[] {
  return list("cv-line", texts, path);
}

function list(
  className: string,
  texts: readonly Text[] | undefined,
  path: Path,
): Box[] {
  if (texts === undefined) return [];
  const all = texts.map((text, index) =>
    box("li", className, words(text, [...path, index])),
  );
  return [box("ul", `${className}s`, all)];
}

function titleBox(
  title: string,
  path: Path,
  titled: Titled,
  theme: Theme,
): Box {
  return box("h2", "cv-title", [
    ...drawings(theme, "title", titled),
    box("span", "cv-title-text", words(title, path)),
  ]);
}

function drawings(
  theme: Theme,
  place: "page" | "title",
  titled?: Titled,
): Box[] {
  return theme.drawings
    .filter((it) => it.place === place)
    .filter(
      ({ of }) => of === null || (titled !== undefined && of.includes(titled)),
    )
    .map(({ svg }) => box("span", `cv-drawing cv-drawing-${place}`, [{ svg }]));
}

function words(text: Text, path: Path): Node[] {
  const leaf = (it: string): Leaf => ({ text: it, field: fieldPath(path) });
  if (typeof text === "string") return [leaf(text)];
  return text.map((piece) => {
    if (typeof piece === "string") return leaf(piece);
    return "bold" in piece
      ? box("strong", "cv-bold", [leaf(piece.bold)])
      : { mark: "break" };
  });
}
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/page.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src/core/cv src/testing
```

```
git commit -m "Write the page"
```
