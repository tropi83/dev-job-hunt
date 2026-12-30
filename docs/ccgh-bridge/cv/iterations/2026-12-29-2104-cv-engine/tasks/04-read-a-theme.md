---
title: Read a theme
order: 4
issue: 36
github:
  state: closed
  pr: 47
  merged_at: 2026-12-30T16:40:05Z
  synced_at: 2026-12-30T19:40:46.975Z
---

# Read a theme

A theme gives its look to a CV: a style sheet, fonts, icons and drawings, in a folder. It may come from anybody, so it must not be able to
add a text, to run something or to reach the Internet. This task reads the files of a theme and refuses what is not allowed. When it
refuses, it names the file and what it found there. No command uses it yet.

A theme holds:

```
theme.json       its version, its fonts, its drawings, and the area where the text may go
style.css
fonts/           .ttf or .otf files, named by theme.json
drawings/        .svg files, named by theme.json
icons/           email.svg, phone.svg, location.svg, url.svg, github.svg and linkedin.svg
```

**Files**

- Create: `src/core/theme/problems.ts`, `src/core/theme/style-sheet.ts`, `src/core/theme/drawing.ts`, `src/core/theme/font.ts`,
  `src/core/theme/manifest.ts`, `src/core/theme/theme.ts`, `src/testing/theme.ts`
- Modify: `src/core/disk.ts`, `src/adapters/disk.ts`, `src/testing/memory-disk.ts`
- Test: `src/core/theme/style-sheet.test.ts`, `src/core/theme/drawing.test.ts`, `src/core/theme/font.test.ts`,
  `src/core/theme/theme.test.ts`, `src/adapters/disk.test.ts`

**Interfaces**

- Consumes: `Result`, `succeed`, `fail`; `parseJson` and `fieldsOf` of `src/core/json.ts`; `ContactType` and `contactTypes` of `src/core/cv/format.ts`; `Section`; `Disk`; `memoryDisk`.
- Produces:
  - `ThemeFiles`, a map from the path of a file in the theme, written with `/`, to its bytes
  - `Theme`: `files`, `style`, `fonts` (`family`, `weight`, `bytes`, `postScriptName`, `characters`), `drawings` (`place`, `of`, `svg`),
    `icons` by type of contact, `area` (`left`, `right`, `top`, `bottom`)
  - `ThemeProblem`: `theme-not-found`, or `theme-invalid` with `file` and `refused`
  - `loadTheme(folder, disk): Promise<Result<Theme, ThemeProblem>>`, `readTheme(files): Result<Theme, ThemeProblem>`
  - `Disk.readFolder(path): Promise<ReadonlyMap<string, Uint8Array> | null>`
  - `inventedFont(options)` and `inventedTheme(changes)`, for the tests

- [ ] **Write the failing test**

Create `src/testing/theme.ts`:

