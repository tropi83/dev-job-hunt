---
title: Make the CV of an application
order: 1
issue: 80
github:
  state: closed
  pr: 84
  merged_at: 2027-01-01T15:12:24Z
  synced_at: 2027-01-01T15:39:55.821Z
---

# Make the CV of an application

An application is a folder of the data folder whose `application.json` names a CV, an offer, and the changes of this CV for the offer. Only the
title, the profile and the skills can change: there is no place to write anything else, and a skill that the CV does not hold is refused.
`application preview` and `application export` make the PDF of the result with the engine that exists. The export also keeps the letter.

**Files**

- Create: `src/core/jobs/application.ts`, `src/core/jobs/adapt-cv.ts`, `src/core/jobs/make-application.ts`, `src/testing/application.ts`
- Modify: `src/core/cv/format.ts`, `src/core/cv/data-paths.ts`, `src/core/cv/make-cv.ts`, `src/core/cv/preview-cv.ts`,
  `src/core/cv/export-cv.ts`, `src/core/error-names.ts`, `src/cli/cv.ts`, `src/cli/run.ts`, `src/messages/en.ts`, `docs/CLI.md`
- Test: `src/core/jobs/application.test.ts`, `src/core/jobs/adapt-cv.test.ts`, `src/core/jobs/make-application.test.ts`,
  `src/cli/run.test.ts`

**Interfaces**

- Consumes: `loadCv(name, store)`, `isName(text)`, `parseJson(content)`, `fieldsOf(error)` and `fieldPath(path)` of `src/core`.
- Produces, in `src/core/jobs/application.ts`: the types `Application`, `Changes` and `ApplicationProblem`;
  `readApplication(content: string): Result<Application, ApplicationProblem>`;
  `loadApplication(name: string, store: CvStore): Promise<Result<Application, ApplicationProblem>>`.
- Produces, in `src/core/jobs/adapt-cv.ts`: `adaptCv(cv: Cv, changes: Changes): Result<Cv, UnknownSkills>`.
- Produces, in `src/core/cv/data-paths.ts`: `application(name)`, the path of `application.json`, and `letter(name)`.
- Produces, in `src/testing/application.ts`: `exampleApplication: Application`.
- Produces, in `src/cli/cv.ts`: `findCvAction(command, name): CvAction | null`, which replaces `isCvAction`.

- [ ] **Write the failing test**

Create `src/testing/application.ts`:

```ts
import type { Application } from "../core/jobs/application.ts";

/** An application of the invented person of `exampleCv`, whose CV is named "web". */
export const exampleApplication: Application = {
  version: 1,
  cv: "web",
  offer: {
    company: "Fictional Workshop",
    title: "Full stack developer",
    url: "https://jobs.example.com/42",
  },
  steps: [{ on: "2027-01-04", state: "prepared" }],
  changes: {
    label: "Full stack developer",
    summary: { title: "About me", text: "At ease with accessible forms." },
    skills: [{ name: "Tools", keywords: ["Git", "Node.js"] }],
  },
};
```

Create `src/core/jobs/application.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { dataPaths } from "../cv/data-paths.ts";
import { loadApplication, readApplication } from "./application.ts";

const { offer, steps, changes } = exampleApplication;

function fieldsRefusedIn(change: object): readonly string[] {
  const content = JSON.stringify({ ...exampleApplication, ...change });
  const result = readApplication(content);
  assert.ok(!result.ok);
  assert.ok(result.problem.name === "application-invalid");
  return result.problem.fields;
}

test("an application is read as it was written", () => {
  assert.deepEqual(readApplication(JSON.stringify(exampleApplication)), {
    ok: true,
    value: exampleApplication,
  });
});

test("an offer without an address, and a CV without a change, are accepted", () => {
  const { company, title } = offer;
  const simple = {
    ...exampleApplication,
    offer: { company, title },
    changes: {},
  };
  assert.ok(readApplication(JSON.stringify(simple)).ok);
});

test("only the title, the profile and the skills can change", () => {
  for (const field of ["sections", "work", "education", "contacts"]) {
    assert.deepEqual(
      fieldsRefusedIn({ changes: { ...changes, [field]: [] } }),
      [`changes.${field}`],
    );
  }
});

test("each wrong field is named", () => {
  const late = { on: "2027-01-05", state: "won" };
  const wrong: [object, string][] = [
    [{ version: 2 }, "version"],
    [{ cv: "../web" }, "cv"],
    [{ offer: { ...offer, company: " " } }, "offer.company"],
    [{ offer: { ...offer, url: "javascript:alert(1)" } }, "offer.url"],
    [{ steps: [] }, "steps"],
    [{ steps: [{ on: "2027-02-30", state: "sent" }] }, "steps[0].on"],
    [{ steps: [...steps, late] }, "steps[1].state"],
    [{ changes: { skills: [] } }, "changes.skills"],
    [{ changes: undefined }, "changes"],
  ];
  for (const [change, field] of wrong) {
    assert.deepEqual(fieldsRefusedIn(change), [field]);
  }
});

test("an application is looked for in its folder, under a name that is checked", async () => {
  const folder = "/data/applications";
  const disk = memoryDisk({
    [`${folder}/broken/application.json`]: "{",
    [`${folder}/only-an-offer/offer.md`]: "An offer",
  });
  const store = { disk, paths: dataPaths("/data", "linux") };
  const names = [];
  for (const name of ["../cvs", "absent", "only-an-offer", "broken"]) {
    const result = await loadApplication(name, store);
    names.push(result.ok ? null : result.problem.name);
  }
  assert.deepEqual(names, [
    "application-name-invalid",
    "application-not-found",
    "application-not-found",
    "application-unreadable",
  ]);
});
```

