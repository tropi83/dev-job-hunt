---
title: Find offers and apply
date: 2027-01-01
participants:
  - tropi83
---

# Find offers and apply

## What prompted this

The engine makes a CV, and nothing helps to use it: finding offers, sorting them, adapting the CV, writing the letter and remembering what was
sent are all done by hand. The maintainer wants a result that can be used soon, and accepts that known bugs which block nothing wait for
later.

## 1. Skills first, then the editor

**Chosen**: two skills for Claude Code, one that finds and sorts offers, one that prepares an application, with a few commands behind
them. The engine is ready, so this is the shortest way to something useful.

**Rejected for now**:

- The visual editor first. It is more work, and a CV can already be written in a text editor with the help of its schema.
- The dashboard. A command that lists the applications is enough to start.

## 2. Claude reads the whole CV

To adapt a CV, Claude has to read it, and what Claude reads is sent to Anthropic.

**Chosen**: Claude reads the file as it is, with the name and the contacts. What must never happen is that personal data enters this public
repository.

**Rejected**: hiding the identity from Claude. It needs a command that removes it and another that puts it back, and the companies, the
schools and the dates are often enough to recognize a person anyway.

**Accepted in exchange**: "the data stays at home" is true of the engine, and not of the skills. The README has to say so.

## 3. Only the title, the profile and the skills change

**Chosen**: Claude writes the changes of these three parts in a file, and the tool builds the CV from the original and from them. The
experiences, the schools and the dates cannot change, because there is no place to write them. A skill that the original does not hold is
refused.

**Rejected**:

- Changing the experiences too. No program can prove that a sentence written in another way is still true, so all would have to be read
  again each time.
- Letting Claude write a whole copy of the CV, which the tool would then compare with the original. It is more to check, and a copy grows
  old when the original changes.

**Accepted in exchange**: a skill is known by its exact words, capitals aside. Someone who writes `Node.js` in the original cannot have
`NodeJS` in an application. The title and the profile are free texts: only the person can say whether they are true, and so for the letter.

## 4. Only the sources that accept it

The terms and the `robots.txt` of the main sites were read on 2027-01-01.

| Site | What was found |
|---|---|
| LinkedIn, HelloWork, Welcome to the Jungle | their terms forbid automated reading |
| Indeed | its `robots.txt` refuses the pages of the offers |
| APEC | it answers 403 to a program: its terms could not be read |
| France Travail | its terms do not speak of it. Its `robots.txt` refuses the search by words (`motsCles=`) and accepts the one by field and place |
| Free-Work | neither its terms nor its `robots.txt` forbid it. Its terms forbid copying its content |

**Chosen**: Claude reads the web search, France Travail by field and place, Free-Work, and the sites of the employers. For all others, the person
pastes the offers they like, and they are sorted with the rest.

**Rejected**:

- Reading every site with the browser. A public tool must not do what these sites forbid, and the account of the person could be closed.
- The API of France Travail now. It is the right way to have whole offers, but it asks for more code and, it seems, for an account. It comes
  next.

**Accepted in exchange**: fewer offers are found without the person. On France Travail, a trial gave the list with a short extract of each
offer, and never the whole text, which the page only loads in a browser.

## 5. The skills are used from the data folder

**Chosen**: a command copies the skills in `.claude/skills` of the data folder, with the path of the tool in them. The person opens Claude Code
there, where their CVs are.

**Rejected**:

- Skills in `.claude/skills` of this repository. Claude would work in the public repository with personal data, and its hooks refuse a letter
  in French.
- A plugin. It is copied elsewhere without the packages that the tool needs, and it is one more thing to install.
- Instructions to copy the files by hand. The path of the tool would have to be written by hand too.

**Accepted in exchange**: the copies grow old. The command has to be run again after an update of the tool.

## 6. Claude never applies

**Chosen**: no skill sends a message, fills a form, creates an account or goes round a check that keeps programs out. An application is only
marked as sent when the person says that they sent it.

## Not settled here

- **The API of France Travail**, which comes next.
- **Searching every day by itself.** The person starts each search.
- **Following an application by mail or by calendar.** The steps are written when the person tells them.
- **Changing the layout of the letter.** It is a text, to paste in a form or in a mail.
