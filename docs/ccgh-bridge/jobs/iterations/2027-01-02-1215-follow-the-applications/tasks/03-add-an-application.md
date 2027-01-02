---
title: Add an application
order: 3
issue: 144
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.004Z
---

# Add an application

A person may have answered an offer without Claude. This task brings the function that adds such an application: it takes the company, the
job, the link, a CV, a step and its date, chooses the name of the folder, and never replaces one. The name comes from the company and the
job, and has to work when neither holds a Latin letter, or when Windows keeps it for itself. No page calls it yet.

**Files**

- Create: `src/core/jobs/dashboard/folder-name.ts`, `src/core/jobs/dashboard/add-one.ts`
- Modify: `src/core/cv/history.ts`, `src/core/cv/name.ts`, `src/core/cv/data-paths.ts`
- Test: `src/core/jobs/dashboard/folder-name.test.ts`, `src/core/jobs/dashboard/add-one.test.ts`

**Interfaces**

- Consumes: `writeApplication` and `readApplication`; `prepareFolder` of the disk, which never replaces a folder.
- Produces: `applicationFolder(name)` in `DataPaths`; `nameFor(company, title)` and `numbered(name, number)`; `newApplication` (the format of
  the form), `NewApplication`, and `addOne(asked, { disk, paths })`, which gives the name of the folder, or an `AddingProblem`.

- [ ] **Write the failing test**

Create `src/core/jobs/dashboard/folder-name.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { isName } from "../../cv/name.ts";
import { nameFor, numbered } from "./folder-name.ts";

test("the name of a folder comes from the company and the job", () => {
  const name = nameFor("Fictional Workshop & Co.", "Full-stack Developer");
  assert.equal(name, "fictional-workshop-co-full-stack-developer");
  assert.equal(
    nameFor("\u00c9toile", "D\u00e9veloppeur"),
    "etoile-developpeur",
  );
});

test("every company and every job gives a name that each system accepts", () => {
  const long = "Invented ".repeat(20);
  for (const [company, title, expected] of [
    ["\u4f1a\u793e", "\u958b\u767a\u8005", "application"],
    ["Con", "\u958b\u767a\u8005", "application-con"],
    ["../..", "\\", "application"],
    [long, long, nameFor(long, "")],
  ] as const) {
    const name = nameFor(company, title);
    assert.equal(name, expected);
    assert.ok(isName(name), name);
  }
});

test("a number is added without a name that is too long", () => {
  assert.equal(numbered("workshop", 1), "workshop");
  assert.equal(numbered("workshop", 2), "workshop-2");
  const longest = `${"a".repeat(57)}-bc`;
  assert.equal(numbered(longest, 1), longest);
  assert.equal(numbered(longest, 12), `${"a".repeat(57)}-12`);
  assert.ok(isName(numbered(longest, 12)));
});
```

Create `src/core/jobs/dashboard/add-one.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { exampleCv } from "../../cv/example.ts";
import { addOne, newApplication, type NewApplication } from "./add-one.ts";

const paths = dataPaths("/data", "linux");
const folder = "/data/applications/fictional-workshop-tester";
const where = { url: "https://jobs.example.com/42", on: "2027-01-05" };
const asked: NewApplication = {
  ...{ cv: "web", company: "Fictional Workshop", title: "Tester" },
  ...{ ...where, state: "sent" as const },
};

function opened(files: Record<string, string> = {}, locked: string[] = []) {
  const disk = memoryDisk(
    { "/data/cvs/web.json": JSON.stringify(exampleCv), ...files },
    { locked },
  );
  const count = disk.files.size;
  return {
    disk,
    add: (it: Partial<NewApplication> = {}) =>
      addOne({ ...asked, ...it }, { disk, paths }),
    isUntouched: () => disk.files.size === count,
  };
}

test("an application is added with its step, and without any change to the CV", async () => {
  const { disk, add } = opened();
  const name = "fictional-workshop-tester";
  assert.deepEqual(await add(), { ok: true, value: name });
  const content = disk.files.get(`${folder}/application.json`);
  assert.deepEqual(JSON.parse(String(content)), {
    ...{ version: 1, cv: "web" },
    offer: { company: asked.company, title: asked.title, url: asked.url },
    steps: [{ on: "2027-01-05", state: "sent" }],
    changes: {},
  });
  assert.equal(disk.files.size, 2);
});

test("a link is not needed, and the spaces around a text are not kept", async () => {
  const { disk, add } = opened();
  assert.ok((await add({ url: " ", company: " Fictional Workshop " })).ok);
  const content = disk.files.get(`${folder}/application.json`);
  const { offer } = JSON.parse(String(content)) as { offer: unknown };
  const { company, title } = asked;
  assert.deepEqual(offer, { company, title });
});

test("the same company and the same job have a folder each, and none is replaced", async () => {
  // Claude may have written the offer first: this folder belongs to something else.
  const files = { [`${folder}/offer.md`]: "An offer" };
  const { disk, add } = opened(files);
  for (const number of ["2", "3"]) {
    const value = `fictional-workshop-tester-${number}`;
    assert.deepEqual(await add(), { ok: true, value });
  }
  const own = [...disk.files.keys()].filter((it) =>
    it.startsWith(`${folder}/`),
  );
  assert.deepEqual(own, [`${folder}/offer.md`]);
});

test("what is missing or wrong is named, and nothing is written", async () => {
  const { add, isUntouched } = opened();
  for (const [wrong, field] of [
    [{ company: " " }, "offer.company"],
    [{ title: "" }, "offer.title"],
    [{ url: "jobs.example.com" }, "offer.url"],
    [{ url: "javascript:alert(1)" }, "offer.url"],
    [{ on: "" }, "steps[0].on"],
  ] as const) {
    const problem = { name: "application-invalid", fields: [field] };
    assert.deepEqual(await add(wrong), { ok: false, problem });
  }
  for (const [cv, name] of [
    ["../web", "cv-name-invalid"],
    ["other", "cv-not-found"],
  ] as const) {
    assert.deepEqual(await add({ cv }), { ok: false, problem: { name } });
  }
  assert.ok(isUntouched());
});

test("a folder that is held is said, and nothing is left", async () => {
  const { add, isUntouched } = opened({}, [folder]);
  const problem = { name: "output-locked" };
  assert.deepEqual(await add(), { ok: false, problem });
  assert.ok(isUntouched());
});

test("a page sends the whole form, and nothing else", () => {
  assert.ok(newApplication.safeParse(asked).success);
  for (const wrong of [
    { ...asked, state: "won" },
    { ...asked, name: "workshop" },
    { ...asked, url: null },
    { company: "Fictional Workshop" },
  ]) {
    assert.equal(newApplication.safeParse(wrong).success, false);
  }
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/dashboard/folder-name.test.ts src/core/jobs/dashboard/add-one.test.ts
```

