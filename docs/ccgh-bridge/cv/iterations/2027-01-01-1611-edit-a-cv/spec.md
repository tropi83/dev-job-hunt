---
title: Edit a CV on its sheet
status: shipped
depends_on: []
impacts:
  - app
validated_by: tropi83
validated_at: 2027-01-01T16:57:43.283Z
launched_by: tropi83
launched_at: 2027-01-01T17:00:18.482Z
launched_tasks:
  - tasks/01-change-a-cv-piece-by-piece.md
  - tasks/02-save-each-change.md
  - tasks/03-serve-the-page-to-this-machine-only.md
  - tasks/04-write-on-the-sheet.md
  - tasks/05-add-move-and-remove.md
  - tasks/06-fit-the-page-and-export.md
---

# Edit a CV on its sheet

## The problem

A CV is a JSON file. To change a word, a person opens it in a text editor, and runs a command to see the result. The skills read this file
to prepare each application, so a CV that is late or broken makes wrong applications.

The reasons of each choice below are in the [brainstorm](brainstorm.md).

## The goals

- A person changes their CV on the sheet itself, and never has to open the JSON, whatever the part of the CV.
- Each change is in the data folder within a second after the last key. There is nothing to export nor to copy.
- No version is replaced without a word, and the file always holds a CV that the other commands accept.
- The sheet is the one of the PDF: the same drawing, by the same code.
- What would refuse the export is said while one writes.
- No other site, and no other machine, can read or change the CV.

## Out of scope

- **Applications and letters**: a second step, on the same base.
- **A list of the CVs, and creating, copying or deleting one** from the page.
- **Choosing a theme** from the page.
- **Another browser than Google Chrome.** The address may work elsewhere, and no test says so.
- **Importing and exporting a file**, which saving replaces.

## The contract

### The command

```
node src/cli/main.ts cv edit <name>
```

It opens the CV in the Google Chrome of the person, writes the address of the page in the terminal, and runs until Ctrl+C. When Chrome does
not open by itself, the person opens this address.

- The problems of a CV, of its theme and of the data folder are found before anything opens, with the names and the codes that exist.
  Without Google Chrome, `browser-not-found`.
- The file is not touched before the first change.
- Ctrl+C saves what can be, and stops. The code is 0, or 20 when something could not be saved, with the name of the reason.
- `--json` is refused, with `arguments-invalid`: this command is for a person.

One error is new:

| Name | Code | When |
|---|---|---|
| `cv-changed-elsewhere` | 20 | the editor stops with a change that it did not save, because another program wrote the file |

Nothing changes for the commands that exist, nor for the format of a CV.

### What the person sees

The sheet, and a panel beside it. The interface is in English, and its texts are in `src/messages/en.ts`.

| In the panel | What it does |
|---|---|
| The state | `Saved`, `Saving`, or `Not saved` with the reason |
| Undo, Redo | the last action, up to 100 |
| Bold | the selected text. Also Ctrl+B |
| Size | the scale of the CV, by steps of 1 %, in the limits of the format |
| Fit to one page | the largest scale that fits, 100 % at most. Otherwise it says that the text has to be shortened |
| The page | whether the text fits, and what else would refuse the export |
| Parts | adds a part that the CV does not have yet |
| The selected item | what the sheet does not show: the address of a link, the type of a contact, the two dates for the machine, the column of an education. It also adds an optional field that is missing, such as a location |
| The CV | its language, and the title of its contacts |
| Export the PDF | the same as `cv export`, then shows the path of the PDF |

The buttons to add, to move up or down and to remove stand beside the item that is pointed at or that has the focus. They belong to the
page and are laid over the sheet, which never holds them: its layout is the one of the PDF. All can be done with the keyboard.

### Writing on the sheet

- A click puts the caret in a text. Escape leaves it.
- Enter in a list of lines or of keywords adds one after, and Backspace in an empty one removes it. Elsewhere, Enter leaves the text.
- Shift+Enter breaks the line, where the format accepts it. Neither bold nor a break can be put in a name, a title or a date.
- Ctrl+Z takes back the typing while a text is being written, and the last action otherwise. The button always takes back the last action.
- Pasting keeps the words only.
- A text that leads somewhere is written like the others: a click never follows the link.
- An optional text that is emptied disappears from the file, and Backspace in it also takes it off the sheet. When the last item of a part is
  removed, so is the part, since the format refuses an empty one. Undo brings them back.
- A text that is empty shows what to write, in a lighter shade. These words are never in the CV.
- Alt+Up and Alt+Down move what holds the caret: a line, or an item.

What was written is cleaned before it is kept:

- pieces that follow each other with the same look become one, and a text in one plain piece becomes a string;
- the spaces at the ends of bold go outside it;
- the spaces and the breaks at both ends of the text go, and several spaces in a row become one;
- a no-break space that is alone between two words stays. Chrome writes some at the ends and between spaces, and they would stop a skill
  from being recognized.

### Saving

A change is sent 0.3 s after the last key, or as soon as the caret leaves the text. Then, in this order:

1. The change is made in the CV that the program holds.
2. This CV is read again by the code that reads the files. When a field is missing or wrong, nothing is written: the page shows the field, and
   the file keeps its last right version.
