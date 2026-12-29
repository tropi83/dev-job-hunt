---
title: Refuse French
order: 5
issue: 24
github:
  state: closed
  pr: 29
  merged_at: 2026-12-29T22:44:21Z
  synced_at: 2026-12-29T23:02:58.800Z
---

# Refuse French

The repository is in English, but nothing keeps it so. This task adds the two barriers of decision 003: a check that refuses a word
with an accent, on every machine and in CI, and the list of French words that ccgh refuses in what Claude writes. It comes last, since
it is only green once everything is translated.

**Files**

- Create: `tools/language/accents.ts`, `tools/language/main.ts`
- Modify: `tools/messages.ts`, `package.json`: the script `check:language`
- Modify: `ccgh.json`: the list `language.refuse`
- Modify: `README.md`, `docs/ARCHITECTURE.md`
- Test: `tools/language/accents.test.ts`, `tools/language/main.test.ts`

**Interfaces**

- Consumes: `repositorySubjects`, from `tools/guard/subjects.ts`, and `tools/messages.ts`.
- Produces: `findAccentedLines(text: string): number[]`, and `check:language`, which `pnpm run check` runs with the others.

**Criteria**

- [ ] A word with an accent is refused in a file, in the name of a file, in a new commit message and in the name of the branch.
- [ ] The invented company of the tests of the guard is accepted, and it is the only exception.
- [ ] `ccgh.json` holds the thirty words, and no test of the guard is refused by them.
- [ ] `README.md` says what the two barriers do not see.

The tests write their accents as `\u00e9`, so they need no exception for themselves.

- [ ] **Write** `tools/language/accents.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { findAccentedLines } from "./accents.ts";

const refused: [string, string][] = [
  ["a letter with an accent", "caf\u00e9"],
  ["a capital with an accent", "\u00c9tat"],
  ["a letter followed by its accent", "cafe\u0301"],
  ["two letters written as one", "c\u0153ur"],
  ["a word in a name of the code", "const donn\u00e9es = 1;"],
  ["an accepted word inside another", "Invent\u00e9es"],
];

for (const [title, text] of refused) {
  test(`${title} is found, with its line`, () => {
    assert.deepEqual(findAccentedLines(`nothing here\n${text}\n`), [2]);
  });
}

const accepted: [string, string][] = [
  ["English", "The guard's list, 100 % of it."],
  ["signs that are not letters", "\u00ab a \u00bb \u2014 b \u2192 c \u26a0\ufe0f \u2026"],
  ["the invented company of the guard", "Soci\u00e9t\u00e9 Invent\u00e9e, invent\u00e9e"],
  ["the same company, after a line break written in code", "\\nSoci\u00e9t\u00e9"],
];

for (const [title, text] of accepted) {
  test(`accepted: ${title}`, () => {
    assert.deepEqual(findAccentedLines(text), []);
  });
}
```

- [ ] **Write** `tools/language/main.test.ts`:

```ts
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
```

- [ ] **See them fail**: `pnpm run check:test` does not find `accents.ts` nor `main.ts`.

- [ ] **Write** `tools/language/accents.ts`:

```ts
/** The invented company of the guard's tests: they need accents to prove that it ignores them. */
const accepted = new Set([
  "Soci\u00e9t\u00e9",
  "Invent\u00e9e",
  "invent\u00e9e",
]);

/** The lines that hold a letter English does not have. French without accents is not seen. */
export function findAccentedLines(text: string): number[] {
  return text
    .split("\n")
    .flatMap((line, index) => (wordsOf(line).some(isAccented) ? [index + 1] : []));
}

/** A letter may be followed by its accent, as a character of its own. */
function wordsOf(line: string): string[] {
  // In code, the letter of a line break or of a tab is not a part of the word that follows it.
  const text = line.replace(/\\[nrt]/g, " ");
  return text.match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
}

function isAccented(word: string): boolean {
  return /[^A-Za-z]/.test(word) && !accepted.has(word.normalize("NFC"));
}
```

- [ ] **Write** `tools/language/main.ts`:

```ts
import { posix } from "node:path";
import { repositorySubjects } from "../guard/subjects.ts";
import { languageMessages } from "../messages.ts";
import { findAccentedLines } from "./accents.ts";

const places = repositorySubjects().flatMap(({ label, path, content }) => {
  const nameIsRefused = path !== null && findAccentedLines(path).length > 0;
  const shownLabel = nameIsRefused
    ? languageMessages.fileName(posix.dirname(path))
    : label;
  // Binary: there is no line to read.
  const lines = content.includes(0)
    ? []
    : findAccentedLines(content.toString("utf8"));
  return [
    ...(nameIsRefused ? [shownLabel] : []),
    ...lines.map((line) => `${shownLabel}:${String(line)}`),
  ];
});

if (places.length > 0) {
  console.error(
    [languageMessages.refused, ...places.map((it) => `  ${it}`)].join("\n"),
  );
  process.exitCode = 1;
}
```

- [ ] **Add its sentences** at the end of `tools/messages.ts`, and its script to `package.json`:

```bash
cat >> tools/messages.ts <<'END'

/** What the check of the language says. */
export const languageMessages = {
  refused:
    "Refused: this repository is in English (app/decisions/003). Accents found in:",
  fileName: (folder: string) => `the name of a file, in ${folder}`,
};
END
sed -i 's|^    "check:lint": .*|    "check:language": "node tools/language/main.ts",\n&|' package.json
pnpm run format
```

- [ ] **Write the list** of ccgh, in `ccgh.json`:

```json
{
  "action": "Hova25/ccgh-bridge@v1",
  "base": "main",
  "language": {
    "refuse": [
      "alors",
      "aussi",
      "avec",
      "cette",
      "dans",
      "des",
      "donc",
      "elle",
      "est",
      "etre",
      "fait",
      "jamais",
      "le",
      "les",
      "leur",
      "mais",
      "nous",
      "pas",
      "pour",
      "quand",
      "que",
      "qui",
      "sans",
      "sont",
      "sur",
      "toujours",
      "tous",
      "tout",
      "une",
      "vous"
    ]
  },
  "check": ["pnpm run check"]
}
```

- [ ] **Document both**, with what they do not see:

```bash
sed -i -E 's/types, rules, format, guard and tests\./types, rules, format, guard, language and tests./' README.md
sed -i '/^## License$/i\
### In English\
\
Everything in the repository is in English. Two barriers help, and neither replaces reading:\
\
- `pnpm run check:language` refuses a word with an accent. **It does not see French written without accents.** An example that\
  needs an accent has its exact word added to `tools/language/accents.ts`.\
- `language.refuse`, in `ccgh.json`, refuses a text that holds two different words of a list of common French words. It only sees\
  what Claude Code writes in a file or in a commit: not what you type yourself, nor what CI reads.\
' README.md
sed -i -E 's/^(\| `tools\/messages\.ts`.*)$/| `tools\/language` | the check that keeps the repository in English | |\n\1/' docs/ARCHITECTURE.md
pnpm run format
```

- [ ] **Run everything**: `pnpm run check` returns 0. Then see the list of ccgh at work: ask Claude to write a file that holds two of its
  words, and see the refusal.

- [ ] **Commit**

```
git add tools package.json ccgh.json README.md docs/ARCHITECTURE.md
```

```
git commit -m "Refuse French in the repository"
```
