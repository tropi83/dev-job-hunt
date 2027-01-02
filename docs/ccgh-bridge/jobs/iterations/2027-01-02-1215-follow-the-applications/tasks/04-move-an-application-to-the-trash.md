---
title: Move an application to the trash
order: 4
issue: 145
github:
  state: open
  pr: null
  merged_at: null
  synced_at: 2027-01-02T14:08:10.006Z
---

# Move an application to the trash

An application added by mistake has to leave the table, and has to be able to come back. This task moves its whole folder to `trash/`, lists
what is there, and puts one back, with a number when its name was taken since. An editor that is still open on this application must not
write its folder again: the editor now says that the application is gone, and writes nothing until it is back. No page calls it yet.

**Files**

- Create: `src/core/jobs/dashboard/trash.ts`, `src/core/jobs/edit/gone.ts`
- Modify: `src/core/disk.ts`, `src/adapters/disk.ts`, `src/testing/memory-disk.ts`, `src/core/cv/data-paths.ts`,
  `src/core/cv/history.ts`, `src/core/cv/edit/file-session.ts`, `src/core/jobs/edit/session.ts`, `src/core/jobs/edit/letter.ts`,
  `src/messages/en.ts`
- Test: `src/core/jobs/dashboard/trash.test.ts`, `src/adapters/disk.test.ts`, `src/core/jobs/edit/session.test.ts`,
  `src/core/jobs/edit/letter.test.ts`

**Interfaces**

- Consumes: `applicationFolder` of `DataPaths` and `numbered`, from the task before.
- Produces: `moveFolder(from, to)` of the disk, which gives `placed`, `taken` or `locked`; `trash` and `trashed(folder)` in `DataPaths`;
  `moveToTrash(name, { disk, paths, now })`, which gives the folder in the trash, `putBack(folder, store)`, which gives the name,
  `listTrash(store)`, and `Trashed`; `gone` in a `FileKind`.

- [ ] **Write the failing test**

Create `src/core/jobs/dashboard/trash.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleApplication } from "../../../testing/application.ts";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { listTrash, moveToTrash, putBack } from "./trash.ts";

const paths = dataPaths("/data", "linux");
const content = JSON.stringify(exampleApplication);
const source = "/data/applications/workshop";
const folder = "2027-01-08_090503_workshop";

function opened(files: Record<string, string> = {}, locked: string[] = []) {
  const first = {
    [`${source}/application.json`]: content,
    [`${source}/letter.txt`]: "Hello,\r\n",
  };
  const disk = memoryDisk({ ...first, ...files }, { locked });
  const now = () => new Date(2027, 0, 8, 9, 5, 3);
  const before = new Map(disk.files);
  return {
    ...{ disk, store: { disk, paths, now } },
    isUntouched: () => {
      assert.deepEqual(disk.files, before);
    },
  };
}

test("an application goes to the trash whole, and comes back with the same bytes", async () => {
  const exported = { "/data/exports/one/letter.txt": "Hello," };
  const { disk, store, isUntouched } = opened(exported);
  const moved = await moveToTrash("workshop", store);
  assert.deepEqual(moved, { ok: true, value: folder });
  assert.deepEqual([...disk.files.keys()].toSorted(), [
    "/data/exports/one/letter.txt",
    `/data/trash/${folder}/application.json`,
    `/data/trash/${folder}/letter.txt`,
  ]);
  assert.deepEqual(await putBack(folder, store), {
    ...{ ok: true, value: "workshop" },
  });
  isUntouched();
});

test("nothing in the trash is ever replaced", async () => {
  const taken = { [`/data/trash/${folder}/application.json`]: "{}" };
  const { disk, store } = opened(taken);
  const moved = await moveToTrash("workshop", store);
  assert.deepEqual(moved, { ok: true, value: `${folder}_2` });
  assert.equal(disk.files.get(`/data/trash/${folder}/application.json`), "{}");
});

test("an application whose name was taken since comes back with a number", async () => {
  const { disk, store } = opened();
  await moveToTrash("workshop", store);
  disk.files.set(`${source}/application.json`, "{}");
  assert.deepEqual(await putBack(folder, store), {
    ...{ ok: true, value: "workshop-2" },
  });
  assert.equal(disk.files.get(`${source}/application.json`), "{}");
  assert.equal(disk.files.get(`${source}-2/application.json`), content);
});

test("the trash lists what it holds, the last one first, even when it cannot be read", async () => {
  const { store } = opened({
    "/data/trash/2027-01-02_101112_old-one_2/application.json": "{",
    "/data/trash/notes.txt": "mine",
    "/data/trash/mine/application.json": content,
    "/data/trash/2027-01-02_101112_../application.json": content,
  });
  await moveToTrash("workshop", store);
  const { offer } = exampleApplication;
  assert.deepEqual(await listTrash(store), [
    { folder, name: "workshop", on: "2027-01-08", offer },
    {
      folder: "2027-01-02_101112_old-one_2",
      ...{ name: "old-one", on: "2027-01-02", offer: null },
    },
  ]);
  const none = { disk: memoryDisk(), paths };
  assert.deepEqual(await listTrash(none), []);
});

test("only what is there can move, whatever the name", async () => {
  const { store, isUntouched } = opened({
    "/data/cvs/web.json": "{}",
    "/data/trash/mine/application.json": content,
  });
  const nothing = { ok: false, problem: { name: "application-not-found" } };
  for (const name of ["absent", "../cvs", "..", "", "workshop/letter.txt"]) {
    assert.deepEqual(await moveToTrash(name, store), nothing);
  }
  for (const name of ["mine", folder, "../cvs", `${folder}/..`, ""]) {
    assert.deepEqual(await putBack(name, store), nothing);
  }
  isUntouched();
});

test("nothing moves when another program holds a file", async () => {
  const locked = [`${source}/letter.txt`];
  const { store, isUntouched } = opened({}, locked);
  assert.deepEqual(await moveToTrash("workshop", store), {
    ...{ ok: false, problem: { name: "output-locked" } },
  });
  isUntouched();
});
```

