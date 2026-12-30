import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { describeTool } from "./tool.ts";

// A git hook that runs these tests gives them the variables of its own repository.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

function git(folder: string, ...args: string[]): string {
  const settings = ["user.name=Example", "user.email=example@example.com"];
  settings.push("commit.gpgsign=false", "init.defaultBranch=main");
  return execFileSync(
    "git",
    [...settings.flatMap((it) => ["-c", it]), ...args],
    { cwd: folder, env, encoding: "utf8" },
  ).trim();
}

/** A folder that looks like the one of the tool, outside any repository. */
function toolFolder(t: TestContext, ...inside: string[]): string {
  const root = mkdtempSync(join(tmpdir(), "tool-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const folder = join(root, ...inside);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), '{ "version": "1.2.3" }');
  return folder;
}

function commitAll(folder: string): string {
  git(folder, "init", "--quiet");
  git(folder, "add", "--all");
  git(folder, "commit", "--quiet", "--message", "Example");
  return git(folder, "rev-parse", "HEAD");
}

const unknown = { version: "1.2.3", commit: null, hasUncommittedChanges: null };

test("the commit of the tool is read, and whether something changed since", async (t) => {
  const folder = toolFolder(t);
  const commit = commitAll(folder);
  const expected = { version: "1.2.3", commit };
  assert.deepEqual(await describeTool(folder), {
    ...expected,
    hasUncommittedChanges: false,
  });
  writeFileSync(join(folder, "new.txt"), "");
  assert.deepEqual(await describeTool(folder), {
    ...expected,
    hasUncommittedChanges: true,
  });
});

test("a copy inside another repository does not take its commit", async (t) => {
  const folder = toolFolder(t, "copies", "tool");
  commitAll(join(folder, "..", ".."));
  assert.deepEqual(await describeTool(folder), unknown);
});

test("a copy outside any repository, or without a commit, has none", async (t) => {
  const folder = toolFolder(t);
  assert.deepEqual(await describeTool(folder), unknown);
  git(folder, "init", "--quiet");
  assert.deepEqual(await describeTool(folder), unknown);
});

test("the variables of a git hook do not lead to another repository", async (t) => {
  const other = toolFolder(t);
  commitAll(other);
  const folder = toolFolder(t);
  const commit = commitAll(folder);
  const before = process.env["GIT_DIR"];
  process.env["GIT_DIR"] = join(other, ".git");
  t.after(() => {
    if (before === undefined) delete process.env["GIT_DIR"];
    else process.env["GIT_DIR"] = before;
  });
  assert.equal((await describeTool(folder)).commit, commit);
});

test("the version is the one of the project", async () => {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const { version } = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8"),
  ) as { version: string };
  assert.equal((await describeTool(root)).version, version);
});
