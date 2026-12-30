---
title: Bring the default theme
order: 6
issue: 38
github:
  state: closed
  pr: 49
  merged_at: 2026-12-30T16:45:56Z
  synced_at: 2026-12-30T19:40:46.974Z
---

# Bring the default theme

The repository brings one theme, `default`, so that the tool makes a CV without any design from its user. It is written again from the
mock-up that the owner chose on 2026-12-29, with nothing taken from its files: a navy banner, one column, dates on the right. It uses
Roboto Regular and Bold (OFL 1.1), and six icons of Tabler 3.61.0 (MIT).

The license of Tabler has to stay beside its icons, and it holds the first name of its author, with a letter that English does not have.
`check:language` accepts this one word in this one file.

**Files**

- Create: `themes/default/theme.json`, `themes/default/style.css`, `themes/default/drawings/page.svg`,
  `themes/default/drawings/title.svg`, `themes/default/fonts/README.md`
- Create, copied as they are: `themes/default/fonts/Roboto-Regular.ttf`, `themes/default/fonts/Roboto-Bold.ttf`,
  `themes/default/fonts/LICENSE`, `themes/default/icons/LICENSE`, and `email.svg`, `phone.svg`, `location.svg`, `url.svg`, `github.svg`,
  `linkedin.svg` in `themes/default/icons`
- Create: `src/testing/default-theme.ts`
- Modify: `tools/language/accents.ts`, `tools/language/main.ts`, `docs/ARCHITECTURE.md`, `README.md`
- Test: `src/core/theme/default-theme.test.ts`, `tools/language/accents.test.ts`

**Interfaces**

- Consumes: `loadTheme(folder, disk)`; `disk` of `src/adapters/disk.ts`; `writePage(cv, theme)`; `findUnsupported(texts, fonts)`;
  `exampleCv`; `findAccentedLines(text)` of `tools/language/accents.ts`.
- Produces: the folder `themes/default`; `loadDefaultTheme(): Promise<Theme>`, for the tests; `findAccentedLines(text, path)`.

- [ ] **Write the failing test**

Create `src/testing/default-theme.ts`:

```ts
import { fileURLToPath } from "node:url";
import { disk } from "../adapters/disk.ts";
import { loadTheme, type Theme } from "../core/theme/theme.ts";

export const defaultThemeFolder = fileURLToPath(
  new URL("../../themes/default", import.meta.url),
);

/** The theme of the repository, for the tests that need a real one. */
export async function loadDefaultTheme(): Promise<Theme> {
  const theme = await loadTheme(defaultThemeFolder, disk);
  if (!theme.ok) throw new Error(JSON.stringify(theme.problem));
  return theme.value;
}
```

Create `src/core/theme/default-theme.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadDefaultTheme } from "../../testing/default-theme.ts";
import { findUnsupported } from "../cv/characters.ts";
import { exampleCv } from "../cv/example.ts";
import { writePage } from "../cv/page.ts";

const theme = await loadDefaultTheme();

test("the default theme is accepted, with its two fonts", () => {
  assert.deepEqual(
    theme.fonts.map(({ postScriptName, weight }) => [postScriptName, weight]),
    [
      ["Roboto-Regular", 400],
      ["Roboto-Bold", 700],
    ],
  );
});

test("its fonts have the characters of the example, and those of French", () => {
  const { texts } = writePage(exampleCv, theme);
  const french =
    "\u00e0\u00e2\u00e6\u00e7\u00e9\u00e8\u00ea\u00eb\u00ee\u00ef\u00f4\u0153\u00f9\u00fb\u00fc\u00ff";
  const signs = "\u00ab\u00a0\u00bb\u2019\u2013\u2014\u2026\u2022\u20ac";
  const more = [
    { text: french + french.toUpperCase() + signs, field: "french" },
  ];
  assert.deepEqual(findUnsupported([...texts, ...more], theme.fonts), []);
});

test("each license is beside what it covers", () => {
  const textOf = (file: string) =>
    new TextDecoder().decode(theme.files.get(file));
  assert.match(textOf("fonts/LICENSE"), /SIL Open Font License, Version 1\.1/u);
  assert.match(textOf("icons/LICENSE"), /^MIT License\n\nCopyright \(c\)/u);
});
```

In `tools/language/accents.test.ts`, add at the end:

