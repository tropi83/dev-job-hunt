---
title: Refuse without a list
order: 1
issue: 69
github:
  state: closed
  pr: 71
  merged_at: 2027-01-01T11:01:10Z
  synced_at: 2027-01-01T11:09:39.360Z
---

# Refuse without a list

The guard only finds a name or a company if the person wrote it in `guard-words.txt`, in their data folder. Without this file, it prints one
line and accepts the commit, so nothing protects these words. After this task, it refuses outside CI, in its three modes, and shows where
the file has to be. Somebody who has no word to keep out leaves the file empty. A list in UTF-16 that happens to be valid UTF-8 is
refused too: today it is accepted, and none of its words is found.

The way to read the list moves to `src/core`, because `doctor` will use it in the next task.

**Files**

- Create: `src/core/guard-words.ts`
- Modify: `src/core/disk.ts`, `src/adapters/disk.ts`, `src/testing/memory-disk.ts`, `tools/guard/words.ts`, `tools/guard/main.ts`,
  `tools/messages.ts`, `README.md`
- Test: `src/core/guard-words.test.ts`, `src/adapters/disk.test.ts`, `tools/guard/main.test.ts`, `tools/guard/words.test.ts`

**Interfaces**

- Consumes: `locateDataDir(environment)` of `src/core/data-dir/locate.ts`, `readEnvironment()` of `src/adapters/environment.ts`, and
  `orElse(codes, result, fallback)` of `src/adapters/or-else.ts`.
- Produces, in `src/core/guard-words.ts`: `guardWordsFile`, the name of the file; `guardWordsPath(folder: string, platform:
  NodeJS.Platform): string`; `readGuardWords(content: Uint8Array): string[] | null`, null when the list is not text in UTF-8.
- Produces, in the port `Disk`: `readBytes(path: string): Promise<Uint8Array | null>`, null when there is no file.

- [ ] **Write the failing test**

Create `src/core/guard-words.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { guardWordsPath, readGuardWords } from "./guard-words.ts";

const utf8 = (text: string) => new TextEncoder().encode(text);
const mark = "\ufeff";

test("the list is in the data folder, written as the system writes a path", () => {
  assert.equal(guardWordsPath("/data", "linux"), "/data/guard-words.txt");
  assert.equal(
    guardWordsPath(String.raw`D:\data`, "win32"),
    String.raw`D:\data\guard-words.txt`,
  );
});

test("one word or expression a line, without the comments", () => {
  assert.deepEqual(
    readGuardWords(utf8("# Companies\r\nSociété Inventée\r\n\r\n  zorglub \n")),
    ["Société Inventée", "zorglub"],
  );
});

test("the mark that some editors put first is not part of the first word", () => {
  assert.deepEqual(readGuardWords(utf8(`${mark}zorglub\n`)), ["zorglub"]);
});

test("a list without a word is still a list", () => {
  assert.deepEqual(readGuardWords(utf8("")), []);
  assert.deepEqual(readGuardWords(utf8("# Companies\n")), []);
});

const unreadable: [string, Buffer][] = [
  ["UTF-16", Buffer.from(`${mark}Société Inventée\n`, "utf16le")],
  ["UTF-16 without an accent", Buffer.from(`${mark}zorglub\n`, "utf16le")],
  ["UTF-16 without its mark", Buffer.from("Société Inventée\n", "utf16le")],
  // Valid UTF-8, where each letter is followed by NUL: no word would ever be found.
  ["UTF-16 without either", Buffer.from("zorglub\n", "utf16le")],
  ["Latin-1", Buffer.from("Société Inventée\n", "latin1")],
];

for (const [name, content] of unreadable) {
  test(`a list in ${name} is not read, rather than read wrong`, () => {
    assert.equal(readGuardWords(content), null);
  });
}
```

In `src/adapters/disk.test.ts`, replace:

```ts
  assert.equal(await disk.readText(join(path, "a.json", "c.json")), null);
});
```

with:

```ts
  assert.equal(await disk.readText(join(path, "a.json", "c.json")), null);
});

test("a file is read as bytes, and one that is missing is null", async (t) => {
  const path = folder(t);
  writeFileSync(join(path, "a.txt"), new Uint8Array([0xe9, 0]));
  const bytes = (await disk.readBytes(join(path, "a.txt"))) ?? [];
  assert.deepEqual([...bytes], [0xe9, 0]);
  assert.equal(await disk.readBytes(join(path, "b.txt")), null);
  assert.equal(await disk.readBytes(join(path, "a.txt", "c.txt")), null);
});
```

