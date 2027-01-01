---
title: Save the letter as a CV is saved
order: 1
issue: 106
github:
  state: closed
  pr: 113
  merged_at: 2027-01-01T20:25:48Z
  synced_at: 2027-01-01T21:23:57.483Z
---

# Save the letter as a CV is saved

The editor will save three kinds of files: a CV, an application and its letter. What protects a CV today, its history, the comparison with the
file and the writing in one step, was written for a CV alone. This task takes it out of `session.ts` without changing what it does, and uses
it for the letter, which is the simplest of the two others. The tests of a CV stay as they are and pass: they prove that nothing moved.

**Files**

- Create: `src/core/cv/edit/file-session.ts`, `src/core/jobs/edit/letter.ts`, `src/core/jobs/edit/problems.ts`
- Modify: `src/core/cv/edit/session.ts`, `src/core/jobs/make-application.ts`
- Test: `src/core/jobs/edit/letter.test.ts`, `src/core/jobs/make-application.test.ts`

**Interfaces**

- Consumes: `Disk` of `src/core/disk.ts`, `CvStore` of `src/core/cv/load-cv.ts`, `paths.letter(name)`.
- Produces, in `src/core/cv/edit/file-session.ts`: `openFileSession(file, kind): FileSession<T, C, P>`, where `T` is the content, `C` a change
  and `P` the problems. `file` is `{ disk, path, content, value }`, and `kind` is a `FileKind`, which says how to read, write, finish and change
  the content. A `FileSession` has `state(): FileState<T, P>`, `finished(): Promise<Result<T, P>>`, `unsaved(): Promise<P | null>`, and the
  methods of `Changing<C>`: `change(change, revision)`, `undo`, `redo`, `save`, `keepMine`, `takeFile`.
- `FileState` is `{ value, revision, problem, canUndo, canRedo }`.
- `finished` refuses as soon as the file is not what the editor shows. `unsaved` only gives a problem when something of the person would be
  lost: a file that another program changed, while nothing was written here, is not one.
- Produces, in `src/core/jobs/edit/letter.ts`: `openLetter(name, store): Promise<LetterSession>`, a `FileSession` whose content and whose
  changes are the whole text.
- Produces, in `src/core/jobs/edit/problems.ts`: `ApplicationEditProblem`, which is an `ApplicationProblem`, `{ name: "output-locked" }` or
  `{ name: "application-changed-elsewhere", file, refused }`.
- `Session` of `src/core/cv/edit/session.ts` keeps its shape, and gains `unsaved`.

- [ ] **Write the failing test**

