---
title: Save each change
order: 2
issue: 92
github:
  state: closed
  pr: 98
  merged_at: 2027-01-01T17:10:50Z
  synced_at: 2027-01-01T17:29:11.813Z
---

# Save each change

Saving straight to the data folder is what this editor has to do well. This task holds the CV that is open, applies each change to it, and
writes the file at once. It never replaces a version that it does not know, never writes a CV that the other commands would refuse, and can
take back the last hundred actions. It has no page and no server yet: a disk in memory is enough to prove all of it.

**Files**

- Create: `src/core/cv/edit/session.ts`
- Modify: `src/core/cv/load-cv.ts`, `src/core/cv/read-cv.ts`, `src/core/cv/create-cv.ts`
- Test: `src/core/cv/edit/session.test.ts`

**Interfaces**

- Consumes, from `src/core/cv/edit/change-cv.ts`: `Change`, `changeCv(draft, change): Cv | null` and
  `finishCv(draft): Result<Cv, CvProblem>`. From `src/core/cv/load-cv.ts`: `CvStore`, which holds a `Disk` and the `DataPaths`.
- Produces, in `src/core/cv/edit/session.ts`: `openSession(name: string, store: CvStore): Promise<Result<Session, CvProblem>>`. A `Session`
  has `state(): EditState`, `change(change, revision): Promise<boolean>`, `undo()`, `redo()`, `save()`, `keepMine()`, `takeFile()`, which
  give a promise of nothing, and `finished(): Promise<Result<Cv, EditProblem>>`.
- `EditState` is `{ cv, revision, problem, canUndo, canRedo }`. `problem` is null when all is in the file.
- `EditProblem` is a `CvProblem`, `{ name: "output-locked" }`, or `{ name: "cv-changed-elsewhere", refused }`, where `refused` is the problem
  that forbids to take the version of the file, or null.
- Produces, in `src/core/cv/read-cv.ts`: `writeCv(cv): string`, the text of a file.

- [ ] **Write the failing test**

