import { fail, succeed, type Result } from "../../result.ts";
import type { Cv } from "../format.ts";
import { loadCvFile, type CvStore } from "../load-cv.ts";
import type { CvProblem } from "../problems.ts";
import { readCv, writeCv } from "../read-cv.ts";
import { changeCv, finishCv, type Change, type Put } from "./change-cv.ts";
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
  FileSession<Cv, Change | Put, EditProblem>,
  "state"
> {
  readonly state: () => EditState;
}

const kind: FileKind<Cv, Change | Put, EditProblem> = {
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
