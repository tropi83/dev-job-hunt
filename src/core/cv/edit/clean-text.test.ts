import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleCv } from "../example.ts";
import type { Text } from "../format.ts";
import { cleanText } from "./clean-text.ts";

const noBreak = "\u00a0";

test("pieces of the same look become one, and a plain one becomes a string", () => {
  assert.equal(cleanText(["Wrote ", "the tests"]), "Wrote the tests");
  assert.deepEqual(cleanText([{ bold: "Wr" }, { bold: "ote" }, " it"]), [
    { bold: "Wrote" },
    " it",
  ]);
});

test("the spaces at the ends of bold go outside it", () => {
  assert.deepEqual(cleanText(["From", { bold: " 12 to 3 " }, "minutes"]), [
    "From ",
    { bold: "12 to 3" },
    " minutes",
  ]);
});

test("spaces at the ends go, and several become one", () => {
  assert.equal(
    cleanText(`${noBreak}one${noBreak} two \n three  `),
    "one two three",
  );
  assert.deepEqual(cleanText(["one ", { bold: " two" }]), [
    "one ",
    { bold: "two" },
  ]);
});

test("a no-break space that is alone between two words stays", () => {
  assert.equal(cleanText(`10${noBreak}years`), `10${noBreak}years`);
});

test("a break stays between two lines, and goes at the ends", () => {
  const text: Text = [
    { break: true },
    "one ",
    { break: true },
    " two",
    { break: true },
  ];
  assert.deepEqual(cleanText(text), ["one", { break: true }, "two"]);
});

test("without any letter, a text is empty", () => {
  const empty: Text[] = ["", " ", noBreak, [], [" ", { break: true }]];
  for (const text of empty) assert.equal(cleanText(text), "");
});

test("the texts of the example are clean already", () => {
  const texts = exampleCv.sections.flatMap((section) =>
    section.type === "work"
      ? section.items.flatMap(({ highlights = [] }) => highlights)
      : [],
  );
  assert.ok(texts.length > 2);
  assert.deepEqual(texts.map(cleanText), texts);
});
