import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { exampleCv } from "../core/cv/example.ts";
import { errorNames } from "../core/error-names.ts";
import { adaptCv } from "../core/jobs/adapt-cv.ts";
import { readApplication } from "../core/jobs/application.ts";
import { help } from "../messages/en.ts";

const folder = new URL("../../skills/", import.meta.url);
const textOf = (skill: string) =>
  readFileSync(new URL(`${skill}/SKILL.md`, folder), "utf8");
const skills = ["find-offers", "prepare-application"];

test("the tool brings these skills", () => {
  assert.deepEqual(readdirSync(folder).toSorted(), skills);
});

for (const skill of skills) {
  test(`${skill}: Claude Code can find it by its name and its description`, () => {
    const [, front = ""] = textOf(skill).split("---\n");
    const [name = "", description = ""] = front.split("\n");
    assert.equal(name, `name: ${skill}`);
    assert.match(description, /^description: \S/);
    // Claude Code cuts a longer one.
    assert.ok(description.length < 1500);
  });

  test(`${skill}: the commands and the errors it names exist`, () => {
    const text = textOf(skill);
    const commands = [...text.matchAll(/`\{\{tool\}\} ([^`]+)`/g)];
    assert.ok(commands.length > 0);
    for (const [, command = ""] of commands) {
      const shown = `\n  ${command.replace(" --json", "")}`;
      assert.ok(help.includes(shown), command);
    }
    const known: readonly string[] = errorNames;
    for (const [, error = ""] of text.matchAll(/^\| `([^`]+)` +\|/gm)) {
      assert.ok(known.includes(error), error);
    }
  });
}

test("no skill gives an address of a site that refuses programs", () => {
  const refused =
    /https?:\/\/[^\s`)]*(?:linkedin|hellowork|welcometothejungle|indeed|apec|motsCles)/i;
  for (const skill of skills) assert.doesNotMatch(textOf(skill), refused);
});

test("the example of an application is accepted with the example of a CV", () => {
  const [, example = ""] =
    /```json\n([\s\S]*?)```/.exec(textOf("prepare-application")) ?? [];
  const application = readApplication(example);
  assert.ok(application.ok);
  assert.ok(adaptCv(exampleCv, application.value.changes).ok);
});

test("an application that exists is read again before it is changed", () => {
  const text = textOf("prepare-application");
  assert.match(text, /`\{\{tool\}\} application edit <name>`/u);
  assert.match(text, /read its files again/u);
});
