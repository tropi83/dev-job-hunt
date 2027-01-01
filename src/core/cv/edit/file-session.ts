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
