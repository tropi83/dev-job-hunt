import { fieldPath } from "../json.ts";
import type { Titled } from "../theme/manifest.ts";
import type { Theme } from "../theme/theme.ts";
import type { Cv, Section, Text } from "./format.ts";
import {
  addressesOf,
  box,
  countTags,
  escapeHtml,
  leavesOf,
  link,
  toHtml,
  type Box,
  type Leaf,
  type Node,
} from "./html.ts";
import { addressIn } from "./link.ts";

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
 *     cv-link              inside the text that leads somewhere
 *     cv-bold
 */

export interface Page {
  readonly html: string;
  /** What the PDF has to hold, in the order of reading. */
  readonly texts: readonly Leaf[];
  readonly titles: number;
  /** The addresses of its links, in the same order. */
  readonly links: readonly string[];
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
  return {
    html,
    texts: leavesOf(sheet),
    titles: countTags(sheet, "h2"),
    links: addressesOf(sheet),
  };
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
.cv-link { color: inherit; text-decoration: none }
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
  const items = basics.contacts.map(({ type, text, url }, index) =>
    box("li", `cv-contact cv-contact-${type}`, [
      box("span", "cv-icon", [{ svg: theme.icons[type] }]),
      box(
        "span",
        "cv-contact-text",
        linked(
          url ?? addressIn(type, text),
          words(text, ["basics", "contacts", index, "text"]),
        ),
      ),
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
  readonly url?: string | undefined;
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

/** What bears the link of an item: the first of these fields that it has. */
const linkFields: readonly TextField[] = [
  "institution",
  "name",
  "position",
  "studyType",
];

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
  const linkField = linkFields.find((field) => item[field] !== undefined);
  const others = fields.flatMap((field, index) => {
    const text = field === undefined ? undefined : item[field];
    if (field === undefined || text === undefined) return [];
    const className = headClasses[index] ?? "";
    const address = field === linkField ? item.url : undefined;
    return [
      box("span", className, linked(address, words(text, [...path, field]))),
    ];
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

function linked(address: string | null | undefined, text: Node[]): Node[] {
  return address === null || address === undefined
    ? text
    : [link(address, text)];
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
