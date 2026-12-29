---
title: Guard every commit
order: 2
issue: 3
github:
  state: closed
  pr: 9
  merged_at: 2026-12-29T19:02:58Z
  synced_at: 2026-12-29T20:39:58.260Z
---

# Guard every commit

The repository is public and the project will handle CVs. This task adds a guard that refuses secrets and personal data before each
commit, then in CI. It comes before any code that touches the user's data.

**Files**

- Create: `tools/guard/personal-data.ts`, `tools/guard/secrets.ts`, `tools/guard/subjects.ts`, `tools/guard/main.ts`
- Create: `.githooks/pre-commit`, `.githooks/commit-msg`, `.secretlintignore`
- Modify: `package.json`, `pnpm-lock.yaml`, `CLAUDE.md`
- Test: `tools/guard/personal-data.test.ts`, `tools/guard/main.test.ts`

**Interfaces**

- Consumes: the scripts `check:*` of `package.json`, which `pnpm run check` runs all.
- Produces: `node tools/guard/main.ts staged | repository | message <file>`, which returns 0 or 1; `findPersonalData(text)`,
  `isForbiddenFile(path)`, `findSecretLines(path, text)` and the type `Subject`.

**Criteria**

- [ ] A fake email in a staged file is refused, with its file and its line, without being shown.
- [ ] `git ls-files -s .githooks` shows `100755` for the two hooks. Added from Windows they are in `100644`, and Linux and macOS
  ignore them.
- [ ] `ccgh doctor` sees the hook that runs before a commit.
- [ ] `.pnpm-store` is excluded from secretlint.

## Write the tests

- [ ] **Write the failing tests**

`tools/guard/personal-data.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { findPersonalData, isForbiddenFile } from "./personal-data.ts";

// Put together here, so that the guard does not refuse its own tests.
const email = ["camille.exemple", "entreprise-inventee.fr"].join("@");
const phone = ["06", "00", "00", "00", "00"];
const home = (separator: string) =>
  ["C:", "Users", "camille", "cv"].join(separator);

const refused: [string, string, string][] = [
  ["an email", `write to ${email}, thanks`, "email"],
  ["a French phone number", `tel. ${phone.join(" ")}`, "phone"],
  ["a phone number without spaces", phone.join(""), "phone"],
  [
    "an international phone number",
    ["+33 6", ...phone.slice(1)].join(" "),
    "phone",
  ],
  ["a Windows home", home("\\"), "machine-path"],
  ["a Windows home written in JSON", home("\\\\"), "machine-path"],
  ["a Windows home with slashes", home("/"), "machine-path"],
  ["a Linux home", ["", "home", "camille", "cv"].join("/"), "machine-path"],
  ["a macOS home", ["", "Users", "camille", "cv"].join("/"), "machine-path"],
];

for (const [title, text, kind] of refused) {
  test(`${title} is found, with its line`, () => {
    assert.deepEqual(findPersonalData(`nothing here\n${text}\n`), [
      { line: 2, kind },
    ]);
  });
}

const accepted = [
  "camille@example.com",
  "Co-Authored-By: Claude <noreply@anthropic.com>",
  "12345+pseudo@users.noreply.github.com",
  "git@github.com:pseudo/repository.git",
  "pnpm@11.29.1 and @types/node@26.6.12",
  "C:\\Users\\exemple\\cv and /home/runner/work and %APPDATA%\\dev-job-hunt",
  "https://example.com/home/page",
  "2026-12-29 13:30, 0123456789abcdef0123456789abcdef",
];

for (const text of accepted) {
  test(`accepted: ${text}`, () => {
    assert.deepEqual(findPersonalData(text), []);
  });
}

test("a very long line is read at once", { timeout: 2000 }, () => {
  assert.deepEqual(findPersonalData("a".repeat(2_000_000)), []);
});

test("files that hold personal data by nature are forbidden", () => {
  const forbidden = [
    ".env",
    "app/.env.local",
    "cv.pdf",
    "Letter.DOCX",
    "exports/cv.odt",
    "key.pem",
  ];
  for (const path of forbidden) assert.equal(isForbiddenFile(path), true, path);
  for (const path of [".env.example", "src/env.ts", "docs/pdf.md"]) {
    assert.equal(isForbiddenFile(path), false, path);
  }
});
```