Create `src/core/jobs/adapt-cv.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { exampleCv } from "../cv/example.ts";
import type { Cv } from "../cv/format.ts";
import { adaptCv } from "./adapt-cv.ts";

const { label, summary, skills } = exampleApplication.changes;

function adapted(changes: Parameters<typeof adaptCv>[1]): Cv {
  const result = adaptCv(exampleCv, changes);
  assert.ok(result.ok);
  return result.value;
}

test("the title, the profile and the skills change, and nothing else", () => {
  const { basics, sections, ...settings } = adapted({ label, summary, skills });
  const { basics: before, sections: old, ...oldSettings } = exampleCv;
  assert.deepEqual(basics, { ...before, label, summary });
  assert.deepEqual(sections[0], {
    type: "skills",
    title: "Skills",
    items: skills,
  });
  assert.deepEqual(sections.slice(1), old.slice(1));
  assert.deepEqual(settings, oldSettings);
});

test("what an application does not change stays as it is", () => {
  assert.deepEqual(adapted({}), exampleCv);
  assert.deepEqual(adapted({ label }).sections, exampleCv.sections);
  assert.deepEqual(adapted({ skills }).basics, exampleCv.basics);
});

test("a skill that the CV does not hold is refused by its path", () => {
  const result = adaptCv(exampleCv, {
    skills: [
      { name: "Tools", keywords: ["Git", "Invented Tool"] },
      { name: "Accessibility" },
    ],
  });
  assert.deepEqual(result, {
    ok: false,
    problem: {
      name: "cv-skill-unknown",
      fields: ["changes.skills[0].keywords[1]", "changes.skills[1].name"],
    },
  });
});

test("bold, capitals and spaces do not make another skill, and a part of one does", () => {
  const same = [
    { name: " tools", keywords: [[{ bold: "node" }, ".JS"], "html  and CSS"] },
  ];
  assert.ok(adaptCv(exampleCv, { skills: same }).ok);
  const part = [{ name: "Tools", keywords: ["HTML"] }];
  assert.ok(!adaptCv(exampleCv, { skills: part }).ok);
});

test("without skills in the CV, none can be added", () => {
  const sections = exampleCv.sections.filter(({ type }) => type !== "skills");
  const result = adaptCv({ ...exampleCv, sections }, { skills });
  assert.ok(!result.ok);
  assert.equal(result.problem.fields.length, 3);
});
```

