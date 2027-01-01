import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("main.ts", import.meta.url));
const local = ["camille.exemple", "entreprise-inventee.fr"];
const email = local.join("@");
const token = [
  "xoxb",
  "1234567890123",
  "1234567890123",
  "AbCdEfGhIjKlMnOpQrStUvWx",
].join("-");

// Neither the variables a git hook sets, nor those of the CI, may reach the repository of a test.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(GIT_|GITHUB_|CI$)/.test(name),
  ),
);

function repository(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "guard-"));
  t.after(() => {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 5 });
  });
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8" });
  git("init", "--quiet", "--initial-branch=main");
  git("config", "user.name", "Camille Exemple");
  git("config", "user.email", "camille@example.com");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", "no-hooks");
  git("config", "core.autocrlf", "false");
  // Never the list of the person who runs the tests.
  const dataDir = join(cwd, ".git", "data");
  mkdirSync(dataDir);
  writeFileSync(
    join(dataDir, "guard-words.txt"),
    "# Companies\nSociété Inventée\n",
  );
  return {
    git,
    write: (path: string, text: string | Buffer) => {
      writeFileSync(join(cwd, path), text);
    },
    guard: (args: string[], extra: NodeJS.ProcessEnv = {}) =>
      new Promise<{ status: number; output: string }>((resolve) => {
        const options = {
          cwd,
          env: { ...env, DEV_JOB_HUNT_DATA_DIR: dataDir, ...extra },
        };
        const child = execFile(
          process.execPath,
          [main, ...args],
          options,
          (_, stdout, stderr) => {
            resolve({ status: child.exitCode ?? -1, output: stdout + stderr });
          },
        );
      }),
  };
}