```ts
import { contactTypes } from "../core/cv/format.ts";

const encoder = new TextEncoder();

/** The bytes of a font that only holds a name and a list of characters: enough to be read. */
export function inventedFont({
  name = "Invented-Regular",
  characters = "",
  format = 4,
}: {
  name?: string;
  characters?: string;
  format?: 4 | 12;
} = {}): Uint8Array {
  const codes = [
    ...new Set(Array.from(characters, (it) => it.codePointAt(0) ?? 0)),
  ].sort((a, b) => a - b);
  const table = format === 4 ? segments(codes) : groups(codes);
  // One table of characters, for Windows.
  const cmap = [...u16(0, 1, 3, format === 4 ? 1 : 10), ...u32(12), ...table];
  const letters = u16(...Array.from(name, (it) => it.charCodeAt(0)));
  const names = [
    ...u16(0, 1, 18),
    ...u16(3, 1, 0x409, 6, letters.length, 0),
    ...letters,
  ];
  const start = 12 + 2 * 16;
  return new Uint8Array([
    ...u32(0x00010000),
    ...u16(2, 0, 0, 0),
    ...[...encoder.encode("cmap"), ...u32(0, start, cmap.length)],
    ...[
      ...encoder.encode("name"),
      ...u32(0, start + cmap.length, names.length),
    ],
    ...cmap,
    ...names,
  ]);
}

function segments(codes: readonly number[]): number[] {
  const all = [...codes, 0xffff];
  const count = all.length;
  return [
    ...u16(4, 16 + 8 * count, 0, 2 * count, 0, 0, 0),
    ...u16(...all),
    ...u16(0),
    ...u16(...all),
    // The glyph of each character is 1, and the last segment gives the missing glyph, 0.
    ...u16(...codes.map((code) => (1 - code) & 0xffff), 1),
    ...u16(...all.map(() => 0)),
  ];
}

function groups(codes: readonly number[]): number[] {
  return [
    ...u16(12, 0),
    ...u32(16 + 12 * codes.length, 0, codes.length),
    ...codes.flatMap((code) => u32(code, code, 1)),
  ];
}

function u16(...values: readonly number[]): number[] {
  return values.flatMap((it) => [(it >>> 8) & 0xff, it & 0xff]);
}

function u32(...values: readonly number[]): number[] {
  return values.flatMap((it) => u16(it >>> 16, it & 0xffff));
}

const drawing = '<svg viewBox="0 0 24 24"><path d="M3 7h9"/></svg>';

export const inventedManifest = {
  version: 1,
  fonts: [{ family: "Invented", weight: 400, file: "fonts/regular.ttf" }],
  drawings: [
    { place: "page", file: "drawings/page.svg" },
    { place: "title", of: ["work"], file: "drawings/title.svg" },
  ],
  area: { left: 40, right: 555, top: 30, bottom: [[0, 800]] },
};

/** The files of a small theme that is accepted. A change replaces a file, and null removes it. */
export function inventedTheme(
  changes: Readonly<Record<string, string | Uint8Array | null>> = {},
): Map<string, Uint8Array> {
  const files: Record<string, string | Uint8Array | null> = {
    "theme.json": JSON.stringify(inventedManifest),
    "style.css": ".cv { color: navy }",
    "fonts/regular.ttf": inventedFont({ characters: "abc" }),
    "drawings/page.svg": drawing,
    "drawings/title.svg": drawing,
    ...Object.fromEntries(
      contactTypes.map((type) => [`icons/${type}.svg`, drawing]),
    ),
    ...changes,
  };
  return new Map(
    Object.entries(files).flatMap(([path, content]) => {
      if (content === null) return [];
      return [
        [path, typeof content === "string" ? encoder.encode(content) : content],
      ];
    }),
  );
}
```

Create `src/core/theme/style-sheet.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { findRefused } from "./style-sheet.ts";

const refused: [string, string][] = [
  ['.cv::before { content: "Hired" }', "content"],
  [".cv::before { CONTENT : attr(class) }", "content"],
  [".cv::before { content/**/: counter(x) }", "content"],
  ['.cv::before { content: "" "Hired" }', "content"],
  ['.cv::before { content: "";content:"Hired" }', "content"],
  [".cv { background: url(https://example.com/a.png) }", "url("],
  [".cv { background: URL( 'a.png' ) }", "url("],
  [".cv { background: image-set('a.png' 1x) }", "image-set("],
  [".cv { background: -webkit-image-set('a.png' 1x) }", "image-set("],
  ["@import 'https://example.com/a.css';", "@import"],
  ["@font-face { font-family: Other }", "@font-face"],
  [".cv { background: \\75rl(a.png) }", "\\"],
  ["</style><script>", "</style"],
  ["</STYLE >", "</style"],
];

for (const [css, found] of refused) {
  test(`refused: ${css}`, () => {
    assert.equal(findRefused(css), found);
  });
}

test("a string cannot pass for a comment, to hide what follows", () => {
  const hidden = "background: url(a.png);";
  for (const css of [
    `.a { quotes: "/*"; ${hidden} quotes: "*/" }`,
    `.a { quotes: '/*'; ${hidden} quotes: '*/' }`,
    `.a { quotes: "/*\n; ${hidden} /* */ }`,
    `.a { quotes: "\\"/*"; ${hidden} quotes: "*/" }`,
  ]) {
    assert.notEqual(findRefused(css), null, css);
  }
});

const accepted = [
  '.cv::before { content: ""; width: 3pt }',
  ".cv::before { content: '' !important }",
  ".cv::after { content: none }",
  ".cv { align-content: center; justify-content: center }",
  ".cv { font-size: calc(9pt * var(--cv-scale)) }",
  "/* url(a.png), @import and content: 'x' in a comment */ .cv { color: red }",
];

for (const css of accepted) {
  test(`accepted: ${css}`, () => {
    assert.equal(findRefused(css), null);
  });
}
```

Create `src/core/theme/drawing.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { readDrawing } from "./drawing.ts";

const wave = `<?xml version="1.0" encoding="UTF-8"?>
<!-- A drawing, with a <text> in its comment. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox='0 0 595 842'>
  <defs>
    <linearGradient id="sea"><stop offset="0" stop-color="#123"/></linearGradient>
  </defs>
  <path fill="url(#sea)" d="M0 0h595v80z" />
</svg>
`;

