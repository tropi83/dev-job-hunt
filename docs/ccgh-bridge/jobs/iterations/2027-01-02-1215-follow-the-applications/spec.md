---
title: Follow the applications
status: active
depends_on:
  - cv/2027-01-01-1611-edit-a-cv
  - jobs/2027-01-01-2130-edit-the-whole-application
impacts:
  - app
  - cv
validated_by: tropi83
validated_at: 2027-01-02T13:44:07.933Z
launched_by: tropi83
launched_at: 2027-01-02T13:52:07.317Z
launched_tasks:
  - tasks/01-keep-a-note.md
  - tasks/02-change-one-thing-of-an-application.md
  - tasks/03-add-an-application.md
  - tasks/04-move-an-application-to-the-trash.md
  - tasks/05-open-several-applications-in-one-program.md
  - tasks/06-answer-the-page-of-the-table.md
  - tasks/07-show-every-application.md
  - tasks/08-act-from-the-table.md
  - tasks/09-open-an-application-from-the-table.md
  - tasks/10-open-the-dashboard.md
  - tasks/11-stop-with-the-last-window.md
  - tasks/12-put-a-shortcut-on-the-desktop.md
---

# Follow the applications

## The problem

The tool keeps where each application stands, and makes it hard to use. Opening one needs its exact name in a terminal. Only `sent` can be
written without Claude or a JSON file. An application that was sent without Claude is not there at all, and a detail such as the day of an
interview has no place.

The reasons of each choice below are in the [brainstorm](brainstorm.md).

## The goals

- One command, or one double-click on Windows, shows every application, without any name to type.
- A person finds an application by its company, its job, its step or a word of its note, and opens it with one click.
- A step, a date, a note, a company, a job or a link is changed there, without Claude and without opening a file.
- An application that was sent without Claude is added in less than a minute.
- A mistake leaves the table, and can come back.
- Nothing that Claude or the editor wrote is lost by an action of the table.

## Out of scope

- **Reminders**, and a list of what there is to do.
- **Sending anything**, or reading the answers in a mailbox.
- **Starting Claude** from the page.
- **The offers of `searches/`**, and statistics.
- **Creating a CV**, and renaming the folder of an application.
- **Emptying the trash.** The person deletes its files by themselves.
- **Electron, React**, or any new dependency.

## The contract

### The commands

```
node src/cli/main.ts dashboard
node src/cli/main.ts shortcut install [--json]
```

`dashboard` opens the table in a window of Google Chrome without tabs nor address bar, writes its address in the terminal, and runs.

- The problems of the data folder are found before anything opens, with the names that exist. Without Google Chrome, `browser-not-found`.
- The folder may hold no application and no CV: the table is then empty, and says what to do.
- No file is touched before the first change.
- It stops with Ctrl+C, or by itself a few seconds after its last window is closed. Going from one page to another, or loading a page again,
  does not stop it. Before any window was shown, it does not stop by itself.
- While something could not be saved, it does not stop by itself: the terminal says why, and the address still works. With Ctrl+C, the code
  is 20, with a sentence for each reason, as for the editors. Otherwise it is 0.
- A name, or `--json`, is refused with `arguments-invalid`.

`shortcut install` puts `dev-job-hunt` on the desktop of Windows, and replaces the one that it wrote before. It starts `dashboard`, with the
whole paths of Node and of the tool, in a reduced terminal. This terminal stays open when the command ends with a problem. `--json` adds
`path`, the one of the shortcut. Run it again after an update of Node, or if the tool moves, as `skills install`.

One error is new:

| Name | Code | When |
|---|---|---|
| `shortcut-not-possible` | 20 | the system is not Windows, or Windows refused to write the shortcut |

`cv edit` and `application edit` do not change: they still open a tab.

### `application.json`

It may hold one more field, `note`: a text, with its line breaks. It is removed when it is emptied. `version` stays 1, and the files that
exist stay right.

- The note is never in a preview nor in an export, neither in the PDF nor in the other files of the folder.
- `application list --json` adds `note` to the applications that have one. Claude then knows it.
- `prepare-application` leaves the note to the person, and only writes it when they ask.

