---
title: The skeleton
status: shipped
depends_on: []
impacts: []
validated_by: tropi83
validated_at: 2026-12-29T16:46:50.744Z
launched_by: tropi83
launched_at: 2026-12-29T17:24:01.174Z
launched_tasks:
  - tasks/01-lay-the-typescript-foundation.md
  - tasks/02-guard-every-commit.md
  - tasks/03-find-the-data-directory.md
  - tasks/04-refuse-personal-words.md
  - tasks/05-document-the-project.md
  - tasks/06-configure-the-checks.md
---

# The skeleton

## The problem

The repository only holds the documentation of ccgh. No code, no test, no check: CI verifies that the changes belong to an iteration
or to a fix, not that they work. The repository is public and the product will handle CVs and applications, but nothing today
prevents somebody from committing personal data to it.

## The goals

- `node src/cli/main.ts doctor` says in French whether the tool is ready and where the data lives, or in JSON with `--json`.
- `pnpm run check` runs every check: types, rules, format, guard and tests. CI runs it on each pull request.
- Personal data or a secret that the guard can recognize is refused before the commit, then in CI.
- The organization of the code is enforced by ESLint, not only described.
- A developer who arrives knows how to install, run and check, and where to add their code.

## Out of scope

- **Any function of the product**: job offers, applications, CV, PDF. Each one will have its iteration.
- **Creating the data folder or writing in it**: no command needs it. The code and the setting of the rights will come with the first
  one that writes.
- **Publishing a package or an executable**: the tool is run from a copy of the repository.
- **Another language than French**: the texts are gathered in one file, which is enough for now.
- **A coverage threshold, a Claude skill of the project's own, the license**: see the brainstorm.

## The contract

### The folders

| Folder         | Role                                                                          |
| -------------- | ----------------------------------------------------------------------------- |
| `src/core`     | the logic, without I/O, and the ports it needs                                |
| `src/adapters` | the real implementation of the ports                                          |
| `src/messages` | the texts for the user                                                        |
| `src/cli`      | arguments, text or JSON, exit code; `main.ts` alone connects everything       |
| `tools/guard`  | the guard, which is not part of the product                                   |
| `.githooks`    | `pre-commit` and `commit-msg`, recorded as executable (`100755`)              |

### The command

```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts --help
```

| Code | Meaning                              |
| ---- | ------------------------------------ |
| `0`  | all is well                          |
| `1`  | unexpected error                     |
| `2`  | a command or an option written wrong |
| `20` | the command found a problem          |

The names of errors: `unexpected` (code 1), `command-unknown` and `arguments-invalid` (code 2), `data-dir-relative`,
`data-dir-in-git-repo`, `data-dir-not-a-folder` and `data-dir-not-writable` (code 20).

With `--json`, the standard output only holds one line of JSON:

```json
{ "schema": 1, "ok": true, "errors": [], "dataDir": { "path": "/example", "source": "variable", "exists": true } }
```

`docs/CLI.md` documents the codes and the names. A test compares this page with the code in both directions, and `tsc` refuses a name
without a sentence or without a test scenario.

### The data folder

`DEV_JOB_HUNT_DATA_DIR` if it is not empty. Otherwise `%APPDATA%\dev-job-hunt` on Windows, `$XDG_DATA_HOME/dev-job-hunt` or
`~/.local/share/dev-job-hunt` on Linux, and `~/Library/Application Support/dev-job-hunt` on macOS.

### The guard

| Command                                   | What it reads                                                     | Run by             |
| ----------------------------------------- | ----------------------------------------------------------------- | ------------------ |
| `node tools/guard/main.ts staged`         | the staged content, the name of the branch                        | hook `pre-commit`  |
| `node tools/guard/main.ts message <file>` | the commit message                                                | hook `commit-msg`  |
| `node tools/guard/main.ts repository`     | the tracked files, the messages since `origin/main`, the branch   | `check`, so CI     |

It returns 0 if all is clean and 1 otherwise. The words of each person are in `guard-words.txt`, in the data folder.

### The dependencies

Six, all for development and in an exact version: the five of decision 002, and `secretlint` 15.1.0. None at run time.
`allowBuilds` stays empty. pnpm refuses any version less than seven days old, even an indirect one and even in CI.

## What can go wrong

| Situation                                  | What happens                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| An error that the code did not expect      | code 1, its type and its system code; neither message nor path                      |
| The data folder does not exist             | it is not a problem: `doctor` says so, and does not create it                       |
| Its link leads into a git repository       | `data-dir-in-git-repo`, and nothing is written there                                |
| Windows wrongly says the folder is writable | the writing trial fails: `data-dir-not-writable`                                   |
| Another version of Node                    | `pnpm install` refuses                                                              |
| `pnpm install` was not run                 | in a first copy, no hook: CI remains. In a worktree, the hook refuses               |
| Somebody commits with `--no-verify`        | CI runs the same guard again                                                        |
| A file name holds personal data            | it is refused, and its name is not shown                                            |
| The list of words is missing               | the guard says so, then looks for the general patterns. In CI, it keeps quiet       |

## The risks

- **The guard does not see everything.** A proper name outside the list, a postal address or a text in an image go through. Reading
  again stays necessary.
- **CI sees a leak too late**: the branch is already public. And if a commit adds data that the next one removes, it only reads the
  final state. The real barrier is the local hook. For secrets only, the "push protection" of GitHub, active on this repository on
  2026-12-29, also refuses the push.
- **The guard will sometimes refuse wrongly**, for example a number that looks like a phone number. The example is then changed, or
  the rule with its test.
- **`check` runs before each commit that holds code**: about 12 seconds on the trial machine, its parts in parallel.
- **Until task 6, CI does not run `check`.** A green result proves nothing there about the code: `check` is run by hand, and its
  result shown before each merge.
- **Verified where**: Windows with Node 26.15.1, and the tests on Debian with Node 24.22.3. Not on macOS, nor on GitHub.

## Open questions

None blocks the launch.