Expected: both fail, because neither file exists.

- [ ] **Write the implementation**

In `src/core/cv/history.ts`, replace:

```ts
function slug(texts: readonly string[]): string {
```

with:

```ts
/** Lowercase letters, digits and hyphens, 60 characters at most, or nothing. */
export function slug(texts: readonly string[]): string {
```

In `src/core/cv/data-paths.ts`, replace:

```ts
  readonly applications: string;
```

with:

```ts
  readonly applications: string;
  readonly applicationFolder: (name: string) => string;
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    applications: join(folder, "applications"),
```

with:

```ts
    applications: join(folder, "applications"),
    applicationFolder: (name) => join(folder, "applications", name),
```

Create `src/core/jobs/dashboard/folder-name.ts`:

```ts
import { slug } from "../../cv/history.ts";
import { isName, longestName } from "../../cv/name.ts";

/** The name of the folder of an application. Another one may have it already. */
export function nameFor(company: string, title: string): string {
  const name = slug([company, title]);
  if (isName(name)) return name;
  // Without any Latin letter nothing is left, and Windows keeps some names for itself.
  return ["application", name].filter(Boolean).join("-");
}

/** The same name for the first one, then `name-2`, `name-3`, and so on. */
export function numbered(name: string, number: number): string {
  if (number === 1) return name;
  const end = `-${String(number)}`;
  const start = name.slice(0, longestName - end.length).replace(/-+$/u, "");
  return start + end;
}
```

In `src/core/cv/name.ts`, replace:

```ts
const longest = 60;
```

with:

```ts
export const longestName = 60;
```

In `src/core/cv/name.ts`, replace:

```ts
    text.length <= longest &&
```

with:

```ts
    text.length <= longestName &&
```

Create `src/core/jobs/dashboard/add-one.ts`:

```ts
import { z } from "zod";
import type { CvStore } from "../../cv/load-cv.ts";
import { isName } from "../../cv/name.ts";
import { fail, succeed, type Result } from "../../result.ts";
import {
  readApplication,
  states,
  writeApplication,
  type ApplicationProblem,
} from "../application.ts";
import { nameFor, numbered } from "./folder-name.ts";

/** What the form sends. What is wrong in a text is said later, with the name of its field. */
export const newApplication = z.strictObject({
  cv: z.string(),
  company: z.string(),
  title: z.string(),
  /** Empty when there is none. */
  url: z.string(),
  state: z.enum(states),
  on: z.string(),
});

export type NewApplication = z.output<typeof newApplication>;

export type AddingProblem =
  | ApplicationProblem
  | { readonly name: "cv-name-invalid" }
  | { readonly name: "cv-not-found" }
  | { readonly name: "output-locked" };

/** Adds an application that changes nothing in its CV, and gives the name of its folder. */
export async function addOne(
  { cv, company, title, url, state, on }: NewApplication,
  { disk, paths }: CvStore,
): Promise<Result<string, AddingProblem>> {
  if (!isName(cv)) return fail({ name: "cv-name-invalid" });
  const link = url.trim();
  const wanted = {
    ...{ version: 1, cv },
    offer: {
      ...{ company: company.trim(), title: title.trim() },
      ...(link === "" ? {} : { url: link }),
    },
    steps: [{ on, state }],
    changes: {},
  };
  const application = readApplication(JSON.stringify(wanted));
  if (!application.ok) return application;
  if ((await disk.readText(paths.cv(cv))) === null) {
    return fail({ name: "cv-not-found" });
  }

  const files = new Map([
    ["application.json", writeApplication(application.value)],
  ]);
  const prepared = await disk.prepareFolder(paths.applications, files);
  try {
    const first = nameFor(company, title);
    for (let number = 1; ; number++) {
      const name = numbered(first, number);
      const result = await prepared.place(paths.applicationFolder(name));
      if (result === "placed") return succeed(name);
      if (result === "locked") return fail({ name: "output-locked" });
    }
  } finally {
    await prepared.discard();
  }
}
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/dashboard/folder-name.test.ts src/core/jobs/dashboard/add-one.test.ts src/core/cv/history.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Add an application"
```
