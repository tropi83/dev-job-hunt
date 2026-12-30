# The command line

```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts cv new <name> [--from <name>] [--json]
node src/cli/main.ts --help
```

`doctor` says whether the tool is ready. It shows the folder of your data and what chose it, and never creates it.

`cv new` creates a CV to fill in the folder of your data, and never replaces one. It starts from the CV of an invented person.
With `--from`, it copies one of yours instead, and the copy keeps the name of its origin.

The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is not one that
Windows keeps for itself, such as `con` or `nul`.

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

`doctor` adds `dataDir`, with `path` (the folder), `source` (`variable` or `system`) and `exists`. The path often holds your name:
do not publish this output.

`cv new` adds `path`, the one of the new CV: do not publish it either. `cv-invalid` adds `fields`, the path of each wrong field,
such as `basics.contacts[0].text`, never what it holds.

## Names of errors

| Name                    | Code | When                                                           |
| ----------------------- | ---- | -------------------------------------------------------------- |
| `unexpected`            | `1`  | an error that the program did not expect                       |
| `command-unknown`       | `2`  | the command does not exist, or it is missing                   |
| `arguments-invalid`     | `2`  | an option or an argument is not recognized                     |
| `data-dir-relative`     | `20` | the path of the data folder is not absolute                    |
| `data-dir-in-git-repo`  | `20` | the folder is in a git repository, once its links are resolved |
| `data-dir-not-a-folder` | `20` | this path is a file, or a link that leads nowhere              |
| `data-dir-not-writable` | `20` | the folder exists, but it cannot be written                    |
| `cv-name-invalid`       | `2`  | the name of a CV is not accepted                               |
| `cv-not-found`          | `20` | no CV has this name                                            |
| `cv-already-exists`     | `20` | `cv new` would replace a CV                                    |
| `cv-unreadable`         | `20` | the file of the CV is not JSON                                 |
| `cv-invalid`            | `20` | fields of the CV are missing, empty or wrong                   |
| `cv-version-newer`      | `20` | the CV comes from a newer version of the tool                  |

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

| Path              | Holds                                                                               |
| ----------------- | ----------------------------------------------------------------------------------- |
| cvs/              | your CVs, one JSON file each                                                        |
| schemas/cv-1.json | the description of this format, which helps an editor to complete and to check them |

On Linux and macOS, the tool creates these files for you only. On Windows, they take the rights of the folder that holds them.

## Seeing the whole of an unexpected error

The program only shows the type and the system code of an unexpected error: its message often holds a path, so a name. With the
variable `DEV_JOB_HUNT_DEBUG=1`, it also shows the message and the stack, on the error output. The JSON never holds them, and the
variable is ignored in CI, where the logs are public.
