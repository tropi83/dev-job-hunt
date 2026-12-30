---
title: Cv engine
status: shipped
depends_on: []
impacts:
  - app
validated_by: tropi83
validated_at: 2026-12-30T16:24:15.417Z
launched_by: tropi83
launched_at: 2026-12-30T16:27:57.342Z
launched_tasks:
  - tasks/01-refuse-design-files.md
  - tasks/02-describe-the-content-of-a-cv.md
  - tasks/03-create-a-cv.md
  - tasks/04-read-a-theme.md
  - tasks/05-write-the-page.md
  - tasks/06-bring-the-default-theme.md
  - tasks/07-make-the-pdf-with-chrome.md
  - tasks/08-check-every-pdf.md
  - tasks/09-preview-a-cv.md
  - tasks/10-keep-every-export.md
  - tasks/11-show-chrome-in-doctor.md
---

# Cv engine

## The problem

The tool only knows `doctor`: it cannot do anything with a CV. The skills that will adapt a CV to a job offer need an engine that turns a
content into a PDF, which a person likes to look at and which recruiting software reads in the right order.

The owner already has such a PDF, made by an earlier project that serves one person and one design. This engine has to serve anybody,
and to give the owner the same page as today, without their design or their data ever entering this public repository.

The reasons of each choice below are in the [brainstorm](brainstorm.md).

## The goals

- `cv new`, `cv preview` and `cv export` take a CV from an empty file to a PDF that is ready to send.
- Every PDF is checked on the machine that made it. A PDF that fails a check does not exist.
- Each export is kept, with its content and what is needed to know how it was made.
- A theme changes the look of a CV without any code. The repository brings one, with an invented person.
- The owner's CV comes out identical to their present PDF, which measures taken outside the repository prove.

## Out of scope

- **Clickable links**: they come first in the next iteration.
- **Adapting a CV to an offer**: the skills will do it, in a later iteration.
- **Importing another format**, JSON Resume included: the need is uncertain, and the names of the fields leave it possible.
- **A CV of two pages, a photo**: no theme of this iteration needs them.
- **A PDF that conforms to PDF/UA**: it means rewriting what Chrome makes. To reopen if an employer requires it.
- **Editing on a page**: the CV is a file, and its JSON schema helps to write it.
- **Tidying the history**: the engine never deletes an export.
- **The owner's theme and the conversion of their CV**: they are made outside the repository. Only the invented examples are here.

## The contract

### The commands

```
node src/cli/main.ts cv new <name> [--from <name>] [--json]
node src/cli/main.ts cv preview <name> [--json]
node src/cli/main.ts cv export <name> [--json]
```

| Command | What it writes |
|---|---|
| `cv new` | a CV to fill, or a copy of another one, which keeps the name of its origin. Never over an existing CV |
| `cv preview` | `previews/<name>.pdf`, always the same file |
| `cv export` | a new folder in `exports/`. The PDF is made again from the content, never copied from a preview |

All three show the path of what they wrote. A name holds lowercase letters without accents, digits and single hyphens, 60 characters at
most, and is not one that Windows keeps for itself, such as `con` or `nul`.

`doctor` now also opens Chrome and shows its version. It shows what an export or a preview that was cut has left, and never deletes it.

### The data folder

```
<data folder>/
  cvs/fictional-workshop.json
  schemas/cv-1.json
  themes/my-theme/
  previews/fictional-workshop.pdf
  exports/2026-12-30_143207_fictional-workshop_web-developer/
    CV_Camille_EXEMPLE_Web_developer.pdf
    cv-exemple-camille.json
    export.json
```

- The checks of `doctor` on this folder run before anything is written in it. The engine creates what is missing. On Linux and macOS,
  the folders are for their owner only (`0700`), and so are the files (`0600`). On Windows, they inherit the rights of their parent.
- **The name of an export** holds the date and the time of the machine, the name of the CV and the job title. If it is taken, it receives
  `-2`, then `-3`.
