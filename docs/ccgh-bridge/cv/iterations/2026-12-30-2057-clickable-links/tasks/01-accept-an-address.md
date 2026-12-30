---
title: Accept an address
order: 1
issue: 58
github:
  state: closed
  pr: 62
  merged_at: 2026-12-30T22:10:24Z
  synced_at: 2026-12-30T22:20:33.859Z
---

# Accept an address

A contact, a company, a project, a school and a certificate can have a `url` in the CV. Only the safe kinds of addresses are accepted:
`https`, `http`, `mailto` and `tel`. Chrome keeps any address in the PDF, `javascript:` included, so this filter comes before anything
writes a link. An accepted address is put in the form that `URL` gives it, which is the one that the PDF will hold.

**Files**

- Create: `src/core/cv/link.ts`
- Modify: `src/core/cv/format.ts`
- Test: `src/core/cv/link.test.ts`, `src/core/cv/read-cv.test.ts`

**Interfaces**

- Consumes: `cvFormat`, `readCv(content)`, `exampleCv`.
- Produces:
  - `readAddress(address: string): string | null`, the address in the form that the PDF holds, or null when it is refused
  - `url?: string` on a contact and on the items of `work`, `projects`, `education` and `certificates`, already in this form

- [ ] **Write the failing test**

Create `src/core/cv/link.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { readAddress } from "./link.ts";

// No country has a code that starts with 0: nobody has the phone numbers of these tests.
const accepted: [string, string][] = [
  ["https://example.com", "https://example.com/"],
  ["HTTPS://Example.COM/Path", "https://example.com/Path"],
  ["http://example.com/a?b=1&c=2#d", "http://example.com/a?b=1&c=2#d"],
  ["https://example.com/\u00e9 a", "https://example.com/%C3%A9%20a"],
  ["https://ex\u00e4mple.com", "https://xn--exmple-cua.com/"],
  ["mailto:camille@example.com", "mailto:camille@example.com"],
  [
    "mailto:camille@example.com?subject=Hello%20you",
    "mailto:camille@example.com?subject=Hello%20you",
  ],
  ["tel:+0 123-45.67", "tel:+01234567"],
  ["tel:112", "tel:112"],
];

for (const [address, written] of accepted) {
  test(`${address} is accepted, in its usual form`, () => {
    assert.equal(readAddress(address), written);
    assert.equal(readAddress(written), written);
  });
}

const refused = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "java\nscript:alert(1)",
  "data:text/html,a",
  "file:///C:/a",
  "ftp://example.com",
  "",
  "example.com",
  "//example.com",
  "https://",
  "https://localhost",
  "https://exa mple.com",
  "https://camille@example.com",
  "mailto:",
  "mailto:camille",
  "mailto:@example.com",
  "mailto:camille@",
  "mailto:a@example.com,b@example.com",
  "mailto:a b@example.com",
  "tel:",
  "tel:12",
  "tel:+1234567890123456",
  "tel:+0 (123) 4567",
  "tel:+01234567?a",
  "tel:0+1234567",
];

for (const address of refused) {
  test(`${JSON.stringify(address)} is refused`, () => {
    assert.equal(readAddress(address), null);
  });
}

test("an address that holds a password is refused", () => {
  const url = new URL("https://example.com");
  url.password = "invented";
  assert.equal(readAddress(url.href), null);
});
```

In `src/core/cv/read-cv.test.ts`, replace:

```ts
  ["a theme that leaves its folder", exampleWith({ theme: "../x" }), ["theme"]],
```

with:

```ts
  [
    "an address that a link may not have",
    basicsWith({
      contacts: [{ type: "url", text: "Site", url: "javascript:alert(1)" }],
    }),
    ["basics.contacts[0].url"],
  ],
  [
    "an address in a section that has none",
    exampleWith({
      sections: [
        {
          type: "interests",
          title: "Interests",
          items: [{ name: "Chess", url: "https://example.com" }],
        },
      ],
    }),
    ["sections[0].items[0].url"],
  ],
  ["a theme that leaves its folder", exampleWith({ theme: "../x" }), ["theme"]],
```

In `src/core/cv/read-cv.test.ts`, replace:

