import assert from "node:assert/strict";
import { test } from "node:test";
import { findAccentedLines } from "./accents.ts";

const refused: [string, string][] = [
  ["a letter with an accent", "caf\u00e9"],
  ["a capital with an accent", "\u00c9tat"],
  ["a letter followed by its accent", "cafe\u0301"],
  ["two letters written as one", "c\u0153ur"],
  ["a word in a name of the code", "const donn\u00e9es = 1;"],
  ["an accepted word inside another", "Invent\u00e9es"],
];

for (const [title, text] of refused) {
  test(`${title} is found, with its line`, () => {
    assert.deepEqual(findAccentedLines(`nothing here\n${text}\n`), [2]);
  });
}

const accepted: [string, string][] = [
  ["English", "The guard's list, 100 % of it."],
  [
    "signs that are not letters",
    "\u00ab a \u00bb \u2014 b \u2192 c \u26a0\ufe0f \u2026",
  ],
  [
    "the invented company of the guard",
    "Soci\u00e9t\u00e9 Invent\u00e9e, invent\u00e9e",
  ],
  [
    "the same company, after a line break written in code",
    "\\nSoci\u00e9t\u00e9",
  ],
];

for (const [title, text] of accepted) {
  test(`accepted: ${title}`, () => {
    assert.deepEqual(findAccentedLines(text), []);
  });
}

const license = "themes/default/icons/LICENSE";
const author = "Pawe\u0142";

test("the author of the icons is accepted in their license", () => {
  const line = `Copyright (c) 2020-2026 ${author} Kuna`;
  assert.deepEqual(findAccentedLines(line, license), []);
});

test("the same name is refused anywhere else", () => {
  for (const path of [null, "README.md", `other/${license}`]) {
    assert.deepEqual(findAccentedLines(author, path), [1], String(path));
  }
});

test("any other word with the same letter is refused in this license", () => {
  for (const word of ["Micha\u0142", `${author}s`, "\u0142"]) {
    assert.deepEqual(findAccentedLines(word, license), [1], word);
  }
});