- **`export.json`** holds the date, the theme and its fingerprint, the version of Chrome, the version of the tool, its commit, and whether its
  repository had uncommitted changes. The commit is read only when the folder of the tool is the root of its repository. Otherwise, it
  is `null`.
- **The fingerprint of a theme** is the SHA-256 of the list of its files, in the order of their names, each with its own SHA-256. The command
  `sha256sum` gives the same one.

### The content of a CV

```json
{
  "$schema": "../schemas/cv-1.json",
  "version": 1,
  "language": "en",
  "theme": "default",
  "scale": 1,
  "basics": {
    "firstName": "Camille",
    "lastName": "EXEMPLE",
    "label": "Web developer",
    "contacts": [{ "type": "email", "text": "camille@example.com" }],
    "summary": { "title": "Profile", "text": "Six years on web applications." }
  },
  "sections": [
    {
      "type": "work",
      "title": "Experience",
      "items": [
        {
          "dates": "2023 - 2026",
          "startDate": "2023-04",
          "position": "Developer",
          "name": "Fictional Workshop",
          "highlights": [["Cut the build from ", { "bold": "12 to 3 minutes" }, { "break": true }, "on every branch"]]
        }
      ]
    }
  ]
}
```

- **A text** is a string, or a list of strings, `{ "bold": "..." }` and `{ "break": true }`. Nothing else has a meaning: tags and stars are shown
  as they are written. The names of the person, the job title, the titles and the dates are only strings.
- **`contactsTitle`**, in `basics`, is an optional title above the contacts. A theme cannot add a text, so the content has to hold it.
- **`scale`** goes from 0.5 to 1.5, and is 1 when it is left out.
- **`dates`** is what the reader sees. `startDate` and `endDate` are for the machine, optional, as `2023` or `2023-04`.
- **`language`** is the one of the CV. It goes into the PDF. The titles are written by the person, in their language.
- **`from`** is the name of the CV it was copied from. Only `cv new --from` writes it.
- **`contacts`** keeps its order. Its types are `email`, `phone`, `location`, `url`, `github` and `linkedin`: each has its icon.

| Section | Fields of an item, besides the dates |
|---|---|
| `skills` | `name`, `keywords` |
| `work` | `position`, `name`, `location`, `highlights` |
| `projects` | `name`, `description`, `highlights` |
| `education` | `studyType`, `institution`, `lines`, and `column`, 1 or 2 |
| `certificates` | `name`, `issuer` |
| `languages` | `language`, `fluency` |
| `interests` | `name` |
| `other` | no item: `lines` only |

Each section appears at most once, in the order of the file. `skills`, `languages` and `interests` have no dates.

zod checks the file. An unknown field, an empty text or a wrong month is refused, and the error gives the path of the field, never its
value. Control characters are removed. `schemas/cv-1.json` is made from the same description, and the tool writes it again when it differs.

**The versions.** A file of a newer version is refused and left untouched. An older one is migrated in memory, step by step. Version 1 is the
first, so there is nothing to migrate yet: the tests use an invented older version to prove the mechanism. From version 2, a file of each
past version stays in the tests, and has to give the same CV.

### A theme

```
themes/default/
  theme.json
  style.css
  fonts/      with their license
  icons/      with their license
  drawings/
```

- **`theme.json`** gives its version, its fonts, its drawings, and the area where the text may go: its left, right and top edges, and its
  bottom edge as a list of points, because a drawing is seldom flat. All of it is in points of the page.
- **The page is always written by the engine**, with the same classes and the same order: the name, the job title, the contacts, the summary,
  then the sections of the file. The dates come before what they date. In `education`, column 1 comes before column 2.
- **A drawing** has a place: the background of the page, or the one of a title. It may be for some titles only. It only holds shapes: a text,
  an image, a link, a script or a style is refused, and so is an `id` that two drawings share.
- `default` always means the one of the repository. The others are looked for in the data folder.

**A style sheet only changes the look.** It is refused when it holds one of these, in any capitals and once its comments are removed:

| Refused | Because |
|---|---|
| the property `content:` with anything else than an empty string or `none` | it adds text. An empty one draws a shape. `align-content` is another property, and stays allowed |
| `url(`, `image-set(`, `@import` | it loads a file, or something from the Internet |
| `@font-face` | the fonts only come from `theme.json` |
| a backslash | it can write any of the words above in disguise |
| `</style` | it leaves the style sheet |

It reads the scale in `--cv-scale`. This reading of the style sheet is a first barrier, not the only one: the requests are blocked during the
rendering, and the text of each PDF is compared with what the engine wrote.

**The default theme** is written again from the mock-up that the owner chose, with nothing taken from its files: Roboto Regular and Bold (OFL
1.1), and the icons of Tabler 3.61.0 (MIT).

### Making the PDF

1. Read and check the content, then the theme. Refuse a character that the fonts do not have, and name its field.
2. Write the page. All the text is escaped.
3. Open it in the installed Chrome, with JavaScript disabled for the page and the browser offline. **Playwright blocks every network
   request**, whatever the theme holds.
4. Measure: every line of text has to be in the area of the theme.
5. Print one A4 page, with its tags, and write it beside its place, under a name that starts with `.prepared-`.
6. Read it again from the disk and check it. If a check fails, remove it.
7. Put it in its place, in one step.

**When a text leaves the area**, the engine looks for the largest scale that fits, by steps of 0.01. It only offers it if the running text, which
is the smallest one of the summary and of the lines of the sections, keeps at least **7.2 pt**. Otherwise, the error says to shorten.
A scale chosen by the person that gives less than 7.2 pt is refused too.

### The checks of each PDF

| Check | What it compares |
|---|---|
| one page | exactly one, in A4 |
| the text and its order | what the engine wrote, whole, without looking at capitals nor spaces |
| the fonts | only those of the theme, embedded, never of Type 3 |
| the tags | present, with a heading for each section, no form field and no figure |
| the area | no text outside the page |

The comparison of the text also catches a theme that adds, hides or moves a text.

### The errors

They join `docs/CLI.md`, which stays the only page that describes them once the code exists.

| Name | Code | When |
|---|---|---|
| `cv-name-invalid` | `2` | the name of a CV is not accepted |
| `cv-not-found` | `20` | no CV has this name |
| `cv-already-exists` | `20` | `cv new` would overwrite a CV |
| `cv-unreadable` | `20` | the file is not JSON |
| `cv-invalid` | `20` | fields are wrong or empty. The JSON lists them in `fields` |
| `cv-version-newer` | `20` | the file comes from a newer tool |
| `cv-character-unsupported` | `20` | the fonts of the theme lack a character. The JSON lists the fields |
| `cv-too-long` | `20` | the text leaves its area. The JSON gives `fit`, with `scale` and `points`, or `null` |
| `cv-text-too-small` | `20` | the chosen scale gives less than 7.2 pt. The JSON gives the size in `points` |
| `theme-not-found` | `20` | no theme has this name |
| `theme-invalid` | `20` | a file of the theme is missing or refused. The JSON gives `file`, and `refused`: what was refused in it, or `null` |
| `browser-not-found` | `20` | Chrome is not installed. Never another browser instead |
| `pdf-check-failed` | `20` | the PDF fails a check. The JSON names the check, never the text |
| `output-locked` | `20` | another program holds the file or the folder to put in place |

The JSON of the three commands adds `path`, the one of the PDF or of the new CV. It often holds a name: as for `doctor`, this output is not
to be published.

### The code

| Folder | What it receives |
|---|---|
| `src/core/cv` | the format, its migrations, the page, the names, the history, the search of the scale, the checks |
| `src/core/theme` | the reading and the checks of a theme |
| `src/adapters` | Chrome by `playwright-core`, the reading of a PDF by `pdfjs-dist`, git, the clock, and what the disk lacks |
| `themes/default` | the default theme |