```ts
const license = "themes/default/icons/LICENSE";
const author = "Pawe\u0142";

test("the author of the icons is accepted in their license", () => {
  const line = `Copyright (c) 2020-2026 ${author} Kuna`;
  assert.deepEqual(findAccentedLines(line, license), []);
});

test("the same name is refused anywhere else", () => {
  for (const path of [null, "README.md", `other/${license}`]) {
    assert.deepEqual(findAccentedLines(author, path), [1], String(path));
  }
});

test("any other word with the same letter is refused in this license", () => {
  for (const word of ["Micha\u0142", `${author}s`, "\u0142"]) {
    assert.deepEqual(findAccentedLines(word, license), [1], word);
  }
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/theme/default-theme.test.ts tools/language/accents.test.ts
```

Expected: the theme is not found, and the name of the author is refused in the license of the icons.

- [ ] **Write the implementation**

First the files that are copied as they are. The two fonts and their license come from the earlier project of the owner, who approved it:
its folder is not named here. The icons and their license come from the version 3.61.0 of Tabler, in Git Bash:

```
mkdir -p themes/default/icons
tabler() { gh api "repos/tabler/tabler-icons/contents/$1?ref=v3.61.0" -H "Accept: application/vnd.github.raw"; }
tabler LICENSE > themes/default/icons/LICENSE
tabler icons/outline/mail.svg > themes/default/icons/email.svg
tabler icons/outline/phone.svg > themes/default/icons/phone.svg
tabler icons/outline/map-pin.svg > themes/default/icons/location.svg
tabler icons/outline/link.svg > themes/default/icons/url.svg
tabler icons/outline/brand-github.svg > themes/default/icons/github.svg
tabler icons/outline/brand-linkedin.svg > themes/default/icons/linkedin.svg
```

Then compare them with these fingerprints, read on 2026-12-30: `cd themes/default`, then `sha256sum --check` with this list.

```
849f73b807d10dd7d1a50a6c9079210e6a005b3db14ca751669bd84c507626ed  fonts/Roboto-Regular.ttf
2564124256bce5fd56348992853fcaeb14bee81ef97b6a97f02d6392eaa5934b  fonts/Roboto-Bold.ttf
061402327a96aadb0bfb694a960ed289ecd38d383e396243831ab81feb109c41  fonts/LICENSE
b740a1d46122672da62833e97f7e7c8a13fa85cbc7445b584b297cc00dde93db  icons/LICENSE
94ca7eed1a9b89c7d3345e7c62a622060a502645b4ae10b7ed160294583d3c33  icons/email.svg
1ba4d43069f269d4aedc71bd5887632ae08b17435d64f47f331b18c316ffeb37  icons/github.svg
9896ef7ec6eda6755029ccf967645f3f95fb2ae2c6a40f44a4e4c7f55d672ba2  icons/linkedin.svg
682a0c629579341afd218175d96489747a35bf0a75e3177616f819320cb69f67  icons/location.svg
4659f9041061912c6382c6fde8d2455105ce2f29145df862d81d22f3a73f83e6  icons/phone.svg
27e34930284da308ed31c4ddc9c14fc333db08be5b6c42bcbf99f77ec5bad626  icons/url.svg
```

Create `themes/default/fonts/README.md`:

```md
# The fonts of the default theme

Roboto Regular (400) and Roboto Bold (700), version 3.015, under the SIL Open Font License 1.1: see [LICENSE](LICENSE).

They were made from the variable font of [google/fonts](https://github.com/google/fonts/tree/main/ofl/roboto) with fontTools, at the
width 100, and only keep the Latin letters, the usual signs and the euro. The variable font itself is not used: Chrome writes it in
a PDF as a font of Type 3, which some recruiting software does not read well.
```

Create `themes/default/theme.json`:

```json
{
  "version": 1,
  "fonts": [
    { "family": "Roboto", "weight": 400, "file": "fonts/Roboto-Regular.ttf" },
    { "family": "Roboto", "weight": 700, "file": "fonts/Roboto-Bold.ttf" }
  ],
  "drawings": [
    { "place": "page", "file": "drawings/page.svg" },
    { "place": "title", "file": "drawings/title.svg" }
  ],
  "area": { "left": 42, "right": 554, "top": 28, "bottom": [[0, 818]] }
}
```