Create `src/core/jobs/make-application.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../testing/application.ts";
import { inventedBrowser, readInventedPdf } from "../../testing/browser.ts";
import { memoryDisk } from "../../testing/memory-disk.ts";
import { themeIn } from "../../testing/theme.ts";
import { dataPaths } from "../cv/data-paths.ts";
import { exampleCv } from "../cv/example.ts";
import { readCv } from "../cv/read-cv.ts";
import { adaptCv } from "./adapt-cv.ts";
import { exportApplication, previewApplication } from "./make-application.ts";

const order = { name: "fictional-workshop" };
const source = "/data/applications/fictional-workshop";
const folder =
  "/data/exports/2027-01-04_090503_fictional-workshop_full-stack-developer";
const pdf = "CV_Camille_EXEMPLE_Full_stack_developer.pdf";

function exporter(files: Record<string, string> = {}) {
  const disk = memoryDisk({
    ...themeIn("/tool/theme"),
    "/data/cvs/web.json": JSON.stringify(exampleCv),
    [`${source}/application.json`]: JSON.stringify(exampleApplication),
    ...files,
  });
  return {
    disk,
    paths: dataPaths("/data", "linux"),
    defaultTheme: "/tool/theme",
    openBrowser: inventedBrowser(),
    readPdf: readInventedPdf,
    now: () => new Date(2027, 0, 4, 9, 5, 3),
    describeTool: () =>
      Promise.resolve({
        version: "1.0.0",
        commit: null,
        hasUncommittedChanges: null,
      }),
  };
}

const exportsOf = ({ disk }: ReturnType<typeof exporter>) =>
  [...disk.files.keys()].filter((path) => path.startsWith("/data/exports/"));

test("the preview shows the adapted CV, and leaves the one of the original", async () => {
  const it = exporter({ "/data/previews/web.pdf": "mine" });
  const path = "/data/previews/application_fictional-workshop.pdf";
  assert.deepEqual(await previewApplication(order, it), {
    ok: true,
    value: path,
  });
  const bytes = it.disk.files.get(path);
  assert.ok(bytes instanceof Uint8Array);
  const page = new TextDecoder().decode(bytes);
  assert.match(page, /At ease with accessible forms\./u);
  assert.doesNotMatch(page, /PostgreSQL/u);
  assert.equal(it.disk.files.get("/data/previews/web.pdf"), "mine");
});

test("an export keeps the letter, the adapted content, and both names", async () => {
  const it = exporter({ [`${source}/letter.txt`]: "Hello,\n" });
  assert.deepEqual(await exportApplication(order, it), {
    ok: true,
    value: `${folder}/${pdf}`,
  });
  assert.deepEqual(exportsOf(it).toSorted(), [
    `${folder}/${pdf}`,
    `${folder}/cv-exemple-camille.json`,
    `${folder}/export.json`,
    `${folder}/letter.txt`,
  ]);
  assert.equal(it.disk.files.get(`${folder}/letter.txt`), "Hello,\n");

  const adapted = adaptCv(exampleCv, exampleApplication.changes);
  assert.ok(adapted.ok);
  const copy = it.disk.files.get(`${folder}/cv-exemple-camille.json`);
  assert.deepEqual(readCv(String(copy)), {
    ok: true,
    value: {
      ...adapted.value,
      $schema: "../../schemas/cv-1.json",
      from: "web",
    },
  });

  const { cv, application } = JSON.parse(
    String(it.disk.files.get(`${folder}/export.json`)),
  ) as Record<string, unknown>;
  assert.deepEqual({ cv, application }, { cv: "web", application: order.name });
});

test("an export without a letter is made too", async () => {
  const it = exporter();
  assert.ok((await exportApplication(order, it)).ok);
  assert.equal(it.disk.files.has(`${folder}/letter.txt`), false);
});

test("a skill that the CV does not hold stops the export before the browser opens", async () => {
  const skills = [{ name: "Tools", keywords: ["Invented Tool"] }];
  const it = exporter({
    [`${source}/application.json`]: JSON.stringify({
      ...exampleApplication,
      changes: { skills },
    }),
  });
  const openBrowser = () => Promise.reject(new Error("not needed"));
  assert.deepEqual(await exportApplication(order, { ...it, openBrowser }), {
    ok: false,
    problem: {
      name: "cv-skill-unknown",
      fields: ["changes.skills[0].keywords[0]"],
    },
  });
  assert.deepEqual(exportsOf(it), []);
});

test("an application whose CV is gone is refused", async () => {
  const it = exporter();
  it.disk.files.delete("/data/cvs/web.json");
  assert.deepEqual(await previewApplication(order, it), {
    ok: false,
    problem: { name: "cv-not-found" },
  });
});
```

In `src/cli/run.test.ts`, replace:

```ts
import { inventedBrowser, readInventedPdf } from "../testing/browser.ts";
```

with:

```ts
import { exampleApplication } from "../testing/application.ts";
import { inventedBrowser, readInventedPdf } from "../testing/browser.ts";
```

In `src/cli/run.test.ts`, replace:

```ts
interface Scenario {
```

with:

```ts
/** A machine that holds the example, and an application to it named "workshop". */
function machineWithApplication(content: string): Ports {
  const disk = memoryDisk({
    ...themeIn("/tool/theme"),
    "/data/cvs/web.json": web().web,
    "/data/applications/workshop/application.json": content,
  });
  return machineWith({}, { disk });
}

const application = (changes: object = {}) =>
  JSON.stringify({ ...exampleApplication, ...changes });

interface Scenario {
```

In `src/cli/run.test.ts`, replace:

```ts
    ports: machineWith(web(), {}, ["/data/previews/web.pdf"]),
  },
};
```

with:

```ts
    ports: machineWith(web(), {}, ["/data/previews/web.pdf"]),
  },
  "application-name-invalid": {
    args: ["application", "preview", "My application"],
    exitCode: exitCodes.usage,
    ports: machineWith({}),
  },
  "application-not-found": {
    args: ["application", "preview", "absent"],
    exitCode: exitCodes.problemFound,
    ports: machineWith({}),
  },
  "application-unreadable": {
    args: ["application", "preview", "workshop"],
    exitCode: exitCodes.problemFound,
    ports: machineWithApplication("{"),
  },
  "application-invalid": {
    args: ["application", "preview", "workshop"],
    exitCode: exitCodes.problemFound,
    ports: machineWithApplication(application({ steps: [] })),
  },
  "cv-skill-unknown": {
    args: ["application", "export", "workshop"],
    exitCode: exitCodes.problemFound,
    ports: machineWithApplication(
      application({ changes: { skills: [{ name: "Invented Skill" }] } }),
    ),
  },
};
```

