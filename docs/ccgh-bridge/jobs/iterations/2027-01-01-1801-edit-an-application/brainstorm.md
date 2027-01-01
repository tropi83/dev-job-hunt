---
title: Edit an application
date: 2027-01-01
participants:
  - tropi83
---

# Edit an application

## What prompted this

Claude prepares an application: another title, another profile, a choice of skills, and a letter. To change a word of them, the person has to
tell it to Claude, or to open a JSON file. The editor of the CV, made the same day, left the applications for a second step, on purpose. This
is that step: **reading again and correcting what Claude prepared, just before the export, without dictating each change.**

## 1. The experiences stay locked

**Chosen**: only the title, the profile and the skills can change in an application. The rest of the sheet is greyed, with a way to open the
CV at the same place. What is corrected there reaches every application, and all of them tell the same story.

**Rejected**:

- **Writing an experience again for one offer.** What is corrected later in the CV would no longer reach these sentences, and two companies
  could receive two versions of the same job.
- **Hiding or ordering the lines of an experience**, without writing them again. Nothing would be invented, but it is more to build.

## 2. Skills are chosen, never typed

**Chosen**, proposed to the maintainer and accepted: the panel shows the skills of the CV, to tick and to put in order. A skill that the CV
does not hold cannot be added, and none can be copied with a mistake. One that is true and missing is added to the CV.

**Rejected**: writing them on the sheet, as in the CV. The tool refuses a skill that differs by one letter, so much of what one types would
end in an error.

## 3. The letter is pasted

The maintainer pastes the letter in a form or in a mail.

**Chosen**: a tab beside the sheet, saved by itself, with a button that copies the whole letter. The number of words is shown, since 300 is
what the skill aims at, and it blocks nothing.

**Rejected**:

- **A letter as a PDF** with the look of the CV. It needs a layout of its own, and a letter that is pasted has no use for it.
- **Leaving the letter out of the editor.** The person would correct the CV in one place and the letter in another.

## 4. The offer is in a tab, to read

To choose skills, one has to know what the company asks. The text of the offer is already kept beside the application.

**Chosen**: a third tab, which only shows it.

**Rejected**:

- **The offer beside the sheet, at the same time.** It is the best way to compare, and it needs a large screen.
- **A link alone.** An offer often leaves its site, and one that was pasted may have no link.

## 5. An application is opened by its name

**Chosen**: `application edit <name>`. The skill gives the command once the application is ready, and `application list` gives the names of
the older ones.

**Rejected**: a list in the editor, to go from one application to another. The dashboard will have this list, and a part of the work would
be done twice.

## 6. One button marks it as sent

The application stays `prepared` until somebody tells Claude that it was sent. When this is forgotten, the list is wrong, and the dashboard
will be too.

**Chosen**: after an export, a button adds the step `sent` with the date of the day. Undo takes it back. The editor itself sends nothing.

**Rejected**:

- **Every step in the editor.** Nobody opens the sheet of a CV to note a refusal. The dashboard is a better place.
- **Nothing**, and telling Claude as today.

## 7. The same editor, with a second kind of document

**Chosen**: the small server, its protections, the sheet, the saving and the measure of the page are those of `cv edit`. An application has
its own session and its own page. The CV opens in the same tab of the browser, with a banner that says that a change there is for every
application.

**Rejected**:

- **A second editor.** All that protects the page and the file would exist twice.
- **Another command for the CV**, in another terminal. The person would have to find its name, and two programs would write the same file.

## 8. The size of the text belongs to the application

**This choice is a proposal.** It was found while the specification was written, and the maintainer confirms it before the validation.

Another profile may be longer than the one of the CV, and no longer fit on the page. Today an application takes the size of its text from
the CV, and its file has no place for another.

**Proposed**: `changes` may hold `scale`. The slider and **Fit to one page** then change this application only.

**The other ways**:

- **Changing the size in the CV.** One long profile would make the text of every application smaller.
- **No size in an application.** The person shortens the text or keeps fewer skills, even when one line too many would fit at 99 %. It is the
  least to build.

**Accepted in exchange**: the format of `application.json` grows by one optional field. The files that exist stay right, and a version of the
tool older than this one refuses a file that has it.

## Not settled here

- **The dashboard**: the list of the applications, and the other steps.
- **Creating, renaming or deleting an application** from the editor. Claude creates them.
- **Showing what differs** between the CV and the application, word by word.
- **Asking Claude for another version** of a text from the editor.