`tools/guard/main.test.ts`, which runs the real guard in temporary git repositories:

```ts
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
  return {
    git,
    write: (path: string, text: string) => {
      writeFileSync(join(cwd, path), text);
    },
    guard: (args: string[], extra: NodeJS.ProcessEnv = {}) =>
      new Promise<{ status: number; output: string }>((resolve) => {
        const options = { cwd, env: { ...env, ...extra } };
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
```

- [ ] **See them fail**: `node --test "tools/**/*.test.ts"`. All fail, because the guard does not exist.

## Write the guard

- [ ] **Declare secretlint and the hooks.** `package.json` becomes:

```json
{
  "name": "dev-job-hunt",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@11.29.1",
  "engines": {
    "node": ">=26 <27"
  },
  "scripts": {
    "check": "pnpm run \"/^check:/\"",
    "check:format": "prettier --check .",
    "check:guard": "node tools/guard/main.ts repository",
    "check:lint": "eslint . --max-warnings 0",
    "check:test": "node --test \"src/**/*.test.ts\" \"tools/**/*.test.ts\"",
    "check:types": "tsc",
    "format": "prettier --write .",
    "prepare": "git config core.hooksPath .githooks"
  },
  "devDependencies": {
    "@types/node": "26.6.12",
    "eslint": "10.17.0",
    "prettier": "3.10.3",
    "secretlint": "15.1.0",
    "typescript": "6.0.3",
    "typescript-eslint": "8.77.0"
  }
}
```

`.githooks/pre-commit`:

```sh
#!/bin/sh
exec node tools/guard/main.ts staged
```

`.githooks/commit-msg`:

```sh
#!/bin/sh
exec node tools/guard/main.ts message "$1"
```

`.secretlintignore`, for whoever runs `secretlint` by hand:

```
.pnpm-store/
```

- [ ] **Write the code**

`tools/guard/personal-data.ts`:

```ts
export type Kind = "email" | "phone" | "machine-path";

/** Where personal data was found. The value itself is left out: a log is public in CI. */
export interface Finding {
  readonly line: number;
  readonly kind: Kind;
}

// Each pattern starts with a look-behind, so that a very long word is only read once.
const patterns: readonly {
  kind: Kind;
  pattern: RegExp;
  isAllowed?: (match: string) => boolean;
}[] = [
  {
    kind: "email",
    pattern:
      /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu,
    isAllowed: isInventedOrRobotEmail,
  },
  {
    kind: "phone",
    pattern:
      /(?<![\p{L}\p{N}+/=.-])0[1-9](?:[ .\u00a0\u202f-]?\d{2}){4}(?![\p{L}\p{N}])/gu,
  },
  {
    kind: "phone",
    pattern:
      /(?<![\p{L}\p{N}+/=.-])\+[1-9](?:[ .\u00a0\u202f-]?\d){7,14}(?![\p{L}\p{N}])/gu,
  },
  {
    kind: "machine-path",
    pattern:
      /(?:[A-Za-z]:[\\/]+[Uu]sers|\/Users|(?<![\p{L}\p{N}.])\/home)[\\/]+(?<name>[\p{L}\p{N}][\p{L}\p{N}._-]*)/gu,
    isAllowed: isInventedOrRobotHome,
  },
];

export function findPersonalData(text: string): Finding[] {
  return text
    .split("\n")
    .flatMap((content, index) =>
      kindsIn(content).map((kind): Finding => ({ line: index + 1, kind })),
    );
}

function kindsIn(text: string): Kind[] {
  const kinds = patterns
    .filter(({ pattern, isAllowed }) =>
      [...text.matchAll(pattern)].some(
        ([match]) => isAllowed?.(match) !== true,
      ),
    )
    .map(({ kind }) => kind);
  return [...new Set(kinds)];
}

/** RFC 2606 keeps these domains for examples: nobody receives an email there. */
function isInventedOrRobotEmail(email: string): boolean {
  return (
    /[@.](?:example\.(?:com|net|org)|example|invalid|test)$/iu.test(email) ||
    /@users\.noreply\.github\.com$/iu.test(email) ||
    ["git@github.com", "noreply@github.com", "noreply@anthropic.com"].includes(
      email.toLowerCase(),
    )
  );
}

function isInventedOrRobotHome(path: string): boolean {
  return /[\\/](?:exemple|example|runner|runneradmin)$/iu.test(path);
}

/** Files that hold secrets or somebody's documents by nature, whatever is written in them. */
export function isForbiddenFile(path: string): boolean {
  const name = path.split("/").at(-1) ?? path;
  return (
    (/^\.env(?:\.|$)/iu.test(name) && name !== ".env.example") ||
    /\.(?:pdf|docx?|odt|rtf|pem|key|p12|pfx|sqlite|db)$/iu.test(name)
  );
}
```

