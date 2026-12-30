---
title: Describe the content of a CV
order: 2
issue: 34
github:
  state: closed
  pr: 45
  merged_at: 2026-12-30T16:34:38Z
  synced_at: 2026-12-30T19:40:46.973Z
---

# Describe the content of a CV

Every other part of the engine works on the content of a CV. This task gives its format, version 1: what a file may hold, what is refused
and how the error names the field, how an older file is brought up to date, and the JSON schema that helps to write one. It is a logic
without I/O: no command uses it yet.

It also brings `zod` 4.6.7, the first dependency at run time
([decision 004](../../../../app/decisions/004-the-first-dependencies-at-run-time.md)), and an ESLint rule that lets the core import no
other package.

**Files**

- Create: `src/core/result.ts`, `src/core/json.ts`, `src/core/cv/problems.ts`, `src/core/cv/name.ts`, `src/core/cv/format.ts`,
  `src/core/cv/migrations.ts`, `src/core/cv/read-cv.ts`, `src/core/cv/example.ts`
- Modify: `package.json`, `pnpm-lock.yaml`, `eslint.config.js`, `docs/ARCHITECTURE.md`
- Test: `src/core/cv/name.test.ts`, `src/core/cv/read-cv.test.ts`, `src/core/cv/migrations.test.ts`

**Interfaces**

- Consumes: nothing from an earlier task.
- Produces:
  - `Result<T, P>`, with `succeed(value)` and `fail(problem)`
  - `parseJson(content): unknown`, `fieldsOf(error): string[]` and `fieldPath(path): string`, in `src/core/json.ts`
  - `CvProblem`, a union whose `name` is the name of an error: `cv-unreadable`, `cv-version-newer`, `cv-invalid` with its `fields`
  - `isName(text: string): boolean`, for the names of CVs and of themes
  - `Cv`, `Section`, `Text`, `ContactType`, `contactTypes`, `cvFormat`, `cvSchema(): string`
  - `currentVersion`, `migrations`, `migrate(cv, steps)`
  - `readCv(content: string): Result<Cv, CvProblem>`
  - `exampleCv: Cv`, the CV of an invented person, which holds each kind of section

- [ ] **Add the dependency**

Its version is exact, and older than seven days.

```
pnpm add --save-exact zod@4.6.7
```

- [ ] **Write the failing test**

Create `src/core/cv/name.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { isName } from "./name.ts";

test("lowercase letters, digits and single hyphens make a name", () => {
  for (const name of ["cv", "fictional-workshop", "2026-web", "console"]) {
    assert.equal(isName(name), true, name);
  }
});

test("a name that could lead to another file is refused", () => {
  const refused = [
    "",
    "Workshop",
    "caf\u00e9",
    "a b",
    "a--b",
    "-a",
    "a-",
    "a.json",
    "../a",
    "a/b",
    "a\\b",
    "a\n",
    "a".repeat(61),
  ];
  for (const name of refused) assert.equal(isName(name), false, name);
});

test("a name that Windows keeps for itself is refused on every system", () => {
  for (const name of ["con", "nul", "aux", "prn", "com1", "lpt9"]) {
    assert.equal(isName(name), false, name);
  }
});
```

Create `src/core/cv/migrations.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentVersion,
  migrate,
  migrations,
  type Migration,
} from "./migrations.ts";

// Invented versions: "job" becomes "label" in version 2, and "tags" appears in version 3.
const steps: readonly Migration[] = [
  ({ job, ...cv }) => ({ ...cv, label: job }),
  (cv) => ({ ...cv, tags: [] }),
];

test("an old CV goes through each step, and its version follows", () => {
  const old = { version: 1, job: "Web developer" };
  assert.deepEqual(migrate(old, steps), {
    version: 3,
    label: "Web developer",
    tags: [],
  });
  assert.deepEqual(old, { version: 1, job: "Web developer" });
});

test("a CV starts at the step of its own version", () => {
  const cv = { version: 2, label: "Web developer", job: "kept" };
  assert.deepEqual(migrate(cv, steps), { ...cv, version: 3, tags: [] });
});

test("a CV of the current version is left as it is", () => {
  const cv = { version: 3, label: "Web developer" };
  assert.deepEqual(migrate(cv, steps), cv);
});

test("a CV of a newer version is refused", () => {
  assert.equal(migrate({ version: 4 }, steps), null);
});

test("a version that is not one is left to the format, which refuses it", () => {
  for (const version of [undefined, 0, 1.5, "1"]) {
    assert.deepEqual(migrate({ version }, steps), { version });
  }
});

test("there is one step for each past version", () => {
  assert.equal(migrations.length, currentVersion - 1);
});
```

