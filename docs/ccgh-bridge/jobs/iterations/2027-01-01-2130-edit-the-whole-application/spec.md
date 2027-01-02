---
title: Edit the whole application
status: shipped
depends_on:
  - jobs/2027-01-01-1801-edit-an-application
impacts:
  - app
  - cv
validated_by: tropi83
validated_at: 2027-01-01T22:22:27.649Z
launched_by: tropi83
launched_at: 2027-01-01T22:25:51.530Z
launched_tasks:
  - tasks/01-keep-whole-parts-in-an-application.md
  - tasks/02-compare-an-application-with-its-cv.md
  - tasks/03-change-the-whole-sheet.md
  - tasks/04-choose-the-skills-in-one-list.md
  - tasks/05-put-a-skill-in-the-cv.md
  - tasks/06-write-anywhere-on-the-sheet.md
  - tasks/07-highlight-what-differs.md
  - tasks/08-let-claude-adapt-the-experiences.md
---

# Edit the whole application

## The problem

`application edit` opens the sheet of an application, and most of it is grey. Only the title and the profile are written there. A skill that
is missing cannot be added, and an experience is changed in the CV, for every application at once. The person who tried it wanted the
opposite: a document that they can write anywhere, for one offer, as they do with their CV.

The reasons of each choice below are in the [brainstorm](brainstorm.md). This specification replaces what
[edit an application](../2027-01-01-1801-edit-an-application/spec.md) says of the sheet and of the skills. All the rest of it stays: the
command, the letter, the offer, the saving, the export, marking as sent, and the protection of the page.

## The goals

- Each text of the sheet can be written in an application. Lines, experiences and parts can be added, moved and removed there.
- What is changed in an application never changes the CV, nor another application.
- A part that the application did not change goes on following the CV.
- All the skills of the CV are always in the list. A skill can be added in the application, and put in the CV with one click.
- Claude can adapt the experiences to the offer.
- What differs from the CV is seen at a glance, with the text of the CV, and can be taken back.
- A skill that nobody confirmed is still refused.

## Out of scope

- **Stopping an export until the changes are read.** The highlight shows them, and the person decides.
- **Telling who changed a text**, Claude or the person.
- **Bringing a text back into the CV**, other than a skill.
- **Mixing a part of the application with a newer one of the CV.** The person takes one or the other, text by text if they want.
- **Checking that a sentence is true.** No tool can.
- **The letter as a PDF, the list of the applications, the dashboard.**

## The contract

### `application.json`

`version` stays 1, and the files that exist stay right. `changes` holds what is not the same as in the CV, and nothing else:

| Field | What it holds |
|---|---|
| `label`, `scale` | as today |
| `summary` | as today, or `null` when the application leaves the profile out |
| `skills` | as today: the groups and their skills, under the title that the CV gives to this part |
| `firstName`, `lastName`, `contacts` | new: as the CV writes them in `basics` |
| `contactsTitle` | new: the same, or `null` when the application leaves it out |
| `sections` | new: a list of whole parts, each one written as in `sections` of a CV. A type is there once at most |
| `order` | new: the types of the parts that the sheet shows, in their order |
| `added` | new: the skills that the person added, and that the CV does not hold |

- Without `order`, the parts are those of the CV, in its order, and a part that the CV does not have comes at the end.
- With `order`, a part that it does not name is left out. A type that neither the CV nor `sections` holds is passed over: the CV may have
  lost this part since.
- `skills` and a part of type `skills` in `sections` cannot be there together. The editor writes the second form only when the title of the
  part is not the one of the CV.
- The language, the theme and the name of the CV cannot change.
- When a part becomes the same as in the CV again, it leaves `changes`, and follows the CV again. This also applies to the title, the
  profile, the skills and the size. A file is never written only for that: it happens at the next change.

`application preview` and `application export` read all of it. An older version of the tool refuses a file that holds a new field, with
`application-invalid`.

### The skills that are refused

`cv-skill-unknown` stays, with its name and its code. A skill, or the name of a group, is refused when neither the CV nor `added` holds it.
Two skills are the same with the rule that exists: bold, capitals and repeated spaces do not count.

