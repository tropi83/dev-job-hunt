import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleCv } from "../../cv/example.ts";
import type { Cv } from "../../cv/format.ts";
import type { Skills } from "../adapt-cv.ts";
import { changeSkills, showSkills, type SkillAction } from "./skills.ts";

const chosen: Skills = [{ name: "Tools", keywords: ["Git", "Node.js"] }];

/** The example, with these skills. */
const cvWith = (items: Skills | null): Cv => ({
  ...exampleCv,
  sections: exampleCv.sections
    .filter(({ type }) => type !== "skills" || items !== null)
    .map((it) =>
      it.type === "skills" && items !== null ? { ...it, items } : it,
    ),
});

/** The skills after an action, `own` for those of the CV, or null when it is refused. */
function after(
  action: SkillAction,
  skills: Skills | null = chosen,
  cv = exampleCv,
) {
  const changes = skills === null ? {} : { skills };
  const next = changeSkills({ label: "Tester", ...changes }, action, cv);
  if (next === null) return null;
  assert.equal(next.label, "Tester");
  return next.skills ?? "own";
}

test("the skills that are left out are shown by the groups of the CV", () => {
  const { unknown, groups, left } = showSkills(exampleCv, chosen);
  assert.deepEqual(unknown, []);
  assert.deepEqual(groups, [
    {
      name: "Tools",
      skills: [
        { text: "Git", words: "git", at: 0 },
        { text: "Node.js", words: "node.js", at: 1 },
      ],
    },
  ]);
  assert.deepEqual(
    left.map(({ name, skills }) => [name, skills.map(({ text }) => text)]),
    [
      ["Languages", ["TypeScript", "SQL", "HTML and CSS"]],
      ["Tools", ["PostgreSQL"]],
    ],
  );
});

test("without a change, the skills are those of the CV, and none is left out", () => {
  const { groups, left } = showSkills(exampleCv, undefined);
  assert.deepEqual(
    groups.map(({ name }) => name),
    ["Languages", "Tools"],
  );
  assert.deepEqual(left, []);
});

test("a skill goes at the end of its group, with the exact text of the CV", () => {
  const bold = [{ bold: "Post" }, "greSQL"];
  const cv = cvWith([{ name: "Tools", keywords: ["Git", "Node.js", bold] }]);
  assert.deepEqual(after({ do: "tick", skill: "postgresql" }, chosen, cv), [
    { name: "Tools", keywords: ["Git", "Node.js", bold] },
  ]);
});

test("a group that the application does not have comes back with its skill", () => {
  assert.deepEqual(after({ do: "tick", skill: "sql" }), [
    ...chosen,
    { name: "Languages", keywords: ["SQL"] },
  ]);
  const alone = cvWith([...chosen, { name: "Accessibility" }]);
  assert.deepEqual(
    after({ do: "tick", skill: "accessibility" }, chosen, alone),
    [...chosen, { name: "Accessibility" }],
  );
});

test("a skill that the CV does not hold, or that is there already, cannot be added", () => {
  for (const skill of ["invented tool", "git", "Git", ""]) {
    assert.equal(after({ do: "tick", skill }), null, skill);
  }
  assert.equal(after({ do: "tick", skill: "sql" }, chosen, cvWith(null)), null);
});

test("a skill is left out, and a group that loses its last one goes too", () => {
  const [languages, tools] = showSkills(exampleCv, undefined).groups;
  assert.equal(languages?.skills.length, 3);
  assert.equal(tools?.skills.length, 3);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 1 }, null), [
    { name: "Languages", keywords: ["TypeScript", "HTML and CSS"] },
    { name: "Tools", keywords: ["Node.js", "PostgreSQL", "Git"] },
  ]);
  const two = [...chosen, { name: "Languages", keywords: ["SQL"] }];
  assert.deepEqual(after({ do: "leave", group: 1, skill: 0 }, two), chosen);
  assert.deepEqual(after({ do: "leave", group: 1 }, two), chosen);
});

test("the last group cannot be left out", () => {
  assert.equal(after({ do: "leave", group: 0 }), null);
  const one = [{ name: "Tools", keywords: ["Git"] }];
  assert.equal(after({ do: "leave", group: 0, skill: 0 }, one), null);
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

test("a skill that the CV no longer holds is shown apart, and can be removed", () => {
  const skills = [{ name: "Tools", keywords: ["Gone", "Git"] }];
  const { unknown, groups, left } = showSkills(exampleCv, skills);
  const gone = { text: "Gone", words: "gone", group: 0, skill: 0 };
  assert.deepEqual(unknown, [gone]);
  assert.deepEqual(groups[0]?.skills, [{ text: "Git", words: "git", at: 1 }]);
  assert.equal(left.length, 2);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 0 }, skills), [
    { name: "Tools", keywords: ["Git"] },
  ]);
});

test("when nothing else is left, the skills of the CV come back", () => {
  const leave = { do: "leave", group: 0 } as const;
  assert.equal(after(leave, [{ name: "Gone", keywords: ["Git"] }]), "own");
  const last = [{ name: "Tools", keywords: ["Gone"] }];
  assert.equal(after({ ...leave, skill: 0 }, last), "own");
  assert.equal(after(leave, chosen, cvWith(null)), "own");
});

test("without skills in the CV, those of the application can only be removed", () => {
  const { unknown, groups, left } = showSkills(cvWith(null), chosen);
  assert.deepEqual(
    unknown.map(({ text }) => text),
    ["Tools", "Git", "Node.js"],
  );
  assert.deepEqual([groups, left], [[], []]);
  assert.deepEqual(showSkills(cvWith(null), undefined).groups, []);
});

test("a skill that the CV holds twice is shown once, and leaves every group", () => {
  const cv = cvWith([
    { name: "Tools", keywords: ["Git", "SQL"] },
    { name: "Data", keywords: [[{ bold: "sql" }], "R"] },
  ]);
  const texts = showSkills(cv, undefined).groups.map(({ skills }) =>
    skills.map(({ text }) => text),
  );
  assert.deepEqual(texts, [["Git", "SQL"], ["R"]]);
  assert.deepEqual(after({ do: "leave", group: 0, skill: 1 }, null, cv), [
    { name: "Tools", keywords: ["Git"] },
    { name: "Data", keywords: ["R"] },
  ]);
  const { left } = showSkills(cv, [{ name: "Tools", keywords: ["Git"] }]);
  assert.deepEqual(
    left.map(({ skills }) => skills.map(({ text }) => text)),
    [["SQL"], ["R"]],
  );
});
