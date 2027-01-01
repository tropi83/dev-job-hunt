---
title: Edit a CV on its sheet
date: 2027-01-01
participants:
  - tropi83
---

# Edit a CV on its sheet

## What prompted this

A CV is written in a JSON file, and seen only once its preview is made. The skills that prepare applications now read this file, so it has to
be right and up to date, and a person has to change it often without thinking about JSON.

The maintainer used another editor before, for one CV. Changing the text on the sheet itself worked well. What did not was saving: the
changes stayed in the browser, and a file had to be exported and copied by hand before the tools could use them. **Saving straight to the
data folder is the first thing this editor has to do well.** The rest keeps the way of working of the old one.

## 1. The CV first, the applications later

**Chosen**: the editor opens a CV, and nothing else. The title, the profile, the skills and the letter of an application are still corrected
in the conversation with Claude.

**Rejected for now**: editing an application too. It needs a sheet where only some parts can change, and a place for the letter. It comes in
a second step, on the same base.

## 2. One CV at a time, opened by its name

The maintainer keeps one CV for now: each application already gives it another title, another profile and other skills.

**Chosen**: a command with the name of a CV, which opens its sheet at once.

**Rejected**: a first page with the list of the CVs. It is one more screen on the way to the only CV there is.

## 3. A page of the person's own Chrome, served by the tool

A page alone may not write freely on the disk. Something has to write for it.

**Chosen**: the command runs a small server on the machine, and opens a page in the Chrome of the person. The server writes the file and
makes the PDF with the engine that exists.

**Rejected**:

- **A window of Chrome that the tool drives**, as it does to print. Nothing would listen on the machine, so there would be less to
  protect. But it is another Chrome, without the settings of the person, and a poor base for the dashboard.
- **One HTML file to open**, like the old editor. There is nothing to run, but Chrome asks again for the right to write the file, and the PDF
  goes through its print window, without the checks of the tool. It brings back part of what was wrong.

**Accepted in exchange**: the terminal stays open while one writes, and the page has to be protected from the other sites that the same
browser shows. See the specification.

## 4. What a trial outside the repository showed

A throwaway version was made with an invented person, in an invisible Chrome, on 2027-01-01, and was not kept. It answered these questions:

| Question | What was measured |
|---|---|
| Is a new package needed? | No. Node serves the page, and `tsc` checks a script written for a browser |
| Does the sheet look like the PDF? | The 59 lines of text are at the same place as in the engine, on a normal screen and on one scaled to 150 % |
| Is saving quick? | 0.4 s after the last key, of which 0.3 s are a wait on purpose |
| Is moving an item quick? | 25 ms, with the file saved and the sheet drawn again |
| Can the length be checked while writing? | Yes, 0.15 to 0.25 s with a Chrome that stays open |
| Can another site call the server? | No: refused without the secret of the session, and for another host name |
| Does Windows find Chrome? | Yes, in 0.6 s, without knowing its path |

It also showed what has to be handled: Enter puts a block in the middle of a line, bold that is taken off leaves the text in several pieces,
and Chrome writes no-break spaces at the end of a text and between two spaces.

## 5. The server decides, the page shows

**Chosen**: the page sends each change, and the program applies it, saves it and gives back the sheet. The rules are in `src/core`, where the
tests reach them without a browser.

**Rejected**: keeping the CV in the page, which would send it whole. The rules would live in the browser, twice for those that the engine
already has.

## 6. The script of the page is JavaScript that `tsc` checks

The project has no build step, and a browser does not read TypeScript.

**Chosen**: a JavaScript file whose types are in its comments. `tsc` checks them as strictly as the rest.

**Rejected**:

- **Taking the types off while serving**, with Node. It works, but Node 26 says that this function is experimental, and writes it in the
  terminal.
- **A bundler**: a dependency and a build step, for one page.

## 7. Nothing is lost without a word

**Chosen**, proposed to the maintainer and accepted:

- If the file changed elsewhere, the editor asks which version to keep. It never replaces it silently.
- If a required field is empty, the file keeps its last right version, and the editor shows the field. Writing an incomplete CV would break
  the other commands and the skills.

## 8. The language of the interface

**Chosen**: English, like the rest of the tool. The CV keeps its own language.

## Not settled here, on purpose

- **Applications and letters** in the editor: the second step.
- **Choosing a theme** from the editor. The sheet has the theme that the CV names.
- **Creating, copying and deleting a CV** from the editor. `cv new` does the first two.
- **What the old editor had and this one does not**: importing and exporting a file, which saving replaces; going back to the first CV; bold
  written between asterisks; limits on the number of lines and of letters, since the length of the page already decides; how many
  millimetres are left at the bottom.
- **The dashboard**, which could use the same server.