`added` only holds what is used: a skill that leaves the sheet, or that the CV now holds, leaves this list too.

### The sheet

The sheet of an application is the one of `cv edit`, with the same keys, the same buttons beside a line, and the same fields in the panel,
such as the address of a link. Nothing is grey any more.

- A change is for this application only. The panel says it once, at its top, with the name of the CV.
- What the format of a CV requires is required here too. An emptied title is a problem: nothing is written, and the page shows the field.
- What a person writes among the skills of the sheet is a skill that they add.
- **Open your CV** stays, for what has to change in every application.

### What is highlighted

A text is highlighted when it is not the one of the CV, bold included. The highlight is a see-through yellow, which leaves the text readable
on the dark parts of a theme too. It moves nothing, and is never in the PDF.

- When the mouse stays on a highlighted text, a box shows **In your CV** and the text of the CV, or **Not in your CV** when it has none. The
  box leaves as soon as somebody writes.
- When the caret is in this text, the panel shows the same thing, with a button, **Use the one of the CV**. So nothing depends on the mouse.
- A box to untick, **Show what differs**, hides every mark, to see the sheet as it will leave. It is ticked again at the next opening.
- A button, **Next change**, goes from one highlighted text to the next on the sheet, then starts again from the first one.
- A line or a part that only moved is not highlighted: the panel says that the order differs.

The panel also lists what the sheet cannot show: the lines, the experiences and the parts of the CV that the application leaves out. Each one
has a button, **Put back**, which puts it after the line that comes before it in the CV, or first. The skills that are left out are not in this
list: they are in the one of the skills. For a whole part, **Use the one of the CV** takes all of it again. It is also the only sign of a field
that the sheet does not show, such as the address of a link.

The texts are paired each time, from the two contents, and nothing is recorded. In a list:

1. the lines that are exactly the same are pairs;
2. among the others, those that share most words are pairs, when they share at least half of the words of the shorter one;
3. the lines that are left between the same two pairs are pairs, one after the other;
4. what is still alone was added, or left out.

An experience, a project or an education is paired in the same way, from its title, its name and its dates. Its lines are then paired. A skill
is only paired with the same one, in any group.

### The skills

The panel shows one list, **Your skills**, with every skill of the CV, ticked or not, in the groups of the sheet. It holds:

- a box to tick for each skill, and the buttons that move a skill in its group and a group among the others, as today;
- the skills left out of a group below the others, in the same group, and no longer in a list apart;
- the groups that the sheet does not show, at the end, with nothing ticked;
- in each group, **Add a skill**: a field where Enter adds it at the end of the group. One that is there already is ticked instead;
- **Add a group**, with its name and its first skill.

A skill that was added has the mark **Not in your CV** and two buttons: **Add to your CV** and **Remove**.

- **Add to your CV** puts it at the end of the group that bears the same name in the CV, or in a new group at the end. When the CV has no part
  for the skills, the button is not there. It is a change of the CV: it is in its history, and saved as the others. Undo in the application
  does not take it back.
- When the CV waits for a correction or changed elsewhere, nothing is added to it, and the panel says why.

A skill that is refused is shown first, as today, with two buttons: **Keep it**, which puts it in `added`, and **Remove**.

The last skill can now be left out: the part then leaves the sheet, and **Put back** or a ticked skill brings it back.

### Claude

The skill `prepare-application` changes:

- Claude may put in `sections` a part of the CV, copied whole, then write its lines in other words, shorten them, put them in another order
  or leave some out, for the offer.
- It never changes a date, a figure, the name of a company or of a school, a position or a diploma. It adds no line that the CV does not
  hold, and asks before leaving out a whole experience: it can look like a gap.
- It never writes `added`. When the offer asks for a skill that the CV does not hold, it asks the person, as today.
- It changes only what serves the offer, so that there is little to read again.
- Before any export, it shows each line that it changed, before and after, and says that the editor highlights them.

### The page and the program

The rules of `cv edit` apply as they are: no call is open without the secret, and the page chooses neither a name nor a path. The page may
now ask, of an application, what the page of a CV asks of a CV. The program still refuses the fields that an application cannot change, and
**Add to your CV** only says which skill of the application is meant: the program reads its text.