3. The file is compared with what the editor last read or wrote. When it differs, nothing is written, and the page asks which version to
   keep.
4. The file is replaced in one step, as the other commands do.

- **Keep mine** replaces the file. **Take the file** shows it in the place of the CV, and Undo still brings back what was there.
- The file is also compared when the page gets the focus back, so that the question often comes before the first change.
- When another program holds the file, the state says so, and the editor tries again at the next change, or at a click on **Try again**.
- What is not saved lives in the program: loading the page again shows it. The page warns before it is closed with something not saved.
- The CV may be open in two tabs. A change made from a sheet that is no longer the last one is refused, and the page shows the last one.

### The length and the export

After each saving, the sheet is measured by the engine, in an invisible Chrome that stays open, with the rules of an export: the characters
that the fonts lack, the length, and the size of the text. Measuring never delays saving, and only the last answer counts.

The export waits for what is being saved, and is refused while something is not. It uses `exportContent`, as it is.

### Protecting the page

| Danger | What stops it |
|---|---|
| Another machine | the server only listens on `127.0.0.1`, on a free port that the system chooses |
| Another site in the same browser | each call needs the secret of the session, in a header that another site cannot send |
| A host name that leads to this machine | a call whose `Host` is not the address of the server is refused |
| A secret that leaks | 32 random bytes, new at each start. It is after the `#` of the address, which is never sent, and leaves the address bar at once |
| A CV or a theme that holds code | the sheet is in a frame where no script runs, and the rules of the page let nothing load from elsewhere |
| A page kept by the browser | `Cache-Control: no-store` |

Without the secret, the server only gives the empty page, its script and its style. The size of a call is limited to 1 MB. A field is only
changed when the format knows it.

### The code

| File | What changes |
|---|---|
| `src/core/cv/edit/` | new: the changes that a CV accepts, the cleaning of a text, and the session, which saves, undoes and compares |
| `src/core/cv/page.ts`, `html.ts` | can also write on each text the field it comes from, and draw an empty one. The page to print does not change |
| `src/core/cv/length.ts`, `make-cv.ts` | give their checks to the editor too |
| `src/adapters/page-server.ts` | new: the server |
| `src/adapters/open-page.ts` | new: opens an address in the Chrome of the person, on Windows, macOS and Linux |
| `src/editor/` | new: the page, its style and its script, with a `tsconfig.json` of its own that knows the names of a browser |
| `src/cli/`, `src/messages/en.ts`, `src/core/error-names.ts` | the command, its texts, the new name |
| `package.json`, `eslint.config.js` | `check:types` and `check:lint` also read the script of the page |
| `README.md`, `docs/CLI.md`, `docs/ARCHITECTURE.md` | the command, and the new folder |

There is no new dependency. The script is in JavaScript with its types in comments, because there is no build step.

## What the tests have to prove

- Each kind of change gives the expected CV, for each part of the format, and Undo brings back the exact one before.
- Each field of the format can be reached from the sheet or from the panel, except `$schema`, `version`, `from` and `theme`, which the editor
  keeps as they are. A test compares them, so that a new field is not forgotten.
- Without its marks, the sheet of the editor is the page to print, byte for byte.
- An empty required field, a file changed elsewhere and a file held by another program leave the file as it was.
- A call without the secret, with another host name, too large, or for a field that the format does not know is refused.
- In a real Chrome: typing, pasting, bold, Enter and Undo change the file as expected, and each line is at the same place as in the engine.
- An export made from the editor is the one of `cv export`.
- Ctrl+C leaves no program running.

Before the last pull request, the whole is also tried by hand with the CV of an invented person, in a visible Chrome.

## What can go wrong

| Situation | What happens |
|---|---|
| The CV is not valid when it is opened | `cv-invalid` names the fields. They have to be put right in the file |
| The file is deleted while it is open | the same question as for a change, without the version of the file |
| The file changed and is no longer a CV | it cannot be taken: its problem is shown, and the other version can be kept |
| The terminal is closed | what was saved stays. The page says that the program no longer answers, and keeps what was being written on the screen |
| The invisible Chrome stops | writing and saving go on. It is opened again at the next measure |
| The person opens the address in a second window | both show the same CV |

## The risks

- **The browser of the person sees the CV.** Their extensions may read any page, and the enhanced spell check of Chrome, when it is turned
  on, sends what is typed to Google. The tool cannot prevent it. The README says it, and how to look at this setting.
- **Another program of the same person can find the secret**, as it can already read the data folder. The editor does not protect from
  it.
- **The first saving writes the whole file again**, in the form that `cv new` gives it. Spaces and lines arranged by hand are lost, never the
  content.
- **Between the comparison of the file and its replacement**, some milliseconds remain when another program could write. Closing this gap
  needs a lock that the other programs would not respect.
- **Applications read the CV again each time.** Taking a skill off the CV, or changing its words, makes the applications that use it fail with
  `cv-skill-unknown`. It is right, and it may surprise.
- **Editing in a browser has many small cases.** The tests cover those above in the Chrome of the machine, and a later version may behave
  otherwise. What is written goes through the reading of the format in any case.

## Open questions

None.
