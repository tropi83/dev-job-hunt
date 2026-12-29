---
title: Speak English in the guard
order: 2
issue: 21
github:
  state: closed
  pr: 26
  merged_at: 2026-12-29T22:00:28Z
  synced_at: 2026-12-29T23:02:58.800Z
---

# Speak English in the guard

The guard that protects each commit writes its French sentences in the middle of its code, in three files. This task puts them in
English in one file, `tools/messages.ts`. What the guard refuses does not change, and neither do its exit codes.

**Files**

- Create: `tools/messages.ts`
- Modify: `tools/guard/main.ts`, `tools/guard/subjects.ts`, `tools/guard/words.ts`
- Test: `tools/guard/main.test.ts`, `tools/guard/personal-data.test.ts`, `tools/guard/words.test.ts`

**Interfaces**

- Consumes: `Kind`, from `tools/guard/personal-data.ts`.
- Produces: `guardMessages`, in `tools/messages.ts`. Task 5 adds `languageMessages` next to it.

**Criteria**

- [ ] No sentence of the guard is left in `tools/guard`.
- [ ] The same tests run, and each of them refuses or accepts what it did before.
- [ ] The only accents left in `tools` are those of the invented company, which proves that accents are ignored and that a list in the
      wrong encoding is refused.
- [ ] No test of the guard holds two of the thirty words that task 5 writes in `language.refuse`.

`exemple` stays accepted as the name of an invented home, next to `example`, and one test keeps it. It is a pattern, not a sentence.

- [ ] **Change the tests first**, with this script. The old sentences are matched without their accents, so that this page holds none:

```bash
sed -i -E \
  -e 's/donnees/data/g' \
  -e 's/# Entreprises/# Companies/' \
  -e 's/:([0-9]) : adresse email/:\1: email address/' \
  -e 's|(config\\\.ts:1) : secret|\1: secret|' \
  -e 's|propre\.md|clean.md|g; s/# Propre/# Clean/g; s|brouillon\.md|draft.md|' \
  -e 's/pdf : fichier interdit/pdf: forbidden file/' \
  -e 's/nom de fichier/in the file name/' \
  -e 's/Entretien chez/Interview at/' \
  -e 's/:1 : mot de votre liste/:1: word of your list/' \
  -e 's/aucun-dossier-ici/no-folder-here/' \
  -e 's/pas de guard-words/no guard-words/' \
  -e "s/n'est pas en UTF-8/is not in UTF-8/" \
  -e 's/nom de la branche/branch name/' \
  -e 's/Titre/Title/g; s/Vu avec/Met/g; s/"Premier"/"First"/' \
  -e 's/message de commit/commit message/' \
  -e 's/message du commit /message of commit /' \
  -e 's/"sale\.md"/"dirty.md"/g; s/sale\\\.md/dirty\\.md/' \
  -e 's/Utilisation/Usage/' \
  tools/guard/main.test.ts
sed -i -E \
  -e 's/`.* (\$\{email\}), merci`/`write to \1, thanks`/' \
  -e 's/`t.*l\. (\$\{phone)/`tel. \1/' \
  -e 's/rien ici/nothing here/' \
  -e 's|pseudo/depot|pseudo/repository|' \
  -e 's/ et / and /g' \
  -e 's/Lettre\.DOCX/Letter.DOCX/' \
  -e 's/"cle\.pem"/"key.pem"/' \
  tools/guard/personal-data.test.ts
sed -i -E -e 's/# Entreprises/# Companies/' -e 's/"rien\\nchez /"nothing\\nat /' tools/guard/words.test.ts
pnpm run format
```

- [ ] **See them fail**: `pnpm run check:test` refuses the tests of `tools/guard/main.test.ts` that read a sentence, and no other.

- [ ] **Write** `tools/messages.ts`:

```ts
import type { Kind } from "./guard/personal-data.ts";

/** What the guard says. No sentence ever holds the value it found. */
export const guardMessages = {
  usage: "Usage: main.ts staged | repository | message <file>",
  refused: "Refused: the repository is public.",
  kinds: {
    email: "email address",
    phone: "phone number",
    "machine-path": "path of somebody's machine",
  } satisfies Record<Kind, string>,
  secret: "secret",
  word: "word of your list",
  forbiddenFile: "forbidden file",
  inFileName: (what: string) => `${what} in the file name`,
  hiddenName: "a file whose name is hidden",
  branch: "branch name",
  newCommit: "commit message",
  commit: (hash: string) => `message of commit ${hash}`,
  noList: (file: string) =>
    `Guard: no ${file} in your data folder, only the general patterns are searched.`,
  listNotUtf8: (file: string) =>
    `${file} is not in UTF-8, its words would not be recognized. Save it again in UTF-8.`,
};
```

- [ ] **Write** `tools/guard/main.ts`:

```ts
import { guardMessages } from "../messages.ts";
import { findPersonalData, isForbiddenFile } from "./personal-data.ts";
import { findSecretLines } from "./secrets.ts";
import {
  messageSubjects,
  repositorySubjects,
  stagedSubjects,
  type Subject,
} from "./subjects.ts";
import { findWordLines, readWords, wordsFile } from "./words.ts";

function subjectsOf([mode, messageFile]: readonly string[]): Subject[] {
  if (mode === "staged") return stagedSubjects();
  if (mode === "repository") return repositorySubjects();
  if (mode === "message" && messageFile !== undefined)
    return messageSubjects(messageFile);
  throw new Error(guardMessages.usage);
}

/** What is wrong with a subject, one sentence each. No sentence ever holds the value found. */
async function check(
  { label, path, content }: Subject,
  words: readonly string[],
): Promise<string[]> {
  const inName = path === null ? [] : personalData(path, words);
  const shownLabel = inName.length === 0 ? label : guardMessages.hiddenName;
  const problems = inName.map(
    ({ what }) => `${shownLabel}: ${guardMessages.inFileName(what)}`,
  );
  if (path !== null && isForbiddenFile(path))
    problems.push(`${shownLabel}: ${guardMessages.forbiddenFile}`);
  if (content.includes(0)) return problems; // Binary: there is no line to read.

  const text = content.toString("utf8");
  const secrets = await findSecretLines(path ?? "text.txt", text);
  const inText = [
    ...personalData(text, words),
    ...secrets.map((line) => ({ line, what: guardMessages.secret })),
  ];
  return [
    ...problems,
    ...inText.map(({ line, what }) => `${shownLabel}:${String(line)}: ${what}`),
  ];
}

function personalData(
  text: string,
  words: readonly string[],
): { line: number; what: string }[] {
  return [
    ...findPersonalData(text).map(({ line, kind }) => ({
      line,
      what: guardMessages.kinds[kind],
    })),
    ...findWordLines(text, words).map((line) => ({
      line,
      what: guardMessages.word,
    })),
  ];
}

const subjects = subjectsOf(process.argv.slice(2));
const words = readWords();
if (words === null && (process.env["CI"] ?? "") === "")
  console.error(guardMessages.noList(wordsFile));

const problems: string[] = [];
for (const subject of subjects)
  problems.push(...(await check(subject, words ?? [])));

if (problems.length > 0) {
  console.error(
    [guardMessages.refused, ...problems.map((it) => `  ${it}`)].join("\n"),
  );
  process.exitCode = 1;
}
```

- [ ] **Take the sentences out** of the two other files:

```bash
sed -i -E \
  -e 's|^(import \{ lstatSync.*)$|\1\nimport { guardMessages } from "../messages.ts";|' \
  -e 's/label: `message du commit \$\{hash\}`/label: guardMessages.commit(hash)/' \
  -e 's/label: "message de commit"/label: guardMessages.newCommit/' \
  -e 's/label: "nom de la branche"/label: guardMessages.branch/' \
  tools/guard/subjects.ts
sed -i -E \
  -e 's|^(import \{ locateDataDir.*)$|\1\nimport { guardMessages } from "../messages.ts";|' \
  -e '/^  throw new Error\($/,/^  \);$/c\  throw new Error(guardMessages.listNotUtf8(wordsFile));' \
  tools/guard/words.ts
pnpm run format
```

- [ ] **Run everything**: `pnpm run check` returns 0. Then stage a file that holds an invented email in a throwaway repository, run
  `node tools/guard/main.ts staged` there, and read the answer by eye.

- [ ] **Commit**

```
git add tools
```

```
git commit -m "Speak English in the guard, from one file of messages"
```
