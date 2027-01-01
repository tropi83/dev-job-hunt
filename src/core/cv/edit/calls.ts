import { z } from "zod";
import type { Theme } from "../../theme/theme.ts";
import { contactTypes } from "../format.ts";
import { writeEditedPage } from "../page.ts";
import { sectionTypes } from "./blanks.ts";
import { changeFormat } from "./change-cv.ts";
import { itemFields, panelFields } from "./item-fields.ts";
import type { Calls } from "./page-server.ts";
import type { EditProblem, Session } from "./session.ts";
import {
  plainKeys,
  type EditorWords,
  type Opening,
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
}

/** What the page of the editor may ask. */
export function editorCalls({
  session,
  theme,
  words,
  describe,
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
      fields: "fields" in problem ? problem.fields : [],
      canTake: "refused" in problem && problem.refused === null,
    };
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
      };
      return Promise.resolve(opening);
    },
    change: async (body) => {
      const { success, data } = askedChange.safeParse(body);
      if (!success) return null;
      return view(await session.change(data.change, data.revision));
    },
    undo: after(session.undo),
    redo: after(session.redo),
    save: after(session.save),
    keep: after(session.keepMine),
    take: after(session.takeFile),
  };
}