Create `src/core/cv/read-cv.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { exampleCv } from "./example.ts";
import { cvFormat, cvSchema } from "./format.ts";
import { readCv } from "./read-cv.ts";

/** What the example becomes once one of its parts is replaced. */
function exampleWith(change: object): string {
  return JSON.stringify({ ...exampleCv, ...change });
}

function basicsWith(change: object): string {
  return exampleWith({ basics: { ...exampleCv.basics, ...change } });
}

function invalidFields(content: string): readonly string[] {
  const result = readCv(content);
  assert.ok(!result.ok && result.problem.name === "cv-invalid");
  return result.problem.fields;
}

test("the example is read as it is written", () => {
  assert.deepEqual(readCv(JSON.stringify(exampleCv)), {
    ok: true,
    value: exampleCv,
  });
});

test("the example holds each kind of section", () => {
  assert.deepEqual(exampleCv.sections.map(({ type }) => type).toSorted(), [
    "certificates",
    "education",
    "interests",
    "languages",
    "other",
    "projects",
    "skills",
    "work",
  ]);
});

test("the mark that some editors put first in a file is accepted", () => {
  assert.equal(readCv(`\ufeff${JSON.stringify(exampleCv)}`).ok, true);
});

test("a file that is not JSON is unreadable", () => {
  assert.deepEqual(readCv('{ "version": 1, '), {
    ok: false,
    problem: { name: "cv-unreadable" },
  });
});

test("a file of a newer version is refused, whatever it holds", () => {
  assert.deepEqual(readCv('{ "version": 2, "unknown": true }'), {
    ok: false,
    problem: { name: "cv-version-newer" },
  });
});

const invalid: [string, string, string[]][] = [
  ["a list", "[]", ["(root)"]],
  ["a missing version", exampleWith({ version: undefined }), ["version"]],
  ["an unknown field", exampleWith({ colour: "red" }), ["colour"]],
  ["an unknown field inside", basicsWith({ age: 40 }), ["basics.age"]],
  ["an empty text", basicsWith({ label: "" }), ["basics.label"]],
  ["a blank text", basicsWith({ label: " \n" }), ["basics.label"]],
  [
    "a contact of an unknown type",
    basicsWith({ contacts: [{ type: "fax", text: "none" }] }),
    ["basics.contacts[0].type"],
  ],
  [
    "a text with an unknown mark",
    basicsWith({ summary: { title: "Profile", text: [{ html: "<b>" }] } }),
    ["basics.summary.text"],
  ],
  [
    "a text that only holds line breaks",
    basicsWith({ summary: { title: "Profile", text: [{ break: true }] } }),
    ["basics.summary.text"],
  ],
  [
    "a wrong month",
    exampleWith({
      sections: [
        {
          type: "work",
          title: "Experience",
          items: [{ position: "Developer", startDate: "2023-13" }],
        },
      ],
    }),
    ["sections[0].items[0].startDate"],
  ],
  [
    "a date in a section that has none",
    exampleWith({
      sections: [
        {
          type: "interests",
          title: "Interests",
          items: [{ name: "Chess", dates: "2020" }],
        },
      ],
    }),
    ["sections[0].items[0].dates"],
  ],
  [
    "an unknown section",
    exampleWith({ sections: [{ type: "hobbies", title: "Hobbies" }] }),
    ["sections[0].type"],
  ],
  [
    "a section that appears twice",
    exampleWith({
      sections: ["One", "Two"].map((title) => ({
        type: "other",
        title,
        lines: ["A line"],
      })),
    }),
    ["sections[1].type"],
  ],
  ["a theme that leaves its folder", exampleWith({ theme: "../x" }), ["theme"]],
  ["a scale of zero", exampleWith({ scale: 0 }), ["scale"]],
];

for (const [title, content, fields] of invalid) {
  test(`${title} is refused, by the path of its field`, () => {
    assert.deepEqual(invalidFields(content), fields);
  });
}

test("control characters are removed, and a line break in a string is a space", () => {
  const result = readCv(
    basicsWith({ label: "Web\u0000 dev\u001beloper\nhere" }),
  );
  assert.ok(result.ok);
  assert.equal(result.value.basics.label, "Web developer here");
});

test("a CV of today is still read once a later version adds a section", () => {
  // An invented version 2, with one more kind of section.
  const talks = z.strictObject({ type: z.literal("talks"), title: z.string() });
  const { sections } = cvFormat.shape;
  const nextFormat = cvFormat.extend({
    version: z.literal(2),
    sections: z.array(z.union([sections.element, talks])),
  });
  const result = readCv(JSON.stringify(exampleCv), {
    format: nextFormat,
    steps: [(cv) => cv],
  });
  assert.deepEqual(result, { ok: true, value: { ...exampleCv, version: 2 } });
});

test("the JSON schema describes the same format", () => {
  const schema = JSON.parse(cvSchema()) as Record<string, unknown>;
  assert.match(String(schema["$schema"]), /^https:\/\/json-schema\.org\//);
  assert.equal(schema["additionalProperties"], false);
  assert.deepEqual(
    Object.keys(schema["properties"] as object),
    Object.keys(cvFormat.shape),
  );
  // What has a default value may be left out.
  assert.deepEqual(schema["required"], [
    "version",
    "language",
    "basics",
    "sections",
  ]);
});
```