Create `src/core/jobs/edit/letter.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDisk } from "../../../testing/memory-disk.ts";
import { dataPaths } from "../../cv/data-paths.ts";
import { openLetter } from "./letter.ts";

const path = "/data/applications/workshop/letter.txt";
const store = { paths: dataPaths("/data", "linux") };

async function opened(content: string | null, locked: string[] = []) {
  const files = content === null ? {} : { [path]: content };
  const disk = memoryDisk(files, { locked });
  const session = await openLetter("workshop", { ...store, disk });
  const write = (text: string) =>
    session.change(text, session.state().revision);
  return { ...session, write, disk, saved: () => disk.files.get(path) };
}

const elsewhere = {
  name: "application-changed-elsewhere",
  file: "letter.txt",
  refused: null,
};

test("what is written is in the file, letter by letter", async () => {
  const { write, saved, state } = await opened("Hello,\n");
  await write("  Hello,\n\n\tCamille  \n");
  assert.equal(saved(), "  Hello,\n\n\tCamille  \n");
  assert.equal(state().problem, null);
});

test("a letter that does not exist is created by its first change, and not before", async () => {
  const { write, save, saved, state } = await opened(null);
  await save();
  assert.deepEqual([state().value, saved()], ["", undefined]);
  await write("H");
  assert.equal(saved(), "H");
});

test("line breaks have one form, and the file is not written for that", async () => {
  const { save, state, saved, write } = await opened("One\r\ntwo");
  await save();
  assert.deepEqual([state().value, saved()], ["One\ntwo", "One\r\ntwo"]);
  await write("One\r\ntwo\r\nthree");
  assert.equal(saved(), "One\ntwo\nthree");
});

test("each pause is an action, that Undo takes back and Redo makes again", async () => {
  const { write, undo, redo, saved } = await opened("");
  await write("One");
  await write("One two");
  await undo();
  assert.equal(saved(), "One");
  await redo();
  assert.equal(saved(), "One two");
});

test("a letter that is emptied leaves an empty file, even when the other version was asked about", async () => {
  const { disk, write, keepMine, saved, state } = await opened("Hello,");
  await write("");
  assert.equal(saved(), "");
  disk.files.set(path, "From Claude");
  await write("");
  await keepMine();
  assert.deepEqual([saved(), state().problem], ["", null]);
});

test("a letter changed elsewhere asks which version to keep", async () => {
  const { disk, write, takeFile, undo, saved, state } = await opened("Hello,");
  disk.files.set(path, "From Claude");
  await write("Mine");
  assert.deepEqual(state().problem, elsewhere);
  assert.equal(saved(), "From Claude");
  await takeFile();
  assert.deepEqual([state().value, state().problem], ["From Claude", null]);
  await undo();
  assert.equal(saved(), "Mine");
});

test("nothing is lost when only the file changed, and something is when both did", async () => {
  const { disk, write, unsaved, finished } = await opened("Hello,");
  assert.equal(await unsaved(), null);
  disk.files.set(path, "From Claude");
  assert.equal(await unsaved(), null);
  assert.deepEqual(await finished(), { ok: false, problem: elsewhere });
  await write("Mine");
  assert.deepEqual(await unsaved(), elsewhere);
});

test("a letter that another program holds is not lost", async () => {
  const locked = [path];
  const { write, unsaved, saved } = await opened("Hello,", locked);
  await write("Mine");
  assert.deepEqual(await unsaved(), { name: "output-locked" });
  locked.pop();
  assert.equal(await unsaved(), null);
  assert.equal(saved(), "Mine");
});
```

In `src/core/jobs/make-application.test.ts`, replace:

```ts
test("an export without a letter is made too", async () => {
  const it = exporter();
  assert.ok((await exportApplication(order, it)).ok);
  assert.equal(it.disk.files.has(`${folder}/letter.txt`), false);
});
```

with:

```ts
test("an export without a letter, or with one that has no word, is made too", async () => {
  for (const files of [{}, { [`${source}/letter.txt`]: " \n" }]) {
    const it = exporter(files);
    assert.ok((await exportApplication(order, it)).ok);
    assert.equal(it.disk.files.has(`${folder}/letter.txt`), false);
  }
});
```

- [ ] **Run it to verify it fails**

```
node --test "src/core/jobs/**/*.test.ts"
```

Expected: `letter.test.ts` fails, because its module does not exist, and so does the export with a letter that has no word.

- [ ] **Write the implementation**

Create `src/core/cv/edit/file-session.ts`:

```ts
import type { Disk } from "../../disk.ts";
import { fail, type Result } from "../../result.ts";

/** What a session has to know of one kind of file. `T` is its content, `C` a change, `P` a problem. */
export interface FileKind<T, C, P> {
  /** Null when there is no file. */
  readonly read: (content: string | null) => Result<T, P>;
  readonly write: (value: T) => string;
  /** What goes in the file, or what has to be put right in the draft first. */
  readonly finish: (draft: T) => Result<T, P>;
  /** The draft after a change, or null when it is refused. */
  readonly change: (draft: T, asked: C) => T | null;
  /** The text that a change writes, or null: typing goes on in it, and stays one action. */
  readonly typedIn: (asked: C) => string | null;
  /** `refused` is what forbids to take the version of the file, or null. */
  readonly changedElsewhere: (refused: P | null) => P;
}

export interface FileState<T, P> {
  /** The draft: its texts may be empty. */
  readonly value: T;
  /** Grows each time the draft changes. */
  readonly revision: number;
  /** Null when all is in the file. */
  readonly problem: P | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/** What a page does to a file. What is asked together is done one after the other. */
export interface Changing<C> {
  /** False when the change is refused, or when it was made from a draft that is no longer the last. */
  readonly change: (change: C, revision: number) => Promise<boolean>;
  readonly undo: () => Promise<void>;
  readonly redo: () => Promise<void>;
  /** Writes what is not in the file yet. Also says whether the file changed elsewhere. */
  readonly save: () => Promise<void>;
  /** Replaces the file, whatever it holds now. */
  readonly keepMine: () => Promise<void>;
  /** Takes what the file holds now. Undo brings back the draft. */
  readonly takeFile: () => Promise<void>;
}

/** A file that is open. */
export interface FileSession<T, C, P> extends Changing<C> {
  readonly state: () => FileState<T, P>;
  /** What the file holds, or why it does not hold the draft. */
  readonly finished: () => Promise<Result<T, P>>;
  /** What would lose something of the person, or null. A file that only changed elsewhere does not. */
  readonly unsaved: () => Promise<P | null>;
}

interface OpenFile<T> {
  readonly disk: Disk;
  readonly path: string;
  /** What the file held when it was read, or null when there was none. */
  readonly content: string | null;
  readonly value: T;
}

const mostSteps = 100;

export function openFileSession<T, C, P>(
  { disk, path, content: first, value }: OpenFile<T>,
  kind: FileKind<T, C, P | { readonly name: "output-locked" }>,
): FileSession<T, C, P | { readonly name: "output-locked" }> {
  type Problem = P | { readonly name: "output-locked" };

  let draft = value;
  let revision = 0;
  let problem: Problem | null = null;
  /** What the file held when it was last read or written, letter by letter. */
  let known = first;
  /** The same content, as the editor writes it. Null when the file has to be written again. */
  let saved: string | null = kind.write(draft);
  let past: T[] = [];
  let future: T[] = [];
  /** The text that the last action wrote. */
  let typed: string | null = null;

  function show(next: T) {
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
      const read = kind.read(found);
      if (!read.ok || kind.write(read.value) !== saved) {
        problem = kind.changedElsewhere(read.ok ? null : read.problem);
        return;
      }
      known = found;
    }
    const finished = kind.finish(draft);
    if (!finished.ok) {
      ({ problem } = finished);
      return;
    }
    const content = kind.write(finished.value);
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

  async function change(asked: C, from: number) {
    if (from !== revision) return false;
    const next = kind.change(draft, asked);
    if (next === null) return false;
    if (kind.write(next) !== kind.write(draft)) {
      const field = kind.typedIn(asked);
      if (field === null || field !== typed) remember();
      typed = field;
      show(next);
    }
    await save();
    return true;
  }

  /** Goes one action back in one of the lists, and keeps the way to come back in the other. */
  async function step(from: T[], to: T[]) {
    if (from.length === 0) return;
    const [next] = from.splice(-1) as [T];
    to.push(draft);
    typed = null;
    show(next);
    await save();
  }

  async function keepMine() {
    known = await disk.readText(path);
    saved = null;
    await save();
  }

  async function takeFile() {
    const found = await disk.readText(path);
    const read = kind.read(found);
    if (!read.ok) {
      problem = kind.changedElsewhere(read.problem);
      return;
    }
    remember();
    show(read.value);
    known = found;
    saved = kind.write(read.value);
    problem = null;
  }

  async function finished(): Promise<Result<T, Problem>> {
    await save();
    return problem === null ? kind.finish(draft) : fail(problem);
  }

  async function unsaved() {
    await save();
    const ready = kind.finish(draft);
    return ready.ok && kind.write(ready.value) === saved ? null : problem;
  }

  const inTurn = oneAfterTheOther();
  return {
    state: () => ({
      ...{ value: draft, revision, problem },
      ...{ canUndo: past.length > 0, canRedo: future.length > 0 },
    }),
    change: (asked, from) => inTurn(() => change(asked, from)),
    undo: () => inTurn(() => step(past, future)),
    redo: () => inTurn(() => step(future, past)),
    save: () => inTurn(save),
    keepMine: () => inTurn(keepMine),
    takeFile: () => inTurn(takeFile),
    finished: () => inTurn(finished),
    unsaved: () => inTurn(unsaved),
  };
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

Write `src/core/cv/edit/session.ts` again:

```ts
import { fail, succeed, type Result } from "../../result.ts";
import type { Cv } from "../format.ts";
import { loadCvFile, type CvStore } from "../load-cv.ts";
import type { CvProblem } from "../problems.ts";
import { readCv, writeCv } from "../read-cv.ts";
import { changeCv, finishCv, type Change } from "./change-cv.ts";
import {
  openFileSession,
  type FileKind,
  type FileSession,
  type FileState,
} from "./file-session.ts";

