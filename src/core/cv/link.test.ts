import assert from "node:assert/strict";
import { test } from "node:test";
import type { ContactType, Text } from "./format.ts";
import { addressIn, readAddress } from "./link.ts";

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
  [
    "mailto:camille@example.com?Subject=A%26B?",
    "mailto:camille@example.com?Subject=A%26B?",
  ],
  ["mailto:a+b%25c%3Fd@example.com", "mailto:a+b%25c%3Fd@example.com"],
  ["mailto:\u00e9@example.com", "mailto:%C3%A9@example.com"],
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
  "mailto:a@example.com%2Cb%40example.com",
  "mailto:a@example.com%2cb%40example.com",
  "mailto:a%40example.com,b@example.com",
  "mailto:a@example.com,b",
  "mailto:a@example.com;b",
  "mailto:a@example.com%3Bb",
  "mailto:a%20b@example.com",
  "mailto:a%0D%0Ab@example.com",
  "mailto:a@example.com?cc=b@example.com",
  "mailto:a@example.com?bcc=b@example.com",
  "mailto:a@example.com?to=b@example.com",
  "mailto:a@example.com?body=Hello",
  "mailto:a@example.com?subject=Hello&bcc=b@example.com",
  "mailto:a@example.com?bcc=b@example.com&subject=Hello",
  "mailto:a@example.com?subject=Hello&subject=you",
  "mailto:a@example.com?subject=Hello%0D%0Abcc:b@example.com",
  "mailto:a@example.com?subject=Hello%0abcc:b@example.com",
  "mailto:a@example.com?subject=Hello#you",
  "mailto:a@example.com#you",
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
  ["email", "camille@example.com,"],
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