Create `src/core/cv/edit/session.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../data-paths.ts";
import { exampleCv } from "../example.ts";
import type { Cv } from "../format.ts";
import { openSession } from "./session.ts";

const paths = dataPaths("/data", "linux");
const path = "/data/cvs/web.json";
// Written by hand: the editor would not put it on one line.
const byHand = JSON.stringify(exampleCv);

async function opened(locked: string[] = []) {
  const disk = memoryDisk({ [path]: byHand }, { locked });
  const session = await openSession("web", { disk, paths });
  assert.ok(session.ok);
  const saved = () => JSON.parse(String(disk.files.get(path))) as Cv;
  const { change, state } = session.value;
  const label = (value: string) =>
    change({ do: "set", field: "basics.label", value }, state().revision);
  return { ...session.value, disk, saved, label };
}

const other = JSON.stringify({ ...exampleCv, scale: 0.9 });

test("a CV that cannot be read is not opened", async () => {
  const disk = memoryDisk({ [path]: "{" });
  const problemOf = async (name: string) => {
    const session = await openSession(name, { disk, paths });
    return session.ok ? null : session.problem.name;
  };
  assert.equal(await problemOf("web"), "cv-unreadable");
  assert.equal(await problemOf("absent"), "cv-not-found");
  assert.equal(await problemOf("My CV"), "cv-name-invalid");
});

test("the file is left alone until something changes", async () => {
  const { disk, save, state } = await opened();
  await save();
  assert.equal(disk.files.get(path), byHand);
  assert.deepEqual(state(), {
    ...{ cv: exampleCv, revision: 0, problem: null },
    ...{ canUndo: false, canRedo: false },
  });
});

test("a change is in the file at once", async () => {
  const { label, saved, state } = await opened();
  assert.equal(await label("Tester"), true);
  assert.equal(saved().basics.label, "Tester");
  assert.equal(state().problem, null);
  assert.equal(state().revision, 1);
});

test("changes that come together are made one after the other", async () => {
  const { change, saved } = await opened();
  const list = "basics.contacts";
  const results = await Promise.all([
    change({ do: "move", list, from: 0, to: 2 }, 0),
    change({ do: "remove", field: `${list}[0]` }, 1),
    change({ do: "remove", field: `${list}[0]` }, 2),
  ]);
  assert.deepEqual(results, [true, true, true]);
  assert.deepEqual(
    saved().basics.contacts.map(({ type }) => type),
    ["location"],
  );
});

test("a change made from an older sheet is refused, and so is one that is not possible", async () => {
  const { change, label, saved, state } = await opened();
  await label("Tester");
  const field = "basics.label";
  assert.equal(await change({ do: "set", field, value: "Late" }, 0), false);
  assert.equal(await change({ do: "remove", field }, 1), false);
  assert.equal(saved().basics.label, "Tester");
  assert.equal(state().revision, 1);
});

test("a required text that is empty leaves the last right version in the file", async () => {
  const { label, saved, state } = await opened();
  await label("Tester");
  await label("");
  assert.deepEqual(state().problem, {
    name: "cv-invalid",
    fields: ["basics.label"],
  });
  assert.equal(state().cv.basics.label, "");
  assert.equal(saved().basics.label, "Tester");
  await label("Developer");
  assert.equal(state().problem, null);
  assert.equal(saved().basics.label, "Developer");
});

test("a file changed elsewhere is not replaced without a word", async () => {
  const { disk, label, save, state } = await opened();
  disk.files.set(path, other);
  await save();
  const problem = { name: "cv-changed-elsewhere", refused: null };
  assert.deepEqual(state().problem, problem);
  await label("Tester");
  assert.deepEqual(state().problem, problem);
  assert.equal(disk.files.get(path), other);
});

test("the version of the editor is kept when it is asked", async () => {
  const { disk, label, keepMine, saved, state } = await opened();
  disk.files.set(path, other);
  await label("Tester");
  await keepMine();
  assert.equal(state().problem, null);
  assert.deepEqual([saved().basics.label, saved().scale], ["Tester", 1]);
});

test("the version of the file is taken when it is asked, and undo brings back the other", async () => {
  const { disk, label, takeFile, undo, saved, state } = await opened();
  disk.files.set(path, other);
  await label("Tester");
  await takeFile();
  assert.equal(state().problem, null);
  assert.equal(state().cv.scale, 0.9);
  assert.equal(disk.files.get(path), other);
  await undo();
  assert.deepEqual([saved().basics.label, saved().scale], ["Tester", 1]);
});

test("a file that is no longer a CV cannot be taken, and one that is gone can be written again", async () => {
  const { disk, label, takeFile, keepMine, saved, state } = await opened();
  disk.files.set(path, "{");
  await label("Tester");
  await takeFile();
  assert.deepEqual(state().problem, {
    name: "cv-changed-elsewhere",
    refused: { name: "cv-unreadable" },
  });
  disk.files.delete(path);
  await takeFile();
  assert.deepEqual(state().problem, {
    name: "cv-changed-elsewhere",
    refused: { name: "cv-not-found" },
  });
  assert.equal(state().cv.basics.label, "Tester");
  await keepMine();
  assert.equal(saved().basics.label, "Tester");
});

test("a file that was only arranged in another way is the same version", async () => {
  const { disk, label, saved, state } = await opened();
  disk.files.set(path, JSON.stringify(exampleCv, null, 4));
  await label("Tester");
  assert.equal(state().problem, null);
  assert.equal(saved().basics.label, "Tester");
});

test("a file that another program holds is written once it is free", async () => {
  const locked = [path];
  const { disk, label, save, saved, state } = await opened(locked);
  await label("Tester");
  assert.deepEqual(state().problem, { name: "output-locked" });
  assert.equal(disk.files.get(path), byHand);
  locked.pop();
  await save();
  assert.equal(state().problem, null);
  assert.equal(saved().basics.label, "Tester");
});

test("undo and redo go back and forth, in the file too", async () => {
  const { change, label, undo, redo, saved, state } = await opened();
  await label("Tester");
  await change({ do: "remove", field: "sections[0]" }, state().revision);
  await undo();
  assert.deepEqual(saved().sections, exampleCv.sections);
  assert.deepEqual([state().canUndo, state().canRedo], [true, true]);
  await undo();
  assert.deepEqual(saved(), exampleCv);
  assert.equal(state().canUndo, false);
  await undo();
  await redo();
  assert.equal(saved().basics.label, "Tester");
  await label("Developer");
  assert.equal(state().canRedo, false);
});

test("what is typed in one text is one action, and the same text again is none", async () => {
  const { change, label, undo, state } = await opened();
  await label("T");
  await label("Te");
  await label("Te");
  assert.equal(state().revision, 2);
  const field = "basics.firstName";
  await change({ do: "set", field, value: "Dominique" }, 2);
  await undo();
  assert.equal(state().cv.basics.label, "Te");
  await undo();
  assert.deepEqual(state().cv, exampleCv);
});

test("a hundred actions can be taken back, and no more", async () => {
  const { change, undo, state } = await opened();
  const list = "basics.contacts";
  for (let count = 0; count < 101; count++) {
    await change({ do: "move", list, from: 0, to: 1 }, count);
  }
  let undone = 0;
  for (; state().canUndo; undone++) await undo();
  assert.equal(undone, 100);
});

test("the finished CV is the one of the file, or the reason why it is not", async () => {
  const { change, label, finished, saved } = await opened();
  await change({ do: "add", list: "sections[7].lines" }, 0);
  assert.deepEqual(await finished(), { ok: true, value: saved() });
  await label("");
  assert.deepEqual(await finished(), {
    ok: false,
    problem: { name: "cv-invalid", fields: ["basics.label"] },
  });
});
```

