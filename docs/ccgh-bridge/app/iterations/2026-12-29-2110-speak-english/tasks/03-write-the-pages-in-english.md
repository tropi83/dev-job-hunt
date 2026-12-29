---
title: Write the pages in English
order: 3
issue: 22
github:
  state: closed
  pr: 27
  merged_at: 2026-12-29T22:18:35Z
  synced_at: 2026-12-29T23:02:58.797Z
---

# Write the pages in English

`README.md`, `docs/ARCHITECTURE.md`, `docs/CLI.md`, the part of `CLAUDE.md` that belongs to the project and the comments of
`dependabot.yml` are in French. This task writes them in English. They say what they said before, with one difference: `CLAUDE.md` asked
for French messages and pages, and now asks for English everywhere.

**Files**

- Modify: `README.md`, `docs/ARCHITECTURE.md`, `docs/CLI.md`
- Modify: `CLAUDE.md`, above the line `ccgh:begin` only
- Modify: `.github/dependabot.yml`: its comments

**Interfaces**

- Consumes: `src/messages/en.ts` and `tools/messages.ts`, which the pages name, and decision 003.
- Produces: the page `docs/CLI.md`, which a test compares with the exit codes and the names of errors.

**Criteria**

- [ ] The block of `CLAUDE.md` that ccgh writes has not changed.
- [ ] No link inside the repository leads nowhere.
- [ ] The commands, versions and addresses are the ones of the French pages.

ccgh asks the owner to confirm the change of `CLAUDE.md`: its hook does so for every file that guides Claude.

- [ ] **Write** `README.md`:

````md
# dev-job-hunt

Helps a developer in France find the job offers that suit them, adapt their CV and their letter to each one, and follow their
applications, while their data stays at home.

**State**: the skeleton. A single command, `doctor`, says whether the tool is ready. Next, in this order: the CV engine, the
skills, the France Travail API, the dashboard.

## Install