- [ ] **Run it to verify it fails**

```
node --test "src/core/cv/*.test.ts"
```

Expected: the three files fail with `ERR_MODULE_NOT_FOUND`.

- [ ] **Write the implementation**

Create `src/core/result.ts`:

```ts
/** What a step of the logic gives: its value, or the problem that stopped it. */
export type Result<T, P> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly problem: P };

export function succeed<T>(value: T): { ok: true; value: T } {
  return { ok: true, value };
}

export function fail<P>(problem: P): { ok: false; problem: P } {
  return { ok: false, problem };
}
```

Create `src/core/cv/problems.ts`:

```ts
/** What can be wrong with a CV. A problem names fields, never what they hold. */
export type CvProblem =
  | { readonly name: "cv-unreadable" }
  | { readonly name: "cv-version-newer" }
  | { readonly name: "cv-invalid"; readonly fields: readonly string[] };
```

Create `src/core/cv/name.ts`:

```ts
const longest = 60;

// Windows opens a device instead of a file under these names, even with an extension.
const keptByWindows = /^(?:con|prn|aux|nul|com\d|lpt\d)$/u;

/** Whether a CV or a theme can bear this name, which becomes the one of a file on every system. */
export function isName(text: string): boolean {
  return (
    text.length <= longest &&
    /^[a-z\d]+(?:-[a-z\d]+)*$/u.test(text) &&
    !keptByWindows.test(text)
  );
}
```

Create `src/core/cv/migrations.ts`:

```ts
type Json = Record<string, unknown>;

/** Turns a CV of one version into the next one, without changing what it receives. */
export type Migration = (cv: Json) => Json;

export const currentVersion = 1;

/** The first one turns version 1 into version 2, and so on. There is no past version yet. */
export const migrations: readonly Migration[] = [];

/** The CV in the last version, or null when it comes from a newer tool. */
export function migrate(
  cv: Json,
  steps: readonly Migration[] = migrations,
): Json | null {
  const version = cv["version"];
  // The format refuses what is not a version.
  if (!isVersion(version)) return cv;
  if (version > steps.length + 1) return null;
  let current = cv;
  steps.slice(version - 1).forEach((step, index) => {
    current = { ...step(current), version: version + index + 1 };
  });
  return current;
}

function isVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}
```

Create `src/core/cv/format.ts`:

```ts
import { z } from "zod";
import { currentVersion } from "./migrations.ts";
import { isName } from "./name.ts";

/** Each type has its icon in a theme. */
export const contactTypes = [
  "email",
  "phone",
  "location",
  "url",
  "github",
  "linkedin",
] as const;

export type ContactType = (typeof contactTypes)[number];

/** A line break or a tab in a string is a space: a real break is written { "break": true }. */
function clean(text: string): string {
  return text.replace(/[\t\n\r]+/gu, " ").replace(/\p{Cc}/gu, "");
}

const cleanString = z.string().overwrite(clean);
const plain = cleanString.regex(/\S/u);
const name = z.string().refine(isName);

const piece = z.union([
  cleanString.min(1),
  z.strictObject({ bold: plain }),
  z.strictObject({ break: z.literal(true) }),
]);

const text = z.union([
  plain,
  z
    .array(piece)
    .refine((pieces) =>
      pieces.some((it) =>
        typeof it === "string" ? it.trim() !== "" : "bold" in it,
      ),
    ),
]);

/** What a person reads: a string, or strings mixed with bold ones and line breaks. */
export type Text = z.output<typeof text>;

const texts = z.array(text).min(1);

const month = z.string().regex(/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/u);

const dated = {
  /** What the reader sees. The two others are for the machine. */
  dates: plain.optional(),
  startDate: month.optional(),
  endDate: month.optional(),
};

function section<T extends string, I extends z.ZodRawShape>(type: T, item: I) {
  return z.strictObject({
    type: z.literal(type),
    title: plain,
    items: z.array(z.strictObject(item)).min(1),
  });
}

const anySection = z.discriminatedUnion("type", [
  section("skills", { name: text, keywords: texts.optional() }),
  section("work", {
    ...dated,
    position: text,
    name: text.optional(),
    location: text.optional(),
    highlights: texts.optional(),
  }),
  section("projects", {
    ...dated,
    name: text,
    description: text.optional(),
    highlights: texts.optional(),
  }),
  section("education", {
    ...dated,
    studyType: text,
    institution: text.optional(),
    lines: texts.optional(),
    column: z.literal([1, 2]).optional(),
  }),
  section("certificates", { ...dated, name: text, issuer: text.optional() }),
  section("languages", { language: text, fluency: text.optional() }),
  section("interests", { name: text }),
  z.strictObject({ type: z.literal("other"), title: plain, lines: texts }),
]);

/** Version 1 of the format, with the names of JSON Resume where they mean the same thing. */
export const cvFormat = z.strictObject({
  $schema: z.string().optional(),
  version: z.literal(currentVersion),
  language: z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/u),
  theme: name.default("default"),
  scale: z.number().min(0.5).max(1.5).default(1),
  from: name.optional(),
  basics: z.strictObject({
    firstName: plain,
    lastName: plain,
    label: plain,
    contactsTitle: plain.optional(),
    contacts: z.array(z.strictObject({ type: z.enum(contactTypes), text })),
    summary: z.strictObject({ title: plain, text }).optional(),
  }),
  sections: z.array(anySection).superRefine((sections, context) => {
    sections.forEach(({ type }, index) => {
      if (sections.findIndex((it) => it.type === type) < index) {
        context.addIssue({ code: "custom", path: [index, "type"] });
      }
    });
  }),
});

export type Cv = z.output<typeof cvFormat>;
export type Section = Cv["sections"][number];

/** The same format for an editor of text, which then helps to write a CV. */
export function cvSchema(): string {
  const schema = z.toJSONSchema(cvFormat, { io: "input", reused: "ref" });
  return `${JSON.stringify(schema, null, 2)}\n`;
}
```

Create `src/core/json.ts`:

```ts
import type { z } from "zod";

/** The value of a JSON text, or undefined. Some editors put a mark first in a file: it is skipped. */
export function parseJson(content: string): unknown {
  try {
    return JSON.parse(content.replace(/^\ufeff/u, ""));
  } catch {
    return undefined;
  }
}

/** The path of each wrong field. What it holds may be somebody's data: it stays out. */
export function fieldsOf(error: z.ZodError): string[] {
  const paths = error.issues.flatMap((issue) =>
    issue.code === "unrecognized_keys"
      ? issue.keys.map((key) => [...issue.path, key])
      : [issue.path],
  );
  return [...new Set(paths.map(fieldPath))];
}

export function fieldPath(path: readonly PropertyKey[]): string {
  const text = path
    .map((key) =>
      typeof key === "number" ? `[${String(key)}]` : `.${String(key)}`,
    )
    .join("");
  return text === "" ? "(root)" : text.replace(/^\./u, "");
}
```

Create `src/core/cv/read-cv.ts`:

```ts
import type { z } from "zod";
import { fieldsOf, parseJson } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import { cvFormat, type Cv } from "./format.ts";
import { migrate, migrations, type Migration } from "./migrations.ts";
import type { CvProblem } from "./problems.ts";

interface Version<T> {
  readonly format: z.ZodType<T>;
  readonly steps: readonly Migration[];
}

/** Reads the text of a file. An older version is migrated in memory: the file is left as it is. */
export function readCv(content: string): Result<Cv, CvProblem>;
export function readCv<T>(
  content: string,
  version: Version<T>,
): Result<T, CvProblem>;
export function readCv(
  content: string,
  version: Version<unknown> = { format: cvFormat, steps: migrations },
): Result<unknown, CvProblem> {
  const json = parseJson(content);
  if (json === undefined) return fail({ name: "cv-unreadable" });
  const cv = isObject(json) ? migrate(json, version.steps) : json;
  if (cv === null && json !== null) return fail({ name: "cv-version-newer" });
  const { success, data, error } = version.format.safeParse(cv);
  return success
    ? succeed(data)
    : fail({ name: "cv-invalid", fields: fieldsOf(error) });
}

function isObject(json: unknown): json is Record<string, unknown> {
  return typeof json === "object" && json !== null && !Array.isArray(json);
}
```

