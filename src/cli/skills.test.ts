import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { exampleCv } from "../core/cv/example.ts";
import { errorNames } from "../core/error-names.ts";
import { adaptCv } from "../core/jobs/adapt-cv.ts";
import { readApplication } from "../core/jobs/application.ts";
import { compareSheets } from "../core/jobs/edit/compare.ts";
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

test("the example of an adapted part only changes the words of a line", () => {
  const blocks = [
    ...textOf("prepare-application").matchAll(/```json\n([\s\S]*?)```/g),
  ].map(([, block = ""]) => JSON.parse(block) as object);
  const [application, changes] = blocks;
  const read = readApplication(JSON.stringify({ ...application, changes }));
  assert.ok(read.ok);
  const sheet = adaptCv(exampleCv, read.value.changes);
  assert.ok(sheet.ok);
  const { texts, left } = compareSheets(exampleCv, sheet.value);
  const changed = texts.filter(({ isSame }) => !isSame);
  assert.deepEqual(left, []);
  assert.deepEqual(
    changed.map(({ field }) => field.replace(/^.*\]\./u, "")),
    ["highlights[0]"],
  );
  assert.ok(changed.every(({ before }) => before !== null));
});

test("Claude changes no fact, and leaves to the person what only they can say", () => {
  const text = textOf("prepare-application");
  assert.match(text, /Never change a date, a figure/u);
  assert.match(text, /Never write `added`/u);
  assert.match(text, /only write `note` when they ask/u);
  assert.match(text, /before and after/u);
});

test("an application that exists is read again before it is changed", () => {
  const text = textOf("prepare-application");
  assert.match(text, /`\{\{tool\}\} application edit <name>`/u);
  assert.match(text, /read its files again/u);
});