- [ ] **Run it to verify it fails**

```
node --test src/core/cv/edit/session.test.ts
```

Expected: the file fails, because its module does not exist.

- [ ] **Write the implementation**

Create `src/core/cv/edit/session.ts`:

```ts
import { fail, succeed, type Result } from "../../result.ts";
import type { Cv } from "../format.ts";
import { loadCvFile, type CvStore } from "../load-cv.ts";
import type { CvProblem } from "../problems.ts";
import { readCv, writeCv } from "../read-cv.ts";
import { changeCv, finishCv, type Change } from "./change-cv.ts";

/** Why what the person sees is not in the file. */
export type EditProblem =
  | CvProblem
  | { readonly name: "output-locked" }
  | {
      readonly name: "cv-changed-elsewhere";
      /** What forbids to take the version of the file, or null. */
      readonly refused: CvProblem | null;
    };

export interface EditState {
  /** The draft: its texts may be empty. */
  readonly cv: Cv;
  /** Grows each time the draft changes. */
  readonly revision: number;
  /** Null when all is in the file. */
  readonly problem: EditProblem | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/** A CV that is open. What is asked together is done one after the other. */
export interface Session {
  readonly state: () => EditState;
  /** False when the change is refused, or when it was made from a draft that is no longer the last. */
  readonly change: (change: Change, revision: number) => Promise<boolean>;
  readonly undo: () => Promise<void>;
  readonly redo: () => Promise<void>;
  /** Writes what is not in the file yet. Also says whether the file changed elsewhere. */
  readonly save: () => Promise<void>;
  /** Replaces the file, whatever it holds now. */
  readonly keepMine: () => Promise<void>;
  /** Takes what the file holds now. Undo brings back the draft. */
  readonly takeFile: () => Promise<void>;
  /** What the file holds, or why it does not hold the draft. */
  readonly finished: () => Promise<Result<Cv, EditProblem>>;
}

const mostSteps = 100;

export async function openSession(
  name: string,
  store: CvStore,
): Promise<Result<Session, CvProblem>> {
  const loaded = await loadCvFile(name, store);
  if (!loaded.ok) return loaded;
  const { disk } = store;
  const path = store.paths.cv(name);

  let draft = loaded.value.cv;
  let revision = 0;
  let problem: EditProblem | null = null;
  /** What the file held when it was last read or written, letter by letter. */
  let known: string | null = loaded.value.content;
  /** The same CV, as the editor writes it. */
  let saved = writeCv(draft);
  let past: Cv[] = [];
  let future: Cv[] = [];
  /** The text that the last action wrote: typing goes on, and stays one action. */
  let typed: string | null = null;

  function show(next: Cv) {
    draft = next;
    revision++;
  }

  function remember() {
    past = [...past, draft].slice(-mostSteps);
    future = [];
    typed = null;
  }

  async function save() {
    const found = await disk.readText(path);
    if (found !== known) {
      const read = readFound(found);
      if (!read.ok || writeCv(read.value) !== saved) {
        const refused = read.ok ? null : read.problem;
        problem = { name: "cv-changed-elsewhere", refused };
        return;
      }
      known = found;
    }
    const finished = finishCv(draft);
    if (!finished.ok) {
      ({ problem } = finished);
      return;
    }
    const content = writeCv(finished.value);
    if (content !== saved) {
      if (!(await disk.replaceFile(path, content))) {
        problem = { name: "output-locked" };
        return;
      }
      known = content;
      saved = content;
    }
    problem = null;
  }

  async function change(asked: Change, from: number) {
    if (from !== revision) return false;
    const next = changeCv(draft, asked);
    if (next === null) return false;
    if (writeCv(next) !== writeCv(draft)) {
      const field = asked.do === "set" ? asked.field : null;
      if (field === null || field !== typed) remember();
      typed = field;
      show(next);
    }
    await save();
    return true;
  }

  async function undo() {
    const before = past.pop();
    if (before === undefined) return;
    future.push(draft);
    typed = null;
    show(before);
    await save();
  }

  async function redo() {
    const after = future.pop();
    if (after === undefined) return;
    past.push(draft);
    typed = null;
    show(after);
    await save();
  }

  async function keepMine() {
    known = await disk.readText(path);
    saved = "";
    await save();
  }

  async function takeFile() {
    const found = await disk.readText(path);
    const read = readFound(found);
    if (!read.ok) {
      problem = { name: "cv-changed-elsewhere", refused: read.problem };
      return;
    }
    remember();
    show(read.value);
    known = found;
    saved = writeCv(read.value);
    problem = null;
  }

  async function finished(): Promise<Result<Cv, EditProblem>> {
    await save();
    return problem === null ? finishCv(draft) : fail(problem);
  }

  const inTurn = oneAfterTheOther();
  return succeed({
    state: () => ({
      ...{ cv: draft, revision, problem },
      ...{ canUndo: past.length > 0, canRedo: future.length > 0 },
    }),
    change: (asked, from) => inTurn(() => change(asked, from)),
    undo: () => inTurn(undo),
    redo: () => inTurn(redo),
    save: () => inTurn(save),
    keepMine: () => inTurn(keepMine),
    takeFile: () => inTurn(takeFile),
    finished: () => inTurn(finished),
  });
}

function readFound(content: string | null): Result<Cv, CvProblem> {
  return content === null ? fail({ name: "cv-not-found" }) : readCv(content);
}

/** Gives a function that waits for the end of what it was given before, even when it failed. */
function oneAfterTheOther() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(act: () => Promise<T>): Promise<T> => {
    const next = last.then(act);
    last = next.catch(() => null);
    return next;
  };
}
```