In `tools/guard/main.test.ts`, the test that expected the code 0 without a list changes its meaning. Replace:

```ts
  it("without a personal list, the guard says so, except in CI", async (t) => {
    const { guard } = repository(t);
    const none = { DEV_JOB_HUNT_DATA_DIR: join(tmpdir(), "no-folder-here") };
    const { status, output } = await guard(["staged"], none);
    assert.equal(status, 0);
    assert.match(output, /no guard-words\.txt/);
    assert.deepEqual(await guard(["staged"], { ...none, CI: "true" }), {
      status: 0,
      output: "",
    });
  });
```

with:

```ts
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
```

- [ ] **Run it to verify it fails**

```
node --test src/core/guard-words.test.ts src/adapters/disk.test.ts "tools/guard/*.test.ts"
```

Expected: `src/core/guard-words.ts` is not found, `disk.readBytes` is not a function, and the five new tests of the guard fail: without a
list, it still gives the code 0.

- [ ] **Write the implementation**

Create `src/core/guard-words.ts`:

```ts
import { posix, win32 } from "node:path";

/** Where a person writes what must never enter the repository of the tool. */
export const guardWordsFile = "guard-words.txt";

export function guardWordsPath(
  folder: string,
  platform: NodeJS.Platform,
): string {
  const { join } = platform === "win32" ? win32 : posix;
  return join(folder, guardWordsFile);
}

/**
 * One word or expression a line, without the comments. Null when the list is not text in UTF-8:
 * read wrong, it would find nothing without a sound.
 */
export function readGuardWords(content: Uint8Array): string[] | null {
  const text = decode(content);
  // A list in UTF-16 can be valid UTF-8, with NUL after each letter.
  if (text === null || text.includes("\0")) return null;
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

function decode(content: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    return null;
  }
}
```

In `src/core/disk.ts`, replace:

```ts
  /** The files of a folder and of those inside, in the order of their paths, or null. */
```

with:

```ts
  /** What a file holds, or null when there is none. */
  readonly readBytes: (path: string) => Promise<Uint8Array | null>;
  /** The files of a folder and of those inside, in the order of their paths, or null. */
```

In `src/adapters/disk.ts`, replace:

```ts
  readFolder: (path) => orElse(["ENOENT", "ENOTDIR"], readFiles(path), null),
```

with:

```ts
  readBytes: (path) => orElse(["ENOENT", "ENOTDIR"], readFile(path), null),
  readFolder: (path) => orElse(["ENOENT", "ENOTDIR"], readFiles(path), null),
```

In `src/testing/memory-disk.ts`, replace:

```ts
    readFolder: (path) => {
```

with:

```ts
    readBytes: (path) => {
      const content = files.get(path);
      return Promise.resolve(content === undefined ? null : bytesOf(content));
    },
    readFolder: (path) => {
```

In `src/testing/memory-disk.ts`, three places turn a content into bytes. They now share one function. Replace:

```ts
          typeof content === "string"
            ? new TextEncoder().encode(content)
            : content,
        ]);
```

with:

```ts
          bytesOf(content),
        ]);
```

In `src/testing/memory-disk.ts`, replace:

```ts
        read: (name) => {
          const now = files.get(prepared + name) ?? "";
          return Promise.resolve(
            typeof now === "string" ? new TextEncoder().encode(now) : now,
          );
        },
```

with:

```ts
        read: (name) =>
          Promise.resolve(bytesOf(files.get(prepared + name) ?? "")),
```

In `src/testing/memory-disk.ts`, replace:

```ts
        read: () => {
          const now = files.get(prepared) ?? "";
          return Promise.resolve(
            typeof now === "string" ? new TextEncoder().encode(now) : now,
          );
        },
```

with:

```ts
        read: () => Promise.resolve(bytesOf(files.get(prepared) ?? "")),
```

In `src/testing/memory-disk.ts`, add at the end:

```ts
function bytesOf(content: Content): Uint8Array {
  return typeof content === "string"
    ? new TextEncoder().encode(content)
    : content;
}
```

