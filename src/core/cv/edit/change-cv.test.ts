import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleCv } from "../example.ts";
import type { Cv, Section } from "../format.ts";
import { blankSections, sectionTypes } from "./blanks.ts";
import { changeCv, changeFormat, finishCv, type Change } from "./change-cv.ts";

function changed(change: Change, cv: Cv = exampleCv): Cv {
  const result = changeCv(cv, change);
  assert.ok(result, JSON.stringify(change));
  return result;
}

function sectionOf<T extends Section["type"]>(cv: Cv, type: T) {
  const section = cv.sections.find((it) => it.type === type);
  assert.ok(section, type);
  return section as Extract<Section, { type: T }>;
}

const wrongFields = (cv: Cv) => {
  const finished = finishCv(cv);
  if (finished.ok) return [];
  return "fields" in finished.problem ? finished.problem.fields : null;
};

test("a text is replaced, cleaned, and the draft before is left as it was", () => {
  const before = structuredClone(exampleCv);
  const cv = changed({
    do: "set",
    field: "sections[1].items[0].highlights[1]",
    value: ["Wrote ", { bold: "every " }, "test"],
  });
  assert.deepEqual(sectionOf(cv, "work").items[0]?.highlights?.[1], [
    "Wrote ",
    { bold: "every" },
    " test",
  ]);
  assert.deepEqual(exampleCv, before);
});

test("an optional field that misses is added, and a number is accepted where the format has one", () => {
  const url = "https://workshop.example.com/";
  const field = "sections[1].items[0].url";
  const cv = changed({ do: "set", field, value: url });
  assert.equal(sectionOf(cv, "work").items[0]?.url, url);
  assert.equal(changed({ do: "set", field: "scale", value: 0.9 }).scale, 0.9);
});

test("what is typed wrong is kept in the draft, and its field is named", () => {
  const field = "sections[1].items[0].url";
  const cv = changed({ do: "set", field, value: "not an address" });
  assert.deepEqual(wrongFields(cv), [field]);
});

test("a change that the format does not know is refused", () => {
  const refused: Change[] = [
    { do: "set", field: "basics.age", value: "40" },
    { do: "set", field: "basics", value: "Camille" },
    { do: "set", field: "basics.label", value: ["a ", { bold: "b" }] },
    { do: "set", field: "sections[1].items[9].position", value: "a" },
    { do: "set", field: "sections[1].items[0].highlights", value: "a" },
    { do: "set", field: "sections[0].type", value: "work" },
    { do: "set", field: "scale", value: 9 },
    { do: "set", field: "theme", value: "other" },
    { do: "set", field: "version", value: 2 },
    { do: "set", field: "__proto__.label", value: "a" },
    { do: "set", field: "constructor", value: "a" },
    { do: "set", field: "", value: "a" },
    { do: "add", list: "sections" },
    { do: "add", list: "sections", type: "work" },
    { do: "add", list: "basics.summary" },
    { do: "add", list: "basics.label" },
    { do: "add", list: "basics.highlights" },
    { do: "add", list: "sections[1].items", at: 9 },
    { do: "move", list: "sections[1].items", from: 0, to: 2 },
    { do: "move", list: "sections[1].items[0].highlights[0]", from: 0, to: 1 },
    { do: "remove", field: "basics.firstName" },
    { do: "remove", field: "basics.contacts" },
    { do: "remove", field: "scale" },
    { do: "remove", field: "sections[1].items[0].position" },
    { do: "remove", field: "sections[1].items[0].url" },
  ];
  for (const change of refused) {
    assert.equal(changeCv(exampleCv, change), null, JSON.stringify(change));
  }
});

test("a change that is not one is refused before it is read", () => {
  for (const change of [
    null,
    { do: "erase", field: "basics" },
    { do: "set", field: "basics.label" },
    { do: "set", field: "basics.label", value: "a", more: 1 },
    { do: "move", list: "sections", from: -1, to: 0 },
    { do: "add", list: "sections", type: "hobbies" },
  ]) {
    assert.equal(changeFormat.safeParse(change).success, false);
  }
});

test("a new line goes where it is asked, or at the end", () => {
  const list = "sections[7].lines";
  const line = (at?: number) =>
    sectionOf(
      changed({ do: "add", list, ...(at === undefined ? {} : { at }) }),
      "other",
    ).lines;
  const [first, second] = sectionOf(exampleCv, "other").lines;
  assert.deepEqual(line(1), [first, "", second]);
  assert.deepEqual(line(), [first, second, ""]);
});

