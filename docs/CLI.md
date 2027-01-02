# The command line

```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts cv new <name> [--from <name>] [--json]
node src/cli/main.ts cv edit <name>
node src/cli/main.ts cv preview <name> [--json]
node src/cli/main.ts cv export <name> [--json]
node src/cli/main.ts application list [--json]
node src/cli/main.ts application preview <name> [--json]
node src/cli/main.ts application export <name> [--json]
node src/cli/main.ts application edit <name>
node src/cli/main.ts skills install [--json]
node src/cli/main.ts --help
```

`doctor` says whether the tool is ready. It shows the folder of your data and what chose it, and never creates it. It opens Google
Chrome and shows its version. It also shows what an export or a preview that was cut has left in this folder, whose name starts with
`.prepared-`: it is yours to delete, once no other export is running. It says how many words `guard-words.txt` holds, never which
ones. You only need this list to commit to the repository of this tool: without it, `doctor` still says that all is ready.

`cv new` creates a CV to fill in the folder of your data, and never replaces one. It starts from the CV of an invented person.
With `--from`, it copies one of yours instead, and the copy keeps the name of its origin.

`cv edit` opens a CV in your Google Chrome, to change it on its sheet. Click on a text and write: each change is in the folder of your data
within a second, and there is nothing to export. The command runs until you press Ctrl+C in the terminal. It has no JSON.

- Enter adds a line after this one, Shift+Enter breaks it, and Backspace removes one that is empty. Escape leaves a text.
- Ctrl+B is for bold, Ctrl+Z takes back what you typed, or the last action once you have left the text.
- The buttons beside an item move it, add one after it and remove it. Alt+Up and Alt+Down move the one that holds the caret, and Escape goes
  to its buttons in the panel.
- The panel also holds what the sheet does not show, such as the address of a link, and adds the parts that are missing.
- The panel says whether the text fits on the page, and what else would refuse the export. **Fit to one page** takes the largest size that
  does, 100 % at most.
- **Export the PDF** does the same as `cv export`, and shows the path of the file.
- A required text that is empty is shown, and the file keeps its last right version until you fill it.
- When another program changed the file, the page asks which version to keep. Nothing is replaced without your answer.

The page is for this machine only, and only for the address that the terminal shows: do not give it to anybody. Your browser sees your CV: its
extensions may read any page, and its **enhanced spell check**, when you turned it on, sends what you type to Google. To look at it,
open `chrome://settings/languages`.

`cv preview` makes the PDF of a CV with the Google Chrome of the machine, always in the same file, to look at it while you write.
It reads this PDF again before it replaces the old one: a PDF that fails a check is not kept. **Look at it all the same**: a text
that is white on white passes the checks. Click on each link too: the tool never uses the Internet, so it cannot say that an address is
the right one. A contact whose text is a whole address has a link by itself. For another contact, a company, a project, a school or a
certificate, write its address in `url`.

`cv export` makes the PDF to send, always from the CV, never from a preview. Each export has a folder of its own, which is never
replaced nor deleted, with three files: the PDF, the content it was made from, and `export.json`. This last one holds the date, the
theme and its fingerprint, the version of Chrome, and the version of the tool, with its commit when it is known.

`application preview` and `application export` do the same with the CV of an application, which is one of yours with changes for one
offer. They are in `changes`, in the file `application.json` of the application:

- `firstName`, `lastName`, `label` and `contacts`: another value for this field of `basics`.
- `contactsTitle` and `summary`: the same, or `null` to leave it out.
- `skills`: the skills to show, in their groups.
- `sections`: whole parts, which take the place of those of the CV.
- `order`: the types of the parts to show, in their order.
- `scale`: the size of the text.
- `added`: the skills that you added or confirmed, and that your CV does not hold.

What `changes` does not hold follows your CV. The language and the theme are always those of the CV. **A skill that neither your CV nor
`added` holds is refused**: keep it in the editor if it is true. Nothing checks the other texts nor the letter: read them. The export also
keeps `letter.txt` when the application has one, and its `export.json` holds the name of the application.

`application edit` opens an application in your Google Chrome, as `cv edit` does for a CV, with the same keys. It has three tabs: the CV as it
will be sent, the letter, and the offer, which is only read.

