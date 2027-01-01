import { z } from "zod";
import type { Result } from "../../result.ts";
import type { Theme } from "../../theme/theme.ts";
import {
  contactTypes,
  largestScale,
  smallestScale,
  type Cv,
} from "../format.ts";
import { writeEditedPage } from "../page.ts";
import type { MakingProblem } from "../problems.ts";
import { sectionTypes } from "./blanks.ts";
import { changeFormat, finishCv } from "./change-cv.ts";
import type { Changing } from "./file-session.ts";
import { itemFields, panelFields } from "./item-fields.ts";
import type { Measurer } from "./measurer.ts";
import type { Calls } from "./page-server.ts";
import type { EditProblem, Session } from "./session.ts";
import {
  plainKeys,
  type EditorWords,
  type Opening,
  type Report,
  type ShownProblem,
  type View,
} from "./view.ts";

export const scales = { smallest: smallestScale, largest: largestScale };

export interface Editor {
  readonly session: Session;
  readonly theme: Theme;
  readonly words: EditorWords;
  /** The sentence of a problem. */
  readonly describe: (problem: EditProblem) => string;
  readonly measurer: Measurer;
  /** Gives the path of the PDF. Without it, the page belongs to an application, which has its own. */
  readonly exportCv?: (cv: Cv) => Promise<Result<string, MakingProblem>>;
  /** What the page says of what would refuse the export, or of nothing. */
  readonly describePage: (problem: MakingProblem | null) => string;
  readonly describeExport: (path: string) => string;
}

/** What the page of the editor may ask. */
export function editorCalls({
  session,
  theme,
  words,
  describe,
  measurer,
  exportCv,
  describePage,
  describeExport,
}: Editor): Calls {
  function view(accepted = true): View {
    const { problem, ...state } = session.state();
    const { sheet } = writeEditedPage(state.cv, theme);
    const shown = problem && showProblem(problem, describe);
    return { ...state, accepted, sheet, problem: shown };
  }

  const reportOf = (problem: MakingProblem | null): Report => ({
    isRight: problem === null,
    message: describePage(problem),
    fields: fieldsOf(problem),
  });

  /** What an export would do with the draft. */
  async function measure(): Promise<Report | null> {
    const cv = finishCv(session.state().cv);
    return cv.ok ? reportOf(await measurer.check(cv.value)) : null;
  }

  async function exportFile(
    make: NonNullable<Editor["exportCv"]>,
  ): Promise<Report> {
    const cv = await session.finished();
    if (!cv.ok) return refusalOf(cv.problem, describe);
    const exported = await make(cv.value);
    return exported.ok
      ? { ...reportOf(null), message: describeExport(exported.value) }
      : reportOf(exported.problem);
  }

  return {
    open: () => {
      const { html } = writeEditedPage(session.state().cv, theme);
      const opening: Opening = {
        ...{ ...view(), html, words, plainKeys, itemFields, panelFields },
        ...{ contactTypes, sectionTypes, scales },
        isOfApplication: exportCv === undefined,
      };
      return Promise.resolve(opening);
    },
    ...sessionCalls(session, changeFormat, view),
    measure: async () => ({ report: await measure() }),
    fit: async () => {
      const { cv: draft, revision } = session.state();
      const cv = finishCv(draft);
      const fit = cv.ok ? await measurer.fit(cv.value) : null;
      // The page already says what has to be done first.
      if (fit === null) return view();
      const change = { do: "set", field: "scale", value: fit.scale } as const;
      return view(await session.change(change, revision));
    },
    ...(exportCv === undefined
      ? {}
      : { export: async () => ({ report: await exportFile(exportCv) }) }),
  };
}

/** What a page may ask of any file that is open. `view` is what it receives each time. */
export function sessionCalls<C>(
  session: Changing<C>,
  format: z.ZodType<C>,
  view: (accepted?: boolean) => object,
): Calls {
  const asked = z.strictObject({ revision: z.int(), change: z.unknown() });
  const after = (act: () => Promise<void>) => async () => {
    await act();
    return view();
  };
  return {
    change: async (body) => {
      const { success, data } = asked.safeParse(body);
      const change = format.safeParse(data?.change);
      if (!success || !change.success) return null;
      return view(await session.change(change.data, data.revision));
    },
    undo: after(session.undo),
    redo: after(session.redo),
    save: after(session.save),
    keep: after(session.keepMine),
    take: after(session.takeFile),
  };
}

/** What every problem may say. */
interface AnyProblem {
  readonly name: string;
  readonly fields?: readonly string[];
  /** Only for a file that changed elsewhere: what forbids to take its version, or null. */
  readonly refused?: object | string | null;
}

export function showProblem<P extends AnyProblem>(
  problem: P,
  describe: (problem: P) => string,
): ShownProblem {
  return {
    name: problem.name,
    message: describe(problem),
    fields: fieldsOf(problem),
    canTake: problem.refused === null,
  };
}

/** What an export says when something is not saved. */
export function refusalOf<P extends AnyProblem>(
  problem: P,
  describe: (problem: P) => string,
): Report {
  const { message, fields } = showProblem(problem, describe);
  return { isRight: false, message, fields };
}

export function fieldsOf(problem: AnyProblem | null): readonly string[] {
  return problem?.fields ?? [];
}
