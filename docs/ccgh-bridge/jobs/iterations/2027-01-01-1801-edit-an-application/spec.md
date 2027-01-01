---
title: Edit an application
status: shipped
depends_on:
  - cv/2027-01-01-1611-edit-a-cv
  - jobs/2027-01-01-1213-find-offers-and-apply
impacts:
  - app
  - cv
validated_by: tropi83
validated_at: 2027-01-01T20:14:22.042Z
launched_by: tropi83
launched_at: 2027-01-01T20:18:24.454Z
launched_tasks:
  - tasks/01-save-the-letter.md
  - tasks/02-change-an-application.md
  - tasks/03-answer-the-page-of-an-application.md
  - tasks/04-show-an-application-on-its-sheet.md
  - tasks/05-choose-the-skills.md
  - tasks/06-add-the-letter-the-offer-and-the-cv.md
  - tasks/07-open-an-application-by-its-name.md
---

# Edit an application

## The problem

Claude prepares an application in three files: the changes of the CV, the letter and the offer. To change one word, the person tells it to
Claude and waits for another preview, or opens a JSON file where a skill that differs by one letter is refused. An application is also only
marked as sent when somebody thinks of telling it to Claude.

The reasons of each choice below are in the [brainstorm](brainstorm.md).

## The goals

- A person corrects the title, the profile, the skills and the letter of an application without opening a file, and sees the sheet that will
  be sent.
- Each change is saved within a second after the last key, as for a CV.
- An application still cannot hold another experience, school or date than its CV, and the editor never adds a skill that the CV does not
  hold.
- What is wrong in the CV itself is corrected from there, for every application.
- No version is replaced without a word.
- The letter is ready to paste with one click, and the application marked as sent with another.

## Out of scope

- **Changing an experience for one offer**, or hiding one of its lines.
- **The letter as a PDF.**
- **A list of the applications, and the steps other than `sent`**: the dashboard.
- **Creating, renaming or deleting an application.**
- **Sending anything**, or filling a form.

## The contract

### The command

```
node src/cli/main.ts application edit <name>
```

It behaves as `cv edit` does: it opens the page in the Google Chrome of the person, writes its address in the terminal, and runs until Ctrl+C.

- The problems of the application, of its CV, of the theme and of the data folder are found before anything opens, with the names and the
  codes that exist. Without Google Chrome, `browser-not-found`.
- `cv-skill-unknown` is the exception: the editor opens, since it is the place to put it right.
- No file is touched before the first change.
- Ctrl+C saves what can be, and stops. The code is 0, or 20 when something could not be saved, with a sentence for each reason.
- `--json` is refused, with `arguments-invalid`.

One error is new:

| Name | Code | When |
|---|---|---|
| `application-changed-elsewhere` | 20 | the editor stops with a change that it did not save, because another program wrote `application.json` or `letter.txt`. Without such a change, nothing is lost, and the code is 0 |

### `application.json`

`changes` may hold one more field, `scale`: the size of the text, with the limits of the one of a CV. Without it, the size is the one of the
CV. `application preview` and `application export` follow it too. `version` stays 1, and the files that exist stay right.

### What the person sees

The panel, and three tabs: **CV**, **Letter** and **Offer**. The interface is in English, with its texts in `src/messages/en.ts`. The company
and the title of the offer are at the top of the panel.

| In the panel | What it does |
|---|---|
| The state, Undo, Redo, Bold | as for a CV. Undo and Redo act on the tab that is shown: the letter has its own history |
| Size, Fit to one page, the page | as for a CV, for this application only |
| Skills | see below |
| Use the one of the CV | for the title, the profile, the skills and the size, each one when it differs: removes the change |
| Open your CV | see below |
| Export the PDF | the same as `application export`, then shows the path of the PDF |
| Mark as sent | see below |

### The sheet

- The title and the profile, with the title of its part, are written as on the sheet of a CV: the same keys, the same cleaning of the text.
- The first change of one of them copies it from the CV. From then on, a correction of this text in the CV no longer reaches this
  application, and the panel says that it differs.