In `src/core/cv/load-cv.ts`, replace:

```ts
export async function loadCv(
  name: string,
  { disk, paths }: CvStore,
): Promise<Result<Cv, CvProblem>> {
  if (!isName(name)) return fail({ name: "cv-name-invalid" });
  const content = await disk.readText(paths.cv(name));
  return content === null ? fail({ name: "cv-not-found" }) : readCv(content);
}
```

with:

```ts
export async function loadCv(
  name: string,
  store: CvStore,
): Promise<Result<Cv, CvProblem>> {
  const loaded = await loadCvFile(name, store);
  return loaded.ok ? succeed(loaded.value.cv) : loaded;
}

/** The same, with the text of the file. */
export async function loadCvFile(
  name: string,
  { disk, paths }: CvStore,
): Promise<Result<{ content: string; cv: Cv }, CvProblem>> {
  if (!isName(name)) return fail({ name: "cv-name-invalid" });
  const content = await disk.readText(paths.cv(name));
  if (content === null) return fail({ name: "cv-not-found" });
  const cv = readCv(content);
  return cv.ok ? succeed({ content, cv: cv.value }) : cv;
}
```

In `src/core/cv/load-cv.ts`, replace:

```ts
import { fail, type Result } from "../result.ts";
```

with:

```ts
import { fail, succeed, type Result } from "../result.ts";
```

In `src/core/cv/read-cv.ts`, replace:

```ts
function isObject(json: unknown): json is Record<string, unknown> {
```

with:

```ts
/** The text of a file, as `readCv` reads it. */
export function writeCv(cv: Cv): string {
  return `${JSON.stringify(cv, null, 2)}\n`;
}

function isObject(json: unknown): json is Record<string, unknown> {
```

In `src/core/cv/create-cv.ts`, replace:

```ts
  const json = `${JSON.stringify(content.value, null, 2)}\n`;
  if (!(await disk.createFile(path, json))) {
```

with:

```ts
  if (!(await disk.createFile(path, writeCv(content.value)))) {
```

In `src/core/cv/create-cv.ts`, replace:

```ts
import type { CvProblem } from "./problems.ts";
```

with:

```ts
import type { CvProblem } from "./problems.ts";
import { writeCv } from "./read-cv.ts";
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/cv/**/*.test.ts"
pnpm run format
git add src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Save each change"
```