In `src/cli/run.test.ts`, replace:

```ts
test("each problem says what to do, and its JSON holds the details", async () => {
```

with:

```ts
test("application preview and export show the path of the PDF", async () => {
  const ports = machineWithApplication(application());
  const preview = await run(["application", "preview", "workshop"], ports);
  assert.equal(preview.exitCode, exitCodes.ok);
  assert.match(preview.stdout, /previews\/application_workshop\.pdf\n$/);

  const args = ["application", "export", "workshop", "--json"];
  const { path } = JSON.parse((await run(args, ports)).stdout) as {
    path: string;
  };
  assert.equal(
    path,
    "/data/exports/2026-12-30_143207_workshop_full-stack-developer/CV_Camille_EXEMPLE_Full_stack_developer.pdf",
  );
});

test("a skill that is refused is shown by its path, and never by its name", async () => {
  const { args, ports } = scenarios["cv-skill-unknown"];
  assert.ok(ports);
  const text = await run(args, ports);
  assert.match(text.stderr, /^ {2}changes\.skills\[0\]\.name$/m);
  const json = await run([...args, "--json"], ports);
  assert.doesNotMatch(text.stderr + json.stdout, /invented skill/i);
});

test("each problem says what to do, and its JSON holds the details", async () => {
```

In `src/cli/run.test.ts`, replace:

```ts
    [["cv", "preview", "web", "--from", "other"], "arguments-invalid"],
```

with:

```ts
    [["cv", "preview", "web", "--from", "other"], "arguments-invalid"],
    [["application"], "command-unknown"],
    [["application", "new", "workshop"], "command-unknown"],
    [["application", "export"], "arguments-invalid"],
    [["application", "export", "a", "--from", "web"], "arguments-invalid"],
```

- [ ] **Run it to verify it fails**

```
node --test "src/core/jobs/*.test.ts" src/cli/run.test.ts
```

Expected: the three files of `src/core/jobs` fail, because the modules they test do not exist. In `src/cli/run.test.ts`, what uses the command
`application` fails, because it is unknown.

- [ ] **Write the implementation**

Create `src/core/jobs/application.ts`:

```ts
import { z } from "zod";
import { plain, skillItems, summary } from "../cv/format.ts";
import type { CvStore } from "../cv/load-cv.ts";
import { isName } from "../cv/name.ts";
import { fieldsOf, parseJson } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";

/** What can be wrong with an application. A problem names fields, never what they hold. */
export type ApplicationProblem =
  | { readonly name: "application-name-invalid" }
  | { readonly name: "application-not-found" }
  | { readonly name: "application-unreadable" }
  | {
      readonly name: "application-invalid";
      readonly fields: readonly string[];
    };

const applicationFormat = z.strictObject({
  version: z.literal(1),
  /** The CV it starts from. */
  cv: z.string().refine(isName),
  offer: z.strictObject({
    company: plain,
    title: plain,
    url: z.url({ protocol: /^https?$/u }).optional(),
  }),
  /** The last one says where the application stands. */
  steps: z
    .array(
      z.strictObject({
        on: z.iso.date(),
        state: z.enum([
          "prepared",
          "sent",
          "interview",
          "accepted",
          "refused",
          "dropped",
        ]),
      }),
    )
    .min(1),
  /** All that may differ from the CV: an experience or a date has no place here. */
  changes: z.strictObject({
    label: plain.optional(),
    summary: summary.optional(),
    skills: skillItems.optional(),
  }),
});

export type Application = z.output<typeof applicationFormat>;
export type Changes = Application["changes"];

export function readApplication(
  content: string,
): Result<Application, ApplicationProblem> {
  const json = parseJson(content);
  if (json === undefined) return fail({ name: "application-unreadable" });
  const { success, data, error } = applicationFormat.safeParse(json);
  return success
    ? succeed(data)
    : fail({ name: "application-invalid", fields: fieldsOf(error) });
}

export async function loadApplication(
  name: string,
  { disk, paths }: CvStore,
): Promise<Result<Application, ApplicationProblem>> {
  if (!isName(name)) return fail({ name: "application-name-invalid" });
  const content = await disk.readText(paths.application(name));
  return content === null
    ? fail({ name: "application-not-found" })
    : readApplication(content);
}
```

Create `src/core/jobs/adapt-cv.ts`:

```ts
import type { Cv, Text } from "../cv/format.ts";
import { fieldPath } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import type { Changes } from "./application.ts";

/** The application asks for skills that its CV does not hold. */
export interface UnknownSkills {
  readonly name: "cv-skill-unknown";
  readonly fields: readonly string[];
}

type Skills = NonNullable<Changes["skills"]>;

/** The CV, with the title, the profile and the skills of an application. All the rest is its own. */
export function adaptCv(
  cv: Cv,
  { label, summary, skills }: Changes,
): Result<Cv, UnknownSkills> {
  const { basics, sections } = cv;
  if (skills !== undefined) {
    const fields = findUnknown(skills, cv);
    if (fields.length > 0) return fail({ name: "cv-skill-unknown", fields });
  }
  return succeed({
    ...cv,
    basics: {
      ...basics,
      label: label ?? basics.label,
      ...(summary === undefined ? {} : { summary }),
    },
    sections: sections.map((section) =>
      section.type === "skills" && skills !== undefined
        ? { ...section, items: skills }
        : section,
    ),
  });
}

function findUnknown(skills: Skills, { sections }: Cv): string[] {
  const own = sections.flatMap((section) =>
    section.type === "skills" ? named(section.items) : [],
  );
  const known = new Set(own.map(({ skill }) => skill));
  return named(skills)
    .filter(({ skill }) => !known.has(skill))
    .map(({ path }) => fieldPath(["changes", "skills", ...path]));
}

/** Each text of these skills, the names of the groups too: one of them may be a skill. */
function named(skills: Skills) {
  return skills.flatMap(({ name, keywords = [] }, index) => [
    { skill: wordsOf(name), path: [index, "name"] },
    ...keywords.map((keyword, position) => ({
      skill: wordsOf(keyword),
      path: [index, "keywords", position],
    })),
  ]);
}

/** Two texts that only differ by their bold, their capitals or their spaces are the same skill. */
function wordsOf(text: Text): string {
  const pieces = typeof text === "string" ? [text] : text;
  return pieces
    .map((it) => (typeof it === "string" ? it : "bold" in it ? it.bold : " "))
    .join("")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}
```

Create `src/core/jobs/make-application.ts`:

```ts
import { exportContent, type Exporter } from "../cv/export-cv.ts";
import type { Cv } from "../cv/format.ts";
import { loadCv, type CvStore } from "../cv/load-cv.ts";
import type { Studio } from "../cv/make-cv.ts";
import { previewContent } from "../cv/preview-cv.ts";
import type { MakingProblem } from "../cv/problems.ts";
import { succeed, type Result } from "../result.ts";
import { adaptCv, type UnknownSkills } from "./adapt-cv.ts";
import { loadApplication, type ApplicationProblem } from "./application.ts";

/** What can stop the preview or the export of an application. */
export type ApplyingProblem =
  MakingProblem | ApplicationProblem | UnknownSkills;

interface Order {
  readonly name: string;
}

/** Makes the preview of an application, always in the same file, and gives its path. */
export async function previewApplication(
  { name }: Order,
  studio: Studio,
): Promise<Result<string, ApplyingProblem>> {
  const adapted = await loadAdapted(name, studio);
  if (!adapted.ok) return adapted;
  // No CV has a name with this character: none loses its preview.
  return await previewContent(adapted.value.cv, `application_${name}`, studio);
}

/** Makes the CV to send, keeps it with the letter, and gives the path of its PDF. */
export async function exportApplication(
  { name }: Order,
  exporter: Exporter,
): Promise<Result<string, ApplyingProblem>> {
  const adapted = await loadAdapted(name, exporter);
  if (!adapted.ok) return adapted;
  const { cv, origin } = adapted.value;
  const letter = await exporter.disk.readText(exporter.paths.letter(name));
  return await exportContent(
    cv,
    {
      name,
      source: { cv: origin, application: name },
      files: letter === null ? [] : [["letter.txt", letter]],
    },
    exporter,
  );
}

interface Adapted {
  readonly cv: Cv;
  /** The name of the CV it starts from. */
  readonly origin: string;
}

/** The CV is read each time: what is corrected in it reaches every application. */
async function loadAdapted(
  name: string,
  store: CvStore,
): Promise<Result<Adapted, ApplyingProblem>> {
  const application = await loadApplication(name, store);
  if (!application.ok) return application;
  const { cv: origin, changes } = application.value;
  const loaded = await loadCv(origin, store);
  if (!loaded.ok) return loaded;
  const adapted = adaptCv(loaded.value, changes);
  if (!adapted.ok) return adapted;
  return succeed({ cv: { ...adapted.value, from: origin }, origin });
}
```

In `src/core/cv/format.ts`, replace:

```ts
const plain = cleanString.regex(/\S/u);
```

with:

```ts
export const plain = cleanString.regex(/\S/u);
```

In `src/core/cv/format.ts`, replace:

```ts
function section<T extends string, I extends z.ZodRawShape>(type: T, item: I) {
```

with:

```ts
const skill = { name: text, keywords: texts.optional() };

/** What a section of skills holds. An application changes it, and the profile below. */
export const skillItems = z.array(z.strictObject(skill)).min(1);

export const summary = z.strictObject({ title: plain, text });

function section<T extends string, I extends z.ZodRawShape>(type: T, item: I) {
```

