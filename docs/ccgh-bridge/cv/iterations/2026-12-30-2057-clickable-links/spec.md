---
title: Clickable links
status: shipped
depends_on: []
impacts:
  - app
validated_by: tropi83
validated_at: 2026-12-30T22:00:43.672Z
launched_by: tropi83
launched_at: 2026-12-30T22:06:17.960Z
launched_tasks:
  - tasks/01-accept-an-address.md
  - tasks/02-read-the-address-of-a-contact.md
  - tasks/03-write-the-links.md
  - tasks/04-check-the-links.md
---

# Clickable links

## The problem

In the PDF that the engine makes, an email address or a site is only text. A recruiter has to copy it, and a project or a certificate
cannot lead to its page.

Links written by hand in the page of the invented CV reach the PDF without changing a pixel nor the text. But Chrome also keeps an
address that starts with `javascript:`, so the engine has to choose which ones it accepts.

The reasons of each choice below are in the [brainstorm](brainstorm.md).

## The goals

- A contact whose text is a whole address can be clicked, without anything more to write.
- A contact, a company, a project, a school or a certificate can lead to the address written in its `url`.
- The page looks exactly the same as without links.
- Only safe kinds of addresses are accepted.
- A PDF whose links are not those of the content does not exist.

## Out of scope

- **A link inside a sentence**, or in the skills, the languages, the interests and the section `other`.
- **Showing that a text is a link**: a theme may do it with the class below. The default one does not.
- **Checking that an address exists**: the engine never uses the Internet.
- **A warning when a text shows one address and leads to another.**
- **Removing the link of a contact whose text is a whole address.**

## The contract

### The content of a CV

`url` is a new optional field, for a contact and for the items of four sections. The format stays in version 1: every CV that exists
stays valid.

```json
{
  "contacts": [
    { "type": "email", "text": "camille@example.com" },
    { "type": "url", "text": "My portfolio", "url": "https://camille.example.com" }
  ]
}
```

```json
{ "dates": "2025", "name": "Invented Atlas", "url": "https://atlas.example.com" }
```

**In a section**, the link is on one text only:

| Section | What can be clicked |
|---|---|
| `work` | `name`, or `position` when there is no `name` |
| `projects` | `name` |
| `education` | `institution`, or `studyType` when there is no `institution` |
| `certificates` | `name` |

A `url` anywhere else is an unknown field: `cv-invalid`, as today.

### The addresses that `url` accepts

| Kind | What it needs |
|---|---|
| `https:` and `http:` | a host with a dot in its name, and neither a user name nor a password |
| `mailto:` | one address, with something on both sides of a single `@`. A subject may follow |
| `tel:` | 3 to 15 digits, after an optional `+`. Spaces, dots and hyphens between them are removed |

- Everything else is refused: another kind, an address without its kind, one that `URL` cannot read. The error is `cv-invalid`, with the
  path of the field, such as `sections[1].items[0].url`, and never its value.
- The engine writes the address in the form that `URL` gives it. This is what the PDF holds: `https://example.com` becomes
  `https://example.com/`.

### The link that a contact has by itself

When a contact has no `url`, its text is read whole, bold included, without the spaces around it. A text that holds a line break is
never an address.

| Type | Its text is an address when | The link |
|---|---|---|
| `email` | it is one address, without a space | `mailto:` and the text |
| `phone` | it starts with `+`, then holds 8 to 15 digits, and nothing else than spaces, dots and hyphens between them | `tel:`, the `+` and the digits |
| `url` | it is a host with a dot, and maybe a path, without a space nor `@`. `https://` or `http://` may come first | the text, with `https://` when it has neither |
| `github` | the same, and the host is `github.com` or ends with `.github.com` | the same |
| `linkedin` | the same, and the host is `linkedin.com` or ends with `.linkedin.com` | the same |
| `location` | never | |

- `url` always wins over the text.
- A text that is not a whole address gives no link, and never an error: a phone number without the code of its country, a user name
  alone, or a number that holds `(0)`, whose zero is not dialled from abroad.

### The page

- A link is an `a` element with the class `cv-link`, around the text of the field, inside the element that the text already has. The icon
  of a contact is not part of it.
- The style of the engine gives it the color of its text, and no line under it. A theme may change that: `cv-link` joins the list of
  classes in `src/core/cv/page.ts`.
- The address is escaped like any other text. The page still loads nothing.

### The check of the PDF

`links` joins the checks of each PDF, after `tags`.

| Check | What it compares |
|---|---|
| the links | the addresses of the PDF, whole and in their order, with those that the engine wrote |

Chrome makes several zones out of a link that goes over two lines or that holds bold. Zones that follow each other with the same address
count as one, and the links that the engine wrote are read in the same way.

A failure gives `pdf-check-failed`, whose `check` can now be `links`. As before, the JSON names the check, never an address. There is no
new name of error and no new exit code.

### The code

| File | What changes |
|---|---|
| `src/core/cv/link.ts` | new: which addresses are accepted, and the one that the text of a contact gives |
| `src/core/cv/format.ts` | the field `url`, and so `schemas/cv-1.json` |
| `src/core/cv/html.ts`, `page.ts` | the element, its class, its style, and the list of the links written |
| `src/core/pdf.ts`, `src/adapters/pdf.ts` | the addresses that a PDF holds, as they are written in it |
| `src/core/cv/pdf-check.ts` | the check `links` |
| `src/core/cv/example.ts` | a link on the project and on the certificate of the invented person |
| `docs/CLI.md`, `src/messages/en.ts` | the new value of `check` |

There is no new dependency: `URL` is part of Node, and `pdfjs-dist` already reads the links.

## What the tests have to prove

- Each line of the two tables of addresses, with what is accepted and what is refused. `javascript:`, `data:` and `file:` are refused, also
  with capitals or a line break in their name.
- An address refused in `url` gives the path of its field, and its value appears nowhere.
- `url` wins over the text of a contact.
- The link is on the right text in the four sections, with and without the company or the school.
- A CV from before this iteration is still read, and its text does not change.
- With Chrome: the example has its links in the PDF, in their order, with a `Link` tag for each.
- With Chrome: a link on a title that goes over two lines, with bold in it, passes the checks.
- With Chrome: the same CV with and without links gives the same places for its texts and the same extracted text.
- A PDF that lacks a link, has one more, has another address, or has them in another order is refused.
- An address that holds quotes, `&` or tags stays an address, and adds nothing to the page.

## What can go wrong

| Situation | What happens |
|---|---|
| The address is wrong but well written | the PDF is made, and the link leads nowhere. The person clicks on it in the preview |
| The text of a contact looks like an address and is not one, such as a name with a dot | it has a link. Writing another text, or the right `url`, is the way out |
| Two texts that follow each other lead to the same address | they count as one link in the check. A PDF that lost one of the two would pass |
| An older copy of the tool reads a CV with a `url` | `cv-invalid`, with the path of the field |
| A program that reads PDF files asks before it opens a link | nothing to do: it protects its user |

## The risks

- **Nothing shows that a title is a link**: a reader may never click on it. It is the choice of the owner. A theme can change it.
- **Chrome decides how it writes a link.** The check refuses a PDF whose addresses changed, so a new version of Chrome could stop the
  exports rather than let a wrong link through.
- **The zone of a link is not checked**: only its address is. A theme that moves a text moves its zone too, because both come from the
  same element.
- **A filter of email may distrust a PDF that holds links.** It was not measured. A CV without `url` whose contacts are not whole
  addresses has none.

## Open questions

None.
