---
title: Clickable links
date: 2026-12-30
participants:
  - tropi83
---

# Clickable links

## What prompted this

The engine writes an address as plain text: in the PDF, a recruiter has to copy it to use it. The iteration of the engine left the
links for the next one, and this is it. They let somebody write to the person, or open their work, in one click.

A throwaway trial came first, on the invented CV, with seven links written by hand in its page and Chrome 159 on Windows. No pixel
changed at 150 and 300 dpi, the text and its order were the same, and the PDF passed every check of the engine. Each link had its tag,
which screen readers use. **Chrome also kept a link that starts with `javascript:`**: nothing filters the addresses unless the engine
does it.

## 1. A link is on a contact or on a title

**Chosen**: the contacts, and the titles of the items that have a page somewhere: a company, a project, a school, a certificate. The
field is `url`, the name that JSON Resume gives it.

**Rejected**:

- The contacts alone. It is the simplest, but a project could not lead to its page, and a project that opens is a proof.
- Anywhere, even inside a sentence. It is heavier to write, and the skills that will adapt a CV to an offer would have more links to
  keep intact. It can still be added later without breaking a CV.

## 2. A contact whose text is a whole address links by itself

**Chosen**: the text of a contact is often its address already. When it is a whole one, the link is made from it. Otherwise, there is no link
unless `url` gives it. The engine never completes an address: a phone number without the code of its country has no link by itself,
because the call would fail from abroad.

**Rejected**:

- Always from the text. A contact that shows the name of a site could not have a link.
- Always from `url`. An email address would be written twice, and correcting only one of them would show an address and write to
  another.

**Accepted in exchange**: a link made from the text cannot be removed. Nobody asked for it.

## 3. Nothing shows on the page

**Chosen**: the page looks the same with and without links, whatever the theme. Each link bears a class, so a theme may show it.

**Rejected**, for the default theme:

- A thin line under the titles that have a link. It was the advice given, because nothing else says that a title can be opened.
- The address beside the title. It can be read on paper, but it takes room on a page that is often full.

**Accepted in exchange**: a reader may never find the link of a title. Somebody who wants an address to be read writes it in the
content.

## 4. Chrome writes the links

**Chosen**: the engine puts the links in the page, and Chrome carries them into the PDF. The trial did exactly this, and it takes no new
dependency.

**Rejected**: adding them to the PDF once it is made. It needs one more library, and the place of each text has to be computed again.

## 5. The addresses are filtered, then checked in the PDF

**Chosen**: only `https`, `http`, `mailto` and `tel`, and never a password in an address. `http` stays because some small sites have nothing
else. Then the links are read again in the finished PDF: they have to be the ones that the engine wrote, in the same order, or the PDF is
not kept.

A second trial, with fifteen links, gave what this check relies on:

- A link that goes over two lines, or that holds bold, becomes several zones in the PDF, one after the other, with the same address.
- The addresses read in the PDF are those that the engine wrote, once `URL` has written them in their usual form: accents, capitals and
  final slash included.

## 6. The format stays in version 1

**Chosen**: `url` is optional, so every CV that exists stays valid without a migration.

**Accepted in exchange**: a copy of the tool from before this iteration refuses a CV that has a `url`, with `cv-invalid` rather than
`cv-version-newer`. No version of the tool has been published yet.

## Not settled here

- **Links inside a sentence, and links in the other sections**: left out, not forgotten.
- **Whether an address exists**: the engine never uses the Internet. The person clicks on each link in the preview.
- **A text that shows one address and leads to another**: the engine follows `url` and says nothing. It is the CV of the person, and two
  addresses often differ for a good reason, such as a shorter one to read.
