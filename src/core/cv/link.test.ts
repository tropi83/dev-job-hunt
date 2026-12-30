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