Create `themes/default/drawings/page.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297">
  <defs>
    <linearGradient id="page-bar" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#2563d6" />
      <stop offset="1" stop-color="#8fb6ff" />
    </linearGradient>
  </defs>
  <rect x="0" y="292" width="210" height="5" fill="#0a1d3f" />
  <rect x="0" y="292" width="210" height="1" fill="url(#page-bar)" />
</svg>
```

Create `themes/default/drawings/title.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 16">
  <defs>
    <linearGradient id="title-bar" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#2563d6" />
      <stop offset="1" stop-color="#8fb6ff" />
    </linearGradient>
  </defs>
  <rect width="60" height="16" rx="5" fill="url(#title-bar)" />
</svg>
```

Create `themes/default/style.css`:

```css
.cv {
  --navy: #0a1d3f;
  --blue: #2563d6;
  --sky: #8fb6ff;
  --chip: #eef3fc;
  --line: #dfe6f2;
  --ink: #1b2333;
  --muted: #5b6579;
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  align-content: start;
  column-gap: 7mm;
  padding: 0 15mm;
  background: #fff;
  color: var(--ink);
  font-family: Roboto;
  font-size: calc(9.3pt * var(--cv-scale));
  line-height: 1.38;
}

.cv-bold {
  font-weight: 700;
}

/* The banner */

.cv-header,
.cv-contacts {
  grid-column: 1 / -1;
  margin: 0 -15mm;
  padding: 0 15mm;
  background: var(--navy);
  color: #fff;
}

.cv-header {
  padding-top: 11mm;
  padding-bottom: 1px;
  overflow: hidden;
}

/* Two slanted bands. */
.cv-header::before,
.cv-header::after {
  content: "";
  position: absolute;
  top: 0;
  right: 38mm;
  width: 16mm;
  height: 100%;
  background: var(--sky);
  opacity: 0.16;
  transform: skewX(-25deg);
}

.cv-header::after {
  right: 14mm;
  width: 10mm;
  opacity: 0.1;
}

.cv-first-name,
.cv-last-name {
  display: block;
}

.cv-first-name {
  font-size: 15pt;
  font-weight: 400;
  line-height: 1.2;
}

.cv-last-name {
  font-size: 27pt;
  font-weight: 700;
  line-height: 1.15;
}

.cv-label {
  width: fit-content;
  margin-top: 3mm;
  padding: 1.2mm 3.5mm;
  border: 1px solid var(--sky);
  border-radius: 5mm;
  background: #18469b;
  font-size: 10.5pt;
  font-weight: 700;
}

.cv-contacts {
  margin-top: -1px;
  padding-top: 5mm;
  padding-bottom: 6mm;
  border-bottom: 2mm solid var(--blue);
}

.cv-contacts .cv-title {
  margin-top: 0;
  color: #fff;
}

.cv-contact-list {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5mm 6.5mm;
}

.cv-contact {
  display: flex;
  align-items: center;
  gap: 1.8mm;
}

.cv-icon {
  flex: none;
  width: 3.6mm;
  height: 3.6mm;
  color: var(--sky);
}

/* The sections */

.cv-section {
  grid-column: span 12;
}

.cv-certificates {
  grid-column: span 6;
}

.cv-languages,
.cv-interests {
  grid-column: span 3;
}

.cv-title {
  display: flex;
  align-items: center;
  gap: 3mm;
  margin: 4.4mm 0 2mm;
  padding-left: 9mm;
  color: var(--navy);
  font-size: 1.1em;
  font-weight: 700;
}

.cv-title::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--line);
}

.cv-drawing-title {
  inset: auto;
  left: 0;
  width: 6mm;
  height: 1.6mm;
}

.cv-item + .cv-item {
  margin-top: 1.8mm;
}

.cv-head {
  display: grid;
  grid-template-columns: auto auto auto 1fr auto;
  align-items: baseline;
}

.cv-item-title {
  color: var(--navy);
  font-size: 1.05em;
  font-weight: 700;
}

.cv-item-place,
.cv-item-location {
  color: var(--muted);
}

.cv-item-place::before,
.cv-item-location::before {
  content: "";
  display: inline-block;
  width: 0.7mm;
  height: 0.7mm;
  margin: 0 1.5mm;
  border-radius: 50%;
  background: var(--muted);
  vertical-align: middle;
}

/* On the right for the eye, and still first for what reads the page. */
.cv-dates {
  grid-row: 1;
  grid-column: 5;
  margin-left: 3mm;
  padding: 0.4mm 2.4mm;
  border-radius: 3mm;
  background: var(--chip);
  color: var(--blue);
  font-size: 0.88em;
  font-weight: 700;
}

.cv-lines {
  margin-top: 0.8mm;
}

.cv-lines .cv-line {
  margin-top: 0.4mm;
  padding-left: 4mm;
}

.cv-lines .cv-line::before {
  content: "";
  position: absolute;
  top: 0.55em;
  left: 0.4mm;
  width: 1.3mm;
  height: 1.3mm;
  border-radius: 50%;
  background: var(--blue);
}

.cv-work .cv-item {
  padding-left: 5mm;
  border-left: 0.5mm solid var(--sky);
}

.cv-columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7mm;
}

.cv-education .cv-head {
  display: block;
}

.cv-education .cv-head > * {
  display: block;
  width: fit-content;
  margin-left: 0;
}

.cv-education .cv-item-place::before {
  content: none;
}

/* The chips */

.cv-skills .cv-item {
  display: flex;
  align-items: baseline;
  gap: 3mm;
}

.cv-skills .cv-head {
  flex: none;
  width: 32mm;
}

.cv-keywords {
  display: flex;
  flex-wrap: wrap;
  gap: 1.2mm 1.8mm;
}

.cv-keyword {
  padding: 0.4mm 2.4mm;
  border-radius: 3mm;
  background: var(--chip);
}
```

