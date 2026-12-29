---
title: Speak English
status: shipped
depends_on: []
impacts: []
validated_by: tropi83
validated_at: 2026-12-29T21:44:18.268Z
launched_by: tropi83
launched_at: 2026-12-29T21:47:24.575Z
launched_tasks:
  - tasks/01-speak-english-in-the-command.md
  - tasks/02-speak-english-in-the-guard.md
  - tasks/03-write-the-pages-in-english.md
  - tasks/04-translate-the-delivered-documents.md
  - tasks/05-refuse-french.md
---

# Speak English

## Problem

The repository speaks two languages. On 2026-12-29, 25 of its 62 files hold French with accents: the messages of the command and of
the guard, `README.md`, `CLAUDE.md`, the pages of `docs/`, and every document of the `app` domain. The messages of the guard are also
written in the middle of its code, in `tools/guard/main.ts`, `subjects.ts` and `words.ts`.

`CLAUDE.md` still asks for French messages and pages. Nothing would stop French from coming back.

## Goals

- `doctor`, `--help`, every error and the guard answer in English.
- The texts of the guard are in `tools/messages.ts`, and no longer in its code.
- `README.md`, `CLAUDE.md`, `docs/`, the comments of the configuration and every ccgh document are in English, the delivered skeleton
  included.
- `pnpm run check` refuses a word with an accent, on every machine and in CI.
- `language.refuse` in `ccgh.json` refuses French with or without accents in what Claude writes.
- `CLAUDE.md` gives the rule, and `README.md` says what these two barriers do not see.

## Non-goals

- **A choice of language for the user.** Nobody asked for it.
- **The archives.** The titles of issues 2 to 7 and of the old pull requests, the whole of issue 18 and the old commits stay in French.
- **What the command and the guard do.** Exit codes, names of errors, JSON and patterns do not change. Only the sentences do.
- **The block of `CLAUDE.md` that ccgh writes.** It is already in English.

## Contract

| What | Before | After |
|---|---|---|
| Messages of the command | `src/messages/fr.ts` | `src/messages/en.ts`, same exports |
| Messages of the tools | in the code of `tools/guard` | `tools/messages.ts` |
| Report of the guard | `file:line : what`, in French | `file:line: what`, in English |
| Check of the language | none | `check:language`, run by `pnpm run check` |
| `language.refuse` | `[]` | thirty common French words |

`node tools/language/main.ts` takes no argument. It reads what the guard reads in the whole repository: the tracked files and their
names, the messages of the commits that `origin/main` does not have, and the name of the branch. A binary file only has its name read.

- Nothing found: no output, exit code 0.
- Something found: one place on each line of the error output, exit code 1. It gives the file and the line, never the word.

An accent is any letter outside `A` to `Z`, whether it is one character or a letter followed by its accent. Signs such as a long dash
or an arrow are not letters, so they are accepted. The accepted words are listed in `tools/language/accents.ts`, and only an exact
word is accepted.

### The delivered documents

They are changed with `Edit` only. No line of the front matter changes, except `title` and `summary`. The skeleton is translated in
commits of its own, which hold no file of this iteration: ccgh refuses a commit that mixes two iterations.

The translation says what the French said, no more. A fact that is no longer true stays as it was written, since these documents
are dated.

## Failure modes

- **A new example needs an accent**: the check refuses it, and its exact word is added to the accepted ones, in a change somebody reads.
- **An English text holds two words of the list**, such as two words that English borrowed: Claude's write is refused and names them. The
  text is written another way. Nothing is lost.
- **The list itself**: once it is in `ccgh.json`, writing it again in one go is refused, since it holds its own words. Words are added one
  at a time.
- **The bridge cannot update an issue**: ccgh reports it, and the files are not affected. Nothing is repaired by hand.

## Risks

- **French without accents passes the check.** `language.refuse` sees part of it, but only in what Claude writes. Reading stays
  necessary, and `README.md` says so.
- **The issues follow the last branch pushed.** The bridge writes the body of an issue from the files of the branch being pushed. A branch
  cut before this iteration, and pushed after it, would put the French back into issues 2 to 7. The branch of the CV engine is one: it
  takes `main` in before it is pushed.
- **A translation can change a meaning.** The code blocks, the paths, the versions, the dates and the links are compared by a script; the
  sentences are only read.
- **Somebody who reads the output of the guard with a program** would be broken by the new sentences. Nobody does today.

## Open questions

None blocking.