/** Why what the person sees is not in the file. */
export type EditProblem =
  | CvProblem
  | { readonly name: "output-locked" }
  | {
      readonly name: "cv-changed-elsewhere";
      /** What forbids to take the version of the file, or null. */
      readonly refused: CvProblem | null;
    };

export interface EditState extends Omit<FileState<Cv, EditProblem>, "value"> {
  /** The draft: its texts may be empty. */
  readonly cv: Cv;
}

/** A CV that is open. What is asked together is done one after the other. */
export interface Session extends Omit<
  FileSession<Cv, Change, EditProblem>,
  "state"
> {
  readonly state: () => EditState;
}

const kind: FileKind<Cv, Change, EditProblem> = {
  read: readFound,
  write: writeCv,
  finish: finishCv,
  change: changeCv,
  typedIn: (asked) => (asked.do === "set" ? asked.field : null),
  changedElsewhere: (refused) => ({
    name: "cv-changed-elsewhere",
    // What reads a file gives no other problem.
    refused: refused as CvProblem | null,
  }),
};

export async function openSession(
  name: string,
  store: CvStore,
): Promise<Result<Session, CvProblem>> {
  const loaded = await loadCvFile(name, store);
  if (!loaded.ok) return loaded;
  const { content, cv } = loaded.value;
  const path = store.paths.cv(name);
  const file = { disk: store.disk, path, content, value: cv };
  const { state, ...session } = openFileSession(file, kind);
  return succeed({
    ...session,
    state: () => {
      const { value, ...others } = state();
      return { cv: value, ...others };
    },
  });
}

function readFound(content: string | null): Result<Cv, CvProblem> {
  return content === null ? fail({ name: "cv-not-found" }) : readCv(content);
}
```

Create `src/core/jobs/edit/problems.ts`:

```ts
import type { ApplicationProblem } from "../application.ts";

/** Why what the person sees is not in the files of the application. */
export type ApplicationEditProblem =
  | ApplicationProblem
  | { readonly name: "output-locked" }
  | {
      readonly name: "application-changed-elsewhere";
      readonly file: "application.json" | "letter.txt";
      /** What forbids to take the version of the file, or null. */
      readonly refused: ApplicationProblem | null;
    };
```

Create `src/core/jobs/edit/letter.ts`:

```ts
import {
  openFileSession,
  type FileKind,
  type FileSession,
} from "../../cv/edit/file-session.ts";
import type { CvStore } from "../../cv/load-cv.ts";
import { succeed } from "../../result.ts";
import type { ApplicationEditProblem } from "./problems.ts";

/** A letter that is open: each change gives its whole text. */
export type LetterSession = FileSession<string, string, ApplicationEditProblem>;

const kind: FileKind<string, string, ApplicationEditProblem> = {
  read: (content) => succeed(linesOf(content ?? "")),
  write: (text) => text,
  finish: succeed,
  change: (_, text) => linesOf(text),
  // The page sends the text at each pause: one of them is enough to take back.
  typedIn: () => null,
  changedElsewhere: () => ({
    name: "application-changed-elsewhere",
    file: "letter.txt",
    refused: null,
  }),
};

/** Opens the letter of an application, whose name has been checked. Without a file, it is empty. */
export async function openLetter(
  name: string,
  { disk, paths }: CvStore,
): Promise<LetterSession> {
  const path = paths.letter(name);
  const content = await disk.readText(path);
  const value = linesOf(content ?? "");
  return openFileSession({ disk, path, content, value }, kind);
}

/** With the line breaks of a text that a browser gives. */
function linesOf(content: string): string {
  return content.replace(/^\ufeff/u, "").replace(/\r\n?/gu, "\n");
}
```

In `src/core/jobs/make-application.ts`, replace:

```ts
  const letter = await exporter.disk.readText(exporter.paths.letter(name));
```

with:

```ts
  const text = await exporter.disk.readText(exporter.paths.letter(name));
  const letter = text?.trim() === "" ? null : text;
```

- [ ] **Run the tests to verify they pass**

```
node --test "src/core/**/*.test.ts"
pnpm run format
git add src
pnpm run check
```

- [ ] **Commit**

```
git commit -m "Save the letter as a CV is saved"
```
