import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { exampleCv } from "../cv/example.ts";
import type { Cv, Section } from "../cv/format.ts";
import { isSame } from "../json.ts";
import { adaptAnyway, adaptCv, changesBetween } from "./adapt-cv.ts";
import type { Changes } from "./application.ts";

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

function partOf<T extends Section["type"]>(type: T) {
  const part = exampleCv.sections.find((it) => it.type === type);
  return (part ?? assert.fail(type)) as Extract<Section, { type: T }>;
}

const typesOf = ({ sections }: Cv) => sections.map(({ type }) => type);
const ownTypes = typesOf(exampleCv);
const work: Section = {
  ...partOf("work"),
  items: partOf("work").items.slice(0, 1),
};

test("a part of the application takes the place of the one of the CV", () => {
  const { basics, sections } = adapted({
    ...{ firstName: "Dominique", contacts: [], sections: [work] },
    contactsTitle: "Contact",
  });
  assert.deepEqual(
    [basics.firstName, basics.lastName, basics.contactsTitle],
    ["Dominique", exampleCv.basics.lastName, "Contact"],
  );
  assert.deepEqual(basics.contacts, []);
  assert.deepEqual(sections[1], work);
  assert.deepEqual(
    sections.toSpliced(1, 1),
    exampleCv.sections.toSpliced(1, 1),
  );
});

test("a profile and a title can be left out", () => {
  const basics = { ...exampleCv.basics, contactsTitle: "Contact" };
  const changes = { summary: null, contactsTitle: null };
  const { basics: left } = adaptAnyway({ ...exampleCv, basics }, changes);
  assert.deepEqual(
    ["summary" in left, "contactsTitle" in left],
    [false, false],
  );
});

test("the order says which parts are shown, and passes over those that are gone", () => {
  const sections = exampleCv.sections.filter(({ type }) => type !== "projects");
  const cv = { ...exampleCv, sections };
  const order = ["work", "projects", "skills"] as const;
  assert.deepEqual(typesOf(adaptAnyway(cv, { order: [...order] })), [
    ...["work", "skills"],
  ]);
  // A part that the CV does not have comes at the end.
  const projects = partOf("projects");
  assert.deepEqual(typesOf(adaptAnyway(cv, { sections: [projects] })), [
    ...typesOf(cv),
    "projects",
  ]);
});

test("the changes between a CV and its sheet are those that made the sheet", () => {
  const titled = { ...partOf("skills"), title: "Tools" };
  const all: Changes[] = [
    {},
    { label, summary, skills, scale: 0.9 },
    { firstName: "Dominique", lastName: "INVENTED", summary: null },
    { contacts: [], contactsTitle: "Contact" },
    { sections: [work], order: ownTypes.toReversed() },
    { sections: [titled], order: ["skills", "work"] },
    { order: ownTypes.slice(1) },
  ];
  for (const changes of all) {
    const sheet = adaptAnyway(exampleCv, changes);
    assert.deepEqual(changesBetween(exampleCv, sheet), changes);
  }
});

test("what is the same as in the CV is not a change", () => {
  const same: Changes = {
    ...{ label: exampleCv.basics.label, scale: exampleCv.scale },
    ...{ skills: partOf("skills").items, sections: [partOf("work")] },
    order: [...ownTypes],
  };
  const sheet = adaptAnyway(exampleCv, same);
  assert.deepEqual(changesBetween(exampleCv, sheet), {});
  assert.ok(
    isSame({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 }),
  );
  assert.ok(!isSame({ a: ["b", "c"] }, { a: ["c", "b"] }));
});

test("a skill that the person added is accepted, and another one is still refused", () => {
  const items = [{ name: "Tools", keywords: ["Git", "New", "Invented Tool"] }];
  const refusedIn = (changes: Changes) => {
    const result = adaptCv(exampleCv, changes);
    return result.ok ? [] : result.problem.fields;
  };
  const added = [[{ bold: "new" }]];
  assert.deepEqual(refusedIn({ skills: items, added }), [
    "changes.skills[0].keywords[2]",
  ]);
  const part: Section = { type: "skills", title: "My tools", items };
  assert.deepEqual(refusedIn({ sections: [work, part], added }), [
    "changes.sections[1].items[0].keywords[2]",
  ]);
  const both = [...added, "Invented Tool"];
  assert.deepEqual(refusedIn({ skills: items, added: both }), []);
});

test("skills without a title are never drawn without a word", () => {
  const sections = exampleCv.sections.filter(({ type }) => type !== "skills");
  const cv = { ...exampleCv, sections };
  const changes = { skills: [{ name: "Git" }], added: ["Git"] };
  assert.ok(!adaptCv(cv, changes).ok);
  // The editor shows them, and asks for the title.
  assert.deepEqual(adaptAnyway(cv, changes).sections.at(-1), {
    ...{ type: "skills", title: "", items: [{ name: "Git" }] },
  });
});