test("shapes are kept, and hidden from what reads the page", () => {
  const result = readDrawing(wave);
  assert.ok(result.ok);
  assert.deepEqual(result.value.ids, ["sea"]);
  assert.equal(
    result.value.svg,
    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842">' +
      '<defs><linearGradient id="sea"><stop offset="0" stop-color="#123"></stop></linearGradient></defs>' +
      '<path fill="url(#sea)" d="M0 0h595v80z"></path></svg>',
  );
});

const inside = (content: string) => `<svg viewBox="0 0 9 9">${content}</svg>`;

const refused: [string, string, string][] = [
  ["a text", inside("<text>Hired</text>"), "<text>"],
  ["words between the shapes", inside("<g>Hired</g>"), "Hired"],
  ["an image", inside('<image href="a.png"/>'), "<image>"],
  ["a link", inside('<a href="https://example.com"></a>'), "<a>"],
  ["a script", inside("<script>run()</script>"), "<script>"],
  ["a style", inside("<style>path{}</style>"), "<style>"],
  ["something from elsewhere", inside('<use href="#a"/>'), "<use>"],
  ["HTML", inside("<foreignObject></foreignObject>"), "<foreignObject>"],
  ["the attribute of a style", inside('<path style="x"/>'), "style"],
  ["an event", inside('<path onload="run()"/>'), "onload"],
  [
    "a filling from the Internet",
    inside('<path fill="url(https://example.com/a)"/>'),
    "fill",
  ],
  ["a disguise", inside('<path fill="u\\72l(a)"/>'), "fill"],
  ["an entity", inside('<path fill="&#117;rl(a)"/>'), "fill"],
  ["a tag that closes too much", "<svg></svg></div>", "</div>"],
  ["a tag that is not closed", "<svg><g></svg>", "</svg>"],
  ["a drawing cut in the middle", "<svg><g>", "<g>"],
  ["two drawings", "<svg></svg><svg></svg>", "<svg>"],
  ["something else than a drawing", "<path/>", "<path>"],
  ["a definition of entities", "<!DOCTYPE svg><svg></svg>", "<!DOCTYPE svg>"],
  ["an empty file", "", "(empty)"],
];

for (const [title, svg, found] of refused) {
  test(`${title} is refused`, () => {
    assert.deepEqual(readDrawing(svg), { ok: false, problem: found });
  });
}

test("a very long file is read at once", { timeout: 2000 }, () => {
  const shapes = '<path d="M0 0h9"/>'.repeat(20_000);
  assert.equal(readDrawing(inside(shapes)).ok, true);
  assert.equal(readDrawing(`<svg ${"a ".repeat(200_000)}`).ok, false);
});
```

Create `src/core/theme/font.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { inventedFont } from "../../testing/theme.ts";
import { readFont } from "./font.ts";

for (const format of [4, 12] as const) {
  test(`the name and the characters are read, in a table of format ${String(format)}`, () => {
    const characters = "Za\u00e9\u20ac";
    const font = readFont(inventedFont({ characters, format }));
    assert.equal(font?.postScriptName, "Invented-Regular");
    assert.deepEqual([...font.characters], [0x5a, 0x61, 0xe9, 0x20ac]);
  });
}

test("a character beyond the first 65,536 is read", () => {
  const font = readFont(inventedFont({ characters: "\u{1f600}", format: 12 }));
  assert.deepEqual([...(font?.characters ?? [])], [0x1f600]);
});

test("what is not a font gives nothing", () => {
  const whole = inventedFont({ characters: "abc" });
  const files = [
    new Uint8Array(),
    new TextEncoder().encode("wOF2, a compressed font"),
    whole.slice(0, 60),
    new Uint8Array(200),
  ];
  for (const bytes of files) assert.equal(readFont(bytes), null);
});
```

Create `src/core/theme/theme.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../testing/memory-disk.ts";
import {
  inventedFont,
  inventedManifest,
  inventedTheme,
} from "../../testing/theme.ts";
import { loadTheme, readTheme } from "./theme.ts";

test("a theme is read whole", () => {
  const files = inventedTheme();
  const result = readTheme(files);
  assert.ok(result.ok);
  const { style, fonts, drawings, icons, area } = result.value;
  assert.equal(result.value.files, files);
  assert.equal(style, ".cv { color: navy }");
  assert.deepEqual(
    fonts.map(({ family, weight, postScriptName, characters }) => [
      family,
      weight,
      postScriptName,
      characters.size,
    ]),
    [["Invented", 400, "Invented-Regular", 3]],
  );
  assert.deepEqual(
    drawings.map(({ place, of }) => [place, of]),
    [
      ["page", null],
      ["title", ["work"]],
    ],
  );
  assert.match(icons.email, /^<svg aria-hidden="true"/);
  assert.deepEqual(area, inventedManifest.area);
});