You need git, [Node 26](https://nodejs.org) and pnpm 11:

```
npm install -g pnpm@11.29.1
pnpm install
```

`pnpm install` also turns on the git hooks of the project: run it before your first commit.

## Run

```
node src/cli/main.ts doctor
```

The options, the exit codes, the errors and the folder of your data: [docs/CLI.md](docs/CLI.md).

## Check

```
pnpm run check
```

This command runs every check: types, rules, format, guard and tests. `pnpm run check:test` only runs the tests, and
`pnpm run format` puts the format right.

## Your data stays at home

The repository is public. Before each commit, a guard refuses secrets, email addresses, phone numbers, paths of somebody's
machine, and documents such as PDF files. It gives the file and the line, never the value.

To make it refuse words of your own too, such as your name or some companies, write them in `guard-words.txt`, one on each
line, in the folder that `doctor` shows. Save it in UTF-8, otherwise the guard refuses the commit. This file never enters the
repository.

**The real barrier against a leak is this hook, on your machine.** CI runs the same guard again, but it comes after the branch
is published: what it finds is already public. For secrets only, GitHub adds a barrier before that, its
[push protection](https://docs.github.com/code-security/concepts/secret-security/push-protection), which refuses the push.
Nothing else stops a name, an address or a CV.

## Contribute

How the code is organized is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The project moves forward with
[ccgh](https://github.com/Hova25/ccgh-bridge): its specifications, its tasks and its decisions are in
[docs/ccgh-bridge](docs/ccgh-bridge).

## License

[MIT](LICENSE).
````

- [ ] **Write** `docs/ARCHITECTURE.md`:

````md
# The architecture

## The layers

```
            src/cli/main.ts          the only place where all is connected
             /           \
     src/cli/             src/adapters/
     reads the arguments  talks to the disk and the system
         |     \              |
         |   src/messages/    |  implements the ports
         |     |              |
         +--> src/core/ <-----+
              the logic, without I/O
```

An arrow goes from the one that knows to the one that is known. `core` knows nobody.

| Folder              | Holds                                                                       | Never imports                                              |
| ------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `src/core`          | the logic, the names of errors, and the ports: the interfaces it needs      | the other folders, nor a module of Node except `node:path` |
| `src/adapters`      | one real implementation of each port                                        | `cli`, `messages`                                          |
| `src/messages`      | the texts for the user                                                      |                                                            |
| `src/cli`           | the arguments, the text or the JSON, the exit code                          | `adapters`, except `main.ts`                               |
| `tools/guard`       | the guard that protects the repository. It is not part of the product       |                                                            |
| `tools/messages.ts` | the texts of the tools                                                      |                                                            |

ESLint refuses the imports of the right column: see `eslint.config.js`.

## The errors

- An expected error is a value that `core` returns, by its name. `messages` makes a sentence of it.
- An unexpected error is an exception. Only `main.ts` catches it.

## Where to add what

- **A function of the product**: a folder in `src/core`, with its ports and its tests beside it.
- **An access to the disk, the network or a program**: a port in `src/core`, its adapter in `src/adapters`, then its connection
  in `src/cli/main.ts`.
- **An error**: its name in `src/core/error-names.ts`. `tsc` and the tests then ask for its sentence, its scenario and its line in
  [CLI.md](CLI.md).

## The tests

They are beside the code, in `*.test.ts`. Those of `core` and `cli` invent a machine in memory. Those of the adapters and of
`main.ts` work in a temporary folder. People, companies and paths are invented.

## The decisions

They are in [docs/ccgh-bridge/app/decisions](ccgh-bridge/app/decisions), and their reasons in the brainstorm of each iteration.
````

- [ ] **Write** `docs/CLI.md`:

````md
# The command line

```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts --help
```

`doctor` says whether the tool is ready. It shows the folder of your data and what chose it, and never creates it.

This page is the only place that describes the exit codes and the names of errors. A test compares it with the code.

## Exit codes

One code for each family. The exact cause is in the JSON.

| Code | Meaning                              |
| ---- | ------------------------------------ |
| `0`  | all is well                          |
| `1`  | unexpected error                     |
| `2`  | a command or an option written wrong |
| `20` | the command found a problem          |

Node keeps 1 and most codes from 3 to 14 for itself: those of the project start at 20.

## The JSON

With `--json`, the standard output only holds JSON, on one line:

```json
{ "schema": 1, "ok": false, "errors": ["command-unknown"] }
```

- `schema` changes when a field disappears or changes its meaning. A field that is added does not change it.
- `errors` holds names of the list below. It is empty when `ok` is `true`.

`doctor` adds `dataDir`, with `path` (the folder), `source` (`variable` or `system`) and `exists`. The path often holds your name:
do not publish this output.

## Names of errors

| Name                    | Code | When                                                              |
| ----------------------- | ---- | ----------------------------------------------------------------- |
| `unexpected`            | `1`  | an error that the program did not expect                          |
| `command-unknown`       | `2`  | the command does not exist, or it is missing                      |
| `arguments-invalid`     | `2`  | an option or an argument is not recognized                        |
| `data-dir-relative`     | `20` | the path of the data folder is not absolute                       |
| `data-dir-in-git-repo`  | `20` | the folder is in a git repository, once its links are resolved    |
| `data-dir-not-a-folder` | `20` | this path is a file, or a link that leads nowhere                 |
| `data-dir-not-writable` | `20` | the folder exists, but it cannot be written                       |

## The data folder

| System  | Folder                                                                  |
| ------- | ----------------------------------------------------------------------- |
| Windows | `%APPDATA%\dev-job-hunt`                                                |
| Linux   | `$XDG_DATA_HOME/dev-job-hunt`, otherwise `~/.local/share/dev-job-hunt`  |
| macOS   | `~/Library/Application Support/dev-job-hunt`                            |

The variable `DEV_JOB_HUNT_DATA_DIR` chooses another one, by an absolute path. When it is empty, it does not count.

On Windows, a program started from some applications sees a private copy of `%APPDATA%`. If your data seems to be missing, compare
with what `doctor` shows in a terminal, and choose a folder with the variable.

## Seeing the whole of an unexpected error

The program only shows the type and the system code of an unexpected error: its message often holds a path, so a name. With the
variable `DEV_JOB_HUNT_DEBUG=1`, it also shows the message and the stack, on the error output. The JSON never holds them, and the
variable is ignored in CI, where the logs are public.
````

- [ ] **Replace the top of** `CLAUDE.md`, everything above the line `ccgh:begin`:

````md
# dev-job-hunt

A command line that helps a developer in France with their job search. TypeScript run by Node 26, without a build step, and
pnpm 11.

## Language

**Everything in this repository is in English**: code, names, comments, messages, pages, ccgh documents, titles of tasks, branches,
commits and pull requests. Reasons and exceptions: [decision 003](docs/ccgh-bridge/app/decisions/003-the-repository-speaks-english.md).
Talk to the user in their own language.

## Personal data

**This repository is public.** CVs, names, addresses, numbers, applications, targeted companies and paths of somebody's machine
never enter the code, the tests, the logs, the specifications, the tasks, the branches, the commits, the issues or the pull
requests. The examples are invented.

The guard of `tools/guard` refuses part of it before each commit: this local hook is the real barrier. CI runs the same guard
again, but too late: the branch is already public. For secrets only, GitHub can also refuse the push ("push protection"). The
guard does not see everything: reading again stays necessary. Never go round it with `--no-verify`.

## Commands

- `pnpm run check`: every check, to run before saying that a piece of work is done
- `pnpm run check:test`: the tests alone
- `pnpm run format`: puts the format right
- `node src/cli/main.ts doctor`: the tool itself

## Rules

- A test that fails first, then the code that makes it pass.
- The texts a program shows live in `src/messages/en.ts`, or in `tools/messages.ts` for the tools of the repository.
- `src/core` does no I/O: read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before adding a file.
- Exit codes and names of errors: [docs/CLI.md](docs/CLI.md), and nowhere else.
- A dependency, or a package in `allowBuilds`, is asked for first: [decision 001](docs/ccgh-bridge/app/decisions/001-pnpm-11-until-its-support-ends.md).
- No version less than seven days old, even an indirect one: [decision 002](docs/ccgh-bridge/app/decisions/002-the-tools-that-check-the-code.md).

````

- [ ] **Translate the comments** of `.github/dependabot.yml`:

```bash
sed -i -E \
  -e 's/(package-ecosystem: npm) #.*/\1 # also the name to give for pnpm/' \
  -e 's/# une seule PR.*/# one pull request a week; a major version keeps its own/' \
  -e 's/# typescript-eslint demande (.*)/# typescript-eslint needs \1/' \
  -e 's/# @types\/node suit.*/# @types\/node follows the version of Node of the project/' \
  .github/dependabot.yml
pnpm run format
```

- [ ] **Run everything**: `pnpm run check` returns 0. `git diff CLAUDE.md` changes nothing below `ccgh:begin`.

- [ ] **Commit**

```
git add README.md CLAUDE.md docs/ARCHITECTURE.md docs/CLI.md .github/dependabot.yml
```

```
git commit -m "Write the pages in English"
```
