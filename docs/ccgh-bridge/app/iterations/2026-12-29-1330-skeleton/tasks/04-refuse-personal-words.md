---
title: Refuse the words of each person
order: 4
issue: 5
github:
  state: closed
  pr: 11
  merged_at: 2026-12-29T19:23:27Z
  synced_at: 2026-12-29T20:39:58.259Z
---

# Refuse the words of each person

The guard recognizes an email or a phone number, not a proper name nor the name of a targeted company. Everyone can give it their
own words, in `guard-words.txt`, a file of their data folder that never enters the repository. This task comes after `doctor`, which
knows where this folder is.

**Files**

- Create: `tools/guard/words.ts`
- Modify: `tools/guard/main.ts`
- Test: `tools/guard/words.test.ts`, `tools/guard/main.test.ts`

**Interfaces**

- Consumes: `locateDataDir(environment)` and `readEnvironment()`; in the guard, `findPersonalData`, `isForbiddenFile`,
  `findSecretLines` and `Subject`.
- Produces: `readWords()`, `parseWords(text)`, `findWordLines(text, words)` and `wordsFile`.

**Criteria**

- [ ] A word of the list is refused whatever its case and its accents, and is never shown.
- [ ] Without a list, the guard says so and goes on. In CI, it keeps quiet.
- [ ] The tests never read the list of the person who runs them.

## Write the tests

- [ ] **Write the failing tests**

`tools/guard/words.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { findWordLines, parseWords } from "./words.ts";

test("one word or expression a line, without the comments", () => {
  assert.deepEqual(
    parseWords("# Companies\r\nSociété Inventée\r\n\r\n  zorglub \n"),
    ["Société Inventée", "zorglub"],
  );
});

test("a word is found whatever its case and its accents", () => {
  assert.deepEqual(
    findWordLines("nothing\nat SOCIETE inventée\nZorglub.", [
      "Société Inventée",
      "zorglub",
    ]),
    [2, 3],
  );
});

test("a word is not found inside another, and its signs mean nothing", () => {
  assert.deepEqual(findWordLines("zorglubien axb", ["zorglub", "a.b"]), []);
});
```

`tools/guard/main.test.ts` gives each temporary repository its own list, and gains two tests:

```diff
--- a/tools/guard/main.test.ts
+++ b/tools/guard/main.test.ts
@@ -1,6 +1,6 @@
 import assert from "node:assert/strict";
 import { execFile, execFileSync } from "node:child_process";
-import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
+import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
 import { tmpdir } from "node:os";
 import { join } from "node:path";
 import { describe, it, type TestContext } from "node:test";
@@ -36,6 +36,13 @@
   git("config", "commit.gpgsign", "false");
   git("config", "core.hooksPath", "no-hooks");
   git("config", "core.autocrlf", "false");
+  // Never the list of the person who runs the tests.
+  const dataDir = join(cwd, ".git", "data");
+  mkdirSync(dataDir);
+  writeFileSync(
+    join(dataDir, "guard-words.txt"),
+    "# Companies\nSociété Inventée\n",
+  );
   return {
     git,
     write: (path: string, text: string) => {
@@ -43,7 +50,10 @@
     },
     guard: (args: string[], extra: NodeJS.ProcessEnv = {}) =>
       new Promise<{ status: number; output: string }>((resolve) => {
-        const options = { cwd, env: { ...env, ...extra } };
+        const options = {
+          cwd,
+          env: { ...env, DEV_JOB_HUNT_DATA_DIR: dataDir, ...extra },
+        };
         const child = execFile(
           process.execPath,
           [main, ...args],
@@ -107,6 +117,28 @@
     assert.doesNotMatch(output, /camille/);
   });
 
+  it("a word of the personal list is refused, and never shown", async (t) => {
+    const { git, write, guard } = repository(t);
+    write("note.md", "Interview at societe inventee\n");
+    git("add", "note.md");
+    const { status, output } = await guard(["staged"]);
+    assert.equal(status, 1);
+    assert.match(output, /note\.md:1: word of your list/);
+    assert.doesNotMatch(output, /societe/);
+  });
+
+  it("without a personal list, the guard says so, except in CI", async (t) => {
+    const { guard } = repository(t);
+    const none = { DEV_JOB_HUNT_DATA_DIR: join(tmpdir(), "no-folder-here") };
+    const { status, output } = await guard(["staged"], none);
+    assert.equal(status, 0);
+    assert.match(output, /no guard-words\.txt/);
+    assert.deepEqual(await guard(["staged"], { ...none, CI: "true" }), {
+      status: 0,
+      output: "",
+    });
+  });
+
   it("the branch name is read", async (t) => {
     const { git, guard } = repository(t);
     git("switch", "--quiet", "--create", email);
```

