# dev-job-hunt

Helps a developer in France find the job offers that suit them, adapt their CV and their letter to each one, and follow their
applications, while their data stays at home.

**State**: the CV engine is ready. `doctor` says whether the tool is ready, `cv new` creates a CV, `cv preview` shows its PDF, and
`cv export` makes and keeps the one to send. Next, in this order: the skills, the France Travail API, the dashboard.

## Install

You need git, [Node 26](https://nodejs.org), [Google Chrome](https://www.google.com/chrome/), which makes the PDF, and pnpm 11:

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

This command runs every check: types, rules, format, guard, language and tests. `pnpm run check:test` only runs the tests, and
`pnpm run format` puts the format right.

## Your data stays at home

The repository is public. Before each commit, a guard refuses secrets, email addresses, phone numbers, paths of somebody's
machine, documents such as PDF files, and design files (`.ai`, `.eps`, `.psd`). It gives the file and the line, never the value.

To make it refuse words of your own too, such as your name or some companies, write them in `guard-words.txt`, one on each
line, in the folder that `doctor` shows. Save it in UTF-8, otherwise the guard refuses the commit. This file never enters the
repository.

**The real barrier against a leak is this hook, on your machine.** CI runs the same guard again, but it comes after the branch
is published: what it finds is already public. For secrets only, GitHub adds a barrier before that, its
[push protection](https://docs.github.com/code-security/concepts/secret-security/push-protection), which refuses the push.
Nothing else stops a name, an address or a CV.

## Contribute

How the code is organized is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The project moves forward with
[ccgh](https://github.com/Hova25/ccgh-bridge): its specifications, its tasks and its decisions are in
[docs/ccgh-bridge](docs/ccgh-bridge).

### In English

Everything in the repository is in English. Two barriers help, and neither replaces reading:

- `pnpm run check:language` refuses a word with an accent. **It does not see French written without accents.** An example that
  needs an accent has its exact word added to `tools/language/accents.ts`.
- `language.refuse`, in `ccgh.json`, refuses a text that holds two different words of a list of common French words. It only sees
  what Claude Code writes in a file or in a commit: not what you type yourself, nor what CI reads.

## License

[MIT](LICENSE), except for two parts of the default theme, which keep their own license beside them: the
[Roboto](themes/default/fonts/LICENSE) fonts (OFL 1.1) and the [Tabler](themes/default/icons/LICENSE) icons (MIT).