test("a list that the item does not have yet is made with its first line", () => {
  const cv = changed({ do: "add", list: "sections[3].items[1].lines" });
  assert.deepEqual(sectionOf(cv, "education").items[1]?.lines, [""]);
});

test("a new education goes in the column of the one before it", () => {
  const cv = changed({ do: "add", list: "sections[3].items", at: 2 });
  assert.equal(sectionOf(cv, "education").items[2]?.column, 2);
});

test("each part can be added to a CV without any, and names what has to be filled", () => {
  const empty: Cv = { ...exampleCv, sections: [] };
  const required: Record<Section["type"], string[]> = {
    skills: ["title", "items[0].name"],
    work: ["title", "items[0].position"],
    projects: ["title", "items[0].name"],
    education: ["title", "items[0].studyType"],
    certificates: ["title", "items[0].name"],
    languages: ["title", "items[0].language"],
    interests: ["title", "items[0].name"],
    other: ["title", "lines"],
  };
  for (const type of sectionTypes) {
    const cv = changed({ do: "add", list: "sections", type }, empty);
    assert.deepEqual(cv.sections, [blankSections[type]]);
    assert.deepEqual(
      wrongFields(cv),
      required[type].map((field) => `sections[0].${field}`),
    );
  }
});

test("the profile comes back once it is removed", () => {
  const without = changed({ do: "remove", field: "basics.summary" });
  assert.equal("summary" in without.basics, false);
  const cv = changed({ do: "add", list: "basics.summary" }, without);
  assert.deepEqual(wrongFields(cv), [
    "basics.summary.title",
    "basics.summary.text",
  ]);
});

test("a contact is added, moved and removed, down to the last one", () => {
  const list = "basics.contacts";
  let cv = changed({ do: "add", list, at: 0 });
  assert.deepEqual(cv.basics.contacts[0], { type: "email", text: "" });
  assert.deepEqual(wrongFields(cv), ["basics.contacts[0].text"]);
  cv = changed({ do: "move", list, from: 0, to: 3 }, cv);
  assert.equal(cv.basics.contacts[3]?.text, "");
  for (let left = 4; left > 0; left--) {
    cv = changed({ do: "remove", field: `${list}[0]` }, cv);
  }
  assert.deepEqual(cv.basics.contacts, []);
  assert.ok(finishCv(cv).ok);
});

test("a part moves with all it holds", () => {
  const cv = changed({ do: "move", list: "sections", from: 1, to: 0 });
  assert.deepEqual(
    cv.sections.slice(0, 3).map(({ type }) => type),
    ["work", "skills", "projects"],
  );
  assert.deepEqual(sectionOf(cv, "work"), sectionOf(exampleCv, "work"));
});

test("a list goes with its last line, and a part with its last item", () => {
  const project = changed({
    do: "remove",
    field: "sections[2].items[0].highlights[0]",
  });
  assert.equal(
    "highlights" in (sectionOf(project, "projects").items[0] ?? {}),
    false,
  );
  const cv = changed({ do: "remove", field: "sections[2].items[0]" });
  assert.ok(cv.sections.every(({ type }) => type !== "projects"));
  const line = { do: "remove", field: "sections[7].lines[0]" } as const;
  const other = changed(line, changed(line));
  assert.ok(other.sections.every(({ type }) => type !== "other"));
});

test("the file holds no empty text, and a required one is named", () => {
  let cv = changed({ do: "add", list: "sections[1].items", at: 0 });
  assert.deepEqual(wrongFields(cv), ["sections[1].items[0].position"]);
  const field = "sections[1].items[0].position";
  cv = changed({ do: "set", field, value: "Tester" }, cv);
  cv = changed({ do: "set", field: "basics.contactsTitle", value: " " }, cv);
  const finished = finishCv(cv);
  assert.ok(finished.ok);
  assert.deepEqual(sectionOf(finished.value, "work").items[0], {
    position: "Tester",
  });
  assert.equal("contactsTitle" in finished.value.basics, false);
});

test("a CV that nobody changed is finished as it is", () => {
  assert.deepEqual(finishCv(exampleCv), { ok: true, value: exampleCv });
});