- [ ] **See them fail**: `node --test "tools/**/*.test.ts"`. `words.ts` is missing, and the guard lets the word of the list through.

## Write the code

- [ ] **Read the list and look for its words**

`tools/guard/words.ts`:

```ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readEnvironment } from "../../src/adapters/environment.ts";
import { locateDataDir } from "../../src/core/data-dir/locate.ts";

export const wordsFile = "guard-words.txt";

/** The words each person keeps out of the repository, or null when they have no list. */
export function readWords(): string[] | null {
  try {
    return parseWords(
      readFileSync(
        join(locateDataDir(readEnvironment()).path, wordsFile),
        "utf8",
      ),
    );
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return null;
    throw error;
  }
}

export function parseWords(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

export function findWordLines(
  text: string,
  words: readonly string[],
): number[] {
  const patterns = words.map(
    (word) =>
      new RegExp(
        `(?<![\\p{L}\\p{N}])${RegExp.escape(plain(word))}(?![\\p{L}\\p{N}])`,
        "u",
      ),
  );
  return text
    .split("\n")
    .flatMap((line, index) =>
      patterns.some((pattern) => pattern.test(plain(line))) ? [index + 1] : [],
    );
}

/** Without case nor accents: a name is often typed without them. */
function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
```

`tools/guard/main.ts` becomes:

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
import { findWordLines, readWords, wordsFile } from "./words.ts";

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
async function check(
  { label, path, content }: Subject,
  words: readonly string[],
): Promise<string[]> {
  const inName = path === null ? [] : personalData(path, words);
  const shownLabel = inName.length === 0 ? label : "a file whose name is hidden";
  const problems = inName.map(
    ({ what }) => `${shownLabel}: ${what} in the file name`,
  );
  if (path !== null && isForbiddenFile(path))
    problems.push(`${shownLabel}: forbidden file`);
  if (content.includes(0)) return problems; // Binary: there is no line to read.

  const text = content.toString("utf8");
  const secrets = await findSecretLines(path ?? "text.txt", text);
  const inText = [
    ...personalData(text, words),
    ...secrets.map((line) => ({ line, what: "secret" })),
  ];
  return [
    ...problems,
    ...inText.map(
      ({ line, what }) => `${shownLabel}:${String(line)}: ${what}`,
    ),
  ];
}

function personalData(
  text: string,
  words: readonly string[],
): { line: number; what: string }[] {
  return [
    ...findPersonalData(text).map(({ line, kind }) => ({
      line,
      what: kindNames[kind],
    })),
    ...findWordLines(text, words).map((line) => ({
      line,
      what: "word of your list",
    })),
  ];
}

const subjects = subjectsOf(process.argv.slice(2));
const words = readWords();
if (words === null && (process.env["CI"] ?? "") === "") {
  console.error(
    `Guard: no ${wordsFile} in your data folder, only the general patterns are searched.`,
  );
}

const problems: string[] = [];
for (const subject of subjects)
  problems.push(...(await check(subject, words ?? [])));

if (problems.length > 0) {
  console.error(
    `Refused: the repository is public.\n${problems.map((it) => `  ${it}`).join("\n")}`,
  );
  process.exitCode = 1;
}
```

- [ ] **See the tests pass**: `pnpm run check`. The 71 tests pass, and the other checks are clean.

- [ ] **Commit**

```
git add tools
```

```
git commit -m "Refuse the words each person keeps out of the repository"
```
