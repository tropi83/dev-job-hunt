---
title: Refuse without a list
date: 2026-12-31
participants:
  - tropi83
---

# Refuse without a list

## What prompted this

The guard knows an email address or a phone number by its shape. A name, a city or a company has none: it only finds them if the person
wrote them in `guard-words.txt`. When this file is missing, the guard says so on one line and accepts the commit.

This is what happened. The list was missing on the machine where this repository is written until today, the line was printed at each
commit, and nobody acted on it. What was public was then searched with a real list, and nothing was found. That was luck, not protection.

Three trials came before this page:

- **A merge does not run `pre-commit`**, only `commit-msg`. A guard that asks for the list in the first hook alone would let a merge
  through.
- **A list in UTF-16, without its mark and without any accent, is valid UTF-8.** The guard accepts it and finds none of its words, without
  a sound.
- An empty file is valid UTF-8, and so is a list in UTF-8 with its mark.

## 1. Without a list, the guard refuses

**Chosen**: outside CI, the guard refuses when the file is missing, in its three modes. In CI nothing changes: nobody has a list
there, and it must never be put there, since the logs are public.

**Rejected**:

- A message that is easier to see. The one that exists was printed each time and was not enough.
- A question asked during the commit. Nobody is there to answer when a program commits.
- Refusing in `pre-commit` alone. A merge goes round it, as the trial showed.

**Accepted in exchange**: a new contributor has one more step before their first commit, and `pnpm run check` fails on their machine until it
is done. A program that does not see the variable `DEV_JOB_HUNT_DATA_DIR` is refused too: it looks for the list in another folder, and
that is exactly the case that has to be seen.

## 2. An empty list is an answer

**Chosen**: an empty file is accepted, and the guard says at each commit that it holds no word. Somebody who has nothing to keep out says it
once, by creating the file.

**Rejected**:

- Refusing an empty list too. People would write any word to get past it, and the list would then look real.
- A setting that turns the list off. It is one more thing to explain, and it would be forgotten once turned on.

## 3. The refusal shows where the file has to be

**Chosen**: the message holds the whole path of the missing file. A program may look in another folder than the person thinks, and only
the path shows it.

**Rejected**: sending the person to `doctor`. Started from a terminal, it may show another folder than the one the refused program used.

**Accepted in exchange**: this path often holds the name of the person. It is only printed outside CI, on their own machine, as `doctor`
already does. It is not to be pasted in an issue.

## 4. `doctor` says it, and does not call it a problem

**Chosen**: `doctor` says whether the list exists and how many words it holds, never which ones. A missing list does not change its exit
code: a person who only makes their CV has no use for it.

**Rejected**:

- A new name of error. `doctor` would say "not ready" to people for whom all is ready.
- A command that creates the list. Creating it empty without thinking is what has to be avoided.

**Accepted in exchange**: the product now knows the name of a file that only serves the tools of the repository.

## 5. One way to read the list

**Chosen**: the name of the file and the way to read it move to `src/core`, and both the guard and `doctor` use them. If `doctor` counts
22 words, the guard searches for 22.

A list that holds the character `NUL` is now refused as if it were not UTF-8. No word holds one, and it is the sign of the list in UTF-16
that is read without a sound today.

**Rejected**: letting `doctor` start the guard. It is not part of the product, and it needs packages for development only.

## Not settled here

- **Whether the list is complete.** No program knows it. The number shown by `doctor` helps to notice a list that is too short.
- **Making the list from a CV.** The companies and the schools are often written inside a longer text, and only the person can take them
  out of it.
- **Searching what is already public again** when a word is added. It is slow and it needs GitHub: it stays a thing to do by hand.
