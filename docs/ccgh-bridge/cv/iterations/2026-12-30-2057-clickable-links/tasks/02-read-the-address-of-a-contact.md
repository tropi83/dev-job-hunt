---
title: Read the address of a contact
order: 2
issue: 59
github:
  state: closed
  pr: 63
  merged_at: 2026-12-30T22:12:16Z
  synced_at: 2026-12-30T22:20:33.856Z
---

# Read the address of a contact

The text of a contact is often its address already: an email, a site, a phone number. When it is a whole one, the link is made from it,
so nobody writes it twice. When it is not, there is no link: the engine never completes an address. A phone number without the code of
its country would fail from abroad, and a user name alone says nothing of its site.

**Files**

- Modify: `src/core/cv/link.ts`
- Test: `src/core/cv/link.test.ts`

**Interfaces**

- Consumes: `readAddress(address): string | null`; the types `ContactType` and `Text` of `src/core/cv/format.ts`.
- Produces: `addressIn(type: ContactType, text: Text): string | null`, the address that the text of a contact is, or null.

- [ ] **Write the failing test**

In `src/core/cv/link.test.ts`, replace:

```ts
import { readAddress } from "./link.ts";
```

with:

```ts
import type { ContactType, Text } from "./format.ts";
import { addressIn, readAddress } from "./link.ts";
```

In `src/core/cv/link.test.ts`, add at the end:

```ts
const addresses: [ContactType, Text, string][] = [
  ["email", "camille@example.com", "mailto:camille@example.com"],
  ["email", " camille@example.com ", "mailto:camille@example.com"],
  [
    "email",
    ["camille", { bold: "@example.com" }],
    "mailto:camille@example.com",
  ],
  ["phone", "+0 123-45.67 89", "tel:+0123456789"],
  ["phone", "+0\u00a0123\u202f4567", "tel:+01234567"],
  ["url", "camille.example.com", "https://camille.example.com/"],
  ["url", "http://example.com/a", "http://example.com/a"],
  ["url", "HTTPS://example.com", "https://example.com/"],
  ["github", "github.com/camille", "https://github.com/camille"],
  ["github", "gist.github.com/camille", "https://gist.github.com/camille"],
  [
    "linkedin",
    "www.linkedin.com/in/camille",
    "https://www.linkedin.com/in/camille",
  ],
];

for (const [type, text, address] of addresses) {
  test(`a contact ${type} that reads ${JSON.stringify(text)} is an address`, () => {
    assert.equal(addressIn(type, text), address);
  });
}

const others: [ContactType, Text][] = [
  ["email", "camille"],
  ["email", "Write to camille@example.com"],
  ["email", "camille@example.com?subject=Hello"],
  ["email", ["camille@", { break: true }, "example.com"]],
  ["phone", "123 45 67 89"],
  ["phone", "+0 (0)123 45 67"],
  ["phone", "+0 123 45"],
  ["phone", "+0 123 4567 or later"],
  ["phone", "+1234567890123456"],
  ["url", "My portfolio"],
  ["url", "portfolio"],
  ["url", "camille@example.com"],
  ["url", "ftp://example.com"],
  ["url", "javascript:alert(1)"],
  ["url", ["example.com", { break: true }, "/a"]],
  ["github", "camille"],
  ["github", "camille.example.com"],
  ["github", "notgithub.com/camille"],
  ["github", "github.com.example.com/camille"],
  ["linkedin", "camille.exemple"],
  ["location", "example.com"],
];

for (const [type, text] of others) {
  test(`a contact ${type} that reads ${JSON.stringify(text)} is not one`, () => {
    assert.equal(addressIn(type, text), null);
  });
}
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/link.test.ts
```

Expected: `SyntaxError`, `link.ts` does not provide an export named `addressIn`.

- [ ] **Write the implementation**

In `src/core/cv/link.ts`, replace:

```ts
/** The address in the form that the PDF holds, or null when the link of a CV may not have it. */
```

with:

```ts
import type { ContactType, Text } from "./format.ts";

/** The address in the form that the PDF holds, or null when the link of a CV may not have it. */
```

In `src/core/cv/link.ts`, add at the end:

```ts
/** The address that the text of a contact is, or null. One that is not whole is never completed. */
export function addressIn(type: ContactType, text: Text): string | null {
  const whole = wholeText(text);
  if (whole === null) return null;
  switch (type) {
    case "email":
      return /^[^\s@?#]+@[^\s@?#]+$/u.test(whole)
        ? readAddress(`mailto:${whole}`)
        : null;
    case "phone":
      return /^\+\d(?:[\s.-]*\d){7,14}$/u.test(whole)
        ? readAddress(`tel:${whole.replace(/\s/gu, "")}`)
        : null;
    case "url":
      return siteIn(whole);
    case "github":
      return siteIn(whole, "github.com");
    case "linkedin":
      return siteIn(whole, "linkedin.com");
    case "location":
      return null;
  }
}

/** A text on two lines is not an address. */
function wholeText(text: Text): string | null {
  if (typeof text === "string") return text.trim();
  let whole = "";
  for (const piece of text) {
    if (typeof piece === "string") whole += piece;
    else if ("bold" in piece) whole += piece.bold;
    else return null;
  }
  return whole.trim();
}

function siteIn(text: string, owner?: string): string | null {
  if (/[\s@]/u.test(text)) return null;
  const hasKind = /^https?:\/\//iu.test(text);
  const address = readAddress(hasKind ? text : `https://${text}`);
  if (address === null || owner === undefined) return address;
  const { hostname } = new URL(address);
  return hostname === owner || hostname.endsWith(`.${owner}`) ? address : null;
}
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/cv/link.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src
```

```
git commit -m "Read the address of a contact"
```
