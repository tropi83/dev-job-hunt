---
title: Refuser les mots de chacun
order: 4
issue: 5
github:
  state: closed
  pr: 11
  merged_at: 2026-12-29T19:23:27Z
  synced_at: 2026-12-29T20:39:58.259Z
---

# Refuser les mots de chacun

La garde reconnaît un email ou un téléphone, pas un nom propre ni celui d'une entreprise visée. Chacun peut lui donner ses mots,
dans `guard-words.txt`, un fichier de son dossier de données qui n'entre jamais dans le dépôt. Cette tâche passe après `doctor`,
qui sait où est ce dossier.

**Files**

- Create: `tools/guard/words.ts`
- Modify: `tools/guard/main.ts`
- Test: `tools/guard/words.test.ts`, `tools/guard/main.test.ts`

**Interfaces**

- Consumes: `locateDataDir(environment)` et `readEnvironment()` ; dans la garde, `findPersonalData`, `isForbiddenFile`,
  `findSecretLines` et `Subject`.
- Produces: `readWords()`, `parseWords(text)`, `findWordLines(text, words)` et `wordsFile`.

**Critères**

- [ ] Un mot de la liste est refusé sans tenir compte de la casse ni des accents, et n'est jamais affiché.
- [ ] Sans liste, la garde le dit et continue. En CI, elle se tait.
- [ ] Les tests ne lisent jamais la liste de la personne qui les lance.

## Écrire les tests

- [ ] **Écrire les tests qui échouent**

`tools/guard/words.test.ts` :

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { findWordLines, parseWords } from "./words.ts";

test("one word or expression a line, without the comments", () => {
  assert.deepEqual(
    parseWords("# Entreprises\r\nSociété Inventée\r\n\r\n  zorglub \n"),
    ["Société Inventée", "zorglub"],
  );
});

test("a word is found whatever its case and its accents", () => {
  assert.deepEqual(
    findWordLines("rien\nchez SOCIETE inventée\nZorglub.", [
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

`tools/guard/main.test.ts` donne à chaque dépôt temporaire sa propre liste, et gagne deux tests :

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
+  const dataDir = join(cwd, ".git", "donnees");
+  mkdirSync(dataDir);
+  writeFileSync(
+    join(dataDir, "guard-words.txt"),
+    "# Entreprises\nSociété Inventée\n",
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
+    write("note.md", "Entretien chez societe inventee\n");
+    git("add", "note.md");
+    const { status, output } = await guard(["staged"]);
+    assert.equal(status, 1);
+    assert.match(output, /note\.md:1 : mot de votre liste/);
+    assert.doesNotMatch(output, /societe/);
+  });
+
+  it("without a personal list, the guard says so, except in CI", async (t) => {
+    const { guard } = repository(t);
+    const none = { DEV_JOB_HUNT_DATA_DIR: join(tmpdir(), "aucun-dossier-ici") };
+    const { status, output } = await guard(["staged"], none);
+    assert.equal(status, 0);
+    assert.match(output, /pas de guard-words\.txt/);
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

- [ ] **Les voir échouer** : `node --test "tools/**/*.test.ts"`. `words.ts` manque, et la garde laisse passer le mot de la liste.

## Écrire le code

- [ ] **Lire la liste et chercher ses mots**

`tools/guard/words.ts` :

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

`tools/guard/main.ts` devient :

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
  email: "adresse email",
  phone: "numéro de téléphone",
  "machine-path": "chemin d'un poste",
} satisfies Record<Kind, string>;

function subjectsOf([mode, messageFile]: readonly string[]): Subject[] {
  if (mode === "staged") return stagedSubjects();
  if (mode === "repository") return repositorySubjects();
  if (mode === "message" && messageFile !== undefined)
    return messageSubjects(messageFile);
  throw new Error(
    "Utilisation : main.ts staged | repository | message <fichier>",
  );
}

/** What is wrong with a subject, one sentence each. No sentence ever holds the value found. */
async function check(
  { label, path, content }: Subject,
  words: readonly string[],
): Promise<string[]> {
  const inName = path === null ? [] : personalData(path, words);
  const shownLabel = inName.length === 0 ? label : "un fichier au nom masqué";
  const problems = inName.map(
    ({ what }) => `${shownLabel} : ${what} dans le nom de fichier`,
  );
  if (path !== null && isForbiddenFile(path))
    problems.push(`${shownLabel} : fichier interdit`);
  if (content.includes(0)) return problems; // Binary: there is no line to read.

  const text = content.toString("utf8");
  const secrets = await findSecretLines(path ?? "texte.txt", text);
  const inText = [
    ...personalData(text, words),
    ...secrets.map((line) => ({ line, what: "secret" })),
  ];
  return [
    ...problems,
    ...inText.map(
      ({ line, what }) => `${shownLabel}:${String(line)} : ${what}`,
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
      what: "mot de votre liste",
    })),
  ];
}

const subjects = subjectsOf(process.argv.slice(2));
const words = readWords();
if (words === null && (process.env["CI"] ?? "") === "") {
  console.error(
    `Garde : pas de ${wordsFile} dans votre dossier de données, seuls les motifs généraux sont cherchés.`,
  );
}

const problems: string[] = [];
for (const subject of subjects)
  problems.push(...(await check(subject, words ?? [])));

if (problems.length > 0) {
  console.error(
    `Refusé : le dépôt est public.\n${problems.map((it) => `  ${it}`).join("\n")}`,
  );
  process.exitCode = 1;
}
```

- [ ] **Voir les tests passer** : `pnpm run check`. Les 71 tests passent, et les autres contrôles sont propres.

- [ ] **Commit**

```
git add tools
```

```
git commit -m "Refuse the words each person keeps out of the repository"
```