function manifestWith(change: object) {
  return {
    "theme.json": JSON.stringify({ ...inventedManifest, ...change }),
  };
}

const withId = '<svg><path id="wave" d="M0 0"/></svg>';
const area = inventedManifest.area;

const refused: [
  string,
  Parameters<typeof inventedTheme>[0],
  string,
  string | null,
][] = [
  ["a missing manifest", { "theme.json": null }, "theme.json", null],
  ["a manifest that is not JSON", { "theme.json": "{" }, "theme.json", null],
  ["a newer version", manifestWith({ version: 2 }), "theme.json", "version"],
  ["an unknown field", manifestWith({ script: "" }), "theme.json", "script"],
  [
    "a family that leaves its string",
    manifestWith({
      fonts: [{ ...inventedManifest.fonts[0], family: 'a"; } b {' }],
    }),
    "theme.json",
    "fonts[0].family",
  ],
  [
    "an area without width",
    manifestWith({ area: { ...area, right: area.left } }),
    "theme.json",
    "area",
  ],
  [
    "a bottom edge that goes back",
    manifestWith({
      area: {
        ...area,
        bottom: [
          [100, 800],
          [0, 800],
        ],
      },
    }),
    "theme.json",
    "area.bottom",
  ],
  ["a missing style", { "style.css": null }, "style.css", null],
  ["a refused style", { "style.css": "@import 'a';" }, "style.css", "@import"],
  ["a missing font", { "fonts/regular.ttf": null }, "fonts/regular.ttf", null],
  ["a wrong font", { "fonts/regular.ttf": "no" }, "fonts/regular.ttf", null],
  [
    "a refused drawing",
    { "drawings/page.svg": "<svg><text>a</text></svg>" },
    "drawings/page.svg",
    "<text>",
  ],
  ["a missing icon", { "icons/github.svg": null }, "icons/github.svg", null],
  [
    "a name that two drawings share",
    { "drawings/page.svg": withId, "icons/url.svg": withId },
    "icons/url.svg",
    "id",
  ],
];

for (const [title, changes, file, found] of refused) {
  test(`${title} is refused, by its file`, () => {
    assert.deepEqual(readTheme(inventedTheme(changes)), {
      ok: false,
      problem: { name: "theme-invalid", file, refused: found },
    });
  });
}

test("a drawing may serve two places", () => {
  const drawings = [
    { place: "title", of: ["work"], file: "drawings/title.svg" },
    { place: "title", of: ["skills"], file: "drawings/title.svg" },
  ];
  const changes = manifestWith({ drawings });
  const files = inventedTheme({ ...changes, "drawings/title.svg": withId });
  assert.equal(readTheme(files).ok, true);
});

test("a theme is loaded from its folder", async () => {
  const disk = memoryDisk(
    Object.fromEntries(
      [...inventedTheme()].map(([path, bytes]) => [`/themes/a/${path}`, bytes]),
    ),
  );
  assert.equal((await loadTheme("/themes/a", disk)).ok, true);
  assert.deepEqual(await loadTheme("/themes/b", disk), {
    ok: false,
    problem: { name: "theme-not-found" },
  });
});

test("a theme may have several weights of one family", () => {
  const fonts = [
    { family: "Invented", weight: 400, file: "fonts/regular.ttf" },
    { family: "Invented", weight: 700, file: "fonts/bold.ttf" },
  ];
  const bold = inventedFont({ name: "Invented-Bold" });
  const files = inventedTheme({
    ...manifestWith({ fonts }),
    "fonts/bold.ttf": bold,
  });
  const result = readTheme(files);
  assert.ok(result.ok);
  assert.equal(result.value.fonts[1]?.bytes, files.get("fonts/bold.ttf"));
});
```

In `src/adapters/disk.test.ts`, add at the end:

```ts
test("a folder is read whole, with paths written the same way on every system", async (t) => {
  const path = folder(t);
  await disk.createFile(join(path, "theme.json"), "{}");
  await disk.createFile(join(path, "fonts", "a.ttf"), "font");
  const files = await disk.readFolder(path);
  assert.deepEqual([...(files?.keys() ?? [])], ["fonts/a.ttf", "theme.json"]);
  assert.equal(Buffer.from(files?.get("fonts/a.ttf") ?? []).toString(), "font");
  assert.equal(await disk.readFolder(join(path, "absent")), null);
  assert.equal(await disk.readFolder(join(path, "theme.json")), null);
});
```

- [ ] **Run it to verify it fails**

```
node --test "src/core/theme/*.test.ts" src/adapters/disk.test.ts
```

Expected: the four files of `src/core/theme` fail with `ERR_MODULE_NOT_FOUND`, and `disk.readFolder` is not a function.

- [ ] **Write the implementation**

In `src/core/disk.ts`, replace:

```ts
  readonly readText: (path: string) => Promise<string | null>;