### The table

The interface is in English, with its texts in `src/messages/en.ts`. One row for each application:

| Column | Holds |
|---|---|
| Company, Job | those of the offer |
| Step | the last one, in a menu |
| Since | how long ago, such as "12 days", or "in 5 days" for a date to come. The mouse shows the date |
| Note | under the row, whole, when there is one |

- It starts with the latest first, as `application list`. A click on the name of a column sorts by it, a second one the other way.
- A search looks in the company, the job and the note. Capitals and accents do not count.
- Buttons show one step or several, each with its number of applications. All are shown at first, the refused ones too.
- The sort, the search and the steps are still there when the person comes back from an application.
- A file that cannot be read is shown above the table, with its name and its problem, and hides no other.
- The files are read again when the window gets the focus, so that what Claude just prepared appears.

### What the person does there

| Action | What it does |
|---|---|
| Click on a row | opens the application in the same window. The job is also a button, for the keyboard |
| Choose another step | adds it at the end of `steps`, with the date of the machine. **Undo** takes it back |
| Write the note | in the row, saved 0.3 s after the last key |
| Details | shows the company, the job and the link, which can be corrected, and every step |
| Correct the steps, in the details | changes the date of a step, or removes it. The last one that remains cannot be removed |
| Open the offer | its link, in the usual Chrome |
| Add an application | see below |
| Move to the trash, in the details | see below |
| Your CV | opens the editor of the CV in the same window. With several CVs, one button for each, with its name |

Each action reads the file again, changes one thing, and replaces it in one step. When the file can no longer be read, or is gone, nothing is
written and the page says it.

### Adding one

A form asks the company, the job, the link, which may stay empty, the step and its date. It proposes `sent` and today.

- It writes `applications/<name>/application.json`, without any change to the CV. The name comes from the company and the job, by the rules of
  the names. A number is added when it is taken: no application is ever replaced.
- With several CVs, the form asks which one. Without any, it says to run `cv new`, and adds nothing.
- Only an address in `http` or `https` is accepted as a link.
- When another application has the same link, the form says which one. It can be added all the same.
- The editor opens it as any other. Its letter is empty, and its offer tab says that there is no text.

### The trash

- **Move to the trash** moves the folder of the application, whole, to `trash/` in the data folder, under a name that starts with the date and
  the time. Nothing there is ever replaced. **Undo** brings it back at once.
- Under the table, the trash lists what it holds, with a button that puts one back. When its name was taken since, it comes back with a number.
- The exports and the preview do not move.
- When another program holds one of its files, nothing moves, and the page says it.
- An application that is open in another window is no longer editable once it is in the trash: its page says so, and writes nothing.
- The tool never empties the trash, and no command reads it.

### The editor, from the table

It is the page of `application edit`, with one more button, **All applications**, which goes back to the table. What is being saved is waited
for first. When something cannot be saved, the browser asks before leaving, as today.

- Each time an application is opened from the table, its file is read again, and its history starts again. What could not be saved is the
  exception: it is still there.
- The problems that keep `application edit` from opening, such as a CV that is not valid, are shown in the table instead.
- **Your CV** opens the page of `cv edit`, with its export. From an application, **Open your CV** does what it does today.
- The Chrome that measures is shared by all the applications of a same theme.

### Protecting the page

The rules of `cv edit` apply: this machine only, the secret after `#`, and no call without it. One thing is new: **the page now says which
application it speaks of**. The program only accepts a name that follows the rules of the names and that is in `applications/`, in `trash/`
for putting back, or in `cvs/` for a CV. No page gives a path.

Each page speaks of one application for its whole life: with two windows, what is written in one never reaches the application of the other.

Companies, jobs, links and notes are only ever put in the page as text. A link is opened only when it is in `http` or `https`.

### The code

