---
title: pnpm 11 until its support ends
date: 2026-12-29
status: accepted
supersedes: null
---

# pnpm 11 until its support ends

## The question

pnpm is chosen over npm for two reasons: it does not run the install script of a dependency without a written agreement, and it
refuses a dependency that `package.json` does not declare. The repository is public, so its supply chain matters.

Since version 12, the `pnpm` package of npm installs a native executable, `@pnpm/exe.win32-x64`. The one of 12.31.0 is not signed
(checked on 2026-12-29). Smart App Control, on Windows 11, can block an executable that is not signed.

## What is decided

**pnpm 11.29.1**, installed by `npm install -g pnpm@11.29.1` and pinned by `packageManager` in `package.json`. This version is in
JavaScript and runs with Node, whose executable is signed.

- A package may only run an install script if it is listed in `allowBuilds`, in `pnpm-workspace.yaml`. Each entry is a decision of the
  owner, taken beforehand and with its reason.
- `engineStrict: true` refuses another version of Node than the one of the project. Without it, `engines` only warns.

## When to reopen the question

**Before 30 April 2027**, the end of the support of pnpm 11 according to the
[security policy of pnpm](https://github.com/pnpm/pnpm/blob/main/SECURITY.md), modified on 2026-12-14 and read on 2026-12-29.

What may follow: a signed pnpm 12, or another tool. **Turning Smart App Control off is not an option.**

## What is rejected

- **pnpm 12**: the current version, supported for longer, but its executable is not signed.
- **npm**: it lets code import a dependency that is not declared. The version that comes with Node 26, 11.21.3, also runs the install
  scripts and only warns (tried on 2026-12-29). According to its documentation, npm 12 blocks them; that remains to be tried if we come
  back to it.