In `tools/language/accents.ts`, replace:

```ts
/** The lines that hold a letter English does not have. French without accents is not seen. */
export function findAccentedLines(text: string): number[] {
  return text
    .split("\n")
    .flatMap((line, index) =>
      wordsOf(line).some(isAccented) ? [index + 1] : [],
    );
}
```

with:

```ts
/** A license has to show the name of its author, and is not ours to change. */
const acceptedInFile: ReadonlyMap<string, string> = new Map([
  ["themes/default/icons/LICENSE", "Pawe\u0142"],
]);

/** The lines that hold a letter English does not have. French without accents is not seen. */
export function findAccentedLines(
  text: string,
  path: string | null = null,
): number[] {
  const author = path === null ? undefined : acceptedInFile.get(path);
  const isRefused = (word: string) => isAccented(word) && word !== author;
  return text
    .split("\n")
    .flatMap((line, index) =>
      wordsOf(line).some(isRefused) ? [index + 1] : [],
    );
}
```

In `tools/language/main.ts`, replace:

```ts
    : findAccentedLines(content.toString("utf8"));
```

with:

```ts
    : findAccentedLines(content.toString("utf8"), path);
```

In `docs/ARCHITECTURE.md`, add before the row of `tools/guard`:

```md
| `themes/default` | the theme that the tool brings. It holds no code | |
```

In `docs/ARCHITECTURE.md`, replace:

```md
- **An error**: its name in `src/core/error-names.ts`. `tsc` and the tests then ask for its sentence, its scenario and its line in
```

with:

```md
- **A theme**: a folder like `themes/default`. The classes that its style sheet may use are listed in `src/core/cv/page.ts`, and what
  it may not hold in `src/core/theme`. It comes with the licenses of its fonts and of its icons.
- **An error**: its name in `src/core/error-names.ts`. `tsc` and the tests then ask for its sentence, its scenario and its line in
```

In `README.md`, replace:

```md
[MIT](LICENSE).
```

with:

```md
[MIT](LICENSE), except for two parts of the default theme, which keep their own license beside them: the
[Roboto](themes/default/fonts/LICENSE) fonts (OFL 1.1) and the [Tabler](themes/default/icons/LICENSE) icons (MIT).
```

- [ ] **Run the tests to verify they pass**

```
node --test src/core/theme/default-theme.test.ts tools/language/accents.test.ts
git add themes
pnpm run format
pnpm run check
```

`check:guard` and `check:language` only read the files that git knows: hence the `git add` before them.

- [ ] **Commit**

```
git add themes src tools/language docs/ARCHITECTURE.md README.md
```

```
git commit -m "Bring the default theme"
```