`tools/guard/secrets.ts`:

```ts
import { runSecretLint } from "secretlint";

interface FileReport {
  readonly messages: readonly {
    readonly loc: { readonly start: { readonly line: number } };
  }[];
}

/** The lines that hold a secret. The rules are given here: no file of the repository can turn them off. */
export async function findSecretLines(
  path: string,
  text: string,
): Promise<number[]> {
  const cwd = process.cwd();
  const { exitStatus, stdout } = await runSecretLint({
    cliOptions: { cwd, stdinContent: text, stdinFileName: path },
    engineOptions: {
      cwd,
      formatter: "json",
      color: false,
      maskSecrets: true,
      configFileJSON: {
        rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }],
      },
    },
  });
  if (exitStatus === 0) return [];
  const reports = JSON.parse(stdout ?? "[]") as FileReport[];
  const lines = reports.flatMap(({ messages }) =>
    messages.map(({ loc }) => loc.start.line),
  );
  if (lines.length === 0)
    throw new Error("secretlint refused a file without saying where");
  return lines;
}
```

`tools/guard/subjects.ts`:

```ts
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";

/** Something that is about to be public: a file, a message, the name of a branch. */
export interface Subject {
  readonly label: string;
  /** The path of a file, or null when the subject is not one. */
  readonly path: string | null;
  readonly content: Buffer;
}

export function stagedSubjects(): Subject[] {
  const paths = list(
    git("diff", "--cached", "--name-only", "--diff-filter=d", "-z"),
  );
  return [
    ...paths.map((path) => file(path, git("show", `:${path}`))),
    ...branchSubjects(),
  ];
}

export function repositorySubjects(): Subject[] {
  const paths = list(git("ls-files", "-z")).filter(
    (path) => lstatSync(path, { throwIfNoEntry: false })?.isFile() === true,
  );
  const commits = git("log", "--format=%h", "origin/main..HEAD")
    .toString()
    .split("\n");
  return [
    ...paths.map((path) => file(path, readFileSync(path))),
    ...commits.filter(Boolean).map((hash) => ({
      label: `message of commit ${hash}`,
      path: null,
      content: git("log", "-1", "--format=%B", hash),
    })),
    ...branchSubjects(),
  ];
}

export function messageSubjects(path: string): Subject[] {
  const text = readFileSync(path, "utf8");
  // git keeps neither the comments nor what follows the scissors, where --verbose puts the diff.
  const [message = ""] = text.split(/^# -+ >8 -+$/mu);
  const content = Buffer.from(message.replace(/^#.*$/gmu, ""));
  return [{ label: "commit message", path: null, content }];
}

function branchSubjects(): Subject[] {
  const name = process.env["GITHUB_HEAD_REF"] ?? "";
  const content =
    name === "" ? git("branch", "--show-current") : Buffer.from(name);
  return [{ label: "branch name", path: null, content }];
}

function file(path: string, content: Buffer): Subject {
  return { label: path, path, content };
}

function list(output: Buffer): string[] {
  return output.toString().split("\0").filter(Boolean);
}

function git(...args: string[]): Buffer {
  return execFileSync("git", args, { maxBuffer: 256 * 1024 * 1024 });
}
```

