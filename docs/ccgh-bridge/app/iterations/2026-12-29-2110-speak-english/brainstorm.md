---
title: Speak English
date: 2026-12-29
participants:
  - tropi83
---

# Speak English

## What prompted this

The code and its comments are in English, but the messages, the pages, `CLAUDE.md` and every ccgh document are in French. The
repository is public, and its owner wants one language in it: English. The conversations around the work stay in French.

It comes before the CV engine, so that the engine is written once, in the right language.

## Everything is English, not only the code

The code, the names, the comments, the messages of the command and of the guard, the pages, the ccgh documents, the titles of the
tasks, so those of the issues, and the commits. The rule and its reasons are in decision 003.

Keeping the messages in French, for users who work in France, was dropped: a second language is a second text to keep right in
every change. The messages stay in one file for each program, so another language can still be added.

## The delivered documents are translated too

ccgh 1.9.1 allows it, which was read in its code, then tried in a throwaway clone on 2026-12-29:

- `Edit` changes a delivered document, as long as the new text holds neither `status` nor a field of the robot;
- `Write` is refused on a specification, a task or a fix record, because the whole file carries those fields;
- the bridge then rewrites the body of the issue of a translated task, and never its title.

Leaving the skeleton as history was the other choice. It would have saved about 4,600 words of translation, but one folder would
have stayed in French, with an exception in the check for as long as the project lives. git keeps the original text.

The titles of the old issues and pull requests, issue 18 and the old commits stay as they are: they are closed archives.

## Two barriers against French, and both have holes

- **A check in `pnpm run check`** refuses a word with an accent, in the files, their names, the new commit messages and the name of
  the branch. It runs in CI, for everybody. It does not see French written without accents.
- **`language.refuse` in `ccgh.json`** refuses a text that holds two different words of a list of thirty common French words. It sees
  French without accents, but only what Claude writes with `Write`, `Edit` or `git commit`. Nobody else is stopped by it, nor is CI.

A library that recognises languages was dropped: it is a dependency, and it guesses badly on a line of a few words.

## The examples that keep their accents

The guard finds a personal word whatever its accents, and refuses a list saved in the wrong encoding. Its tests need a word with
accents to prove it: the invented company they already use. The check accepts these exact words, wherever they are, because the
delivered tasks quote the tests.

Accepting whole files was dropped: French could then come back into them.

## Not settled here

- **The examples of the CV engine.** An invented French CV has accents, and the tests of the fonts will need some. The engine decides
  where these examples live and how the check accepts them.
- **Names in the licences of others**, which may hold a letter English does not have. Each one is added to the accepted words when its
  licence enters the repository.
