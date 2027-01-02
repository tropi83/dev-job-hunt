# dev-job-hunt

Helps a developer in France find the job offers that suit them, adapt their CV and their letter to each one, and follow their
applications. Their data stays on their machine, except [what they let Claude read](#with-claude-code).

**State**: the CV engine is ready. `doctor` says whether the tool is ready, `cv new` creates a CV, `cv edit` changes it on its sheet, in
your browser, `cv preview` shows its PDF, and `cv export` makes and keeps the one to send. With Claude Code, one skill finds and sorts
offers, and another one adapts a CV to an offer and writes the letter, which you correct with `application edit`. Next: the France Travail
API and the dashboard.

## Install

You need git, [Node 26](https://nodejs.org), [Google Chrome](https://www.google.com/chrome/), which makes the PDF, and pnpm 11:

```
npm install -g pnpm@11.29.1
pnpm install
```

`pnpm install` also turns on the git hooks of the project: run it before your first commit. They ask for a
[list of your own words](#your-data-never-enters-the-repository).

## Run

```
node src/cli/main.ts doctor
```

The options, the exit codes, the errors and the folder of your data: [docs/CLI.md](docs/CLI.md).

## Edit your CV

```
node src/cli/main.ts cv new web
node src/cli/main.ts cv edit web
```

The CV opens in your Google Chrome. Click on a text and write: everything is saved on your machine as you go. Press Ctrl+C in the terminal
to stop.

**Your browser sees your CV.** Its extensions may read any page, and its enhanced spell check, when you turned it on, sends what you type
to Google: look at it in `chrome://settings/languages`.

## With Claude Code

**What Claude reads is sent to Anthropic**: your CV with your name and your contacts, the offers, the letters. How long it is kept, and
whether it trains models, depends on your account and its settings: see
[how Claude Code uses data](https://code.claude.com/docs/en/data-usage). The commands of this tool send nothing by themselves.

```
node src/cli/main.ts skills install
```

Then open [Claude Code](https://code.claude.com/docs) in the folder of your data, the one that `doctor` shows, not in this repository.

- **Ask it to find offers.** It asks what you look for, sorts what it finds, and keeps each search in `searches/`. LinkedIn, HelloWork,
  Welcome to the Jungle, Indeed and APEC do not accept programs: paste the offers you like there, and they are sorted with the others.
- **Give it an offer, and ask to prepare the application.** It may write the title, the profile and the lines of your experiences in other
  words, and shows you what it changed before any export: **read it, the tool cannot check that it is true**. It never sends anything for you.

To correct an application yourself, open it by its name:

```
node src/cli/main.ts application edit <name>
```

It opens in your browser, as your CV does, with the letter and the offer beside it. Write anywhere: your CV does not change. What differs from
it is highlighted, and the mouse shows what your CV says.

Run `skills install` again after each update of the tool or of Node, or if you move the tool.

## Check

```
pnpm run check
```

This command runs every check: types, rules, format, guard, language and tests. `pnpm run check:test` only runs the tests, and
`pnpm run format` puts the format right.

## Your data never enters the repository

The repository is public. Before each commit, a guard refuses secrets, email addresses, phone numbers, paths of somebody's
machine, documents such as PDF files, and design files (`.ai`, `.eps`, `.psd`). It gives the file and the line, never the value.

**It cannot guess a name, a city or a company.** Before your first commit, write yours in `guard-words.txt`, one on each line, in the
folder that `doctor` shows, which you may have to create. Save it in UTF-8. Without this file, the guard refuses every commit. If you
have no word to keep out, leave it empty. It never enters the repository.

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