`tools/guard/main.ts`:

```ts
import {
  findPersonalData,
  isForbiddenFile,
  type Kind,
} from "./personal-data.ts";
import { findSecretLines } from "./secrets.ts";
import {
  messageSubjects,
  repositorySubjects,
  stagedSubjects,
  type Subject,
} from "./subjects.ts";

const kindNames = {
  email: "email address",
  phone: "phone number",
  "machine-path": "path of somebody's machine",
} satisfies Record<Kind, string>;

function subjectsOf([mode, messageFile]: readonly string[]): Subject[] {
  if (mode === "staged") return stagedSubjects();
  if (mode === "repository") return repositorySubjects();
  if (mode === "message" && messageFile !== undefined)
    return messageSubjects(messageFile);
  throw new Error(
    "Usage: main.ts staged | repository | message <file>",
  );
}

/** What is wrong with a subject, one sentence each. No sentence ever holds the value found. */
async function check({ label, path, content }: Subject): Promise<string[]> {
  const nameFindings = path === null ? [] : findPersonalData(path);
  const shownLabel =
    nameFindings.length === 0 ? label : "a file whose name is hidden";
  const problems = nameFindings.map(
    ({ kind }) => `${shownLabel}: ${kindNames[kind]} in the file name`,
  );
  if (path !== null && isForbiddenFile(path))
    problems.push(`${shownLabel}: forbidden file`);
  if (content.includes(0)) return problems; // Binary: there is no line to read.

  const text = content.toString("utf8");
  for (const { line, kind } of findPersonalData(text)) {
    problems.push(`${shownLabel}:${String(line)}: ${kindNames[kind]}`);
  }
  for (const line of await findSecretLines(path ?? "text.txt", text)) {
    problems.push(`${shownLabel}:${String(line)}: secret`);
  }
  return problems;
}

const problems: string[] = [];
for (const subject of subjectsOf(process.argv.slice(2)))
  problems.push(...(await check(subject)));

if (problems.length > 0) {
  console.error(
    `Refused: the repository is public.\n${problems.map((it) => `  ${it}`).join("\n")}`,
  );
  process.exitCode = 1;
}
```

- [ ] **Write the rule** at the top of `CLAUDE.md`, above the block that ccgh generates, without touching that block:

```md
# dev-job-hunt

## Personal data

**This repository is public.** CVs, names, addresses, numbers, applications, targeted companies and paths of somebody's machine
never enter the code, the tests, the logs, the specifications, the tasks, the branches, the commits, the issues or the pull
requests. The examples are invented.

The guard of `tools/guard` refuses part of it before each commit: this local hook is the real barrier. CI runs the same guard
again, but too late: the branch is already public. For secrets only, GitHub can also refuse the push ("push protection"). The
guard does not see everything: reading again stays necessary. Never go round it with `--no-verify`.
```

- [ ] **Install**: `pnpm install`, which also turns on the hooks. `git config core.hooksPath` answers `.githooks`.

- [ ] **See the tests pass**: `pnpm run check`. The 39 tests pass. `check:guard` reads the whole repository without refusing anything.

- [ ] **Stage, and make the hooks executable**

```
git add package.json pnpm-lock.yaml .githooks .secretlintignore tools CLAUDE.md
```

```
git update-index --chmod=+x .githooks/pre-commit .githooks/commit-msg
```

- [ ] **Verify**: `git ls-files -s .githooks` shows `100755` twice, and `ccgh doctor` sees the hook.

- [ ] **Commit**, the first one that the guard checks

```
git commit -m "Refuse secrets and personal data before every commit"
```
