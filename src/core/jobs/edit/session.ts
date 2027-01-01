import {
  openFileSession,
  type FileSession,
} from "../../cv/edit/file-session.ts";
import type { Cv } from "../../cv/format.ts";
import { loadCv, type CvStore } from "../../cv/load-cv.ts";
import type { CvProblem } from "../../cv/problems.ts";
import { fail, succeed, type Result } from "../../result.ts";
import {
  readApplication,
  writeApplication,
  type Application,
  type ApplicationProblem,
} from "../application.ts";
import { loadApplicationFile } from "../load-application.ts";
import {
  changeApplication,
  type ApplicationChange,
} from "./change-application.ts";
import type { ApplicationEditProblem } from "./problems.ts";

/** An application that is open, with the CV that it starts from. */
export interface ApplicationSession extends FileSession<
  Application,
  ApplicationChange,
  ApplicationEditProblem
> {
  /** The CV, as its file held it when it was last right. */
  readonly cv: () => Cv;
  /** What is wrong with this file now, or null. */
  readonly cvProblem: () => CvProblem | null;
  /** Reads the file of the CV again. */
  readonly readCv: () => Promise<void>;
}

export async function openApplication(
  name: string,
  store: CvStore,
): Promise<Result<ApplicationSession, ApplicationProblem | CvProblem>> {
  const loaded = await loadApplicationFile(name, store);
  if (!loaded.ok) return loaded;
  const { content, application } = loaded.value;
  const first = await loadCv(application.cv, store);
  if (!first.ok) return first;
  let cv = first.value;
  let cvProblem: CvProblem | null = null;

  /** What a file holds. One that starts from another CV would need to be opened again. */
  function read(found: string | null): Result<Application, ApplicationProblem> {
    if (found === null) return fail({ name: "application-not-found" });
    const result = readApplication(found);
    return result.ok && result.value.cv !== application.cv
      ? fail({ name: "application-invalid", fields: ["cv"] })
      : result;
  }

  const path = store.paths.application(name);
  const session = openFileSession<
    Application,
    ApplicationChange,
    ApplicationEditProblem
  >(
    { disk: store.disk, path, content, value: application },
    {
      read,
      write: writeApplication,
      finish: (draft) => readApplication(writeApplication(draft)),
      change: (draft, asked) => changeApplication(draft, asked, cv),
      typedIn: (asked) => {
        if (asked.do === "write") return asked.field;
        return asked.do === "resize" ? "scale" : null;
      },
      changedElsewhere: (refused) => ({
        ...{ name: "application-changed-elsewhere", file: "application.json" },
        // What reads a file gives no other problem.
        refused: refused as ApplicationProblem | null,
      }),
    },
  );
  return succeed({
    ...session,
    cv: () => cv,
    cvProblem: () => cvProblem,
    readCv: async () => {
      const found = await loadCv(application.cv, store);
      if (found.ok) cv = found.value;
      cvProblem = found.ok ? null : found.problem;
    },
  });
}
