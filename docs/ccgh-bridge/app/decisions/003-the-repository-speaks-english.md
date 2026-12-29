---
title: The repository speaks English
date: 2026-12-29
status: accepted
supersedes: null
---

# The repository speaks English

## The question

The tool helps developers who work in France, and its owner speaks French. In which language are the messages, the pages and the
documents written?

## What is decided

**English, for everything the repository holds**: code, names, comments, messages, pages, ccgh documents, titles of tasks and
issues, branches and commits. The conversations about the work are free.

- The texts a program shows live in one file: `src/messages/en.ts` for the command, `tools/messages.ts` for the tools of the
  repository.
- An example that needs an accent to prove something keeps it. The check only accepts the exact words listed in
  `tools/language/accents.ts`.
- A CV and a letter are data of the user, not content of the repository: they are in the language the user wants.

## Why

- One language for the code and for what explains it: a reader never changes language between a function and its page.
- The repository is public, and English is read by more of the people who may use it or contribute to it.
- One text for each message. A second language would have to be kept right in every change.

## What was dropped

- **French messages and English code**, the choice until this decision: two languages in the same file, and a rule to explain.
- **Both languages for the messages**: nobody asked for it. One file of messages for each program leaves it possible.
