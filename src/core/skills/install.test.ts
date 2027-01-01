import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { dataPaths } from "../cv/data-paths.ts";
import { installSkills } from "./install.ts";

const paths = dataPaths("/data", "linux");
const tool = { skills: "/tool/skills", toolCommand: '"/node" "/tool/main.ts"' };
const text = "Run `{{tool}} doctor`, then `{{tool}} --help`.\n";
const source = { "/tool/skills/apply/SKILL.md": text };
const installed = "/data/.claude/skills/apply/SKILL.md";

test("a skill is written in the data folder, with the command of the tool", async () => {
  const disk = memoryDisk(source);
  assert.deepEqual(await installSkills(tool, { disk, paths }), {
    ok: true,
    value: "/data/.claude/skills",
  });
  assert.equal(
    disk.files.get(installed),
    'Run `"/node" "/tool/main.ts" doctor`, then `"/node" "/tool/main.ts" --help`.\n',
  );
});

test("an old skill of the tool is replaced, and the ones of the person are left alone", async () => {
  const own = "/data/.claude/skills/mine/SKILL.md";
  const disk = memoryDisk({ ...source, [installed]: "old", [own]: "mine" });
  assert.ok((await installSkills(tool, { disk, paths })).ok);
  assert.match(String(disk.files.get(installed)), /doctor/);
  assert.equal(disk.files.get(own), "mine");
});

test("a skill that another program holds is a problem", async () => {
  const disk = memoryDisk(source, { locked: [installed] });
  assert.deepEqual(await installSkills(tool, { disk, paths }), {
    ok: false,
    problem: { name: "output-locked" },
  });
});

test("a tool without its skills is not a tool that installed them", async () => {
  const disk = memoryDisk();
  await assert.rejects(installSkills(tool, { disk, paths }), /no skills/);
});
