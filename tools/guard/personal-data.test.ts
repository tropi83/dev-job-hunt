import assert from "node:assert/strict";
import { test } from "node:test";
import { findPersonalData, isForbiddenFile } from "./personal-data.ts";

// Put together here, so that the guard does not refuse its own tests.
const email = ["camille.exemple", "entreprise-inventee.fr"].join("@");
const phone = ["06", "00", "00", "00", "00"];
const home = (separator: string) =>
  ["C:", "Users", "camille", "cv"].join(separator);

const refused: [string, string, string][] = [
  ["an email", `write to ${email}, thanks`, "email"],
  ["a French phone number", `tel. ${phone.join(" ")}`, "phone"],
  ["a phone number without spaces", phone.join(""), "phone"],
  [
    "an international phone number",
    ["+33 6", ...phone.slice(1)].join(" "),
    "phone",
  ],
  ["a Windows home", home("\\"), "machine-path"],
  ["a Windows home written in JSON", home("\\\\"), "machine-path"],
  ["a Windows home with slashes", home("/"), "machine-path"],
  ["a Linux home", ["", "home", "camille", "cv"].join("/"), "machine-path"],
  ["a macOS home", ["", "Users", "camille", "cv"].join("/"), "machine-path"],
];

for (const [title, text, kind] of refused) {
  test(`${title} is found, with its line`, () => {
    assert.deepEqual(findPersonalData(`nothing here\n${text}\n`), [
      { line: 2, kind },
    ]);
  });
}

const accepted = [
  "camille@example.com",
  "Co-Authored-By: Claude <noreply@anthropic.com>",
  "12345+pseudo@users.noreply.github.com",
  "git@github.com:pseudo/repository.git",
  "pnpm@11.29.1 and @types/node@26.6.12",
  "C:\\Users\\exemple\\cv and /home/runner/work and %APPDATA%\\dev-job-hunt",
  "https://example.com/home/page",
  "2026-12-29 13:30, 0123456789abcdef0123456789abcdef",
];

for (const text of accepted) {
  test(`accepted: ${text}`, () => {
    assert.deepEqual(findPersonalData(text), []);
  });
}

test("a very long line is read at once", { timeout: 2000 }, () => {
  assert.deepEqual(findPersonalData("a".repeat(2_000_000)), []);
});

test("files that hold personal data by nature are forbidden", () => {
  const forbidden = [
    ".env",
    "app/.env.local",
    "cv.pdf",
    "Letter.DOCX",
    "exports/cv.odt",
    "key.pem",
    "themes/mine/drawings/wave.ai",
    "Banner.EPS",
    "photo.psd",
  ];
  for (const path of forbidden) assert.equal(isForbiddenFile(path), true, path);
  for (const path of [".env.example", "src/env.ts", "docs/pdf.md"]) {
    assert.equal(isForbiddenFile(path), false, path);
  }
});
