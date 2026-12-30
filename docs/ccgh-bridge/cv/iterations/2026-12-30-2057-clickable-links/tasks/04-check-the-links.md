---
title: Check the links
order: 4
issue: 61
github:
  state: closed
  pr: 65
  merged_at: 2026-12-30T22:15:32Z
  synced_at: 2026-12-30T22:20:33.859Z
---

# Check the links

The engine reads the links of each PDF again, and compares their addresses with those that it wrote, in the same order. A PDF that lacks a
link, has one more or leads somewhere else is not kept: `pdf-check-failed`, with the check `links`. Chrome makes several zones out of a
link that goes over two lines or that holds bold: those that follow each other with the same address count as one. The tests make real
PDFs with Chrome, and also prove that the links move no text.

**Files**

- Modify: `src/core/pdf.ts`, `src/adapters/pdf.ts`, `src/core/cv/pdf-check.ts`, `src/messages/en.ts`, `src/testing/browser.ts`,
  `docs/CLI.md`
- Test: `src/core/cv/pdf-check.test.ts`, `src/adapters/pdf.test.ts`

**Interfaces**

- Consumes: `Page.links`; `readPdf(bytes)`; `checkPdf(pdf, page, fonts)`.
- Produces:
  - `PdfContent.links: readonly string[]`, the address of each zone that can be clicked
  - `"links"`, a new value of `PdfCheck`

- [ ] **Write the failing test**

In `src/core/cv/pdf-check.test.ts`, replace:

```ts
const page = {
  texts: [{ text: "Camille" }, { text: "Stra\u00dfe, \u0153uvre" }],
  titles: 1,
};
```

with:

```ts
const [mail, site] = ["mailto:camille@example.com", "https://example.com/"];
const page = {
  texts: [{ text: "Camille" }, { text: "Stra\u00dfe, \u0153uvre" }],
  titles: 1,
  links: [mail, site],
};
```

In `src/core/cv/pdf-check.test.ts`, replace:

```ts
  hasFields: false,
};
```

with:

```ts
  hasFields: false,
  links: [mail, site],
};
```

In `src/core/cv/pdf-check.test.ts`, replace:

```ts
  const joined = { texts: [{ text: "office" }], titles: 1 };
```

with:

```ts
  const joined = { ...page, texts: [{ text: "office" }] };
```

In `src/core/cv/pdf-check.test.ts`, add at the end:

```ts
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
```

In `src/adapters/pdf.test.ts`, replace:

```ts
test("a text that the style sheet adds, hides or moves is refused", async () => {
```

with:

```ts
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
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/pdf-check.test.ts src/adapters/pdf.test.ts
```

Expected: 5 failures. `readPdf` gives no `links`, and `checkPdf` accepts any link.

- [ ] **Write the implementation**

In `src/core/pdf.ts`, replace:

```ts
  readonly hasFields: boolean;
```

with:

```ts
  readonly hasFields: boolean;
  /** The address of each zone that can be clicked. A link on two lines has two zones. */
  readonly links: readonly string[];
```

In `src/adapters/pdf.ts`, replace:

```ts
      hasFields: (await pdf.getFieldObjects()) !== null,
```

with:

```ts
      hasFields: (await pdf.getFieldObjects()) !== null,
      links: pages.flatMap(({ links }) => links),
```

In `src/adapters/pdf.ts`, replace:

```ts
    roles: rolesOf((await page.getStructTree()) as Tag | null),
```

with:

```ts
    roles: rolesOf((await page.getStructTree()) as Tag | null),
    links: (await page.getAnnotations()).flatMap(addressOf),
```

In `src/adapters/pdf.ts`, replace:

```ts
interface Tag {
```

with:

```ts
/** `unsafeUrl` is what the PDF holds: `url` leaves out the addresses that pdfjs-dist would not open. */
function addressOf(annotation: unknown): string[] {
  const { subtype, unsafeUrl } = annotation as {
    readonly subtype?: string;
    readonly unsafeUrl?: string;
  };
  return subtype === "Link" ? [unsafeUrl ?? ""] : [];
}

interface Tag {
```

In `src/core/cv/pdf-check.ts`, replace:

```ts
export type PdfCheck = "page" | "area" | "text" | "fonts" | "tags";
```

with:

```ts
export type PdfCheck = "page" | "area" | "text" | "fonts" | "tags" | "links";
```

In `src/core/cv/pdf-check.ts`, replace:

```ts
  readonly titles: number;
```

with:

```ts
  readonly titles: number;
  readonly links: readonly string[];
```

In `src/core/cv/pdf-check.ts`, replace:

```ts
    ["tags", areRight(pdf, page.titles)],
```

with:

```ts
    ["tags", areRight(pdf, page.titles)],
    ["links", zonesAsOne(pdf.links) === zonesAsOne(page.links)],
```

In `src/core/cv/pdf-check.ts`, add at the end:

```ts
/** Chrome cuts a link at each line and at each bold part. An address holds no line break. */
function zonesAsOne(links: readonly string[]): string {
  return links.filter((it, index) => it !== links[index - 1]).join("\n");
}
```

In `src/messages/en.ts`, replace:

```ts
  tags: "the tags do not follow the titles, or hold a figure or a form field",
```

with:

```ts
  tags: "the tags do not follow the titles, or hold a figure or a form field",
  links: "the links are not those of the CV, or not in its order",
```

In `src/testing/browser.ts`, replace:

```ts
  const titles = html.match(/<h2 /gu) ?? [];
```

with:

```ts
  const titles = html.match(/<h2 /gu) ?? [];
  const links = html.matchAll(/ href="([^"]*)"/gu);
```

In `src/testing/browser.ts`, replace:

```ts
    hasFields: false,
```

with:

```ts
    hasFields: false,
    links: [...links].map(([, address = ""]) => address),
```

In `docs/CLI.md`, replace:

```md
that is white on white passes the checks.
```

with:

```md
that is white on white passes the checks. Click on each link too: the tool never uses the Internet, so it cannot say that an address is
the right one. A contact whose text is a whole address has a link by itself. For another contact, a company, a project, a school or a
certificate, write its address in `url`.
```

In `docs/CLI.md`, replace:

```md
- `pdf-check-failed`: `check`, which is `page`, `area`, `text`, `fonts` or `tags`.
```

with:

```md
- `pdf-check-failed`: `check`, which is `page`, `area`, `text`, `fonts`, `tags` or `links`.
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/pdf-check.test.ts src/adapters/pdf.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src docs/CLI.md
```

```
git commit -m "Check the links"
```
