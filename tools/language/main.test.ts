import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("main.ts", import.meta.url));
const french = "donn\u00e9es";

// Neither the variables a git hook sets, nor those of the CI, may reach the repository of a test.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(GIT_|GITHUB_|CI$)/.test(name),
  ),
);

/** A repository whose first commit, in English, is already on origin/main. */
function repository(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "language-"));
  t.after(() => {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 5 });
  });
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8" });
  const add = (path: string, content: string) => {
    writeFileSync(join(cwd, path), content);
    git("add", path);
  };
  git("init", "--quiet", "--initial-branch=main");
  git("config", "user.name", "Camille Example");
  git("config", "user.email", "camille@example.com");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", "no-hooks");
  add("note.md", "# Note\n");
  git("commit", "--quiet", "--message", "First");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  const check = () => {
    const child = spawnSync(process.execPath, [main], {
      cwd,
      env,
      encoding: "utf8",
    });
    return { status: child.status, output: child.stdout + child.stderr };
  };
  return { git, add, check };
}

test("a repository in English is accepted, and so is a binary file", (t) => {
  const { add, check } = repository(t);
  add("image.bin", `\0${french}`);
  assert.deepEqual(check(), { status: 0, output: "" });
});

test("an accent is refused wherever it is, and the word is not shown", (t) => {
  const { git, add, check } = repository(t);
  add("page.md", `# Page\n${french}\n`);
  add(`${french}.md`, "# Page\n");
  git("switch", "--quiet", "--create", `fix/${french}`);
  git("commit", "--quiet", "--message", `Add\n\n${french}`);
  const { status, output } = check();
  assert.equal(status, 1);
  assert.match(output, /^ {2}page\.md:2$/m);
  assert.match(output, /^ {2}the name of a file, in \.$/m);
  assert.match(output, /^ {2}message of commit [0-9a-f]+:3$/m);
  assert.match(output, /^ {2}branch name:1$/m);
  assert.ok(!output.includes(french));
});