In `src/adapters/disk.test.ts`, add at the end:

```ts
test("a folder moves whole, in a folder that did not exist, and never over another one", async (t) => {
  const parent = folder(t);
  const from = join(parent, "applications", "one");
  await disk.createFile(join(from, "deep", "a.txt"), "mine");
  mkdirSync(join(parent, "trash", "taken"), { recursive: true });
  const moved = join(parent, "trash", "one");
  assert.equal(
    await disk.moveFolder(from, join(parent, "trash", "taken")),
    "taken",
  );
  assert.equal(await disk.moveFolder(from, moved), "placed");
  assert.equal(readFileSync(join(moved, "deep", "a.txt"), "utf8"), "mine");
  assert.deepEqual(readdirSync(join(parent, "applications")), []);
  assert.equal(
    await disk.moveFolder(moved, join(parent, "new", "one")),
    "placed",
  );
});

test(
  "a folder with an open file does not move",
  { skip: process.platform !== "win32" && "only Windows locks an open file" },
  async (t) => {
    const parent = folder(t);
    const from = join(parent, "one");
    await disk.createFile(join(from, "a.txt"), "mine");
    const held = openSync(join(from, "a.txt"), "r");
    const moved = await disk.moveFolder(from, join(parent, "trash", "one"));
    closeSync(held);
    assert.equal(moved, "locked");
    assert.deepEqual(readdirSync(from), ["a.txt"]);
  },
);
```

In `src/core/jobs/edit/letter.test.ts`, replace:

```ts
  const files = content === null ? {} : { [path]: content };
  const disk = memoryDisk(files, { locked });
```

with:

```ts
  const files = content === null ? {} : { [path]: content };
  const disk = memoryDisk({ [application]: "{}", ...files }, { locked });
```

In `src/core/jobs/edit/letter.test.ts`, replace:

```ts
const store = { paths: dataPaths("/data", "linux") };
```

with:

```ts
const application = "/data/applications/workshop/application.json";
const store = { paths: dataPaths("/data", "linux") };
```

In `src/core/jobs/edit/letter.test.ts`, add at the end:

```ts
test("a letter does not write again the folder of an application that is gone", async () => {
  for (const content of ["Hello,", null]) {
    const { disk, write, keepMine, takeFile, unsaved, state, saved } =
      await opened(content);
    const first = new Map(disk.files);
    disk.files.clear();
    assert.equal(await unsaved(), null);
    await write("Mine");
    await keepMine();
    await takeFile();
    const gone = { name: "application-not-found" };
    assert.deepEqual([state().value, state().problem], ["Mine", gone]);
    assert.deepEqual(await unsaved(), gone);
    assert.equal(disk.files.size, 0);
    // It came back.
    for (const [path, text] of first) disk.files.set(path, text);
    assert.equal(await unsaved(), null);
    assert.equal(saved(), "Mine");
  }
});
```

In `src/core/jobs/edit/session.test.ts`, add at the end:

```ts
test("an application that is gone is not written again until it is back", async () => {
  const { disk, content, write, keepMine, takeFile, state, unsaved, saved } =
    await opened();
  disk.files.delete(path);
  assert.equal(await unsaved(), null);
  await write("basics.label", "Tester");
  await keepMine();
  await takeFile();
  assert.deepEqual(state().problem, { name: "application-not-found" });
  assert.equal(state().value.changes.label, "Tester");
  assert.equal(disk.files.has(path), false);
  disk.files.set(path, content);
  assert.equal(await unsaved(), null);
  assert.equal(saved().changes.label, "Tester");
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/jobs/dashboard/trash.test.ts src/adapters/disk.test.ts
node --test src/core/jobs/edit/letter.test.ts src/core/jobs/edit/session.test.ts
```

Expected: `trash.ts` does not exist, the disk moves no folder, and both editors write the file again after **Keep mine**.

- [ ] **Write the implementation**

In `src/core/disk.ts`, replace:

```ts
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
```

with:

```ts
  /** Moves a folder that exists, in one step, and never over another one, which is then `taken`. */
  readonly moveFolder: (
    from: string,
    to: string,
  ) => Promise<"placed" | "taken" | "locked">;
  /** In one step: the old file, or the whole new one. False when another program holds the old one. */
```

In `src/adapters/disk.ts`, replace:

```ts
  prepareFolder,
  replaceFile: async (path, content) => {
```

with:

```ts
  prepareFolder,
  moveFolder: async (from, to) => {
    await mkdir(dirname(to), { recursive: true, mode: 0o700 });
    return await placeFolder(from, to);
  },
  replaceFile: async (path, content) => {
```

In `src/testing/memory-disk.ts`, replace:

```ts
      return Promise.resolve([...new Set(names)]);
```

with:

```ts
      return Promise.resolve([...new Set(names)].toSorted());
```

In `src/testing/memory-disk.ts`, replace:

```ts
    replaceFile: (path, content) => {
```

with:

```ts
    moveFolder: (from, to) => {
      const isIn = (folder: string) => (path: string) =>
        path.startsWith(`${folder}/`);
      if (locked.some(isIn(from)) || locked.includes(to)) {
        return Promise.resolve("locked");
      }
      if ([...files.keys()].some(isIn(to))) return Promise.resolve("taken");
      for (const [path, content] of [...files]) {
        if (!isIn(from)(path)) continue;
        files.delete(path);
        files.set(to + path.slice(from.length), content);
      }
      return Promise.resolve("placed");
    },
    replaceFile: (path, content) => {
```

In `src/core/cv/data-paths.ts`, replace:

```ts
  /** Where Claude Code looks for skills when it is opened in the data folder. */
```

with:

```ts
  /** The applications that left the table. Nothing empties it. */
  readonly trash: string;
  readonly trashed: (folder: string) => string;
  /** The file that describes an application of the trash. */
  readonly trashedFile: (folder: string) => string;
  /** Where Claude Code looks for skills when it is opened in the data folder. */
```

In `src/core/cv/data-paths.ts`, replace:

```ts
    skills: join(folder, ".claude", "skills"),
```

with:

