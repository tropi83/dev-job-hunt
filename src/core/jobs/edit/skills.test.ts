import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleCv } from "../../cv/example.ts";
import type { Cv } from "../../cv/format.ts";
import { adaptAnyway, skillsOf, type Skills } from "../adapt-cv.ts";
import {
  changeSkills,
  shareSkill,
  showSkills,
  type SkillAction,
} from "./skills.ts";

const chosen: Skills = [{ name: "Tools", keywords: ["Git", "Node.js"] }];
const typesOf = ({ sections }: Cv) => sections.map(({ type }) => type);

/** The example, with these skills. */
const cvWith = (items: Skills | null): Cv => ({
  ...exampleCv,
  sections: exampleCv.sections
    .filter(({ type }) => type !== "skills" || items !== null)
    .map((it) =>
      it.type === "skills" && items !== null ? { ...it, items } : it,
    ),
});

/** The skills of the sheet after an action, "gone" without them, or null when it is refused. */
function after(
  action: SkillAction,
  skills: Skills | null = chosen,
  cv = exampleCv,
) {
  const sheet = adaptAnyway(cv, skills === null ? {} : { skills });
  const next = changeSkills(sheet, action, cv);
  return next && (skillsOf(next) ?? "gone");
}

/** Each group, and its skills: in brackets those that the sheet does not show, with a star the added ones. */
function listed(cv: Cv, skills?: Skills, added: string[] = []) {
  const changes = skills === undefined ? {} : { skills, added };
  const write = (it: { text: string; at: number | null; isOwn: boolean }) =>
    `${it.at === null ? `[${it.text}]` : it.text}${it.isOwn ? "" : "*"}`;
  return showSkills(cv, changes).groups.map(
    ({ name, skills: all, ...group }) => [
      write({ text: name, ...group }),
      ...all.map(write),
    ],
  );
}

test("every skill of the CV is in the list, in its group, whether it is shown or not", () => {
  assert.deepEqual(listed(exampleCv), [
    ["Languages", "TypeScript", "SQL", "HTML and CSS"],
    ["Tools", "Node.js", "PostgreSQL", "Git"],
  ]);
  assert.deepEqual(listed(exampleCv, chosen), [
    ["Tools", "Git", "Node.js", "[PostgreSQL]"],
    ["[Languages]", "[TypeScript]", "[SQL]", "[HTML and CSS]"],
  ]);
  const { groups } = showSkills(exampleCv, { skills: chosen });
  assert.deepEqual(groups[0]?.skills, [
    { text: "Git", words: "git", at: 0, isOwn: true },
    { text: "Node.js", words: "node.js", at: 1, isOwn: true },
    { text: "PostgreSQL", words: "postgresql", at: null, isOwn: true },
  ]);
});

test("the skills stay in the list when their part has left the sheet", () => {
  const order = typesOf(exampleCv).filter((type) => type !== "skills");
  const { groups } = showSkills(exampleCv, { order });
  assert.deepEqual(
    groups.map(({ name, at, skills }) => [name, at, skills.length]),
    [
      ["Languages", null, 3],
      ["Tools", null, 3],
    ],
  );
});

test("a skill goes at the end of its group, with the exact text of the CV", () => {
  const bold = [{ bold: "Post" }, "greSQL"];
  const cv = cvWith([{ name: "Tools", keywords: ["Git", "Node.js", bold] }]);
  assert.deepEqual(after({ do: "tick", skill: "postgresql" }, chosen, cv), [
    { name: "Tools", keywords: ["Git", "Node.js", bold] },
  ]);
});

test("a group that the sheet does not have comes back with its skill", () => {
  assert.deepEqual(after({ do: "tick", skill: "sql" }), [
    ...chosen,
    { name: "Languages", keywords: ["SQL"] },
  ]);
  const alone = cvWith([...chosen, { name: "Accessibility" }]);
  assert.deepEqual(listed(alone, chosen)[1], [
    ...["[Accessibility]", "[Accessibility]"],
  ]);
  assert.deepEqual(
    after({ do: "tick", skill: "accessibility" }, chosen, alone),
    [...chosen, { name: "Accessibility" }],
  );
});

test("only a skill of the CV can be ticked, and only once", () => {
  for (const skill of ["invented tool", "git", "Git", ""]) {
    assert.equal(after({ do: "tick", skill }), null, skill);
  }
});

test("a skill is left out, and a group that loses its last one goes too", () => {
  assert.deepEqual(after({ do: "leave", group: 0, skill: 1 }, null), [
    { name: "Languages", keywords: ["TypeScript", "HTML and CSS"] },
    { name: "Tools", keywords: ["Node.js", "PostgreSQL", "Git"] },
  ]);
  const two = [...chosen, { name: "Languages", keywords: ["SQL"] }];
  assert.deepEqual(after({ do: "leave", group: 1, skill: 0 }, two), chosen);
  assert.deepEqual(after({ do: "leave", group: 1 }, two), chosen);
});

test("without its last skill the part leaves the sheet, and a ticked one brings it back", () => {
  const one = [{ name: "Tools", keywords: ["Git"] }];
  assert.equal(after({ do: "leave", group: 0 }), "gone");
  const sheet = changeSkills(
    adaptAnyway(exampleCv, { skills: one }),
    { do: "leave", group: 0, skill: 0 },
    exampleCv,
  );
  assert.ok(sheet);
  assert.equal(typesOf(sheet)[0], "work");
  const back = changeSkills(sheet, { do: "tick", skill: "git" }, exampleCv);
  assert.ok(back);
  assert.deepEqual(back.sections[0], {
    ...{ type: "skills", title: "Skills", items: one },
  });
});