// Each test starts several programs: they wait for one another only when they must.
describe("the guard", { concurrency: true }, () => {
  it("an email in a staged file is refused, and never shown", async (t) => {
    const { git, write, guard } = repository(t);
    write("note.md", `# Note\n${email}\n`);
    git("add", "note.md");
    // What is staged counts, not what is on the disk.
    write("note.md", "# Note\n");
    const { status, output } = await guard(["staged"]);
    assert.equal(status, 1);
    assert.match(output, /note\.md:2: email address/);
    assert.doesNotMatch(output, /camille/);
  });

  it("a secret in a staged file is refused, and never shown", async (t) => {
    const { git, write, guard } = repository(t);
    write("config.ts", `export const token = "${token}";\n`);
    git("add", "config.ts");
    const { status, output } = await guard(["staged"]);
    assert.equal(status, 1);
    assert.match(output, /config\.ts:1: secret/);
    assert.ok(!output.includes("AbCdEf"));
  });

  it("a clean staged file is accepted, and a file that is not staged is not read", async (t) => {
    const { git, write, guard } = repository(t);
    write("clean.md", "# Clean\n");
    write("draft.md", email);
    git("add", "clean.md");
    assert.deepEqual(await guard(["staged"]), { status: 0, output: "" });
  });

  it("a forbidden file is refused, even when it is binary", async (t) => {
    const { git, write, guard } = repository(t);
    write("cv.pdf", "%PDF\0");
    git("add", "cv.pdf");
    const { status, output } = await guard(["staged"]);
    assert.equal(status, 1);
    assert.match(output, /cv\.pdf: forbidden file/);
  });

  it("a file name that holds personal data is refused, and never shown", async (t) => {
    const { git, write, guard } = repository(t);
    write(`${email}.md`, `${email}\n`);
    git("add", ".");
    const { status, output } = await guard(["staged"]);
    assert.equal(status, 1);
    assert.match(output, /in the file name/);
    assert.doesNotMatch(output, /camille/);
  });

  it("a word of the personal list is refused, and never shown", async (t) => {
    const { git, write, guard } = repository(t);
    write("note.md", "Interview at societe inventee\n");
    git("add", "note.md");
    const { status, output } = await guard(["staged"]);
    assert.equal(status, 1);
    assert.match(output, /note\.md:1: word of your list/);
    assert.doesNotMatch(output, /societe/);
  });

  for (const mode of ["staged", "message", "repository"]) {
    it(`without a personal list, ${mode} is refused with its path, except in CI`, async (t) => {
      const { git, write, guard } = repository(t);
      git("commit", "--quiet", "--allow-empty", "--message", "First");
      git("update-ref", "refs/remotes/origin/main", "HEAD");
      write("message", "Title\n");
      const args = mode === "message" ? [mode, "message"] : [mode];
      const folder = join(tmpdir(), "no-folder-here");
      const none = { DEV_JOB_HUNT_DATA_DIR: folder };
      const { status, output } = await guard(args, none);
      assert.equal(status, 1);
      assert.match(output, /^Refused: .*\n {2}no list of your own words\./);
      assert.ok(output.endsWith(`\n  ${join(folder, "guard-words.txt")}\n`));
      assert.deepEqual(await guard(args, { ...none, CI: "true" }), {
        status: 0,
        output: "",
      });
    });
  }

  it("without a personal list, what else is wrong is shown too", async (t) => {
    const { git, write, guard } = repository(t);
    write("note.md", email);
    git("add", "note.md");
    const { output } = await guard(["staged"], {
      DEV_JOB_HUNT_DATA_DIR: join(tmpdir(), "no-folder-here"),
    });
    assert.match(output, /no list of your own words/);
    assert.match(output, /note\.md:1: email address/);
  });

  it("a personal list without a word is accepted, and the guard says so, except in CI", async (t) => {
    const { write, guard } = repository(t);
    for (const list of ["", "# Companies\n"]) {
      write(".git/data/guard-words.txt", list);
      const { status, output } = await guard(["staged"]);
      assert.equal(status, 0);
      assert.match(output, /^Guard: guard-words\.txt holds no word, .*\n$/);
      assert.deepEqual(await guard(["staged"], { CI: "true" }), {
        status: 0,
        output: "",
      });
    }
  });

  it("a personal list that is not in UTF-8 is refused, rather than ignored", async (t) => {
    const { write, guard } = repository(t);
    // What PowerShell 5.1 writes with ">", then with Set-Content.
    for (const encoding of ["utf16le", "latin1"] as const) {
      const list = Buffer.from("Société Inventée\n", encoding);
      write(".git/data/guard-words.txt", list);
      const { status, output } = await guard(["staged"]);
      assert.equal(status, 1, encoding);
      assert.match(output, /guard-words\.txt is not in UTF-8/);
    }
  });

  it("the branch name is read", async (t) => {
    const { git, guard } = repository(t);
    git("switch", "--quiet", "--create", email);
    const { status, output } = await guard(["staged"]);
    assert.equal(status, 1);
    assert.match(output, /branch name:1: email address/);
  });

  it("the commit message is read, without its comments nor its diff", async (t) => {
    const { write, guard } = repository(t);
    const scissors = "# ------------------------ >8 ------------------------";
    write("message", `Title\n\n# ${email}\n${scissors}\n-${email}\n`);
    assert.equal((await guard(["message", "message"])).status, 0);
    write("message", `Title\n\nMet ${email}\n`);
    const { status, output } = await guard(["message", "message"]);
    assert.equal(status, 1);
    assert.match(output, /commit message:3: email address/);
  });

  it("repository reads the tracked files, the new messages and the branch of the pull request", async (t) => {
    const { git, write, guard } = repository(t);
    write("clean.md", "# Clean\n");
    git("add", "clean.md");
    git("commit", "--quiet", "--message", "First");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    assert.deepEqual(await guard(["repository"]), { status: 0, output: "" });
    assert.equal(
      (await guard(["repository"], { GITHUB_HEAD_REF: email })).status,
      1,
    );

    git("commit", "--quiet", "--allow-empty", "--message", `Met ${email}`);
    assert.match(
      (await guard(["repository"])).output,
      /message of commit [0-9a-f]+:1: email address/,
    );

    git("update-ref", "refs/remotes/origin/main", "HEAD");
    write("dirty.md", email);
    git("add", "dirty.md");
    assert.match(
      (await guard(["repository"])).output,
      /dirty\.md:1: email address/,
    );
  });

  it("an unknown mode is refused, rather than checking nothing", async (t) => {
    const { status, output } = await repository(t).guard(["stagde"]);
    assert.equal(status, 1);
    assert.match(output, /Usage/);
  });
});