In `src/core/cv/format.ts`, replace:

```ts
  section("skills", { name: text, keywords: texts.optional() }),
```

with:

```ts
  section("skills", skill),
```

In `src/core/cv/format.ts`, replace:

```ts
    summary: z.strictObject({ title: plain, text }).optional(),
```

with:

```ts
    summary: summary.optional(),
```

In `src/core/cv/data-paths.ts`, replace:

```ts
  readonly exported: (folder: string, file?: string) => string;
}
```

with:

```ts
  readonly exported: (folder: string, file?: string) => string;
  /** The file that describes an application. */
  readonly application: (name: string) => string;
  readonly letter: (name: string) => string;
}
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    exported: (name, file = "") => join(folder, "exports", name, file),
```

with:

```ts
    exported: (name, file = "") => join(folder, "exports", name, file),
    application: (name) =>
      join(folder, "applications", name, "application.json"),
    letter: (name) => join(folder, "applications", name, "letter.txt"),
```

In `src/core/cv/make-cv.ts`, replace:

```ts
import { loadCv, type CvStore } from "./load-cv.ts";
```

with:

```ts
import type { CvStore } from "./load-cv.ts";
```

In `src/core/cv/make-cv.ts`, replace:

```ts
export async function makeCv(
  name: string,
  studio: Studio,
): Promise<Result<MadeCv, MakingProblem>> {
  const { disk, paths, defaultTheme, openBrowser, readPdf } = studio;
  const loaded = await loadCv(name, studio);
  if (!loaded.ok) return loaded;
  const cv = loaded.value;
```

with:

```ts
export async function makeCv(
  cv: Cv,
  { disk, paths, defaultTheme, openBrowser, readPdf }: Studio,
): Promise<Result<MadeCv, MakingProblem>> {
```

In `src/core/cv/preview-cv.ts`, replace:

```ts
import { fail, succeed, type Result } from "../result.ts";
```

with:

```ts
import { fail, succeed, type Result } from "../result.ts";
import type { Cv } from "./format.ts";
import { loadCv } from "./load-cv.ts";
```

In `src/core/cv/preview-cv.ts`, replace:

```ts
  const made = await makeCv(name, studio);
  if (!made.ok) return made;
  const path = studio.paths.preview(name);
```

with:

```ts
  const loaded = await loadCv(name, studio);
  return loaded.ok ? await previewContent(loaded.value, name, studio) : loaded;
}

/** The same for a CV that is already read. `file` is the name of the PDF, without its extension. */
export async function previewContent(
  cv: Cv,
  file: string,
  studio: Studio,
): Promise<Result<string, MakingProblem>> {
  const made = await makeCv(cv, studio);
  if (!made.ok) return made;
  const path = studio.paths.preview(file);
```

In `src/core/cv/export-cv.ts`, replace:

```ts
import { fingerprint, folderName, jsonName, pdfName } from "./history.ts";
```

with:

```ts
import type { Cv } from "./format.ts";
import { fingerprint, folderName, jsonName, pdfName } from "./history.ts";
import { loadCv } from "./load-cv.ts";
```

In `src/core/cv/export-cv.ts`, replace:

```ts
/** Makes a CV to send, in a folder of its own, and gives the path of its PDF. */
export async function exportCv(
  { name }: { readonly name: string },
  exporter: Exporter,
): Promise<Result<string, MakingProblem>> {
  const { disk, paths, now, describeTool } = exporter;
  const made = await makeCv(name, exporter);
  if (!made.ok) return made;
  const { cv, theme, pdf, browserVersion, check } = made.value;
  const date = now();
  const details = {
    version: 1,
    date: date.toISOString(),
    cv: name,
```

with:

```ts
/** What an export says of the CV it was made from. */
export interface Origin {
  /** The one that the folder bears. */
  readonly name: string;
  /** Where the content comes from, as `export.json` keeps it. */
  readonly source: { readonly cv: string; readonly application?: string };
  /** What is kept beside the PDF: the name and the text of each file. */
  readonly files: readonly (readonly [string, string])[];
}

/** Makes a CV to send, in a folder of its own, and gives the path of its PDF. */
export async function exportCv(
  { name }: { readonly name: string },
  exporter: Exporter,
): Promise<Result<string, MakingProblem>> {
  const loaded = await loadCv(name, exporter);
  if (!loaded.ok) return loaded;
  const origin = { name, source: { cv: name }, files: [] };
  return await exportContent(loaded.value, origin, exporter);
}

/** The same for a CV that is already read. */
export async function exportContent(
  cv: Cv,
  { name, source, files }: Origin,
  exporter: Exporter,
): Promise<Result<string, MakingProblem>> {
  const { disk, paths, now, describeTool } = exporter;
  const made = await makeCv(cv, exporter);
  if (!made.ok) return made;
  const { theme, pdf, browserVersion, check } = made.value;
  const date = now();
  const details = {
    version: 1,
    date: date.toISOString(),
    ...source,
```