```

with:

```ts
  readonly readText: (path: string) => Promise<string | null>;
  /** The files of a folder and of those inside, in the order of their paths, or null. */
  readonly readFolder: (
    path: string,
  ) => Promise<ReadonlyMap<string, Uint8Array> | null>;
```

In `src/adapters/disk.ts`, replace:

```ts
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
```

with:

```ts
import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
```

In `src/adapters/disk.ts`, replace:

```ts
  createFile: (path, content) =>
```

with:

```ts
  readFolder: (path) => orElse(["ENOENT", "ENOTDIR"], readFiles(path), null),
  createFile: (path, content) =>
```

In `src/adapters/disk.ts`, replace:

```ts
/** For their owner only. Windows ignores these rights, and gives those of the parent folder. */
```

with:

```ts
/** Links are left out: a folder only holds what is really in it. */
async function readFiles(folder: string): Promise<Map<string, Uint8Array>> {
  const entries = await readdir(folder, {
    recursive: true,
    withFileTypes: true,
  });
  const paths = entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => relative(folder, path).split(sep).join("/"))
    .sort();
  const contents = await Promise.all(
    paths.map(async (path): Promise<[string, Uint8Array]> => [
      path,
      await readFile(join(folder, path)),
    ]),
  );
  return new Map(contents);
}