```ts
test("a CV of today is still read once a later version adds a section", () => {
```

with:

```ts
test("a contact and the items of four sections may have an address", () => {
  const url = "https://Example.com";
  const written = "https://example.com/";
  const sections = [
    { type: "work", title: "Work", items: [{ position: "Developer", url }] },
    { type: "projects", title: "Projects", items: [{ name: "Atlas", url }] },
    { type: "education", title: "School", items: [{ studyType: "Web", url }] },
    { type: "certificates", title: "Proofs", items: [{ name: "Web", url }] },
  ];
  const contacts = [{ type: "url", text: "Site", url }];
  const basics = { ...exampleCv.basics, contacts };
  const result = readCv(exampleWith({ basics, sections }));
  assert.ok(result.ok);
  assert.equal(result.value.basics.contacts[0]?.url, written);
  assert.deepEqual(
    result.value.sections.map((it) => "items" in it && it.items[0]),
    sections.map(({ items: [item] }) => ({ ...item, url: written })),
  );
});

test("a CV of today is still read once a later version adds a section", () => {
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/link.test.ts src/core/cv/read-cv.test.ts
```

Expected: `link.test.ts` fails with `ERR_MODULE_NOT_FOUND`, and `url` is an unknown field everywhere. The two refusals added to
`read-cv.test.ts` already pass, for this same reason: they have to stay green once the field exists.

- [ ] **Write the implementation**

Create `src/core/cv/link.ts`:

```ts
/** The address in the form that the PDF holds, or null when the link of a CV may not have it. */
export function readAddress(address: string): string | null {
  const url = URL.parse(address);
  switch (url?.protocol) {
    case "https:":
    case "http:":
      return isSite(url) ? url.href : null;
    case "mailto:":
      return /^[^\s@]+@[^\s@]+$/u.test(url.pathname) ? url.href : null;
    case "tel:":
      return readPhone(url.href);
    default:
      return null;
  }
}

/** A name without a dot is one of the machine or of its network. */
function isSite({ hostname, username, password }: URL): boolean {
  return /[^.]\.[^.]/u.test(hostname) && username === "" && password === "";
}

function readPhone(address: string): string | null {
  const phone = address.replace(/[\s.-]/gu, "");
  return /^tel:\+?\d{3,15}$/u.test(phone) ? phone : null;
}
```

In `src/core/cv/format.ts`, replace:

```ts
import { currentVersion } from "./migrations.ts";
```

with:

```ts
import { readAddress } from "./link.ts";
import { currentVersion } from "./migrations.ts";
```

In `src/core/cv/format.ts`, replace:

```ts
const month = z.string().regex(/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/u);
```

with:

```ts
/** Where a link leads, written in the form that the PDF holds. */
const address = z
  .string()
  .refine((it) => readAddress(it) !== null)
  .overwrite((it) => readAddress(it) ?? it);

const month = z.string().regex(/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/u);
```

In `src/core/cv/format.ts`, replace:

```ts
    location: text.optional(),
    highlights: texts.optional(),
  }),
  section("projects", {
    ...dated,
    name: text,
```

with:

```ts
    location: text.optional(),
    url: address.optional(),
    highlights: texts.optional(),
  }),
  section("projects", {
    ...dated,
    name: text,
    url: address.optional(),
```

In `src/core/cv/format.ts`, replace:

```ts
    institution: text.optional(),
```

with:

```ts
    institution: text.optional(),
    url: address.optional(),
```

In `src/core/cv/format.ts`, replace:

```ts
  section("certificates", { ...dated, name: text, issuer: text.optional() }),
```

with:

```ts
  section("certificates", {
    ...dated,
    name: text,
    issuer: text.optional(),
    url: address.optional(),
  }),
```

In `src/core/cv/format.ts`, replace:

```ts
    contacts: z.array(z.strictObject({ type: z.enum(contactTypes), text })),
```

with:

```ts
    contacts: z.array(
      z.strictObject({
        type: z.enum(contactTypes),
        text,
        url: address.optional(),
      }),
    ),
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/link.test.ts src/core/cv/read-cv.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src
```

```
git commit -m "Accept an address"
```
