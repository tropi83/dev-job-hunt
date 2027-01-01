import type { Calls } from "../../cv/edit/page-server.ts";
import {
  openSession,
  type EditProblem,
  type Session,
} from "../../cv/edit/session.ts";
import type { CvStore } from "../../cv/load-cv.ts";

/** The editor of the CV of an application. */
export interface CvPage {
  readonly calls: Calls;
  /** What would lose something that was changed in the CV, or null. */
  readonly unsaved: () => Promise<EditProblem | null>;
}

const names = [
  ...["open", "change", "undo", "redo", "save", "keep", "take"],
  ...["measure", "fit"],
];

/** Opens the CV once its page is asked for: until then, it is only read. */
export function openCvPage(
  name: string,
  store: CvStore,
  callsOf: (session: Session) => Calls,
): CvPage {
  let opened: { readonly session: Session; readonly calls: Calls } | null =
    null;

  /** Whether the file changed elsewhere, when nothing that was written here would be lost. */
  async function isOld(session: Session) {
    const unsaved = await session.unsaved();
    return unsaved === null && session.state().problem !== null;
  }

  async function open() {
    if (opened !== null && !(await isOld(opened.session))) return;
    const session = await openSession(name, store);
    if (!session.ok) return;
    opened = { session: session.value, calls: callsOf(session.value) };
  }

  const answer = (call: string) => async (body: unknown) => {
    if (call === "open") await open();
    return (await opened?.calls[call]?.(body)) ?? null;
  };
  return {
    calls: Object.fromEntries(names.map((it) => [it, answer(it)])),
    unsaved: async () => (await opened?.session.unsaved()) ?? null,
  };
}
