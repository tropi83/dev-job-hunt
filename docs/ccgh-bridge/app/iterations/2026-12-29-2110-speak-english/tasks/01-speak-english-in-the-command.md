---
title: Speak English in the command
order: 1
issue: 20
github:
  state: closed
  pr: 25
  merged_at: 2026-12-29T21:52:38Z
  synced_at: 2026-12-29T23:02:58.801Z
---

# Speak English in the command

`doctor`, `--help` and every error of the command answer in French today. This task writes them in English, in the same single file,
and gives English names to the invented folders of the tests. Only the sentences change: the exit codes, the names of the errors and
the JSON stay the same.

**Files**

- Create: `src/messages/en.ts`
- Delete: `src/messages/fr.ts`, which it replaces
- Modify: `src/cli/run.ts`, `src/cli/unexpected.ts`: one import each
- Test: `src/cli/main.test.ts`, `src/cli/run.test.ts`, `src/core/data-dir/check.test.ts`, `src/core/data-dir/locate.test.ts`,
  `src/adapters/file-system.test.ts`

**Interfaces**

- Consumes: `ErrorName` and `DataDirReport`, from `src/core`.
- Produces: `src/messages/en.ts`, with the exports of the file it replaces: `errorMessages`, `seeHelp`, `help` and `doctorReport`.

**Criteria**

- [ ] The same tests run, no more and no less, and none is skipped that was not before.
- [ ] No file of `src` holds a letter with an accent.

- [ ] **Change the tests first**, with this script. The old sentences are matched by their English end, so that this page holds no accent:

```bash
sed -i -E \
  -e 's/ is refused in French, / is refused, /' \
  -e 's/"voler"/"fly"/g' \
  -e 's/Commande inconnue/Unknown command/' \
  -e 's/Utilisation/Usage/' \
  -e 's/Erreur inattendue/Unexpected error/' \
  -e 's/exemple/example/g' \
  -e 's/donnees/data/g' \
  -e 's|(assert\.match\(stdout, )/.* git/|\1/git repository/|' \
  src/cli/main.test.ts
sed -i -E \
  -e 's/"voler"/"fly"/g' \
  -e 's/"encore"/"again"/' \
  -e 's/--couleur/--color/' \
  -e 's/Utilisation/Usage/' \
  -e 's/exemple/example/g' \
  -e 's/donnees/data/g' \
  -e 's|/depot|/repository|g' \
  -e 's/fichier/file/g' \
  -e 's/lecture-seule/read-only/g' \
  -e 's|^ +/.*existe.*$|/\\/data\\n.*DEV_JOB_HUNT_DATA_DIR\\n.*exists\\nEverything is ready\\.\\n$/,|' \
  src/cli/run.test.ts
sed -i -E \
  -e 's/donnees/data/g' \
  -e 's|/data/moi|/data/me|' \
  -e 's|/depot|/repository|g' \
  -e 's|/lien|/link|g' \
  -e 's|/fichier|/file|g' \
  src/core/data-dir/check.test.ts
sed -i -E -e 's/exemple/example/g' -e 's/donnees/data/g' src/core/data-dir/locate.test.ts
sed -i -E \
  -e 's/"cible"/"target"/' \
  -e 's/"lien"/"link"/' \
  -e 's/"fichier"/"file"/' \
  -e 's/"dessous"/"below"/' \
  src/adapters/file-system.test.ts
pnpm run format
```

- [ ] **See them fail**: `pnpm run check:test` refuses seven tests, those that read a sentence.

- [ ] **Write** `src/messages/en.ts`, after `git mv src/messages/fr.ts src/messages/en.ts`:

```ts
import type { DataDirReport } from "../core/data-dir/check.ts";
import type { ErrorName } from "../core/error-names.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Unexpected error",
  "command-unknown": "Unknown command.",
  "arguments-invalid": "Unknown option or argument.",
  "data-dir-relative": "The path of the data folder must be absolute.",
  "data-dir-in-git-repo":
    "The data folder is in a git repository, once its links are resolved: it could be published.",
  "data-dir-not-a-folder":
    "The data folder is a file, or a link that leads nowhere.",
  "data-dir-not-writable": "The data folder cannot be written.",
} satisfies Record<ErrorName, string>;

export const seeHelp = "For help: node src/cli/main.ts --help";

export const help = `Usage: node src/cli/main.ts <command> [options]

Commands:
  doctor    says whether the tool is ready, and where your data lives

Options:
  --json    writes the result as JSON
  --help    shows this help`;

export function doctorReport({
  path,
  source,
  exists,
  problem,
}: DataDirReport): string {
  const origin =
    source === "variable"
      ? "the variable DEV_JOB_HUNT_DATA_DIR"
      : "the folder of the system";
  const state = exists ? "exists" : "will be created at the first write";
  return [
    `Data folder: ${path}`,
    `Chosen by: ${origin}`,
    ...(problem === null
      ? [`State: ${state}`, "Everything is ready."]
      : [`Problem: ${errorMessages[problem]}`]),
  ].join("\n");
}
```

- [ ] **Follow the new name** in the two files that import it:

```bash
sed -i 's|messages/fr\.ts|messages/en.ts|' src/cli/run.ts src/cli/unexpected.ts
```

- [ ] **Run everything**: `pnpm run check` returns 0, then `node src/cli/main.ts doctor` and `node src/cli/main.ts --help` are read by eye.

- [ ] **Commit**

```
git add src
```

```
git commit -m "Speak English in the command"
```