- A title or a profile that is emptied is a problem, as a required text of a CV: nothing is written, and the page shows the field. It never
  goes back to the one of the CV without a word.
- When the CV has no profile, a button adds one to the application.
- All the rest is greyed and cannot be written. A click on a text of the CV selects it, and the panel proposes to change it in the CV. A
  click on a skill goes to this skill in the panel.
- The grey belongs to the editor. It moves nothing, and is never in the PDF.

### The skills

The panel shows the skills of the application, group after group, in the order of the sheet, then those of the CV that are left out.

- Unticking a skill leaves it out. Ticking it puts it at the end of the group that bears the name of its group in the CV. This group is added
  at the end when the application does not have it.
- Buttons move a skill in its group, and a group among the others. A group can be left out whole.
- A skill is ticked with the exact text of the CV, bold included. What tells whether two skills are the same is the rule that exists:
  bold, capitals and repeated spaces do not count. A skill that the CV holds twice is shown once.
- A group that loses its last skill goes too. The last group cannot be left out, because the format refuses an empty list.
- The first change copies the skills of the CV in the application. A skill added later to the CV is then shown among those that are left out.
- A skill that the CV no longer holds is shown first, as a problem, with a button that removes it. It refuses the export, and not the saving
  of the rest. The name of a group that the CV no longer holds is removed with its whole group. When nothing else is left, the application
  takes back the skills of the CV, and the panel no longer says that they differ.
- When the CV has no section of skills, this part of the panel only shows the skills to remove, if there are some.

### The letter

- A plain text, without bold. What the person writes is kept as it is, with line breaks in the form `\n`.
- **Copy** puts the whole letter in the clipboard, and says that it is done. When the browser refuses, the text is selected, and the page
  says to press Ctrl+C.
- The number of words is shown, and whether it is over 300. It blocks nothing.
- Without `letter.txt`, the tab is empty, and the file is created at the first change.
- A letter that is emptied leaves an empty file. An export keeps no letter that has no word.

### The offer

- The text of `offer.md`, as it is written. It is shown as text: nothing in it is run, loaded or followed.
- When `application.json` has the address of the offer, a link opens it in another tab.
- Without `offer.md`, the tab says so.

### The CV

**Open your CV** shows the editor of the CV in the same tab of the browser, at the same field when one is selected. A banner says: what you
change here changes all your applications. A button goes back to the application, whose sheet is then up to date.

- All that `cv edit` does is there, except the export, which would not be the one of the application.
- The CV and the application each have their own history.
- The application always shows the CV of the file. When a required text of the CV is missing, the file keeps its last right version, and so
  does the sheet of the application.

### Marking as sent

After an export made since the editor was opened, and when the last step is `prepared`, the panel shows **Mark as sent**. A click adds
`{ "on": <today>, "state": "sent" }` at the end of `steps`. Today is the date of the machine, not the one of UTC.

The panel then says on which date it was sent, and Undo takes the step back. The button says that it only writes the date: the person answers
the offer themselves.

### Saving

Each file is saved as a CV is: sent 0.3 s after the last key, read again by the code that reads the files, compared with what the editor last
read or wrote, then replaced in one step.

- `application.json` and `letter.txt` are two files: one that waits for an answer does not stop the other.
- When Claude or another program changed one of them, the page asks which version to keep, and names the file. **Take the file** can be
  undone.
- The files are also compared when the page gets the focus back. The CV is read again at the same time, so that what was corrected elsewhere
  is shown.

### The export

It waits for what is being saved, and is refused while something is not, in the application, the letter or the CV. Then it is
`exportApplication`, which reads the files: what the editor makes is what the command makes.

### Protecting the page

The rules of `cv edit` apply as they are. No call is open without the secret, and the page chooses neither the name of the application, nor
the one of the CV, nor a path: the command did. The text of the offer comes from a site, and is the least trusted of all: it is only ever put
in the page as text.

### The skill

`prepare-application` gives the command of the editor, whole, once the preview is right, for those who prefer to correct by themselves. It
says to run it in a terminal of their own, since it runs until Ctrl+C. Before changing an application again, Claude reads its files again:
the person may have changed them. Claude leaves `scale` to the person.

