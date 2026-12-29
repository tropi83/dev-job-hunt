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

<!-- ccgh:begin — written by ccgh init; edits inside are overwritten -->

## The ccgh lifecycle

This repository develops itself through the ccgh plugin. Its specifications, brainstorms,
decisions, tasks and fixes live in `docs/ccgh-bridge/`, grouped by domain and iteration, and their
shape is enforced by `ccgh validate`. Decision records under `<domain>/decisions/` carry the
reasoning behind anything surprising, and `<domain>/fixes/` records every repair and why it was
needed: read the ones for the domain you are touching before changing it.

An iteration is scaffolded with `/ccgh:open-iteration <domain>/<slug>`, recorded with
`/ccgh:write-brainstorm` and `/ccgh:write-spec`, broken into tasks with
`/ccgh:decompose-into-tasks`, validated with `/ccgh:validate-iteration <domain>/<iteration>`
and launched with `/ccgh:launch-iteration <domain>/<iteration>`. When every task is merged it
is shipped with `/ccgh:ship-iteration <domain>/<iteration>`, which opens the pull request into
`main` carrying a `Closes` line for every task. A change too small to specify is a fix, opened
with `/ccgh:open-fix <domain>/<slug>` and committed together with the code it records.

### Taking a request for work

When asked for a change, decide before touching anything, and say it in one line — "a fix in
`listings`", "an iteration in `billing`, a new domain" — then proceed without waiting:

- A change to one or two files that takes no decision is a fix. Anything else is an
  iteration: several files, a choice between approaches, work someone else would need
  explained.
- The domain is the existing one that owns the code the work touches; list `docs/ccgh-bridge/` to
  see them. When none does, create one with `ccgh scaffold domain <name>` in the worktree of the
  work, and replace the summary it leaves with one sentence saying what the domain owns. It
  travels in the same pull request as the work, where it can be refused.

A repository that `ccgh init` adopted has one domain, `ccgh`, holding the iteration that adopts it;
that iteration is validated and launched before any other work reaches `main`. A project started
from nothing has no such iteration: the first one it opens is its skeleton, in a domain of the
product rather than in `ccgh`, and one of its tasks chooses the checks.

Validation and launch are human gates: those two skills cannot be invoked by the model, only
typed by a human.

Issues are created by the bridge, never by hand, and closed by the merge into `main`, never by
hand either. Never write `status`, `issue`, `pr`, `validated_by`, `launched_by` or anything
under `github:`. `status` is written by the promotion script, which requires human approval;
the rest is written by the GitHub bridge.

Code that reaches `main` belonging to neither an iteration nor a fix is refused, by a hook
locally and by the validation workflow in CI.

### Git

Isolation comes from git worktrees. One worktree per iteration and per fix, task branches
inside their iteration's worktree, every worktree in `../worktrees/` next to the clone and
named after its branch with slashes turned into dashes, removed once its pull request is
merged. The clone itself stays on `main`. The lifecycle skills create the worktree.

Never commit directly to `main`, and never commit files belonging to two different iterations.
One exception: the first commit of a repository that has none, alone in its command, confirmed by a
human. Whatever a human pushes straight to `main` escapes CI; only a ruleset prevents it.

Run `git commit` in a command of its own, after `git add`: the hooks read what is staged before
the command starts, so when one command does both they see nothing, and a missing fix record is
found only by CI.

Merge every pull request with `gh pr merge --merge`. Never squash and never rebase-merge: both
rewrite commits, which forces every branch stacked on the merged one to be rebased, and both
collapse the step-by-step history a task's commits record.

### Decisions

Notify before acting, never after, when a change: adds a dependency, alters a public contract,
chooses between approaches the specification did not cover, reaches outside the scope of the
task, modifies `.claude/` or `CLAUDE.md`, or deletes or disables a test.

### Handing back

End every step of the workflow by naming the next action as the command to type, on its own
line. `/ccgh:launch-iteration <reference>`, not "the iteration then has to be launched".

The lifecycle has several human gates — validation, launch, merging a pull request — and the
state after each one cannot be read off the output. A report that says what happened without
saying what comes next leaves the reader guessing which gate they are standing at. When nothing
is required, say that too.

<!-- ccgh:end -->