```ts
    trash: join(folder, "trash"),
    trashed: (name) => join(folder, "trash", name),
    trashedFile: (name) => join(folder, "trash", name, "application.json"),
    skills: join(folder, ".claude", "skills"),
```

Create `src/core/jobs/dashboard/trash.ts`:

```ts
import { dayOf, timeOf } from "../../cv/history.ts";
import type { CvStore } from "../../cv/load-cv.ts";
import { isName } from "../../cv/name.ts";
import { fail, succeed, type Result } from "../../result.ts";
import { readApplication, type Application } from "../application.ts";
import { numbered } from "./folder-name.ts";

export type TrashProblem =
  | { readonly name: "application-not-found" }
  | { readonly name: "output-locked" };

export interface Trashed {
  /** Its name in the trash, which puts it back. */
  readonly folder: string;
  /** The one that it had. */
  readonly name: string;
  /** When it left the table, such as 2027-01-08. */
  readonly on: string;
  /** Null when its file cannot be read. */
  readonly offer: Application["offer"] | null;
}

/** Moves the whole folder of an application, and gives its name in the trash. */
export async function moveToTrash(
  name: string,
  { disk, paths, now }: CvStore & { readonly now: () => Date },
): Promise<Result<string, TrashProblem>> {
  const names = await disk.readNames(paths.applications);
  if (!isName(name) || !names.includes(name)) {
    return fail({ name: "application-not-found" });
  }
  const date = now();
  const first = [dayOf(date), timeOf(date), name].join("_");
  return await move(
    (folder) => disk.moveFolder(paths.applicationFolder(name), folder),
    (number) => (number === 1 ? first : `${first}_${String(number)}`),
    paths.trashed,
  );
}

/** Gives the name of the application, which has a number when its own was taken since. */
export async function putBack(
  folder: string,
  { disk, paths }: CvStore,
): Promise<Result<string, TrashProblem>> {
  const own = readFolderName(folder);
  const names = await disk.readNames(paths.trash);
  if (own === null || !names.includes(folder)) {
    return fail({ name: "application-not-found" });
  }
  return await move(
    (to) => disk.moveFolder(paths.trashed(folder), to),
    (number) => numbered(own.name, number),
    paths.applicationFolder,
  );
}

/** What is in the trash, the last one first. What the tool did not put there is left out. */
export async function listTrash({
  disk,
  paths,
}: CvStore): Promise<readonly Trashed[]> {
  const found: Trashed[] = [];
  for (const folder of (await disk.readNames(paths.trash)).toReversed()) {
    const own = readFolderName(folder);
    if (own === null) continue;
    const content = await disk.readText(paths.trashedFile(folder));
    const read = readApplication(content ?? "");
    found.push({ folder, ...own, offer: read.ok ? read.value.offer : null });
  }
  return found;
}

/** Tries each name until one is free. */
async function move(
  moveTo: (path: string) => Promise<"placed" | "taken" | "locked">,
  nameAt: (number: number) => string,
  pathOf: (name: string) => string,
): Promise<Result<string, TrashProblem>> {
  for (let number = 1; ; number++) {
    const name = nameAt(number);
    const result = await moveTo(pathOf(name));
    if (result === "placed") return succeed(name);
    if (result === "locked") return fail({ name: "output-locked" });
  }
}

/** Null when it is not a name that `moveToTrash` gives. */
function readFolderName(folder: string): Pick<Trashed, "name" | "on"> | null {
  const [, on = "", name = ""] =
    /^(\d{4}-\d\d-\d\d)_\d{6}_([a-z\d-]+)(?:_\d+)?$/u.exec(folder) ?? [];
  return isName(name) ? { name, on } : null;
}
```

In `src/core/cv/history.ts`, replace:

```ts
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(two)
    .join("");
  return [dayOf(date), time, name, slug([label])].filter(Boolean).join("_");
}
```

with:

```ts
  const parts = [dayOf(date), timeOf(date), name, slug([label])];
  return parts.filter(Boolean).join("_");
}

/** The time of the machine, such as 090503. */
export function timeOf(date: Date): string {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(two)
    .join("");
}
```

In `src/core/cv/edit/file-session.ts`, replace:

