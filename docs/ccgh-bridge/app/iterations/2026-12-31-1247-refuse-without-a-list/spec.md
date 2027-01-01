---
title: Refuse without a list
status: shipped
depends_on: []
impacts: []
validated_by: tropi83
validated_at: 2027-01-01T10:40:15.908Z
launched_by: tropi83
launched_at: 2027-01-01T10:50:41.936Z
launched_tasks:
  - tasks/01-refuse-without-a-list.md
  - tasks/02-count-the-words-in-doctor.md
---

# Refuse without a list

## The problem

The guard only finds a name or a company if it is in `guard-words.txt`, in the data folder of the person. When this file is missing, it
prints one line and accepts the commit. On the machine where this repository is written, that went on until 2026-12-31.

A list can also be there and be useless: saved in UTF-16 without its mark, and without any accent, it is accepted, and none of its
words is ever found.

The reasons of each choice below are in the [brainstorm](brainstorm.md).

## The goals

- On the machine of a person, the hooks accept no commit and no merge commit without a list.
- A person who has no word to keep out can say it once, and is then not blocked.
- `doctor` says whether the list is there and how many words it holds.
- A list that the guard cannot read is refused, never ignored.

## Out of scope

- **Asking for the list in CI**: nobody has one there, and the logs are public.
- **Saying whether the list is complete**: no program knows it.
- **Creating the list, or filling it from a CV.**
- **Stopping `git commit --no-verify`**: a hook cannot.

## The contract

### The guard

The three modes, `staged`, `message` and `repository`, do the same thing. A merge only runs the hook `commit-msg`, so `message` has to
ask for the list too.

| The list | Outside CI | In CI |
|---|---|---|
| is missing | **refused, code 1** | silent, code 0 |
| holds no word: empty, or only comments | says so, code 0 | silent, code 0 |
| is not text in UTF-8, or holds the character `NUL` | refused, code 1 | refused, code 1 |
| holds words | searched | searched |

The codes are those of the list alone: anything else that is wrong still gives 1. As today, "in CI" means that the variable `CI` is not
empty.

A missing list is one more line in the refusal. What else is wrong is shown in the same run:

```
Refused: the repository is public.
  no list of your own words. Write them one on each line, in UTF-8, in this file, or leave it empty if you have none:
  /home/example/.local/share/dev-job-hunt/guard-words.txt
```

A list without a word gives one line, on the error output:

```
Guard: guard-words.txt holds no word, only the general patterns are searched.
```

### `doctor`

The text has one more line, after the one of Google Chrome. One of these:

```
Words that the guard refuses: 22
Words that the guard refuses: none, guard-words.txt holds no word
Words that the guard refuses: no guard-words.txt. You only need it to commit to the repository of this tool.
Words that the guard refuses: unknown, guard-words.txt is not in UTF-8. Save it again in UTF-8.
```

The JSON has one more field, `guardWords`:

| Situation | `guardWords` |
|---|---|
| the list is read, with or without words | `{ "exists": true, "count": 22 }` |
| it is missing | `{ "exists": false, "count": null }` |
| it cannot be read as UTF-8 | `{ "exists": true, "count": null }` |
| the data folder has a problem: nothing is looked for in it | `null`, and no line in the text |

- No word is ever shown.
- None of these changes the exit code, `ok`, `errors`, or the line "Everything is ready."
- `schema` stays at 1: a field that is added does not change it.

### The code

| File | What changes |
|---|---|
| `src/core/guard-words.ts` | new: the name of the file, and the words that its bytes hold, or `null` when they are not text in UTF-8 |
| `src/core/disk.ts`, `src/adapters/disk.ts`, `src/testing/memory-disk.ts` | `readBytes`: the bytes of a file, or `null` when there is none |
| `tools/guard/words.ts` | reads the list with the two above, and keeps the search |
| `tools/guard/main.ts`, `tools/messages.ts` | the refusal, and the line of a list without a word |
| `src/cli/run.ts`, `src/messages/en.ts` | the line and the field of `doctor` |
| `README.md` | the list becomes a step before the first commit |
| `docs/CLI.md` | the field `guardWords`, and the file in the table of the data folder |

There is no new dependency, no new name of error and no new exit code.

## What the tests have to prove

- Without a list, each of the three modes is refused outside CI, with the path of the file, and accepted without a line in CI.
- Without a list, an email address in a staged file is shown in the same run.
- An empty list, and one that only holds comments, are accepted with their line. In CI, the line is not there.
- A list in UTF-16 is refused, with and without its mark, with and without an accent. So is one in Latin-1 that holds an accent.
- A list in UTF-8 with its mark is read, first word included.
- `doctor` gives the right line and the right field in each situation above, and the exit code never changes because of the list.
- `doctor` never shows a word of the list, neither in the text nor in the JSON.

One test that exists changes its meaning: "without a personal list, the guard says so, except in CI" expects the code 0. It becomes the first
line above.

## What can go wrong

| Situation | What happens |
|---|---|
| A program does not see `DEV_JOB_HUNT_DATA_DIR` | it looks in the folder of the system. If no list is there, the commit is refused with the path it looked at |
| On Windows, a program sees a private copy of `%APPDATA%` | the same |
| `DEV_JOB_HUNT_DATA_DIR` holds a relative path | the list is looked for from the current folder, as today. `doctor` reports `data-dir-relative` |
| The file exists but the system refuses to read it | an unexpected error, code 1: the commit is refused |
| The variable `CI` is set on the machine of a person | the guard believes that it is in CI, and does not ask for the list |
| `pnpm run check` runs without a list | `check:guard` fails, so `check` fails |

## The risks

- **An empty list satisfies the guard.** Somebody in a hurry can create one and forget it. The line at each commit and the one of `doctor` are
  the only reminders.
- **A list that is there is not a list that is complete.** This iteration protects from a missing list and from one that cannot be read, and
  from nothing else.
- **The first commit of a contributor gets harder.** The message has to be enough by itself: it gives the file, its form and the way
  out.
- **The refusal shows a path that often holds a name.** It is printed on the machine of the person only.

## Open questions

None.
