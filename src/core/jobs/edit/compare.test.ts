import assert from "node:assert/strict";
import { test } from "node:test";
import { changeCv, type Change } from "../../cv/edit/change-cv.ts";
import { exampleCv } from "../../cv/example.ts";
import type { Cv } from "../../cv/format.ts";
import { compareSheets, differingParts, pairsOf } from "./compare.ts";

const cut = "Cut the build from 12 to 3 minutes";
const wrote = "Wrote the end-to-end tests of the customer area";
const led = "Led two people";

/** The example after these changes. */
function changed(...changes: Change[]): Cv {
  return changes.reduce(
    (cv, change) => changeCv(cv, change) ?? assert.fail(JSON.stringify(change)),
    exampleCv,
  );
}

/** What differs: each field, with the field of the CV that it is paired with. */
const differing = (sheet: Cv) =>
  compareSheets(exampleCv, sheet)
    .texts.filter((it) => !it.isSame)
    .map(({ field, own }) => [field, own]);

const leftIn = (sheet: Cv) =>
  compareSheets(exampleCv, sheet).left.map(({ field, text, to, at }) => ({
    ...{ field, text, to, at },
  }));

test("lines are paired by what they say, then by their place", () => {
  const edited = "Cut the time of the build from 12 to 3 minutes";
  const examples: [string, string[], (number | null)[]][] = [
    ["the same", [cut, wrote, led], [0, 1, 2]],
    ["corrected", [edited, wrote, led], [0, 1, 2]],
    ["moved", [led, wrote, cut], [2, 1, 0]],
    ["moved and corrected", [led, edited, wrote], [2, 0, 1]],
    ["added", [cut, "Nothing alike", wrote, led], [0, null, 1, 2]],
    ["left out", [cut, led], [0, 2]],
    ["written again", [cut, "Nothing alike", led], [0, 1, 2]],
    [
      "written again, and one more",
      [cut, "Nothing", "More", led],
      [0, 1, null, 2],
    ],
    ["left out, and one more elsewhere", [wrote, led, "Nothing"], [1, 2, null]],
    ["all gone", [], []],
  ];
  for (const [name, now, pairs] of examples) {
    assert.deepEqual(pairsOf([cut, wrote, led], now), pairs, name);
  }
  assert.deepEqual(pairsOf([], [cut]), [null]);
  assert.deepEqual(pairsOf([cut, cut], [cut, cut]), [0, 1]);
});

test("a sheet that is the one of the CV differs in nothing", () => {
  const { texts, left } = compareSheets(exampleCv, structuredClone(exampleCv));
  assert.ok(texts.length > 30);
  assert.ok(texts.every(({ isSame, field, own }) => isSame && field === own));
  assert.deepEqual(left, []);
  assert.deepEqual(differingParts(exampleCv, exampleCv), []);
});

test("a text that changed is there with the one of the CV, bold included", () => {
  const field = "sections[1].items[0].highlights[1]";
  const before = "Wrote the end-to-end tests of the customer area";
  const value = ["Wrote the end-to-end ", { bold: "tests" }];
  const bold = [{ bold: before }];
  for (const now of [value, bold]) {
    const { texts } = compareSheets(
      exampleCv,
      changed({ do: "set", field, value: now }),
    );
    assert.deepEqual(
      texts.filter((it) => !it.isSame),
      [{ field, before, own: field, isSame: false }],
    );
  }
  const label = changed({ do: "set", field: "basics.label", value: "Tester" });
  assert.deepEqual(differing(label), [["basics.label", "basics.label"]]);
});

test("a line that was added has no text before, and the others follow their own", () => {
  const list = "sections[1].items[0].highlights";
  assert.deepEqual(differing(changed({ do: "add", list, at: 0 })), []);
  const sheet = changed(
    { do: "add", list, at: 0 },
    { do: "set", field: `${list}[0]`, value: "Invented line" },
  );
  assert.deepEqual(differing(sheet), [[`${list}[0]`, null]]);
  const { texts } = compareSheets(exampleCv, sheet);
  const moved = texts.find(({ field }) => field === `${list}[2]`);
  assert.deepEqual([moved?.isSame, moved?.own], [true, `${list}[1]`]);
});

