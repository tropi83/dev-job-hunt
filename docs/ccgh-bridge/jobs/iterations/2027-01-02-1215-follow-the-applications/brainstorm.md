---
title: Follow the applications
date: 2027-01-02
participants:
  - tropi83
---

# Follow the applications

## What prompted this

To open an application, the person types its exact name in a terminal. To know where they all stand, they read `application list`. An
interview or a refusal is only written when somebody tells Claude. And what was sent without Claude is nowhere.

The editor left all of this to a dashboard, in
[edit an application](../2027-01-01-1801-edit-an-application/brainstorm.md): the list of the applications, and the steps other than `sent`.

## 1. A table of all the applications

**Chosen** by the maintainer: one table with every application, to sort and to filter, the latest first. It reminds of nothing.

**Rejected**: showing first what there is to do, such as an application that was sent twelve days ago without an answer. It was proposed as
the more useful one in the morning. It also needs a rule that says when to write again, and the maintainer wants to see everything and to
decide alone.

## 2. One free note for each application

The file of an application has no place for "interview on Tuesday at 2 pm" nor for "two days at home".

**Chosen**: one text, written in the table, where the search looks too.

**Rejected**:

- **A field for each thing**: the pay, the contact, the date of the interview. They could be sorted, and would have to be filled each time. If
  the notes always say the same thing, a field can come later.
- **Nothing more** than the company, the job, the step and its date.

## 3. An application can be added by hand

Only Claude creates an application today. A table that misses those sent without Claude would not be "all my applications".

**Chosen**: a button adds one, with its company, its job, its step and, if there is one, its link. It starts from the CV, without any change.

**Rejected**: showing only those that Claude prepared. Nothing to type, and a second list to keep elsewhere.

## 4. A trash, not a deletion

Adding by hand brings mistakes. `dropped` is not for them: it says that a real application was given up.

**Chosen**: the folder of the application moves to a trash in the data folder, from where it can come back. The tool never empties the trash,
and the exports do not move.

**Rejected**:

- **Deleting for good**, after a question. One wrong click would lose a letter.
- **No deletion**, with the mistakes marked as `dropped` and hidden by the filter.

## 5. A window of Chrome, not Electron

The maintainer asked whether the page should use React, and whether an Electron application would be much more work.

**Chosen**: the same program and the same kind of pages, in a window of the installed Google Chrome that has neither tabs nor address bar.

**Rejected**:

- **Electron.** Most of the code would be reused, so writing it is not the obstacle. Its `electron.exe` comes without a signature. Smart App
  Control blocks an unsigned program, unless Microsoft already knows that it is safe, and accepts
  [no exception for one program](https://support.microsoft.com/en-us/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions).
  One project [reports this block](https://github.com/WebCrew/Parlyn-Engine/issues/12). We did not try it. The application would probably have
  to be signed, with a certificate. On 2027-01-02, its [stable version](https://releases.electronjs.org/releases/stable) also holds Node 24, and
  this tool needs Node 26. It brings a browser of its own, which has to be updated.
- **React.** A dependency and a build step, for a table to sort. The editor would have to be written again to gain from it.
- **A tab of Chrome**, as the editors do. It works, and gets lost among the others.

The pages do not know what shows them. Electron stays possible later, without starting again.

## 6. A command, and a shortcut on the desktop

**Chosen**: `dashboard`, without any name to type, and a shortcut on the desktop for those who use Windows.

The shortcut was only wanted if Windows accepts it. It was tried on 2027-01-02, with Smart App Control on: a shortcut made by a script ran
Node, which is signed. It holds the whole path of Node, so it also solves the version manager that gives another Node outside the repository.
Its terminal is reduced, and only stays open when the program fails, so that the reason can be read.

**Rejected**: a `.cmd` file on the desktop. It ran too, but a double-click shows its terminal in front of everything.

## 7. The program stops with its window

With a shortcut, nobody looks at the terminal. Each double-click would leave a program behind, and its hidden Chrome.

**Chosen**: once its last window is closed, the dashboard stops by itself. Ctrl+C still stops it. This was not discussed with the maintainer
before the specification: it is a proposal, to accept or to refuse with it.

**Rejected**: a "Quit" button. People close a window, and do not look for a button first.

## 8. The table writes one thing at a time

Claude, the editor and the table may all write in the file of an application.

**Chosen**: for each action, the table reads the file again, changes one thing in it, and replaces it in one step. It never holds an old copy
that it could write over the work of somebody else.

**Rejected**: keeping every application open as the editor does, with its history and its question when a file changed elsewhere. It is right
for a text that one writes for ten minutes, and too much for a choice in a menu.

## Not settled here

- **Reminders**, and the dates to come. An interview can be written with its date, and nothing announces it.
- **Starting Claude from the dashboard**, with a button that prepares an application. The program could do it. What Anthropic allows for the
  other users of this tool has to be read first.
- **The offers found by a search**, which are in `searches/` and not in the table.
- **Statistics**, such as the share of answers.
- **Creating a CV from the dashboard.** There is one CV for now, and `cv new` creates it.
- **The shortcut on macOS and Linux.** The command works there.
- **The letter as a PDF**: still for later.