In `tools/guard/words.ts`, replace all that comes before `export function findWordLines(` with:

```ts
import { disk } from "../../src/adapters/disk.ts";
import { readEnvironment } from "../../src/adapters/environment.ts";
import { locateDataDir } from "../../src/core/data-dir/locate.ts";
import {
  guardWordsFile,
  guardWordsPath,
  readGuardWords,
} from "../../src/core/guard-words.ts";
import { guardMessages } from "../messages.ts";

export interface WordList {
  readonly path: string;
  /** What the person keeps out of the repository, or null when they have no list. */
  readonly words: readonly string[] | null;
}

export async function readWordList(): Promise<WordList> {
  const environment = readEnvironment();
  const folder = locateDataDir(environment).path;
  const path = guardWordsPath(folder, environment.platform);
  const content = await disk.readBytes(path);
  if (content === null) return { path, words: null };
  const words = readGuardWords(content);
  if (words === null)
    throw new Error(guardMessages.listNotUtf8(guardWordsFile));
  return { path, words };
}

```

The test of `parseWords` is now the second one of `src/core/guard-words.test.ts`. In `tools/guard/words.test.ts`, replace:

```ts
import { findWordLines, parseWords } from "./words.ts";

test("one word or expression a line, without the comments", () => {
  assert.deepEqual(
    parseWords("# Companies\r\nSociété Inventée\r\n\r\n  zorglub \n"),
    ["Société Inventée", "zorglub"],
  );
});
```

with:

```ts
import { findWordLines } from "./words.ts";
```

In `tools/guard/main.ts`, replace:

```ts
import { guardMessages } from "../messages.ts";
```

with:

```ts
import { guardWordsFile } from "../../src/core/guard-words.ts";
import { guardMessages } from "../messages.ts";
```

In `tools/guard/main.ts`, replace:

```ts
import { findWordLines, readWords, wordsFile } from "./words.ts";
```

with:

```ts
import { findWordLines, readWordList } from "./words.ts";
```

In `tools/guard/main.ts`, replace:

```ts
const words = readWords();
if (words === null && (process.env["CI"] ?? "") === "")
  console.error(guardMessages.noList(wordsFile));

const problems: string[] = [];
```

with:

```ts
const { path: listPath, words } = await readWordList();
const problems: string[] = [];
// Nobody has a list in CI, where the logs are public.
if ((process.env["CI"] ?? "") === "") {
  if (words === null) problems.push(guardMessages.noList(listPath));
  else if (words.length === 0)
    console.error(guardMessages.emptyList(guardWordsFile));
}
```

In `tools/messages.ts`, replace:

```ts
  noList: (file: string) =>
    `Guard: no ${file} in your data folder, only the general patterns are searched.`,
```

with:

```ts
  /** Shows the whole path: a program may look in another folder than the person thinks. */
  noList: (path: string) =>
    `no list of your own words. Write them one on each line, in UTF-8, in this file, or leave it empty if you have none:\n  ${path}`,
  emptyList: (file: string) =>
    `Guard: ${file} holds no word, only the general patterns are searched.`,
```

In `README.md`, replace:

```md
`pnpm install` also turns on the git hooks of the project: run it before your first commit.
```

with:

```md
`pnpm install` also turns on the git hooks of the project: run it before your first commit. They ask for a
[list of your own words](#your-data-stays-at-home).
```

In `README.md`, replace:

```md
To make it refuse words of your own too, such as your name or some companies, write them in `guard-words.txt`, one on each
line, in the folder that `doctor` shows. Save it in UTF-8, otherwise the guard refuses the commit. This file never enters the
repository.
```

with:

```md
**It cannot guess a name, a city or a company.** Before your first commit, write yours in `guard-words.txt`, one on each line, in the
folder that `doctor` shows, which you may have to create. Save it in UTF-8. Without this file, the guard refuses every commit. If you
have no word to keep out, leave it empty. It never enters the repository.
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/guard-words.test.ts src/adapters/disk.test.ts "tools/guard/*.test.ts"
pnpm run format
git add README.md src tools
pnpm run check
```

`git add` comes before `check`: the guard and the check of the language only read the files that git follows.

- [ ] **Commit**

```
git commit -m "Refuse without a list"
```