test("what is left out says where it goes back", () => {
  const job = "sections[1].items[0]";
  assert.deepEqual(
    leftIn(changed({ do: "remove", field: `${job}.highlights[1]` })),
    [
      {
        field: `${job}.highlights[1]`,
        text: "Wrote the end-to-end tests of the customer area",
        to: `${job}.highlights`,
        at: 1,
      },
    ],
  );
  const both = leftIn(
    changed(
      { do: "remove", field: `${job}.location` },
      { do: "remove", field: "sections[1].items[1]" },
      { do: "remove", field: "sections[2]" },
      { do: "remove", field: "basics.summary" },
      { do: "remove", field: "basics.contacts[0]" },
    ),
  );
  assert.deepEqual(both, [
    {
      field: "basics.contacts[0]",
      text: "Example City",
      ...{ to: "basics.contacts", at: 0 },
    },
    {
      ...{ field: "basics.summary", text: "Profile" },
      ...{ to: "basics.summary", at: null },
    },
    {
      field: `${job}.location`,
      text: "Example City",
      ...{ to: `${job}.location`, at: null },
    },
    {
      field: "sections[1].items[1]",
      text: "Web developer, Imaginary Company",
      ...{ to: "sections[1].items", at: 1 },
    },
    { field: "sections[2]", text: "Projects", to: "sections", at: 2 },
  ]);
});

test("an experience is paired by its title, its name and its dates", () => {
  const sheet = changed(
    { do: "move", list: "sections[1].items", from: 1, to: 0 },
    { do: "set", field: "sections[1].items[1].position", value: "Developer" },
  );
  assert.deepEqual(differing(sheet), [
    ["sections[1].items[1].position", "sections[1].items[0].position"],
  ]);
  assert.deepEqual(leftIn(sheet), []);
});

test("a part that the CV does not have is all new", () => {
  const sections = exampleCv.sections.filter(
    ({ type }) => type !== "interests",
  );
  const { texts, left } = compareSheets({ ...exampleCv, sections }, exampleCv);
  const added = texts.filter((it) => !it.isSame);
  assert.deepEqual(
    added.map(({ field, before }) => [field, before]),
    ["title", "items[0].name", "items[1].name"].map((it) => [
      `sections[6].${it}`,
      null,
    ]),
  );
  assert.deepEqual(left, []);
});

test("a skill is known by its words, wherever it is, and the panel shows those left out", () => {
  const list = "sections[0].items[0].keywords";
  const sheet = changed(
    { do: "remove", field: `${list}[0]` },
    { do: "set", field: `${list}[0]`, value: "Invented Tool" },
    { do: "set", field: `${list}[1]`, value: [{ bold: "git" }] },
    { do: "move", list: "sections[0].items", from: 0, to: 1 },
  );
  assert.deepEqual(differing(sheet), [
    ["sections[0].items[1].keywords[0]", null],
    ["sections[0].items[1].keywords[1]", "sections[0].items[1].keywords[2]"],
  ]);
  assert.deepEqual(leftIn(sheet), []);
});

test("the parts that differ are named, and those where only the order does", () => {
  const sheet = changed(
    { do: "set", field: "scale", value: 0.9 },
    { do: "set", field: "sections[2].title", value: "My projects" },
    { do: "move", list: "sections[1].items", from: 0, to: 1 },
    { do: "move", list: "sections", from: 0, to: 1 },
    { do: "remove", field: "sections[7]" },
    { do: "remove", field: "basics.summary" },
  );
  assert.deepEqual(differingParts(exampleCv, sheet), [
    { what: "work", isMoved: true },
    { what: "projects", isMoved: false },
    { what: "order", isMoved: true },
    { what: "scale", isMoved: false },
  ]);
});
