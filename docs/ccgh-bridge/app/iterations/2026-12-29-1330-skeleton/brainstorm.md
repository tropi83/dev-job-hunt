---
title: The skeleton
date: 2026-12-29
participants:
  - tropi83
---

# The skeleton

The product will help a developer in France find the job offers that suit them, adapt their CV and their letter to each one, and
follow their applications, while their data stays at home. This iteration delivers none of these functions. It lays what all of
them will need: the language, the checks, the organization of the code, the protection of personal data, and a single command,
`doctor`, which says whether the tool is ready.

"Tried" means: run on 2026-12-29 in a throwaway folder, on Windows with Node 26.15.1, unless said otherwise.

## All in TypeScript

The CV will come out as a PDF, and its check was done until now in Python, with PyMuPDF.

**Choice**: a single language, TypeScript. A trial confirmed it beforehand: ten invented PDFs, one good and nine with a defect, read
by `pdfjs-dist` 6.5.438 on Node 24.21.0. The good one passes the 12 checks, each defect is refused.

**Rejected**:

- **Python for the PDF alone**: the export engine is the same, Playwright. It would have taken a second language in CI, a link
  between the two, and PyMuPDF, under an AGPL or commercial license.
- **All in Python**: it is not the language the owner wants to maintain.

**Accepted in exchange**: two oddities of `pdfjs-dist` to hide behind a tested adapter. The name of the fonts needs the option
`fontExtraProperties`, and `getMarkInfo()` returns a `Map` that its types do not announce.

## Node 26, pnpm 11, and few tools

The reasons, the versions and the dates to reopen the question are in two decisions of the domain:
[001, pnpm 11](../../decisions/001-pnpm-11-until-its-support-ends.md) and
[002, the tools that check the code](../../decisions/002-the-tools-that-check-the-code.md).

**Node 26** is the active LTS version since 2026-10-28, supported until 2029-04-30. Rejected: **Node 24**, already in
maintenance, and **Bun**, which the Playwright library does not support.

**One pnpm store per copy of the repository**, in `.pnpm-store`. Some Windows applications see a private copy of AppData, where
pnpm usually keeps its store: two programs do not see the same files there. Accepted cost: each worktree has its own. It has to be
excluded from each tool, because ESLint reads this folder even when git ignores it (tried).

## A command line, with only `doctor`

**Choice**: a thin command line. The arguments are read by `parseArgs`, from Node, without a dependency. `--json` exists besides
the text, for the skills to come. It is run with `node src/cli/main.ts`: nothing to compile, nothing to install.

**Rejected**:

- **skills alone**: almost nothing to test;
- **an interface from the start**: it imposes a framework too early.

## Layers, with ports

**Choice**: `src/cli`, `src/messages`, `src/core` and `src/adapters`. `core` does no I/O: it declares the interfaces, or ports, that
it needs, and the adapters implement them. A single file, `src/cli/main.ts`, connects them. Each function of the product will have
its folder in `core`, created with its iteration. ESLint refuses the wrong imports, without one more dependency (tried).

**Rejected**:

- **one folder per function**, each with its core and its adapters: a single function exists, and the shared adapters would have no
  clear place;
- **several pnpm packages**: too heavy for a single command.

**Accepted in exchange**: a function will be spread over several folders.

## The errors: one code per family, one name per cause

**Choice**:

- An expected error is a value that `core` returns, by a stable name. The names form a closed list, and `tsc` refuses a name without
  a sentence. An unexpected error is an exception, caught at the only place where all is connected.
- Four exit codes: 0 all is well, 1 unexpected, 2 command written wrong, 20 problem found. Node returns 1 when it crashes and keeps
  almost all the codes from 3 to 14 for itself
  ([documentation](https://nodejs.org/docs/latest-v26.x/api/process.html#exit-codes), read on 2026-12-29).
- An unexpected error shows its type and its system code, never its message, which often holds a path, so a name.
  `DEV_JOB_HUNT_DEBUG=1` shows everything on the error output, never in the JSON nor in CI.
- The JSON carries a schema number and a list of errors. A list, even for a single error: `doctor` will be able to find several
  without changing the contract.

**Rejected**:

- **one code per cause**: the list grows with each function;
- **0 or 1 only**: a crash would look like "not ready".

## The data lives outside the repository

The repository is public: everything pushed there can be read by all.

**Choice**: the application folder of the system, or the one of `DEV_JOB_HUNT_DATA_DIR`. An empty variable does not count, a
relative path is refused, and so is a folder located in a git repository, once its links are resolved. `doctor` shows the folder and
where it comes from, and never creates it.

Three findings made on Windows settled the details:

- `fs.access` says "writable" of a folder where writing is forbidden. So `doctor` really creates a small file with a unique name,
  then erases it, and only if the folder exists.
- The mode `0700` has no effect there. The first command that writes will create the folder and set its rights, with `icacls` on
  Windows, called without a shell. The skeleton writes nothing: this code will come with that command.
- `realpath` fails on a folder that does not exist yet. So its closest parent is resolved.

**Rejected**: **a folder of the repository ignored by git**. One line erased in `.gitignore` would be enough to publish everything.

## A guard before each commit, and in CI

**Choice**: secretlint for the secrets, and a guard of our own for the emails, the phone numbers, the paths of somebody's machine and
documents such as PDF files. It reads the files, the commit messages and the name of the branch. It gives the file and the line,
never the value. Everyone can add their own words to it, in a file of their data folder.

It runs in a git hook and in `check`, so in CI too: a hook can be skipped with `--no-verify`, CI cannot. But CI only comes once the
branch is published: the real barrier is the hook. The hooks are in `.githooks`, turned on by `pnpm install`.

**Rejected**:

- **husky**: a dependency for what git does in one line;
- **relying on GitHub**: its protection looks for secrets, not for personal data.

**Accepted in exchange**: a guard to maintain, and refusals that are sometimes wrong.

## The roadmap

1. **The skeleton**, this iteration.
2. **The CV engine**: format of the data, validated and versioned, rendering, PDF export, checks for the software that sorts CVs. The
   real CV lives in the data folder; the repository only has an invented one. The skills need it, the editor can wait.
3. **The skills**: search, sorting, adapted CV, letter, follow-up.
4. **The France Travail API.**
5. **The dashboard**, with the CV editor.

Rejected: the whole editor before the skills, which delays them and imposes an interface technology now.

## Put off on purpose

- **The rights to the design of the CV and to its two fonts**: to check before opening the iteration of the engine. The license of
  each element, its source and its date will go in a decision. Nothing unchecked enters the repository, and an element that cannot
  be redistributed is replaced by a free equivalent.
- **The license of the project**: a fix of its own.
- **The export by Playwright and the check of the PDF on Linux**: criteria of the first task that touches the PDF.
- **The creation of the data folder and its rights**: with the first command that writes.
- **The coverage of the tests and TypeScript 7**: decision 002.
- **Claude skills of the project's own**: no work repeats itself yet.