/** For their owner only. Windows ignores these rights, and gives those of the parent folder. */
```

In `src/testing/memory-disk.ts`, replace:

```ts
    createFile: (path, content) => {
```

with:

```ts
    readFolder: (path) => {
      const inside = [...files]
        .filter(([it]) => it.startsWith(`${path}/`))
        .map(([it, content]): [string, Uint8Array] => [
          it.slice(path.length + 1),
          typeof content === "string"
            ? new TextEncoder().encode(content)
            : content,
        ]);
      return Promise.resolve(inside.length === 0 ? null : new Map(inside));
    },
    createFile: (path, content) => {
```

Create `src/core/theme/problems.ts`:

```ts
/** What can be wrong with a theme. */
export type ThemeProblem =
  | { readonly name: "theme-not-found" }
  | {
      readonly name: "theme-invalid";
      readonly file: string;
      /** What was refused in this file, or null when it is missing or cannot be read at all. */
      readonly refused: string | null;
    };
```

Create `src/core/theme/style-sheet.ts`:

```ts
// A string ends with its line, closed or not: what follows is read by Chrome too.
const stringOrComment =
  /"[^"\n\r\f]*(?:"|$|(?=[\n\r\f]))|'[^'\n\r\f]*(?:'|$|(?=[\n\r\f]))|\/\*[\s\S]*?(?:\*\/|$)/gu;

const refusedWords = [
  "\\", // It can write any of the others in disguise.
  "url(",
  "image-set(",
  "@import",
  "@font-face",
  "</style",
];

/**
 * What a style sheet may not hold, or null. A theme changes the look: it adds no text, and loads
 * nothing. It is a first barrier: the requests are blocked and the text of the PDF is compared too.
 */
export function findRefused(css: string): string | null {
  const code = css
    .replace(stringOrComment, (it) => (it.startsWith("/*") ? " " : it))
    .toLowerCase();
  const word = refusedWords.find((it) => code.includes(it));
  if (word !== undefined) return word;
  const contents = code.matchAll(/(?<![-\w])content\s*:([^;}]*)/gu);
  return [...contents].every(([, value = ""]) => addsNoText(value))
    ? null
    : "content";
}

/** An empty string draws a shape. */
function addsNoText(value: string): boolean {
  return /^\s*(?:""|''|none)\s*(?:!\s*important\s*)?$/u.test(value);
}
```

Create `src/core/theme/drawing.ts`:

```ts
import { fail, succeed, type Result } from "../result.ts";

export interface Shapes {
  /** Written again from what was read: nothing else can be in it. */
  readonly svg: string;
  readonly ids: readonly string[];
}

const allowedTags = new Set(
  (
    "svg g path rect circle ellipse line polyline polygon " +
    "defs clipPath linearGradient radialGradient stop"
  ).split(" "),
);

const allowedAttributes = new Set(
  (
    "xmlns viewBox preserveAspectRatio width height x y x1 x2 y1 y2 cx cy r rx ry fx fy d points " +
    "id class transform opacity fill fill-opacity fill-rule clip-path clip-rule clipPathUnits " +
    "stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit " +
    "stroke-dasharray stroke-dashoffset gradientUnits gradientTransform spreadMethod " +
    "offset stop-color stop-opacity"
  ).split(" "),
);

/** Reads an SVG file that only holds shapes. Otherwise, gives the first thing that is refused. */
export function readDrawing(file: string): Result<Shapes, string> {
  const source = file
    .replace(/^\ufeff?\s*<\?xml[^>]*\?>/u, "")
    .replace(/<!--[\s\S]*?-->/gu, "");
  const open: string[] = [];
  const ids: string[] = [];
  let svg = "";
  // Each token is a tag, or what stands between two tags.
  for (const [token] of source.matchAll(/<[^>]*>?|[^<]+/gu)) {
    if (token.trim() === "") continue;
    const tag = readTag(token);
    if (tag === null) return fail(token.trim());
    const isRoot = open.length === 0;
    if (tag.closes) {
      if (open.pop() !== tag.name) return fail(token);
      svg += `</${tag.name}>`;
      continue;
    }
    const isInPlace = isRoot
      ? tag.name === "svg" && svg === ""
      : tag.name !== "svg";
    if (!allowedTags.has(tag.name) || !isInPlace) return fail(`<${tag.name}>`);
    const attributes = isRoot
      ? [["aria-hidden", "true"] as const, ...tag.attributes]
      : tag.attributes;
    const wrong = tag.attributes.find((it) => !isAllowed(it));
    if (wrong !== undefined) return fail(wrong[0]);
    ids.push(
      ...tag.attributes
        .filter(([name]) => name === "id")
        .map(([, value]) => value),
    );
    const written = attributes.map(([name, value]) => ` ${name}="${value}"`);
    svg += `<${tag.name}${written.join("")}>`;
    if (tag.isEmpty) svg += `</${tag.name}>`;
    else open.push(tag.name);
  }
  const unclosed = open.at(-1);
  if (unclosed !== undefined) return fail(`<${unclosed}>`);
  return svg === "" ? fail("(empty)") : succeed({ svg, ids });
}

type Attribute = readonly [name: string, value: string];

interface Tag {
  readonly name: string;
  readonly closes: boolean;
  readonly isEmpty: boolean;
  readonly attributes: readonly Attribute[];
}

function readTag(token: string): Tag | null {
  const closing = /^<\/([A-Za-z]+)\s*>$/u.exec(token)?.[1];
  if (closing !== undefined) {
    return { name: closing, closes: true, isEmpty: false, attributes: [] };
  }
  const [, name, rest = "", slash] =
    /^<([A-Za-z]+)([^>]*?)(\/?)>$/u.exec(token) ?? [];
  if (name === undefined) return null;
  const pattern = /\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu;
  const attributes = [...rest.matchAll(pattern)].map(
    ([, key = "", double, single]): Attribute => [key, double ?? single ?? ""],
  );
  // Something that is not an attribute is left once they are all removed.
  if (rest.replace(pattern, "").trim() !== "") return null;
  return { name, closes: false, isEmpty: slash === "/", attributes };
}

/** A filling may name a gradient of the same drawing, and nothing else. */
function isAllowed([name, value]: Attribute): boolean {
  return (
    allowedAttributes.has(name) &&
    !/["&\\]/u.test(value) &&
    !/url\(/iu.test(value.replace(/url\(#[\w-]+\)/gu, ""))
  );
}
```

Create `src/core/theme/font.ts`:

```ts
export interface Font {
  /** The name that a PDF gives to the font. */
  readonly postScriptName: string;
  /** The code of each character that the font can draw. */
  readonly characters: ReadonlySet<number>;
}

const lastCharacter = 0x10ffff;

/** Reads a .ttf or .otf file, or gives null. A compressed font is not read. */
export function readFont(bytes: Uint8Array): Font | null {
  try {
    const file = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tables = readTables(file);
    const cmap = tables.get("cmap");
    const name = tables.get("name");
    if (cmap === undefined || name === undefined) return null;
    const postScriptName = readPostScriptName(file, name);
    const characters = readCharacters(file, cmap);
    if (postScriptName === null || characters === null) return null;
    return { postScriptName, characters };
  } catch (error) {
    // The file ends too early, or points outside of itself.
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** Where each table starts, by its name. */
function readTables(file: DataView): Map<string, number> {
  const count = file.getUint16(4);
  const tables = new Map<string, number>();
  for (let index = 0; index < count; index += 1) {
    const at = 12 + 16 * index;
    const letters = [0, 1, 2, 3].map((it) => file.getUint8(at + it));
    tables.set(String.fromCharCode(...letters), file.getUint32(at + 8));
  }
  return tables;
}

function readPostScriptName(file: DataView, table: number): string | null {
  const count = file.getUint16(table + 2);
  const texts = table + file.getUint16(table + 4);
  for (let index = 0; index < count; index += 1) {
    const at = table + 6 + 12 * index;
    const isForWindows = file.getUint16(at) === 3;
    if (!isForWindows || file.getUint16(at + 6) !== 6) continue;
    const length = file.getUint16(at + 8) / 2;
    const start = texts + file.getUint16(at + 10);
    return Array.from({ length }, (_, it) =>
      String.fromCharCode(file.getUint16(start + 2 * it)),
    ).join("");
  }
  return null;
}

function readCharacters(file: DataView, table: number): Set<number> | null {
  const count = file.getUint16(table + 2);
  const starts = Array.from(
    { length: count },
    (_, index) => table + file.getUint32(table + 8 + 8 * index),
  );
  // Format 12 holds every character, format 4 the first 65,536.
  const whole = starts.find((it) => file.getUint16(it) === 12);
  if (whole !== undefined) return readGroups(file, whole);
  const first = starts.find((it) => file.getUint16(it) === 4);
  return first === undefined ? null : readSegments(file, first);
}

function readGroups(file: DataView, table: number): Set<number> {
  const characters = new Set<number>();
  const count = file.getUint32(table + 12);
  for (let index = 0; index < count; index += 1) {
    const at = table + 16 + 12 * index;
    const [start, end] = [file.getUint32(at), file.getUint32(at + 4)];
    if (end > lastCharacter) throw new RangeError("Not a character");
    const glyph = file.getUint32(at + 8);
    for (let code = start; code <= end; code += 1) {
      if (glyph + code - start !== 0) characters.add(code);
    }
  }
  return characters;
}

function readSegments(file: DataView, table: number): Set<number> {
  const characters = new Set<number>();
  const size = file.getUint16(table + 6);
  for (let at = table + 14; at < table + 14 + size; at += 2) {
    const end = file.getUint16(at);
    const start = file.getUint16(at + size + 2);
    const delta = file.getUint16(at + 2 * size + 2);
    const offsetAt = at + 3 * size + 2;
    const offset = file.getUint16(offsetAt);
    for (let code = start; code <= end; code += 1) {
      const glyph =
        offset === 0
          ? code
          : file.getUint16(offsetAt + offset + 2 * (code - start));
      const isMissing = glyph === 0 && offset !== 0;
      if (!isMissing && ((glyph + delta) & 0xffff) !== 0) characters.add(code);
    }
  }
  return characters;
}
```

Create `src/core/theme/manifest.ts`:

```ts
import { z } from "zod";

const points = z.number().min(0).max(2000);

const titled = [
  "contacts",
  "summary",
  "skills",
  "work",
  "projects",
  "education",
  "certificates",
  "languages",
  "interests",
  "other",
] as const;

/** What bears a title on the page: each section, and the two parts above them. */
export type Titled = (typeof titled)[number];

const area = z
  .strictObject({
    left: points,
    right: points,
    top: points,
    bottom: z
      .array(z.tuple([points, points]))
      .min(1)
      .refine((edge) =>
        edge.every(([x], index) => x >= (edge[index - 1]?.[0] ?? 0)),
      ),
  })
  .refine(({ left, right }) => left < right);

/**
 * Where the text may go, in points of the page, from its top left corner. The bottom edge is a
 * list of points, from left to right, because a drawing is seldom flat.
 */
export type Area = z.output<typeof area>;

/** The content of theme.json. */
export const manifestFormat = z.strictObject({
  version: z.literal(1),
  fonts: z
    .array(
      z.strictObject({
        // It is written in a style sheet.
        family: z.string().regex(/^[\w-]+(?: [\w-]+)*$/u),
        weight: z.int().min(1).max(1000),
        file: z.string(),
      }),
    )
    .min(1),
  drawings: z.array(
    z.discriminatedUnion("place", [
      z.strictObject({ place: z.literal("page"), file: z.string() }),
      z.strictObject({
        place: z.literal("title"),
        /** The titles that receive the drawing. Without it, they all do. */
        of: z.array(z.enum(titled)).min(1).optional(),
        file: z.string(),
      }),
    ]),
  ),
  area,
});

export type Manifest = z.output<typeof manifestFormat>;
```

Create `src/core/theme/theme.ts`:

```ts
import { contactTypes, type ContactType } from "../cv/format.ts";
import type { Disk } from "../disk.ts";
import { fieldsOf, parseJson } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import { readDrawing } from "./drawing.ts";
import { readFont, type Font } from "./font.ts";
import {
  manifestFormat,
  type Area,
  type Manifest,
  type Titled,
} from "./manifest.ts";
import type { ThemeProblem } from "./problems.ts";
import { findRefused } from "./style-sheet.ts";

/** The bytes of each file, by its path in the theme, written with "/". */
export type ThemeFiles = ReadonlyMap<string, Uint8Array>;

export interface ThemeFont extends Font {
  readonly family: string;
  readonly weight: number;
  readonly bytes: Uint8Array;
}

export interface Drawing {
  readonly place: "page" | "title";
  /** The titles that receive it, or null for all of them. */
  readonly of: readonly Titled[] | null;
  readonly svg: string;
}

export interface Theme {
  readonly files: ThemeFiles;
  readonly style: string;
  readonly fonts: readonly ThemeFont[];
  readonly drawings: readonly Drawing[];
  readonly icons: Readonly<Record<ContactType, string>>;
  readonly area: Area;
}

type Reading<T> = Result<T, ThemeProblem>;

export async function loadTheme(
  folder: string,
  disk: Disk,
): Promise<Reading<Theme>> {
  const files = await disk.readFolder(folder);
  return files === null ? fail({ name: "theme-not-found" }) : readTheme(files);
}

export function readTheme(files: ThemeFiles): Reading<Theme> {
  const manifest = readManifest(files);
  if (!manifest.ok) return manifest;
  const style = readStyle(files);
  if (!style.ok) return style;
  const fonts = all(manifest.value.fonts.map((it) => readThemeFont(files, it)));
  if (!fonts.ok) return fonts;
  const shapes = readAllShapes(files, manifest.value);
  if (!shapes.ok) return shapes;
  const svg = (file: string) => shapes.value.get(file) ?? "";
  return succeed({
    files,
    style: style.value,
    fonts: fonts.value,
    drawings: manifest.value.drawings.map((it) => ({
      place: it.place,
      of: "of" in it ? (it.of ?? null) : null,
      svg: svg(it.file),
    })),
    icons: Object.fromEntries(
      contactTypes.map((type) => [type, svg(iconFile(type))]),
    ) as Record<ContactType, string>,
    area: manifest.value.area,
  });
}

function readManifest(files: ThemeFiles): Reading<Manifest> {
  const file = "theme.json";
  const json = parseJson(textOf(files, file) ?? "");
  if (json === undefined) return invalid(file);
  const { success, data, error } = manifestFormat.safeParse(json);
  return success ? succeed(data) : invalid(file, fieldsOf(error)[0]);
}

function readStyle(files: ThemeFiles): Reading<string> {
  const file = "style.css";
  const css = textOf(files, file);
  if (css === null) return invalid(file);
  const refused = findRefused(css);
  return refused === null ? succeed(css) : invalid(file, refused);
}

function readThemeFont(
  files: ThemeFiles,
  { family, weight, file }: Manifest["fonts"][number],
): Reading<ThemeFont> {
  const bytes = files.get(file);
  const font = bytes === undefined ? null : readFont(bytes);
  if (bytes === undefined || font === null) return invalid(file);
  return succeed({ ...font, family, weight, bytes });
}

/** The drawings and the icons, by file. An id that two of them share would mix their gradients. */
function readAllShapes(
  files: ThemeFiles,
  { drawings }: Manifest,
): Reading<Map<string, string>> {
  const svgs = new Map<string, string>();
  const seen = new Set<string>();
  const icons = contactTypes.map(iconFile);
  for (const file of new Set([...drawings.map((it) => it.file), ...icons])) {
    const source = textOf(files, file);
    if (source === null) return invalid(file);
    const shapes = readDrawing(source);
    if (!shapes.ok) return invalid(file, shapes.problem);
    const { svg, ids } = shapes.value;
    if (ids.some((id) => seen.has(id))) return invalid(file, "id");
    ids.forEach((id) => seen.add(id));
    svgs.set(file, svg);
  }
  return succeed(svgs);
}

function iconFile(type: ContactType): string {
  return `icons/${type}.svg`;
}

function textOf(files: ThemeFiles, file: string): string | null {
  const bytes = files.get(file);
  return bytes === undefined ? null : new TextDecoder().decode(bytes);
}

function invalid(
  file: string,
  refused: string | null = null,
): { ok: false; problem: ThemeProblem } {
  return fail({ name: "theme-invalid", file, refused });
}

/** Every value, or the first problem. */
function all<T>(results: readonly Reading<T>[]): Reading<T[]> {
  const values: T[] = [];
  for (const result of results) {
    if (!result.ok) return result;
    values.push(result.value);
  }
  return succeed(values);
}
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/**/*.test.ts" src/adapters/disk.test.ts
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add src
```

```
git commit -m "Read a theme"
```