| File | What changes |
|---|---|
| `src/core/jobs/application.ts`, `list-applications.ts` | the note |
| `src/core/jobs/dashboard/` | new: the changes of the table, adding, the trash, and what the page may ask |
| `src/core/jobs/edit/`, `src/cli/edit-application.ts` | one program serves several applications, each with its session |
| `src/core/cv/edit/benches.ts`, `src/core/in-turn.ts` | new: the Chrome that measures, shared, and one action after the other |
| `src/core/disk.ts`, `src/adapters/disk.ts` | moving a folder, never over another one |
| `src/core/cv/data-paths.ts` | the trash, and the folder of the CVs |
| `src/adapters/page-server.ts` | a call for one application, and knowing when the last window is closed |
| `src/adapters/open-page.ts` | the window without tabs |
| `src/adapters/shortcut.ts` | new: writes the shortcut, with the PowerShell of Windows |
| `src/editor/page/` | the page of the table, and the button that goes back to it |
| `src/cli/`, `src/messages/en.ts`, `src/core/error-names.ts` | the two commands, their texts, the new name |
| `skills/prepare-application/SKILL.md` | the note belongs to the person |
| `README.md`, `docs/CLI.md`, `docs/ARCHITECTURE.md` | the commands, the note and the trash |

## What the tests have to prove

- Each action of the table changes one thing in the file, and everything else stays as Claude or the editor wrote it.
- A file that changed since the table was shown keeps this change after an action of the table.
- No name that the page sends can reach a file outside `applications/`, `trash/` and `cvs/`.
- With two applications open at the same time, each one only receives its own changes.
- Two applications with the same company and the same job have two folders. Names without any Latin letter, or that Windows keeps, work.
- An application goes to the trash and comes back with the same bytes, also when its name was taken since.
- A note is in no file of an export, and a company, a job or a note that holds HTML is shown as text.
- The sort, the search and the steps give the expected rows, with accents and capitals, and survive a visit to an application.
- The date of a new step is the one of the machine, a few minutes before and after midnight.
- The command stops after the last window is closed, and not when a page is loaded again or changed for another. It does not stop while
  something is not saved.
- The shortcut holds the right paths, with spaces and with the characters that a terminal reads in its own way, such as `&`. It is written
  outside the real desktop in the tests.
- `cv edit`, `application edit` and `application list` behave as before, except for the note.

No test opens a window on the screen. Before the last pull request, the whole is tried by hand with invented applications: the window, then
the shortcut on a Windows where Smart App Control is on.

## What can go wrong

| Situation | What happens |
|---|---|
| An application is broken | it is shown above the table with its problem. The others work |
| Claude writes an application while the table is shown | it appears when the window gets the focus |
| An application is open in a window, and the table changes its step in another one | the editor asks which version to keep, as for any change made elsewhere |
| The terminal is closed while a window is open | what was written is saved, and the page says that the program has stopped |
| Chrome is not installed | `browser-not-found`. With the shortcut, the terminal stays open and says it |
| The dashboard is started twice | two windows, which both work. Each reads the files again when it gets the focus |
| Node or the tool moved | the shortcut opens a terminal that says that the file is not found. Run `shortcut install` again |
| The desktop is synchronized with another machine | the shortcut does not work there, because its paths are those of this machine |

## The risks

- **The window without tabs was not tried yet.** It is an option of Google Chrome. If it does not work on a system, the page opens in a tab,
  and the rest does not change.
- **A program that stops by itself can stop too early**, for instance if Chrome puts a page that is not used to sleep. Nothing is lost,
  because each change is saved at once, but the page then says that the program has stopped.
- **Six windows of the same dashboard would block it.** Chrome opens six connections to an address at most, and each window keeps one. No
  button opens a second window.
- **The shortcut does not see a variable that was only set in a terminal.** With `DEV_JOB_HUNT_DATA_DIR`, it has to be set for the whole
  session of Windows. Otherwise the table shows the usual folder.
- **The reason of a failure is in a reduced terminal**, which has to be opened from the taskbar.
- **One program now serves several applications.** The editor was written for one. The tests with two windows exist for that.
- **Notes hold what people say of others**, such as the name of a recruiter. They stay in the data folder, and Claude reads them with
  `application list`.
- **An older version of the tool refuses a file that has a note**, with `application-invalid`.

## Open questions

None.