test("a skill is added at the end of a group, and a group at the end of the part", () => {
  const add = (group: string, skill: string) =>
    after({ do: "addSkill", group, skill });
  assert.deepEqual(add("tools", "  Invented  Tool "), [
    { name: "Tools", keywords: ["Git", "Node.js", "Invented Tool"] },
  ]);
  // The name of a group that is left out is the one of the CV.
  assert.deepEqual(add("languages", "Rust"), [
    ...chosen,
    { name: "Languages", keywords: ["Rust"] },
  ]);
  assert.deepEqual(add("Methods", "Pairing"), [
    ...chosen,
    { name: "Methods", keywords: ["Pairing"] },
  ]);
  for (const [group, skill] of [
    ["Tools", " "],
    ["", "Rust"],
    ["Tools", "GIT"],
  ] as const) {
    assert.equal(add(group, skill), null);
  }
});

test("adding a skill of the CV ticks it, as the CV writes it", () => {
  const add = { do: "addSkill", group: "Tools", skill: "sql" } as const;
  assert.deepEqual(after(add), [
    ...chosen,
    { name: "Languages", keywords: ["SQL"] },
  ]);
});

test("a skill moves in its group, and a group among the others", () => {
  assert.deepEqual(after({ do: "moveSkill", group: 0, from: 1, to: 0 }), [
    { name: "Tools", keywords: ["Node.js", "Git"] },
  ]);
  const moved = after({ do: "moveGroup", from: 1, to: 0 }, null);
  assert.ok(Array.isArray(moved));
  assert.deepEqual(
    moved.map(({ name }) => name),
    ["Tools", "Languages"],
  );
});

test("a place that does not exist is refused", () => {
  const wrong: SkillAction[] = [
    { do: "leave", group: 4 },
    { do: "leave", group: 0, skill: 9 },
    { do: "moveSkill", group: 0, from: 0, to: 2 },
    { do: "moveSkill", group: 3, from: 0, to: 0 },
    { do: "moveGroup", from: 1, to: 0 },
  ];
  for (const action of wrong) assert.equal(after(action), null, action.do);
});

test("a skill that was added is marked, and one that is refused is apart", () => {
  const skills = [{ name: "Tools", keywords: ["Gone", "Git", "New"] }];
  assert.deepEqual(listed(exampleCv, skills, ["new"])[0], [
    ...["Tools", "Git", "New*", "[Node.js]", "[PostgreSQL]"],
  ]);
  const { refused } = showSkills(exampleCv, { skills, added: ["new"] });
  assert.deepEqual(refused, [
    { text: "Gone", words: "gone", group: 0, skill: 0 },
  ]);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 0 }, skills), [
    { name: "Tools", keywords: ["Git", "New"] },
  ]);
  const renamed = [{ name: "My tools", keywords: ["Git"] }];
  assert.equal(listed(exampleCv, renamed, ["My tools"])[0]?.[0], "My tools*");
});

test("without skills in the CV nor on the sheet, there is no list", () => {
  assert.deepEqual(showSkills(cvWith(null), {}), {
    ...{ refused: [], groups: [], canShare: false },
  });
  const add = { do: "addSkill", group: "Tools", skill: "Git" } as const;
  assert.equal(after(add, null, cvWith(null)), null);
  const { refused } = showSkills(cvWith(null), { skills: chosen });
  assert.equal(refused.length, 3);
});

test("a skill that the CV holds twice is shown once, and leaves every group", () => {
  const cv = cvWith([
    { name: "Tools", keywords: ["Git", "SQL"] },
    { name: "Data", keywords: [[{ bold: "sql" }], "R"] },
  ]);
  assert.deepEqual(listed(cv), [
    ["Tools", "Git", "SQL"],
    ["Data", "R"],
  ]);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 1 }, null, cv), [
    { name: "Tools", keywords: ["Git"] },
    { name: "Data", keywords: ["R"] },
  ]);
  assert.deepEqual(listed(cv, [{ name: "Tools", keywords: ["Git"] }]), [
    ["Tools", "Git", "[SQL]"],
    ["[Data]", "[R]"],
  ]);
});

test("a skill that is being written has no line in the list", () => {
  assert.deepEqual(
    listed(exampleCv, [{ name: "Tools", keywords: ["", "Git"] }])[0],
    [...["Tools", "Git", "[Node.js]", "[PostgreSQL]"]],
  );
});

test("a skill goes in the group of the CV that has the same name, or in a new one", () => {
  const sheet = adaptAnyway(exampleCv, {
    skills: [
      { name: "tools", keywords: ["Git", [{ bold: "Invented Tool" }]] },
      { name: "Methods", keywords: ["Pairing"] },
    ],
  });
  const share = (words: string, cv = exampleCv) => shareSkill(cv, sheet, words);
  const own = skillsOf(exampleCv) ?? assert.fail();
  const [languages, tools] = own;
  assert.deepEqual(share("invented tool"), {
    field: "sections[0].items",
    value: [
      languages,
      {
        ...{ name: "Tools" },
        keywords: [...(tools?.keywords ?? []), [{ bold: "Invented Tool" }]],
      },
    ],
  });
  assert.deepEqual(share("pairing")?.value, [
    ...own,
    { name: "Methods", keywords: ["Pairing"] },
  ]);
  assert.deepEqual([share("git"), share("unknown")], [null, null]);
  assert.equal(share("pairing", cvWith(null)), null);
});
