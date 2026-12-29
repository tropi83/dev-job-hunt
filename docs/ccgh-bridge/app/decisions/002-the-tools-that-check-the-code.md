---
title: The tools that check the code
date: 2026-12-29
status: accepted
supersedes: null
---

# The tools that check the code

## The question

Which tools verify the types, the common mistakes, the format and the behavior, without adding to the machine an executable that is
not signed, which Smart App Control can block?

## What is decided

Five development dependencies, none at run time. None asks for an install script, and this combination holds no native binary.

| Role | Tool |
|---|---|
| Types | `typescript` 6.0.3 and `@types/node` 26.6.12 |
| Common mistakes | `eslint` 10.17.0 and `typescript-eslint` 8.77.0 |
| Format | `prettier` 3.10.3 |
| Tests | the test runner of Node 26, nothing to install |

- **Exact versions** in `package.json`, without `^`. An update is a pull request that somebody reads.
- **TypeScript**: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `erasableSyntaxOnly`, `verbatimModuleSyntax` and
  `noEmit`. Node runs the `.ts` files by removing the types; `tsc` only verifies. `erasableSyntaxOnly` refuses what Node cannot remove,
  such as `enum`.
- **ESLint**: the rules `strictTypeChecked`, with `projectService`. They see what the types alone let through, such as a forgotten
  promise or an `any`.

## Seven days of waiting

No version less than seven days old enters the project, indirect dependencies included: a booby-trapped version is often withdrawn
within that time. This is `minimumReleaseAge: 10080`, in minutes, in `pnpm-workspace.yaml`. pnpm then refuses a version that is too
young, at installation as well as in a lock file already written, so in CI too
([documentation of pnpm 11](https://pnpm.io/11.x/settings/dependency-resolution#minimumreleaseage), read on 2026-12-29).

A security fix can go through earlier: it is an exception written in `minimumReleaseAgeExclude`, with the owner's agreement, and
removed afterwards.

This is why `typescript-eslint` is at 8.77.0, of 2026-12-21, and not at 8.79.0, released the day before this decision.

## The updates

- **Dependabot** proposes every Monday a single pull request for all the minor and patch versions. A major version has its own pull
  request, and is only taken with the owner's agreement. Dependabot also waits seven days before it proposes a version.
- **The pull request of Dependabot is never merged**: it belongs neither to an iteration nor to a fix, so `validate` refuses it. Once
  read, its commit is taken into a fix, and it is the fix that is merged.
- **pnpm** is updated by hand, in `packageManager`: the documentation of Dependabot does not say that it follows this field (read on
  2026-12-29). The version to keep and its limit are in decision 001.
- **The GitHub actions** are not followed: the only workflows are those of `ccgh init`, which rewrites its own versions. To review if
  the project writes a workflow of its own.

## To take up later

- **Coverage of the tests**: no threshold, because the measure of the test runner of Node is
  [still experimental](https://nodejs.org/docs/latest-v26.x/api/test.html#collecting-code-coverage) (read on 2026-12-29). To take up when
  the documentation of the project's version of Node says that it is stable.
- **TypeScript 7**: to evaluate again when `typescript-eslint` accepts it without TypeScript 6. Its latest version, 8.79.0, needs
  TypeScript below 6.1 and crashes with 7.1.2 alone. To follow:
  [typescript-eslint, issue 13496](https://github.com/typescript-eslint/typescript-eslint/issues/13496), open on 2026-12-29.

## What is rejected

- **TypeScript 7 beside TypeScript 6**: possible, but two versions to follow for the same check.
- **Biome**: a single tool for the format and the rules, but its Windows executable is not signed.
- **Vitest**: it depends on Vite, which ships a binary that is not signed.
