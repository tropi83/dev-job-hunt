---
title: Cv engine
date: 2026-12-29
participants:
  - tropi83
---

# Cv engine

## What prompted this

The skeleton is delivered, and the roadmap puts the CV engine next: the skills that adapt a CV to a job offer need it. The engine turns
the content of a CV into a PDF that a person likes to look at and that recruiting software reads in the right order.

It has to serve two very different CVs: the one of its owner, whose design stays out of the repository, and the default one of the
repository, with an invented person.

## 1. A theme is made of styles and drawings, without a template

**Chosen**: the engine always writes the same page. A theme only brings its style sheet, its drawings, its icons and its fonts. It holds
no code, and it loads nothing from the Internet: during the rendering, every network request is blocked, and a test proves it.

- The order of reading is decided once, in the engine. For each theme, a test compares the text extracted from the PDF with the text that
  the engine wrote.
- A theme cannot add text, neither through its style sheet nor inside a drawing, and a test proves it.

**Rejected**: a theme that also brings its own template. It would be free to lay out anything, but it needs a template language or one more
dependency, and the order of reading would have to be trusted to each theme.

**Accepted in exchange**: a theme can only show what the engine knows.

A throwaway trial, on two invented CVs, compared a page written by hand with the same page written by an engine and a theme: no pixel
differed at 150 and 300 dpi, the text, its order and the fonts were the same, and there was no network request. It did not cover Linux,
nor Playwright from Node.

## 2. The drawings stay out of the text and out of the tags

**Chosen**: keep the PDF as Chromium writes it. For each theme, a test renders the same CV with and without the drawings, and expects the
same extracted text and the same tags. In a trial, this test turned red for a drawing tagged as a figure and for a text hidden in a
drawing.

The backgrounds and the borders of the style sheet are another matter: Chromium puts some of them inside neutral tags, which carry no
meaning. They are not what this test looks at.

**Rejected**: rewriting the PDF after the export, to mark each drawing as an `Artifact`. It needs a dependency or delicate code, and each
version of Chromium could break it. **To reopen if an employer requires a PDF that conforms to PDF/UA.**

**What it costs**, measured on 2026-12-30 with veraPDF 1.30.4 and its PDF/UA-1 profile, on the default theme with an invented CV and
without the editable fields. The PDF does not conform, because two things are missing, the `Artifact` mark and the XMP metadata:

| Rule | What is missing | Times |
|---|---|---|
| 7.1, test 3 | shapes that are neither tagged nor marked as `Artifact` | 36 |
| 7.1, test 8 | the XMP metadata of the document | 1 |

The 36 are all shapes, never text. The metadata also has to hold the PDF/UA identifier, which veraPDF only asks for once the metadata
exists (rule 5, test 1). With both gaps filled in a throwaway copy, veraPDF finds nothing more. So reopening this choice means adding the
mark **and** the metadata. veraPDF only checks what a machine can check: no screen reader was tried.

**The engine produces no form field**, and a test proves it. The mock-up of the default theme came from an editor, and its editable
fields had entered the tags of the PDF.

## 3. The content of a CV is a JSON of our own, with a version

**Chosen**: a JSON file in the data folder, with the number of its version. It takes the names of JSON Resume wherever the meaning is the
same, so that an import or an export stays possible.

- **Never any HTML in the content.** The bold and the line breaks go through an explicit structure, not through signs hidden in the text.
  All the text is escaped before it is displayed, and a test proves it with a hostile text, which holds tags and a script.
- **A date has two forms**: the one displayed, which is free, and an optional one for the machine, such as `2023-04`, so that the skills can
  sort and filter.
- **zod checks the file**, names the field at fault, and a JSON schema is made from it, which helps to write the file in an editor.

Tried on 2026-12-30 with zod 4.6.7 (MIT, published on 2026-10-12, no dependency, no install script): a wrong month and an unknown field
are both refused with their path, and the schema carries the shape of the dates. A rule written as a function in zod does not reach the
schema: the editor helps, and only the engine decides.

**Rejected**:

- **JSON Resume as it is**: its dates only have the form of the machine, and it plans nothing for the bold nor for chosen line breaks. The
  owner's CV has to come out identical to the present one, so it would have needed fields of our own anyway. The repository of its schema
  is archived.
- **Markdown**: the most pleasant to write by hand, but its structure is hard to check, so a mistake is found late.

**Accepted in exchange**: a format of our own, to document and to carry from one version to the next.

## 4. The PDF is made by the Chrome of the machine, everywhere

**Chosen**: `playwright-core` drives the Google Chrome already installed, on every machine and in CI. Nothing is downloaded. The run-time
dependencies are in [decision 004](../../../app/decisions/004-the-first-dependencies-at-run-time.md).

- **Without Chrome, a named error**: `browser-not-found`, exit code 20, documented in `docs/CLI.md`. Never a silent switch to another
  browser.
- `doctor` shows the browser and its version.

Measured on 2026-12-30, on Windows:

- The Chromium that Playwright downloads is not signed, and Smart App Control can block it. The installed Chrome is signed by Google.
- On two invented CVs, Chrome 159, Edge 159 and the Chromium of Playwright gave the same image at 150 dpi, without a pixel of difference,
  with the same text, tags and fonts. The boxes of the words moved by 0.8 pt at most.
- From Node 26, a missing Chrome gives an error without a code, whose message holds a path of the machine: the engine recognizes it and
  shows its own error instead.

CI runs on `ubuntu-latest`, which was Ubuntu 26.04 in the run of 2026-12-29, image 20261214.36. Its
[list of software](https://github.com/actions/runner-images/blob/ubuntu26/20261214.36/images/ubuntu/Ubuntu2604-Readme.md) holds Chrome
159.0.8154.58.

**Rejected**:

- **The Chromium of Playwright**: its version is fixed, so its rendering is too, but it is not signed, and it is a download of about 290 MB.
- **Edge, or the first browser found**: two people could get two different PDFs without knowing it.

**Accepted in exchange**: Chrome updates itself, so the rendering can change one day without a change in the repository. Not tried yet: the
rendering on Linux.

## 5. Every exported PDF is checked, on the machine that made it

**Chosen**: after each export, the engine reads the PDF again with `pdfjs-dist` and compares it with what it wrote: the text and its order,
the embedded fonts, no form field, nothing outside the page. CI never sees the real CV nor the real theme, and Chrome updates itself: a
check that only ran in the tests would miss both.

- **An export that fails a check leaves nothing behind**, and never touches an earlier one. How is in section 7.
- **Only four warnings are silenced.** Three are the ones `pdfjs-dist` gives when it starts without its drawing module: it cannot load
  `@napi-rs/canvas`, `DOMMatrix` and `Path2D`. The fourth is `Failed to compile PostScript function to wasm, falling back to JS`, this exact
  message only. Any other one is shown, and a test proves it.

Tried on 2026-12-30, on Windows with Node 26: the first three come at the import and nowhere else. The fourth comes for a gradient with
transparency, while the pages are read, and changes neither the text nor its order: a test proves it. A damaged PDF gives another one, which
has to stay visible.

**Rejected**: checking only in the tests. It would have kept `pdfjs-dist` out of the program, but only invented CVs would ever be checked.

**Accepted in exchange**: 38 MB more to install, and about 0.2 s for each export.

## 6. A CV that is too long is refused, with an explanation

A trial showed the danger: with one more job in an invented CV, the PDF still had one page, and a part of the text was gone without a
word.

**Chosen**: the export stops with a named error, `cv-too-long`, exit code 20. Nothing changes without the person: they shorten the text, or
write another scale in the file of the CV.

- The error gives **the largest scale that fits, and the size in points** that the running text would then have.
- **The minimum is a size of the running text, in points**, not a scale: the same scale gives another size in another theme. Below it, the
  error does not offer the scale, it says to shorten.
- **This minimum is 7.2 pt**, the limit of the owner's earlier project: 9 pt at the scale 0.8. 9 pt, then 8 pt, were considered first. Measured on
  2026-12-30, 9 pt would leave almost no room to reduce, since the running text is 9.3 pt in the mock-up of the default theme at scale 1,
  and both would refuse a dense CV of one page.
- One test for each case: it fits, it fits once reduced, it does not fit.
- **Each theme declares the area where the text may go.** The real limit is often a drawing at the bottom of the page, not the edge of the
  paper.

**Rejected**:

- **Reducing alone, without asking**: a PDF would nearly always come out, but the text would shrink without anybody deciding it.
- **A second page**: no text lost, but each theme would have to plan it, and the owner's design has one page. It stays possible later, for a
  theme made for it.

**Accepted in exchange**: a second run, once the person has chosen.

## 7. The files live in the data folder, and each export is kept

**Chosen**: a CV and a theme are named, never given by a path. The tool looks for them in the data folder, which it already refuses inside a
git repository. Each export is a new folder of a history, as in the owner's earlier project:

```
<data folder>/
  cvs/fictional-workshop.json
  themes/my-theme/
  exports/2026-12-30_143207_fictional-workshop_web-developer/
    CV_Camille_EXEMPLE_Web_developer.pdf
    the content, as it was printed
    a small file about the export
```

- **Two exports never meet.** The name of the folder holds the date, the time, the name of the CV and the job title. If it is taken all the
  same, it receives a number.
- **The small file says what was used**: the theme and its fingerprint, the version of Chrome, the version of the tool, its commit, and
  whether its repository had uncommitted changes. The version alone says nothing today: it is `0.0.0`.
- **The person who receives the PDF sees a clean name**, without the date nor the name of the offer.
- **The folder appears complete or not at all.** It is prepared next to its place, checked, then renamed in one step. If a check fails, it is
  deleted.
- A name only holds letters without accents, digits and hyphens, so it can never lead to another folder.

Tried on 2026-12-30, on Windows with Node 26: a prepared folder is renamed in one step. The rename is refused with `EPERM` when the place is
taken, and the first folder is intact. It is refused too while another program holds one of the files open: this case has a named error of
its own.

The commit is only read when the folder of the tool is the root of its repository. In a trial, a copy of the tool placed inside another
repository received the commit of that other one. Without a repository of its own, the commit is noted as unknown.

**Rejected**:

- **A free path for the PDF**: nothing would prevent a real CV from being written in a public repository.
- **One PDF for each CV, replaced each time**: easier to find, but it forgets what was sent.

**Accepted in exchange**: the history grows, and sorting it is left to the person. A program stopped in the middle can leave a prepared
folder, whose name shows that it is not an export. `doctor` reports these folders and never deletes them.

## 8. The sections of a CV come from a known list

**Chosen**: the engine knows the sections, with the names of JSON Resume: `basics` (the contact and the summary), `skills`, `work`, `projects`,
`education`, `certificates`, `languages` and `interests`. `basics` comes first. For the others, the file of the CV chooses which ones, in
which order and under which title.

- **One generic section, `other`**: a title and lines, for a rare need. The skills copy it without adapting it.
- **A section added later breaks no existing CV.** It raises the version of the format, and a migration carries the older files. A test
  keeps a file of each past version and proves that it still gives the same CV.

**Rejected**: free sections, where each person invents their own. There is no limit, but the tool could not tell a job from a hobby, so the
skills could not adapt the CV to an offer.

**Accepted in exchange**: an unusual section goes in `other`, or waits for a new version of the format.

## 9. A preview, apart from the history

Adjusting a text or a scale takes many tries. If each one entered the history, nobody could tell which PDF was sent.

**Chosen**: `cv preview <name>` always replaces the same file, `previews/<name>.pdf` in the data folder. `cv export <name>` is for the version to
send, and only it writes in the history.

- **The same checks** as an export, so the preview shows what the export will give.
- **The last good preview is never at risk.** The engine writes a temporary file next to it, checks it, then renames it only if everything
  passes. Otherwise it deletes it. A test proves that the old preview is intact after a failed check.
- **An export always makes its PDF again from the content**, never a copy of the last preview, and a test proves it.

Tried on 2026-12-30, on Windows with Node 26: a file that another program holds open cannot be replaced. The rename fails with `EPERM`, and
the old file is intact. It is the named error of section 7.

**Rejected**: keeping everything in the history. One command less, but the history would fill up with tries.

**Accepted in exchange**: one more command, and a PDF made twice.

## 10. A CV enters by `cv new`, empty or copied

**Chosen**: `cv new <name>` writes a file to fill, with empty fields. As long as a required one is empty, the preview and the export are
refused, and the error names it. `cv new <name> --from <other>` copies an existing CV: this is what the skills use for each offer. An
existing CV is never overwritten.

- **The file points to its JSON schema** through `$schema`, so that an editor helps to fill it.
- **A copy keeps the name of the CV it comes from.**
- **The owner's present CV is converted once, by a script outside the repository**, with their agreement before their file is read. It only
  shows names of fields. The measures against their present PDF follow: they are the proof that the rendering is identical.

**Rejected**: `cv import`, which would read JSON Resume or the format of the owner's earlier project. It is code to maintain for an uncertain
need, and JSON Resume knows neither the bold nor the chosen line breaks. It stays possible, since the names are the same.

**Accepted in exchange**: a person who has a CV elsewhere types it again. The new file is empty rather than filled with an invented person,
so that no invented name is ever sent.

## Settled along the way

- **The default theme** has an invented person and no photo, the fonts Roboto Regular and Bold (OFL 1.1), and icons of Tabler (MIT), each with
  its license. Its dates are read next to the job they belong to, with a test.
- **The owner's theme** is loaded from the data folder. Neither its source, nor its drawings, nor anything taken from them enters the
  repository. The likeness with their present PDF is measured outside the repository, by a script that only returns measures.
- **Code taken from the owner's earlier project.** It is theirs, and on 2026-12-30 they approved this list, under the MIT license. All of it is
  adapted, in English, with invented names: the clean names of files, the steps from one version to the next, the removal of control
  characters, the order and the tags of the page, the limit of the text and the search of a scale, the character missing from the fonts,
  the fonts placed in the page, the escaping of the text, the history of the exports, and the cases of their tests. Its design and its
  data stay out, and so does its editor.
- **The guard** refuses `.ai`, `.eps` and `.psd` files, from the first task.
- **The check of the language** accepts the first name of the author of Tabler in the file of its license, and nowhere else.

## Not settled here

- **Left for later iterations**: first the clickable links, which open the next one. Then the import of JSON Resume, a CV of two pages, a
  photo, a PDF that conforms to PDF/UA, other themes, tidying the history, and the skills that adapt a CV to an offer.
- **The link to the documentation of pnpm 11 in [decision 002](../../../app/decisions/002-the-tools-that-check-the-code.md)** now leads to the
  one of pnpm 12. It will be corrected in a fix of its own, after this iteration.
