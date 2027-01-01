import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { exampleCv } from "../cv/example.ts";
import type { Cv } from "../cv/format.ts";
import { adaptAnyway, adaptCv } from "./adapt-cv.ts";

const { label, summary, skills } = exampleApplication.changes;

function adapted(changes: Parameters<typeof adaptCv>[1]): Cv {
  const result = adaptCv(exampleCv, changes);
  assert.ok(result.ok);
  return result.value;
}

test("the title, the profile and the skills change, and nothing else", () => {
  const { basics, sections, ...settings } = adapted({ label, summary, skills });
  const { basics: before, sections: old, ...oldSettings } = exampleCv;
  assert.deepEqual(basics, { ...before, label, summary });
  assert.deepEqual(sections[0], {
    type: "skills",
    title: "Skills",
    items: skills,
  });
  assert.deepEqual(sections.slice(1), old.slice(1));
  assert.deepEqual(settings, oldSettings);
});

test("what an application does not change stays as it is", () => {
  assert.deepEqual(adapted({}), exampleCv);
  assert.deepEqual(adapted({ label }).sections, exampleCv.sections);
  assert.deepEqual(adapted({ skills }).basics, exampleCv.basics);
});

test("a skill that the CV does not hold is refused by its path", () => {
  const result = adaptCv(exampleCv, {
    skills: [
      { name: "Tools", keywords: ["Git", "Invented Tool"] },
      { name: "Accessibility" },
    ],
  });
  assert.deepEqual(result, {
    ok: false,
    problem: {
      name: "cv-skill-unknown",
      fields: ["changes.skills[0].keywords[1]", "changes.skills[1].name"],
    },
  });
});

test("bold, capitals and spaces do not make another skill, and a part of one does", () => {
  const same = [
    { name: " tools", keywords: [[{ bold: "node" }, ".JS"], "html  and CSS"] },
  ];
  assert.ok(adaptCv(exampleCv, { skills: same }).ok);
  const part = [{ name: "Tools", keywords: ["HTML"] }];
  assert.ok(!adaptCv(exampleCv, { skills: part }).ok);
});

test("without skills in the CV, none can be added", () => {
  const sections = exampleCv.sections.filter(({ type }) => type !== "skills");
  const result = adaptCv({ ...exampleCv, sections }, { skills });
  assert.ok(!result.ok);
  assert.equal(result.problem.fields.length, 3);
});

test("an application may have a size of its own", () => {
  assert.equal(adapted({ scale: 0.9 }).scale, 0.9);
  assert.equal(adapted({ label }).scale, exampleCv.scale);
});

test("the editor draws a skill that the CV does not hold", () => {
  const unknown = [{ name: "Tools", keywords: ["Invented Tool"] }];
  const { sections } = adaptAnyway(exampleCv, { skills: unknown });
  assert.deepEqual(sections[0], {
    ...{ type: "skills", title: "Skills", items: unknown },
  });
});