- `src/core` may import `zod`, which does no I/O, and no other package. ESLint refuses `playwright-core` and `pdfjs-dist` there.
- The function that measures runs inside Chrome. It lives with the adapter, and returns rectangles: the decisions stay in the core.
- `pdfjs-dist` gives three warnings when it starts without its drawing module, and a fourth one for a gradient with transparency, which it then
  computes in another way. The adapter silences these four and no other. The fourth has to be the exact message:
  `Warning: Failed to compile PostScript function to wasm, falling back to JS`.
- The types of `playwright-core` and of `pdfjs-dist` speak of a browser. `tsc` no longer checks the types of the packages (`skipLibCheck`),
  rather than letting the whole project use the names of a browser.
- The code taken from the owner's earlier project follows the list they approved on 2026-12-30.

The dependencies and their versions are in [decision 004](../../../app/decisions/004-the-first-dependencies-at-run-time.md), with the
setting that leaves `@napi-rs/canvas` out.

### The checks of the repository

- **The guard refuses `.ai`, `.eps` and `.psd` files.** This is the first task, before any theme exists.
- **`check:language` accepts one name in one file**: the first name of the author of Tabler, in the license of the icons, which has to show
  it. The same word anywhere else is refused, and so is any other word with this letter in that file.
- The tests make their PDF in a temporary folder. None is ever committed.

## What the tests have to prove

- For the default theme: the text of the PDF and its order, no difference in text or tags with and without the drawings, the dates next to
  what they date, no form field.
- A hostile text, with tags and a script, is shown as it is written, and nothing runs.
- Each line of the table of the style sheet is refused, and `content: ""` is accepted.
- **Without this first barrier**, a page that asks for something from the Internet still gets nothing: Playwright sees the request and blocks
  it.
- **Without this first barrier**, a theme that adds a text through `content` is still refused, by the comparison of the text.
- A theme that hides a text or brings one in a drawing is refused.
- A CV that fits, one that fits once reduced, and one that does not fit.
- A failed check leaves the old preview intact, and creates no export.
- An export does not reuse a preview: a falsified preview changes nothing in it.
- Two exports in the same second give two folders.
- A copy of the tool inside another repository does not take its commit.
- A warning of `pdfjs-dist` outside the four is still shown.
- A PDF that holds a gradient with transparency passes every check without a warning, with the same text in the same order.
- `@napi-rs/canvas` is not installed.
- The name of the author of Tabler is accepted in the license of the icons, and refused in any other file.

## What can go wrong

| Situation | What happens |
|---|---|
| The program is stopped during an export | a prepared folder can remain, under a name that is not one of an export. `doctor` shows it |
| The preview is open in a reader that locks it | `output-locked`, and the old one is intact |
| Chrome updates itself and changes its rendering | the checks refuse a PDF whose text, fonts or tags are wrong. A shift of the page is not seen |
| Another program opens a file during the renaming | `output-locked`, and no export is created |
| The clock goes back | two exports can be sorted in the wrong order, but none is overwritten |
| The person writes a very long word | it leaves the area on the right: `cv-too-long` |

## The risks

- **The rendering depends on the Chrome of the machine.** Measured on 2026-12-30: no pixel of difference between Chrome 159 and Edge 159 on
  two invented CVs, on Windows. Linux is not tried: CI will be the first to do it.
- **The checks do not see everything.** A text that is white on white, or under a drawing, is still in the PDF: it passes. Looking at the preview
  stays necessary.
- **The PDF does not conform to PDF/UA**: 36 shapes without a mark and missing metadata, measured with veraPDF on the default theme.
- **`output-locked` may appear because of an antivirus** that reads a new file. Running the command again is enough. If it happens often, a
  few tries will have to be added.
- **7.2 pt is small on paper.** It is a limit, not an advice: the error shows the size, and the person decides.
- **The path of an export names a company.** It stays in the data folder, but a screenshot or a pasted output would show it.

Tried on 2026-12-30, with Node 26.15.1, the three packages and Chrome 159: with JavaScript disabled for the page, the engine still measures the
text. The three cases of length, a text added by a style sheet and a text hidden by one were all recognized, in less than 0.8 s each, after
0.7 s to start Chrome.

## Open questions

None.
