---
title: Edit the whole application
date: 2027-01-01
participants:
  - tropi83
---

# Edit the whole application

## What prompted this

The editor of an application was delivered the same day, with the experiences locked and the skills only ticked from the CV. The maintainer
tried it on an invented application. It worked, and it was too closed: they expected to write anywhere on the sheet, as in the editor that
they used before this tool, and to see, add and remove any of their skills, whatever the offer asks.

This replaces two decisions of [edit an application](../2027-01-01-1801-edit-an-application/brainstorm.md): the locked experiences, and the
skills that are never typed. Both were reasonable on paper. Using it once showed that they stood in the way.

## 1. The whole sheet can be written, for one offer

**Chosen**: each text of the sheet can be written in an application, and lines, experiences and parts can be added, moved and removed. What
changes there is for this offer only. What was not touched goes on following the CV, and a button takes the version of the CV again.

The cost is known: what is corrected later in the CV no longer reaches a part that the application changed.

**Rejected**: only freeing the skills, and sending the person to the CV for the rest. It is less to build, and each correction reaches every
application, but it keeps the sheet closed, which is what was wrong.

## 2. A skill that is added stays in the application

**Chosen**: a skill added there is for this application, and a button puts it in the CV too. All the skills of the CV stay in the list,
ticked or not. Unticking one of the CV leaves it in the list, and removing one that was added there makes it disappear. To remove a skill
everywhere, the person changes the CV.

**Rejected**: always adding it in both places. A word written for one company would reach the CV, and then the other applications.

## 3. Claude may adapt the experiences too

Until now, Claude changed the title, the profile and the choice of skills.

**Chosen** by the maintainer: Claude may also write the experiences in other words, shorten them, put them in another order, or leave out
lines, for one offer. It still invents nothing: no figure, no date, no skill, no title. What is missing, it asks.

**Rejected**: keeping the old limits, with Claude only saying what it would change. It was proposed as the safer choice, because no tool can
tell whether a sentence written in other words is still true. The maintainer prefers a CV that is closer to the offer, and reads it all
before sending it. The next decision exists for that.

## 4. What differs from the CV is highlighted, with the text before

**Chosen**: on the sheet, each text that is not the one of the CV is highlighted. When the mouse passes over it, a small box shows the text
of the CV. The maintainer asked for this box, and chose the highlight on a drawing with three styles. Nothing of it is in the PDF, and it
never stops an export.

**Rejected**:

- **An export that waits until each change is ticked as read.** Nothing could be forgotten, but it adds clicks to each application, and
  starts again each time that Claude changes the file.
- **A dotted line under the text.** More discreet, and easy to miss on a dense sheet.
- **A bar in the margin.** It shows the line, and not the words.

## 5. How an application keeps what it changed

**Chosen**: an application keeps whole parts, such as all its experiences, written as the CV writes them. To open it, the tool puts these
parts in the CV, and the sheet is then changed by the code that changes a CV. To save it, the tool keeps the parts that are not those of the
CV. All that the editor of a CV can do comes with it, and a file stays easy to write for Claude and to read for a person.

**Rejected**:

- **A whole copy of the CV in each application.** The simplest file, but nothing would follow the CV any more, not even a phone number.
- **A list of changes**, such as "this line becomes that one". The smallest file, but it breaks as soon as a line moves in the CV.
- **Keeping single experiences instead of whole parts.** More would follow the CV, but nothing names an experience in a CV, and the order of
  the list would have to be kept beside it.

Consequence: an application that changes one line of an experience keeps its version of the whole part. When another experience is
corrected in the CV afterwards, the text of the application is highlighted, because it is now different: nothing gets old in silence.

## 6. How the text before is found

**Chosen**: nothing is recorded. The tool compares the part of the application with the one of the CV each time, and pairs their lines: the
same ones first, then those that share most words, then those that stand at the same place.

**Rejected**: writing in the file which line each text comes from. The pairs would be certain, but Claude would have to write these marks
without a mistake, and a CV changed elsewhere would make them wrong.

## 7. A skill that is not in the CV needs somebody to say so

The tool refuses a skill that the CV does not hold. This is what catches one that Claude would have invented, and it is worth keeping.

**Chosen**: an application has a list of the skills that the person added. The editor writes it, and the skill of Claude forbids it to. A
skill that is neither in the CV nor in this list is refused, as before, and the editor then offers to keep it or to remove it.

**Rejected**: accepting any skill from now on. The highlight would show it, and nothing would stop the export.

## Not settled here

- **Telling the changes of Claude from those of the person.** The highlight means "not the same as in your CV", whoever wrote it.
- **Bringing a text back into the CV**, other than a skill. The person copies it, or changes the CV.
- **Telling that a part of the CV changed since the application copied it.** The highlight shows that they differ, not which one is newer.
- **The letter as a PDF, the list of the applications and the dashboard**: still for later.
