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

const askedChange = z.strictObject({ change: changeFormat, revision: z.int() });

export interface Editor {
  readonly session: Session;
  readonly theme: Theme;
  readonly words: EditorWords;
  /** The sentence of a problem. */
  readonly describe: (problem: EditProblem) => string;
  readonly measurer: Measurer;
  /** Gives the path of the PDF. */
  readonly exportCv: (cv: Cv) => Promise<Result<string, MakingProblem>>;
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
    const shown = problem === null ? null : show(problem);
    return { ...state, accepted, sheet, problem: shown };
  }

  function show(problem: EditProblem): ShownProblem {
    return {
      name: problem.name,
      message: describe(problem),
      fields: fieldsOf(problem),
      canTake: "refused" in problem && problem.refused === null,
    };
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

  async function exportFile(): Promise<Report> {
    const cv = await session.finished();
    if (!cv.ok) {
      const { message, fields } = show(cv.problem);
      return { isRight: false, message, fields };
    }
    const exported = await exportCv(cv.value);
    return exported.ok
      ? { ...reportOf(null), message: describeExport(exported.value) }
      : reportOf(exported.problem);
  }

  const after = (act: () => Promise<void>) => async () => {
    await act();
    return view();
  };

  return {
    open: () => {
      const { html } = writeEditedPage(session.state().cv, theme);
      const opening: Opening = {
        ...{ ...view(), html, words, plainKeys, itemFields, panelFields },
        ...{ contactTypes, sectionTypes },
        scales: { smallest: smallestScale, largest: largestScale },
      };
      return Promise.resolve(opening);
    },
    change: async (body) => {
      const { success, data } = askedChange.safeParse(body);
      if (!success) return null;
      return view(await session.change(data.change, data.revision));
    },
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
    export: async () => ({ report: await exportFile() }),
    undo: after(session.undo),
    redo: after(session.redo),
    save: after(session.save),
    keep: after(session.keepMine),
    take: after(session.takeFile),
  };
}

function fieldsOf(problem: EditProblem | MakingProblem | null) {
  return problem !== null && "fields" in problem ? problem.fields : [];
}