```ts
  /** `refused` is what forbids to take the version of the file, or null. */
  readonly changedElsewhere: (refused: P | null) => P;
}
```

with:

```ts
  /** `refused` is what forbids to take the version of the file, or null. */
  readonly changedElsewhere: (refused: P | null) => P;
  /** What forbids to read and to write now, such as a folder that is in the trash, or null. */
  readonly gone?: () => Promise<P | null>;
}
```

In `src/core/cv/edit/file-session.ts`, replace:

```ts
  async function save() {
    const found = await disk.readText(path);
```

with:

```ts
  /** Without this, writing would create again a folder that somebody moved. */
  async function isGone() {
    const gone = (await kind.gone?.()) ?? null;
    if (gone !== null) problem = gone;
    return gone !== null;
  }

  async function save() {
    if (await isGone()) return;
    const found = await disk.readText(path);
```

In `src/core/cv/edit/file-session.ts`, replace:

```ts
  async function keepMine() {
```

with:

```ts
  async function keepMine() {
    if (await isGone()) return;
```

In `src/core/cv/edit/file-session.ts`, replace:

```ts
  async function takeFile() {
```

with:

```ts
  async function takeFile() {
    if (await isGone()) return;
```

Create `src/core/jobs/edit/gone.ts`:

```ts
import type { CvStore } from "../../cv/load-cv.ts";
import type { ApplicationProblem } from "../application.ts";

/** Gives a function that says whether an application is no longer in its folder. */
export function goneFrom(
  name: string,
  { disk, paths }: CvStore,
): () => Promise<ApplicationProblem | null> {
  return async () => {
    const content = await disk.readText(paths.application(name));
    return content === null ? { name: "application-not-found" } : null;
  };
}
```

In `src/core/jobs/edit/session.ts`, replace:

```ts
import type { ApplicationEditProblem } from "./problems.ts";
```

with:

```ts
import { goneFrom } from "./gone.ts";
import type { ApplicationEditProblem } from "./problems.ts";
```

In `src/core/jobs/edit/session.ts`, replace:

```ts
      typedIn: (asked) => (asked.do === "set" ? asked.field : null),
```

with:

```ts
      typedIn: (asked) => (asked.do === "set" ? asked.field : null),
      gone: goneFrom(name, store),
```

In `src/core/jobs/edit/letter.ts`, replace:

```ts
import type { ApplicationEditProblem } from "./problems.ts";
```

with:

```ts
import { goneFrom } from "./gone.ts";
import type { ApplicationEditProblem } from "./problems.ts";
```

In `src/core/jobs/edit/letter.ts`, replace:

```ts
  { disk, paths }: CvStore,
): Promise<LetterSession> {
  const path = paths.letter(name);
```

with:

```ts
  store: CvStore,
): Promise<LetterSession> {
  const { disk, paths } = store;
  const path = paths.letter(name);
```

In `src/core/jobs/edit/letter.ts`, replace:

```ts
  return openFileSession({ disk, path, content, value }, kind);
```

with:

```ts
  const gone = goneFrom(name, store);
  return openFileSession({ disk, path, content, value }, { ...kind, gone });
```

In `src/messages/en.ts`, replace:

```ts
  const sentence =
    problem.name === "application-changed-elsewhere"
      ? `Another program changed ${problem.file}. Nothing was replaced.`
      : errorMessages[problem.name];
```

with:

```ts
  if (problem.name === "application-not-found") {
    return "This application is no longer in its folder, perhaps because it is in the trash. Nothing is saved until it is back.";
  }
  const sentence =
    problem.name === "application-changed-elsewhere"
      ? `Another program changed ${problem.file}. Nothing was replaced.`
      : errorMessages[problem.name];
```

- [ ] **Run the tests to verify they pass**

```
pnpm run format
node --test src/core/jobs/dashboard/trash.test.ts src/adapters/disk.test.ts src/core/jobs/edit/*.test.ts src/core/cv/edit/*.test.ts
pnpm run check
```

- [ ] **Commit**

```
git add src
git commit -m "Move an application to the trash"
```
