---
title: Document the project
order: 5
issue: 6
github:
  state: closed
  pr: 12
  merged_at: 2026-12-29T19:54:11Z
  synced_at: 2026-12-29T20:39:58.259Z
---

# Document the project

A developer who arrives, or a session of Claude, has to know how to install, run and check, and where to add their code. This task
comes after the code, to describe what exists and not intentions. Each piece of information lives in one place: the other pages
point to it.

**Files**

- Create: `docs/ARCHITECTURE.md`
- Modify: `README.md`, `CLAUDE.md` (above the block of ccgh)

**Interfaces**

- Consumes: `docs/CLI.md`, the scripts of `package.json`, the layers of `eslint.config.js`, the guard and `guard-words.txt`.
- Produces: nothing that code consumes.

**Criteria**

- [ ] Each command quoted was run from a fresh copy of the repository, and does what the page says of it.
- [ ] No internal link leads nowhere.
- [ ] `README.md` and `CLAUDE.md` say that the real barrier against a leak is the local hook, and that CI comes too late.
- [ ] The "push protection" of GitHub is still active on the repository, since these pages quote it.
- [ ] The block of `CLAUDE.md` that ccgh generates has not changed.

There is no `docs/adr` folder: the decisions of the project already live in `docs/ccgh-bridge/app/decisions`, which ccgh checks.
There is no skill of the project's own either, as long as no work repeats itself.

- [ ] **Note what is missing**: in a fresh copy, follow the current `README.md`. It says neither how to install nor what to run.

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
line, in the folder that `doctor` shows. This file never enters the repository.

**The real barrier against a leak is this hook, on your machine.** CI runs the same guard again, but it comes after the branch
is published: what it finds is already public. For secrets only, GitHub adds a barrier before that, its
[push protection](https://docs.github.com/code-security/concepts/secret-security/push-protection), which refuses the push.
Nothing else stops a name, an address or a CV.

## Contribute

How the code is organized is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The project moves forward with
[ccgh](https://github.com/Hova25/ccgh-bridge): its specifications, its tasks and its decisions are in
[docs/ccgh-bridge](docs/ccgh-bridge).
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

| Folder         | Holds                                                                  | Never imports                                              |
| -------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------- |
| `src/core`     | the logic, the names of errors, and the ports: the interfaces it needs | the other folders, nor a module of Node except `node:path` |
| `src/adapters` | one real implementation of each port                                   | `cli`, `messages`                                          |
| `src/messages` | the texts for the user, in French                                      |                                                            |
| `src/cli`      | the arguments, the text or the JSON, the exit code                     | `adapters`, except `main.ts`                               |
| `tools/guard`  | the guard that protects the repository. It is not part of the product  |                                                            |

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

- [ ] **Complete** `CLAUDE.md`. Everything above the block of ccgh becomes:

```md
# dev-job-hunt

A command line that helps a developer in France with their job search. TypeScript run by Node 26, without a build step, and
pnpm 11.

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
- Code and comments in English; documentation and messages in French, in `src/messages`.
- `src/core` does no I/O: read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before adding a file.
- Exit codes and names of errors: [docs/CLI.md](docs/CLI.md), and nowhere else.
- A dependency, or a package in `allowBuilds`, is asked for first: [decision 001](docs/ccgh-bridge/app/decisions/001-pnpm-11-until-its-support-ends.md).
- No version less than seven days old, even an indirect one: [decision 002](docs/ccgh-bridge/app/decisions/002-the-tools-that-check-the-code.md).
```

- [ ] **Verify**: run each command quoted from a fresh copy, open each link, compare each sentence with the code, then
  `pnpm run check`. For the "push protection", this command has to answer `enabled`:

```
gh api repos/tropi83/dev-job-hunt --jq .security_and_analysis.secret_scanning_push_protection.status
```

- [ ] **Commit**

```
git add README.md docs/ARCHITECTURE.md CLAUDE.md
```

```
git commit -m "Say how to install, run and extend the project"
```
