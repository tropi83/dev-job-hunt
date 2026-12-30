---
title: Write the links
order: 3
issue: 60
github:
  state: closed
  pr: 64
  merged_at: 2026-12-30T22:13:54Z
  synced_at: 2026-12-30T22:20:33.858Z
---

# Write the links

The page of a CV now holds its links, and Chrome carries them into the PDF. A contact links to its `url`, or to the address that its text
is. An item links from its place, such as the company or the school, or from its title when it has none. Nothing changes for the eye: a
link has the color of its text and no line under it, and a theme may change that with the class `cv-link`. The invented CV shows how to
write a `url`.

**Files**

- Modify: `src/core/cv/html.ts`, `src/core/cv/page.ts`, `src/core/cv/example.ts`
- Test: `src/core/cv/page.test.ts`, `src/core/cv/read-cv.test.ts`

**Interfaces**

- Consumes: `addressIn(type, text): string | null`; the field `url` of the contacts and of the items.
- Produces:
  - `Page.links: readonly string[]`, the addresses of the links, in the order of the page
  - in `html.ts`, `link(href, children): Box` and `addressesOf(node): string[]`

- [ ] **Write the failing test**

In `src/core/cv/page.test.ts`, replace:

```ts
test("the page is in the language of the CV, and allows nothing but itself", () => {
```

with:

```ts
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
```

In `src/core/cv/page.test.ts`, replace:

```ts
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/u);
```

with:

```ts
  // The address of a link is only followed by a person: the page itself asks for nothing.
  const own = html.replace(/ href="[^"]*"/gu, "");
  assert.doesNotMatch(own, /https?:\/\/(?!www\.w3\.org)/u);
```

In `src/core/cv/read-cv.test.ts`, replace:

```ts
test("the mark that some editors put first in a file is accepted", () => {
```

with:

```ts
test("the example shows how to write an address", () => {
  const items = exampleCv.sections.flatMap((it) =>
    "items" in it ? [...it.items] : [],
  );
  assert.equal(items.filter((it) => "url" in it).length, 2);
});

test("the mark that some editors put first in a file is accepted", () => {
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/page.test.ts src/core/cv/read-cv.test.ts
```

Expected: 4 failures. The page holds no link, and the example no `url`. The test that compares the texts with and without links already
passes: it has to stay green.

- [ ] **Write the implementation**

In `src/core/cv/html.ts`, replace:

```ts
  readonly className: string;
```

with:

```ts
  readonly className: string;
  /** Where it leads, for a link. */
  readonly href?: string;
```

In `src/core/cv/html.ts`, replace:

```ts
export function toHtml(node: Node): string {
```

with:

```ts
export function link(href: string, children: readonly Node[]): Box {
  return { ...box("a", "cv-link", children), href };
}

export function toHtml(node: Node): string {
```

In `src/core/cv/html.ts`, replace:

```ts
  const { tag, className, children } = node;
  return `<${tag} class="${className}">${children.map(toHtml).join("")}</${tag}>`;
```

with:

```ts
  const { tag, className, href, children } = node;
  const target = href === undefined ? "" : ` href="${escapeHtml(href)}"`;
  return `<${tag} class="${className}"${target}>${children.map(toHtml).join("")}</${tag}>`;
```

In `src/core/cv/html.ts`, replace:

```ts
export function countTags(node: Node, tag: string): number {
```

with:

```ts
export function addressesOf(node: Node): string[] {
  if (!("children" in node)) return [];
  const own = node.href === undefined ? [] : [node.href];
  return [...own, ...node.children.flatMap(addressesOf)];
}

export function countTags(node: Node, tag: string): number {
```

In `src/core/cv/page.ts`, replace:

```ts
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
```

with:

```ts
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
```

In `src/core/cv/page.ts`, replace:

```ts
 *     cv-bold
```

with:

```ts
 *     cv-link              inside the text that leads somewhere
 *     cv-bold
```

In `src/core/cv/page.ts`, replace:

```ts
  readonly titles: number;
```

with:

```ts
  readonly titles: number;
  /** The addresses of its links, in the same order. */
  readonly links: readonly string[];
```

In `src/core/cv/page.ts`, replace:

```ts
  return { html, texts: leavesOf(sheet), titles: countTags(sheet, "h2") };
```

with:

```ts
  return {
    html,
    texts: leavesOf(sheet),
    titles: countTags(sheet, "h2"),
    links: addressesOf(sheet),
  };
```

In `src/core/cv/page.ts`, replace:

```ts
.cv ul { list-style: none }
```

with:

```ts
.cv ul { list-style: none }
.cv-link { color: inherit; text-decoration: none }
```

In `src/core/cv/page.ts`, replace:

```ts
  const items = basics.contacts.map(({ type, text }, index) =>
```

with:

```ts
  const items = basics.contacts.map(({ type, text, url }, index) =>
```

In `src/core/cv/page.ts`, replace:

```ts
      box("span", "cv-contact-text", [
        ...words(text, ["basics", "contacts", index, "text"]),
      ]),
```

with:

```ts
      box(
        "span",
        "cv-contact-text",
        linked(
          url ?? addressIn(type, text),
          words(text, ["basics", "contacts", index, "text"]),
        ),
      ),
```

In `src/core/cv/page.ts`, replace:

```ts
  readonly dates?: string | undefined;
```

with:

```ts
  readonly dates?: string | undefined;
  readonly url?: string | undefined;
```

In `src/core/cv/page.ts`, replace:

```ts
const headClasses = ["cv-item-title", "cv-item-place", "cv-item-location"];
```

with:

```ts
/** What bears the link of an item: the first of these fields that it has. */
const linkFields: readonly TextField[] = [
  "institution",
  "name",
  "position",
  "studyType",
];

const headClasses = ["cv-item-title", "cv-item-place", "cv-item-location"];
```

In `src/core/cv/page.ts`, replace:

```ts
  const others = fields.flatMap((field, index) => {
```

with:

```ts
  const linkField = linkFields.find((field) => item[field] !== undefined);
  const others = fields.flatMap((field, index) => {
```

In `src/core/cv/page.ts`, replace:

```ts
    return [box("span", className, words(text, [...path, field]))];
```

with:

```ts
    const address = field === linkField ? item.url : undefined;
    return [
      box("span", className, linked(address, words(text, [...path, field]))),
    ];
```

In `src/core/cv/page.ts`, replace:

```ts
function words(text: Text, path: Path): Node[] {
```

with:

```ts
function linked(address: string | null | undefined, text: Node[]): Node[] {
  return address === null || address === undefined
    ? text
    : [link(address, text)];
}

function words(text: Text, path: Path): Node[] {
```

In `src/core/cv/example.ts`, replace:

```ts
          name: "Invented Atlas",
```

with:

```ts
          name: "Invented Atlas",
          url: "https://atlas.example.com/",
```

In `src/core/cv/example.ts`, replace:

```ts
        { dates: "2024", name: "Accessible web", issuer: "Example Institute" },
```

with:

```ts
        {
          dates: "2024",
          name: "Accessible web",
          issuer: "Example Institute",
          url: "https://institute.example.com/accessible-web",
        },
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/page.test.ts src/core/cv/read-cv.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src
```

```
git commit -m "Write the links"
```
