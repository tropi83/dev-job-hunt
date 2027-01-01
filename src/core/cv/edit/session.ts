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