### The code

| File | What changes |
|---|---|
| `src/core/cv/edit/change-cv.ts`, `session.ts` | the program can put a whole value in a field; no page can ask for it |
| `src/core/jobs/application.ts` | the new fields |
| `src/core/jobs/adapt-cv.ts` | puts all the changes in the CV, and the other way: gives the changes between two contents |
| `src/core/jobs/edit/change-application.ts` | a change of the sheet is one of `changeCv` on the adapted CV; only what differs is kept |
| `src/core/jobs/edit/compare.ts` | new: pairs the texts of two contents, and says what differs, what was added and what is left out |
| `src/core/jobs/edit/skills.ts` | one list, adding, removing, keeping |
| `src/core/jobs/edit/calls.ts`, `cv-page.ts`, `view.ts` | what the page shows, and a skill put in the CV |
| `src/editor/page/` | the sheet of an application gets the tools of the one of a CV; the highlight, the box, the list of skills |
| `src/messages/en.ts` | the texts |
| `skills/prepare-application/SKILL.md` | what Claude may change |
| `README.md`, `docs/CLI.md`, `docs/ARCHITECTURE.md` | what an application may change |

There is no new dependency, no new command, no new exit code and no new name of error.

## What the tests have to prove

- An application without changes gives exactly its CV. Putting changes in a CV, then taking them out again, gives the same changes.
- An application written by the version before this one gives the same sheet as before.
- No change of an application, whatever the page asks, writes in the CV, except **Add to your CV**, which adds one skill and nothing else.
- The version, the language, the theme and the name of the CV cannot be changed by any call.
- A correction of the CV reaches a part that the application did not change, and not one that it changed, which is then highlighted.
- A part that becomes the same again follows the CV again.
- A line that is corrected, moved, added, removed, or moved and corrected is paired as the specification says, on a list of examples.
- A skill that is neither in the CV nor in `added` stops the preview and the export. One that leaves the sheet leaves `added`.
- Each action of the panel gives the expected file, and Undo brings back the exact one before.
- With the highlight and without it, each line is at the same place, and the PDF holds no trace of it.
- In a real Chrome: writing in an experience, adding a line, the box under the mouse, taking the text of the CV, putting a line back, adding a
  skill and putting it in the CV.
- `cv edit` behaves as before, and no test opens a window on the screen.

Before the last pull request, the whole is also tried by hand, in a visible Chrome, with an invented application that Claude would have
adapted.

## What can go wrong

| Situation | What happens |
|---|---|
| A part of the CV changed after the application copied it | the application keeps its version, and the texts that differ are highlighted |
| A whole part is gone from the CV | the application keeps its own copy of it, if it has one. Its texts are **Not in your CV** |
| The CV no longer holds a skill of the application | as today: it is refused, and can now be kept |
| Two lines are paired by mistake | the box shows the text of another line. Nothing is written without a click, and Undo takes it back |
| The text no longer fits on the page | as today: the panel says it, and proposes **Fit to one page** |
| Claude writes a part that is not valid | `application-invalid`, with the fields, as today |
| The name of the person is changed in an application | it is allowed. The name of the PDF follows the sheet |
| A change is made while Claude writes the same file | as today: the page asks which version to keep |

## The risks

- **Claude can bend the truth while it changes the words.** This is the real cost of the choice. The rules of the skill, the highlight and
  the text before make it visible, and only the person can judge. An export is never stopped for it.
- **An application can tell another story than the CV.** Two companies may receive two versions of the same job. The person wanted this
  freedom, and the highlight reminds them.
- **A changed part stops following the CV as a whole**, even for the lines that were not touched. The highlight shows it, and one click for
  each text brings the one of the CV.
- **Pairs are a guess.** A line that was moved and written again in other words may be paired with another one, or with none.
- **Much highlighting hides what matters.** If Claude changes everything, everything is yellow. The skill asks it to change little.
- **The page of an application becomes as large as the one of a CV.** The two have to share their code, or each correction will have to be
  made twice.

## Open questions

None.