In `src/core/cv/export-cv.ts`, replace:

```ts
      ["export.json", `${JSON.stringify(details, null, 2)}\n`],
```

with:

```ts
      ["export.json", `${JSON.stringify(details, null, 2)}\n`],
      ...files,
```

In `src/core/error-names.ts`, replace:

```ts
  "output-locked",
```

with:

```ts
  "output-locked",
  "application-name-invalid",
  "application-not-found",
  "application-unreadable",
  "application-invalid",
  "cv-skill-unknown",
```

In `src/cli/cv.ts`, replace:

```ts
import { previewCv } from "../core/cv/preview-cv.ts";
import type { MakingProblem } from "../core/cv/problems.ts";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
```

with:

```ts
import { previewCv } from "../core/cv/preview-cv.ts";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import {
  exportApplication,
  previewApplication,
  type ApplyingProblem,
} from "../core/jobs/make-application.ts";
```

In `src/cli/cv.ts`, replace:

```ts
export type CvAction = keyof typeof actions;

type Action = (
  order: NewCv,
  exporter: Exporter,
) => Promise<Result<string, MakingProblem>>;

const actions = {
  new: createCv,
  preview: previewCv,
  export: exportCv,
} satisfies Record<string, Action>;

export function isCvAction(text: string | undefined): text is CvAction {
  return text !== undefined && Object.hasOwn(actions, text);
}
```

with:

```ts
type Name = keyof typeof cvReport;

/** What makes or copies a CV, and gives the path of what it wrote. */
export interface CvAction {
  readonly name: Name;
  readonly act: (
    order: NewCv,
    exporter: Exporter,
  ) => Promise<Result<string, ApplyingProblem>>;
}

const actions: Readonly<
  Record<string, Partial<Record<Name, CvAction["act"]>>>
> = {
  cv: { new: createCv, preview: previewCv, export: exportCv },
  application: { preview: previewApplication, export: exportApplication },
};

/** The action of `cv preview`, or of `application export`. Null when there is none. */
export function findCvAction(
  command: string | undefined,
  name: string | undefined,
): CvAction | null {
  if (command === undefined || !Object.hasOwn(actions, command)) return null;
  if (name === undefined || !isActionName(name)) return null;
  const act = actions[command]?.[name];
  return act === undefined ? null : { name, act };
}

function isActionName(text: string): text is Name {
  return Object.hasOwn(cvReport, text);
}
```

In `src/cli/cv.ts`, replace:

```ts
  action: CvAction,
```

with:

```ts
  { name, act }: CvAction,
```

In `src/cli/cv.ts`, replace:

```ts
  const result = await actions[action](order, { ...tools, paths });
```

with:

```ts
  const result = await act(order, { ...tools, paths });
```

In `src/cli/cv.ts`, replace:

```ts
    stdout: json ? toJson([], { path }) : `${cvReport[action](path)}\n`,
```

with:

```ts
    stdout: json ? toJson([], { path }) : `${cvReport[name](path)}\n`,
```

In `src/cli/cv.ts`, replace:

```ts
function problemOutcome(problem: MakingProblem, json: boolean): Outcome {
  const { name, ...details } = problem;
  return {
    exitCode:
      name === "cv-name-invalid" ? exitCodes.usage : exitCodes.problemFound,
```

with:

```ts
function problemOutcome(problem: ApplyingProblem, json: boolean): Outcome {
  const { name, ...details } = problem;
  const isUsage =
    name === "cv-name-invalid" || name === "application-name-invalid";
  return {
    exitCode: isUsage ? exitCodes.usage : exitCodes.problemFound,
```

In `src/cli/run.ts`, replace:

```ts
import { isCvAction, runCv } from "./cv.ts";
```

with:

```ts
import { findCvAction, runCv } from "./cv.ts";
```

In `src/cli/run.ts`, replace:

```ts
  const [action, name, ...others] = rest;
  if (command !== "cv" || !isCvAction(action)) {
    return usageError("command-unknown", json);
  }
  const isTooMuch =
    others.length > 0 || (from !== undefined && action !== "new");
```

with:

```ts
  const [actionName, name, ...others] = rest;
  const action = findCvAction(command, actionName);
  if (action === null) return usageError("command-unknown", json);
  const isTooMuch =
    others.length > 0 || (from !== undefined && action.name !== "new");
```

In `src/messages/en.ts`, replace:

```ts
import type { MakingProblem } from "../core/cv/problems.ts";
import type { DataDirReport } from "../core/data-dir/check.ts";
import type { ErrorName } from "../core/error-names.ts";
import { guardWordsFile, type GuardWordsReport } from "../core/guard-words.ts";
```

with:

```ts
import type { DataDirReport } from "../core/data-dir/check.ts";
import type { ErrorName } from "../core/error-names.ts";
import { guardWordsFile, type GuardWordsReport } from "../core/guard-words.ts";
import type { ApplyingProblem } from "../core/jobs/make-application.ts";
```

In `src/messages/en.ts`, replace:

```ts
    "Another program holds the file or the folder to write. Close it, then try again.",
```

with:

```ts
    "Another program holds the file or the folder to write. Close it, then try again.",
  "application-name-invalid":
    "The name of an application holds lowercase letters without accents, digits and single hyphens, 60 characters at most.",
  "application-not-found": "No application has this name.",
  "application-unreadable":
    "The file application.json of the application is not valid JSON.",
  "application-invalid":
    "Some fields of the application are missing, empty or wrong:",
  "cv-skill-unknown":
    "The CV of the application does not hold these skills. Remove them, or add them to the CV if they are true:",
```

In `src/messages/en.ts`, replace:

```ts
  cv export <name>   makes the PDF to send, and keeps it with its content

```

with:

```ts
  cv export <name>   makes the PDF to send, and keeps it with its content
  application preview <name>
                     makes the CV adapted to an offer, to look at it
  application export <name>
                     makes the one to send, and keeps it with the letter

```

In `src/messages/en.ts`, replace:

```ts
export function problemReport(problem: MakingProblem): string {
```

with:

```ts
export function problemReport(problem: ApplyingProblem): string {
```

In `src/messages/en.ts`, replace:

```ts
function detailsOf(problem: MakingProblem): readonly string[] {
```

with:

```ts
function detailsOf(problem: ApplyingProblem): readonly string[] {
```

In `src/messages/en.ts`, replace:

```ts
    case "cv-character-unsupported":
      return problem.fields;
```

with:

```ts
    case "cv-character-unsupported":
    case "application-invalid":
    case "cv-skill-unknown":
      return problem.fields;
```

In `docs/CLI.md`, replace:

```md
node src/cli/main.ts cv export <name> [--json]
```

with:

```md
node src/cli/main.ts cv export <name> [--json]
node src/cli/main.ts application preview <name> [--json]
node src/cli/main.ts application export <name> [--json]
```

In `docs/CLI.md`, replace:

```md
The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is not one that
Windows keeps for itself, such as `con` or `nul`.
```

with:

```md
`application preview` and `application export` do the same with the CV of an application, which is one of yours with another title,
another profile and other skills. These changes are in the file `application.json` of the application, and nothing else can change.
**A skill that your CV does not hold is refused**: add it to your CV first, if it is true. Nothing checks the title, the profile and
the letter: read them. The export also keeps `letter.txt` when the application has one, and its `export.json` holds the name of the
application.

The name of a CV or of an application holds lowercase letters without accents, digits and single hyphens, 60 characters at most. It is
not one that Windows keeps for itself, such as `con` or `nul`.
```

In `docs/CLI.md`, replace:

```md
The `cv` commands add `path`, the one of what they wrote: do not publish it either. Some errors add what explains them, never a
text of the CV:

- `cv-invalid` and `cv-character-unsupported`: `fields`, the path of each field, such as `basics.contacts[0].text`.
```

with:

```md
The `cv` commands, `application preview` and `application export` add `path`, the one of what they wrote: do not publish it either.
Some errors add what explains them, never a text of the CV:

- `cv-invalid`, `cv-character-unsupported`, `application-invalid` and `cv-skill-unknown`: `fields`, the path of each field, such as
  `basics.contacts[0].text`.
```

In `docs/CLI.md`, replace:

```md
| `output-locked`            | `20` | another program holds what has to be replaced                  |
```

with:

```md
| `output-locked`            | `20` | another program holds what has to be replaced                  |
| `application-name-invalid` | `2`  | the name of an application is not accepted                     |
| `application-not-found`    | `20` | no application has this name                                   |
| `application-unreadable`   | `20` | the `application.json` of the application is not JSON          |
| `application-invalid`      | `20` | fields of the application are missing, empty or wrong          |
| `cv-skill-unknown`         | `20` | an application asks for a skill that its CV does not hold      |
```

In `docs/CLI.md`, replace:

```md
| exports/          | each CV made to be sent, in a folder named after its date, its time, the CV and the job title |
```

with:

```md
| exports/          | each CV made to be sent, in a folder named after its date, its time, the CV and the job title |
| applications/     | one folder for each application: the offer, the changes of the CV, the steps and the letter   |
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/jobs/*.test.ts" "src/core/cv/*.test.ts" src/cli/run.test.ts
pnpm run format
git add docs/CLI.md src
pnpm run check
```

Then, for real, in an empty data folder: `cv new web`, an `application.json` written by hand, `application preview` and `application export`. Look at
the PDF.

- [ ] **Commit**

```
git commit -m "Make the CV of an application"
```