Create `src/core/cv/example.ts`:

```ts
import type { Cv } from "./format.ts";

/** The CV of an invented person. `cv new` starts from it, so it shows each kind of section. */
export const exampleCv: Cv = {
  $schema: "../schemas/cv-1.json",
  version: 1,
  language: "en",
  theme: "default",
  scale: 1,
  basics: {
    firstName: "Camille",
    lastName: "EXEMPLE",
    label: "Web developer",
    contacts: [
      { type: "location", text: "Example City" },
      { type: "email", text: "camille@example.com" },
      { type: "url", text: "camille.example.com" },
    ],
    summary: {
      title: "Profile",
      text: "Six years on web applications, from the first sketch to production. At ease in a team, careful about tests, accessibility and security.",
    },
  },
  sections: [
    {
      type: "skills",
      title: "Skills",
      items: [
        { name: "Languages", keywords: ["TypeScript", "SQL", "HTML and CSS"] },
        { name: "Tools", keywords: ["Node.js", "PostgreSQL", "Git"] },
      ],
    },
    {
      type: "work",
      title: "Experience",
      items: [
        {
          dates: "2023 - 2026",
          startDate: "2023-04",
          endDate: "2026-09",
          position: "Full stack developer",
          name: "Fictional Workshop",
          location: "Example City",
          highlights: [
            [
              "Cut the build from ",
              { bold: "12 to 3 minutes" },
              { break: true },
              "on every branch",
            ],
            "Wrote the end-to-end tests of the customer area",
          ],
        },
        {
          dates: "2020 - 2023",
          startDate: "2020-09",
          endDate: "2023-03",
          position: "Web developer",
          name: "Imaginary Company",
          highlights: ["Fixed the accessibility of the public site"],
        },
      ],
    },
    {
      type: "projects",
      title: "Projects",
      items: [
        {
          dates: "2025",
          name: "Invented Atlas",
          description: "A map of places that do not exist",
          highlights: ["Read by three imaginary schools"],
        },
      ],
    },
    {
      type: "education",
      title: "Education",
      items: [
        {
          dates: "2020",
          studyType: "Bachelor's degree, web development",
          institution: "Invented University",
          lines: ["A final project on accessible forms"],
          column: 1,
        },
        {
          dates: "2017",
          studyType: "Secondary school diploma",
          institution: "Example High School",
          column: 2,
        },
      ],
    },
    {
      type: "certificates",
      title: "Certificates",
      items: [
        { dates: "2024", name: "Accessible web", issuer: "Example Institute" },
      ],
    },
    {
      type: "languages",
      title: "Languages",
      items: [
        { language: "French", fluency: "Native" },
        { language: "English", fluency: "Fluent" },
      ],
    },
    {
      type: "interests",
      title: "Interests",
      items: [{ name: "Hiking" }, { name: "Chess" }],
    },
    {
      type: "other",
      title: "Other",
      lines: ["Available within a month", "Driving licence"],
    },
  ],
};
```

In `eslint.config.js`, replace:

```js
      "no-restricted-imports": refuseImports(
        [
          "node:*",
          "!node:path",
          "**/adapters/**",
          "**/cli/**",
          "**/messages/**",
        ],
        "The core does no I/O: declare a port, and let an adapter implement it.",
      ),
```

with:

```js
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.{1,2}/|node:path$|zod$)",
              message:
                "The core does no I/O: declare a port, and let an adapter implement it.",
            },
            {
              group: ["**/adapters/**", "**/cli/**", "**/messages/**"],
              message: "The core knows no other folder.",
            },
          ],
        },
      ],
```

In `docs/ARCHITECTURE.md`, replace:

```md
| `src/core`          | the logic, the names of errors, and the ports: the interfaces it needs | the other folders, nor a module of Node except `node:path` |
```

with:

```md
| `src/core`          | the logic, the names of errors, and the ports: the interfaces it needs | the other folders, nor a package except `zod`, nor a module of Node except `node:path` |
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/cv/*.test.ts"
```

Then see the new rule at work. Add `import "playwright-core";` at the top of `src/core/cv/name.ts`, run the command below, which has to
refuse it, then remove the line.

```
pnpm exec eslint src/core/cv/name.ts
```

Last, put the format right (it widens the table of `docs/ARCHITECTURE.md`) and run every check:

```
pnpm run format
pnpm run check
```

- [ ] **Commit**

```
git add package.json pnpm-lock.yaml eslint.config.js docs/ARCHITECTURE.md src/core
```

```
git commit -m "Describe the content of a CV"
```