- You write anywhere on the sheet, for this application only. **Open your CV** goes to the CV, and what you change there changes all your
  applications, except the parts that they changed.
- What differs from your CV is highlighted. The mouse shows what your CV says, and so does the panel for the text where you write, with a
  button that takes it again. **Next change** goes from one to the next, and **Show what differs** hides the highlight. It is never in the PDF.
- The panel lists the parts that differ, and what you left out, which **Put back** brings back. A part that you changed here no longer
  follows your CV, until it is the same again.
- In the panel, **Your skills** holds all those of your CV: tick those to show, move them, or add others. One that you add stays in this
  application, until **Add to your CV** puts it in your CV too.
- A skill that nobody confirmed, which Claude or a change of your CV may leave there, is refused until you choose **Keep it** or **Remove**.
- **Copy** puts the letter in the clipboard. Undo and Redo act on the tab that is shown.
- **Mark as sent** appears after an export, and writes the date in the application. It sends nothing: you answer the offer yourself.

When you stop it with something that could not be saved, the command says each reason.

`application list` shows each application with its last step, the latest first. One that cannot be read is shown with its problem, and the
others are shown all the same.

`skills install` writes the skills of the tool in the folder of your data, where [Claude Code](../README.md#with-claude-code) finds them
when you open it there. It replaces those it wrote before, with what you changed in them, and leaves your own skills alone. Run it again
after an update of the tool or of Node, or if you move the tool: the skills hold the paths of both.

The name of a CV or of an application holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is
not one that Windows keeps for itself, such as `con` or `nul`.

This page is the only place that describes the exit codes and the names of errors. A test compares it with the code.

## Exit codes

One code for each family. The exact cause is in the JSON.

| Code | Meaning                              |
| ---- | ------------------------------------ |
| `0`  | all is well                          |
| `1`  | unexpected error                     |
| `2`  | a command or an option written wrong |
| `20` | the command found a problem          |

Node keeps 1 and most codes from 3 to 14 for itself: those of the project start at 20.

## The JSON

With `--json`, the standard output only holds JSON, on one line:

```json
{ "schema": 1, "ok": false, "errors": ["command-unknown"] }
```

- `schema` changes when a field disappears or changes its meaning. A field that is added does not change it.
- `errors` holds names of the list below. It is empty when `ok` is `true`.

`doctor` adds `browser`, with its `name` and its `version`, or `null`, `leftovers`, the paths of what was left by a cut, and
`dataDir`, with `path` (the folder), `source` (`variable` or `system`) and `exists`. The path often holds your name:
do not publish this output. It also adds `guardWords`, with `exists` and `count`, the number of words of the list, or `null` when the
list is missing or is not in UTF-8. The whole of `guardWords` is `null` when the data folder has a problem.

`application list` adds `applications`, with the `name`, the `cv`, the `offer` and the `steps` of each one, its `note` when it has one, and
`problems`, with the name of the `application`, its `error`, and its `fields` when there are some. The last step says where an application
stands. Any problem gives the code `20`, even the name of a folder that is not accepted. Do not publish this output: it says where you apply.

The `cv` commands, `application preview`, `application export` and `skills install` add `path`, the one of what they wrote: do not publish
it either.
Some errors add what explains them, never a text of the CV:

- `cv-invalid`, `cv-character-unsupported`, `application-invalid` and `cv-skill-unknown`: `fields`, the path of each field, such as
  `basics.contacts[0].text`.
- `cv-too-long`: `fit`, with the largest `scale` that fits and the size of the text in `points`, or `null` when the text has to be
  shortened.
- `cv-text-too-small`: `points`, the size that the text would have. The least is 7.2.
- `theme-invalid`: `file`, and `refused`, what was refused in it, or `null` when it is missing or cannot be read.
- `pdf-check-failed`: `check`, which is `page`, `area`, `text`, `fonts`, `tags` or `links`.

## Names of errors

| Name                            | Code | When                                                                        |
| ------------------------------- | ---- | --------------------------------------------------------------------------- |
| `unexpected`                    | `1`  | an error that the program did not expect                                    |
| `command-unknown`               | `2`  | the command does not exist, or it is missing                                |
| `arguments-invalid`             | `2`  | an option or an argument is not recognized                                  |
| `data-dir-relative`             | `20` | the path of the data folder is not absolute                                 |
| `data-dir-in-git-repo`          | `20` | the folder is in a git repository, once its links are resolved              |
| `data-dir-not-a-folder`         | `20` | this path is a file, or a link that leads nowhere                           |
| `data-dir-not-writable`         | `20` | the folder exists, but it cannot be written                                 |
| `cv-name-invalid`               | `2`  | the name of a CV is not accepted                                            |
| `cv-not-found`                  | `20` | no CV has this name                                                         |
| `cv-already-exists`             | `20` | `cv new` would replace a CV                                                 |
| `cv-unreadable`                 | `20` | the file of the CV is not JSON                                              |
| `cv-invalid`                    | `20` | fields of the CV are missing, empty or wrong                                |
| `cv-version-newer`              | `20` | the CV comes from a newer version of the tool                               |
| `cv-character-unsupported`      | `20` | the fonts of the theme lack a character of the CV                           |
| `cv-too-long`                   | `20` | the text leaves the area that the theme gives it                            |
| `cv-text-too-small`             | `20` | the scale of the CV makes its running text smaller than 7.2 pt              |
| `theme-not-found`               | `20` | no theme has this name                                                      |
| `theme-invalid`                 | `20` | a file of the theme is missing or refused                                   |
| `browser-not-found`             | `20` | Google Chrome is not installed                                              |
| `pdf-check-failed`              | `20` | the PDF fails a check: it is not kept                                       |
| `output-locked`                 | `20` | another program holds what has to be replaced                               |
| `application-name-invalid`      | `2`  | the name of an application is not accepted                                  |
| `application-not-found`         | `20` | no application has this name                                                |
| `application-unreadable`        | `20` | the `application.json` of the application is not JSON                       |
| `application-invalid`           | `20` | fields of the application are missing, empty or wrong                       |
| `cv-skill-unknown`              | `20` | an application has a skill that its CV does not hold, and nobody confirmed  |
| `cv-changed-elsewhere`          | `20` | `cv edit` stops, and another program had changed the file                   |
| `application-changed-elsewhere` | `20` | `application edit` stops with a change to a file that another program wrote |

## The data folder

| System  | Folder                                                                 |
| ------- | ---------------------------------------------------------------------- |
| Windows | `%APPDATA%\dev-job-hunt`                                               |
| Linux   | `$XDG_DATA_HOME/dev-job-hunt`, otherwise `~/.local/share/dev-job-hunt` |
| macOS   | `~/Library/Application Support/dev-job-hunt`                           |

The variable `DEV_JOB_HUNT_DATA_DIR` chooses another one, by an absolute path. When it is empty, it does not count.

On Windows, a program started from some applications sees a private copy of `%APPDATA%`. If your data seems to be missing, compare
with what `doctor` shows in a terminal, and choose a folder with the variable.

It holds:

| Path              | Holds                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------- |
| cvs/              | your CVs, one JSON file each                                                                  |
| schemas/cv-1.json | the description of this format, which helps an editor to complete and to check them           |
| themes/           | your themes, one folder each. `default` is always the one of the tool                         |
| previews/         | the last preview of each CV                                                                   |
| exports/          | each CV made to be sent, in a folder named after its date, its time, the CV and the job title |
| applications/     | one folder for each application: the offer, the changes of the CV, the steps and the letter   |
| criteria.md       | what you look for, written by the skill that finds offers. The tool does not read it          |
| searches/         | the offers of each search, written by the same skill. The tool does not read them             |
| .claude/skills/   | the skills for Claude Code, written by `skills install`                                       |
| guard-words.txt   | the words that the guard of the repository refuses, one on each line. You write it yourself   |

The fingerprint of a theme says whether two exports used the same one. In its folder, with Git Bash or on Linux:
`find * -type f | LC_ALL=C sort | xargs sha256sum -t | sha256sum`.

On Linux and macOS, the tool creates these files for you only. On Windows, they take the rights of the folder that holds them.

## Seeing the whole of an unexpected error

The program only shows the type and the system code of an unexpected error: its message often holds a path, so a name. With the
variable `DEV_JOB_HUNT_DEBUG=1`, it also shows the message and the stack, on the error output. The JSON never holds them, and the
variable is ignored in CI, where the logs are public.