### The code

| File | What changes |
|---|---|
| `src/core/jobs/edit/` | new: the changes that an application accepts, its session, the session of its letter, and what its page may ask |
| `src/core/jobs/application.ts`, `adapt-cv.ts` | the size; the CV can be drawn with a skill that it does not hold, and the rule that compares two skills is shared |
| `src/core/jobs/load-application.ts` | new: reading the file of an application leaves `application.ts`, whose types the page can then read |
| `src/core/jobs/make-application.ts` | no letter without a word in an export |
| `src/core/cv/edit/file-session.ts` | new: the history, the comparison and the saving leave `session.ts`, and are shared by the three kinds of files |
| `src/core/cv/edit/calls.ts` | what a page may ask of any file is shared; the page of a CV can be opened without an export |
| `src/core/cv/data-paths.ts` | the path of `offer.md` |
| `src/adapters/page-server.ts` | the address may open another page than `index.html` |
| `src/editor/page/` | the page of an application, its tabs and its skills; the banner of the CV |
| `src/cli/`, `src/messages/en.ts`, `src/core/error-names.ts` | the command, its texts, the new name |
| `skills/prepare-application/SKILL.md` | the command, and reading the files again |
| `README.md`, `docs/CLI.md`, `docs/ARCHITECTURE.md` | the command |

The page to print does not change: the page of the editor greys the texts by itself, from the list of the fields that can be written. There is
no new dependency.

## What the tests have to prove

- No call of the page can change, in an application, anything else than the title, the profile, the skills, the size and the step `sent`.
- A skill that the CV does not hold cannot be added, whatever the page asks.
- Each action on the skills gives the expected file, and Undo brings back the exact one before.
- An application is not written by being opened, and without changes its sheet is the one of its CV.
- With the grey and without it, each line is at the same place.
- An emptied title or profile, a file changed elsewhere and a file held by another program leave the file as it was.
- A correction of the CV, made in the editor or elsewhere, is on the sheet of the application.
- An export made from the editor is the one of `application export`, with its letter.
- The date of `sent` is the one of the machine, a few minutes before and after midnight.
- An offer that holds HTML is shown as text.
- In a real Chrome: writing, ticking, moving, copying the letter, going to the CV and back.
- `cv edit` behaves as before.

Before the last pull request, the whole is also tried by hand with an invented person, in a visible Chrome.

## What can go wrong

| Situation | What happens |
|---|---|
| The CV of the application is not valid, or is gone, when the editor is opened | `cv-invalid` or `cv-not-found`. Nothing opens |
| The same, while it is open | the sheet keeps the CV that was read last, the panel shows the problem, **Open your CV** stays on the application, and the export is refused |
| The adapted text is too long | the panel says it. **Fit to one page**, or fewer skills |
| `application.json` is broken elsewhere | it cannot be taken: its problem is shown, and the other version can be kept |
| `application.json` now starts from another CV | it cannot be taken either: stop the command, and run it again |
| The CV is also open in `cv edit`, in another terminal | the one that saves second asks which version to keep |
| The person marks as sent, then changes a text | nothing stops them. The export keeps what was sent |
| The application was exported another day | the button is not there. The person tells Claude, or exports again |

## The risks

- **The browser of the person sees the application too**: its extensions may read the letter, and the enhanced spell check sends what is
  typed to Google, when it is turned on. The README already says it for the CV.
- **The title, the profile and the letter can be wrong.** The editor makes them easy to read again, and cannot check them.
- **A text that was changed for one offer no longer follows the CV.** The panel says that it differs, never that the CV changed since.
- **Opening the CV from an application invites to adapt it to one offer.** The banner says what it does, and nothing prevents it.
- **Three kinds of files share the code that saves.** It was written for a CV alone, so its tests have to stay as they are and pass.
- **The clipboard was not written for real.** The code of the tasks was tried once in a throwaway copy, with a real Chrome: the grey moves no
  line, and the browser says that it allows the copy. The tests replace the copy itself, so that they never touch the clipboard of the
  developer: the trial by hand has to include it.

## Open questions

None.
