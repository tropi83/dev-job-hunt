import { z } from "zod";
import {
  fieldsOf,
  refusalOf,
  scales,
  sessionCalls,
  showProblem,
} from "../../cv/edit/calls.ts";
import type { Measurer } from "../../cv/edit/measurer.ts";
import type { Calls } from "../../cv/edit/page-server.ts";
import { sectionTypes } from "../../cv/edit/blanks.ts";
import { finishCv } from "../../cv/edit/change-cv.ts";
import { itemFields, panelFields } from "../../cv/edit/item-fields.ts";
import type { EditProblem } from "../../cv/edit/session.ts";
import { plainKeys, type Report } from "../../cv/edit/view.ts";
import { contactTypes } from "../../cv/format.ts";
import { writeEditedPage } from "../../cv/page.ts";
import type { Result } from "../../result.ts";
import type { Theme } from "../../theme/theme.ts";
import { adaptAnyway } from "../adapt-cv.ts";
import { lastStep } from "../application.ts";
import type { ApplyingProblem } from "../make-application.ts";
import { applicationChange } from "./change-application.ts";
import { compareSheets, differingParts } from "./compare.ts";
import type { CvPage } from "./cv-page.ts";
import type { LetterSession } from "./letter.ts";
import type { ApplicationEditProblem } from "./problems.ts";
import type { ApplicationSession } from "./session.ts";
import { shareSkill, showSkills } from "./skills.ts";
import type {
  ApplicationOpening,
  ApplicationView,
  ApplicationWords,
  LetterView,
} from "./view.ts";

/** The `words` of a skill of the application. */
const shared = z.strictObject({ skill: z.string() });

/** A letter that is longer is seldom read to its end. */
const mostWords = 300;

export interface ApplicationEditor {
  readonly application: ApplicationSession;
  readonly letter: LetterSession;
  readonly cvPage: CvPage;
  readonly theme: Theme;
  readonly measurer: Measurer;
  readonly words: ApplicationWords;
  /** The text of the offer, or null when there is none. */
  readonly readOffer: () => Promise<string | null>;
  /** The same as the command: it reads the files. Gives the path of the PDF. */
  readonly exportAll: () => Promise<Result<string, ApplyingProblem>>;
  /** The date of the machine, such as 2027-01-04. */
  readonly today: () => string;
  /** The sentences of the page. */
  readonly describe: {
    readonly problem: (problem: EditProblem | ApplicationEditProblem) => string;
    /** What would refuse the export, or nothing. */
    readonly page: (problem: ApplyingProblem | null) => string;
    readonly export: (path: string) => string;
    readonly letter: (count: number, most: number) => string;
  };
}

/** What the page of an application may ask, and the one of its CV. */
export function applicationCalls({
  application,
  letter,
  cvPage,
  theme,
  measurer,
  words,
  readOffer,
  exportAll,
  today,
  describe,
}: ApplicationEditor): Calls {
  /** Since the editor was opened. */
  let isExported = false;

  const adapted = () =>
    adaptAnyway(application.cv(), application.state().value.changes);

  function view(accepted = true): ApplicationView {
    const { value, problem, ...state } = application.state();
    const { changes, steps } = value;
    const own = application.cv();
    const cvProblem = application.cvProblem();
    const { on, state: step } = lastStep(steps);
    const cv = adapted();
    const { texts, left } = compareSheets(own, cv);
    return {
      ...{ ...state, accepted, cv },
      sheet: writeEditedPage(cv, theme).sheet,
      problem: problem && showProblem(problem, describe.problem),
      skills: showSkills(own, changes),
      differs: differingParts(own, cv),
      changed: texts
        .filter((it) => !it.isSame)
        .map(({ field, before }) => ({ field, before })),
      left: left.map(({ field, text }) => ({ field, text })),
      places: Object.fromEntries(
        texts.flatMap(({ field, own: place }) =>
          place === null || place === field ? [] : [[field, place]],
        ),
      ),
      cvProblem: cvProblem && describe.problem(cvProblem),
      canSend: isExported && step === "prepared",
      sentOn: step === "sent" ? on : null,
    };
  }

  function letterView(accepted = true): LetterView {
    const { value: text, problem, ...state } = letter.state();
    const count = text.split(/\s+/u).filter(Boolean).length;
    return {
      ...{ ...state, accepted, text },
      problem: problem && showProblem(problem, describe.problem),
      length: {
        isRight: count <= mostWords,
        message: describe.letter(count, mostWords),
      },
    };
  }

  async function open(): Promise<ApplicationOpening> {
    await application.readCv();
    const { company, title, url = null } = application.state().value.offer;
    return {
      ...{ ...view(), plainKeys, scales, words, itemFields },
      ...{ contactTypes, sectionTypes },
      // The language is the one of the CV.
      panelFields: panelFields.filter((it) => it !== "language"),
      cvName: application.state().value.cv,
      html: writeEditedPage(adapted(), theme).html,
      offer: { company, title, url, text: await readOffer() },
    };
  }

  const reportOf = (problem: ApplyingProblem | null): Report => ({
    isRight: problem === null,
    message: describe.page(problem),
    // The panel already shows the skills to remove.
    fields: problem?.name === "cv-skill-unknown" ? [] : fieldsOf(problem),
  });

  async function exportFile(): Promise<Report> {
    for (const { finished } of [application, letter]) {
      const all = await finished();
      if (!all.ok) return refusalOf(all.problem, describe.problem);
    }
    const ofCv = await cvPage.unsaved();
    if (ofCv !== null) {
      // Its fields are those of another sheet.
      return { ...refusalOf(ofCv, describe.problem), fields: [] };
    }
    const exported = await exportAll();
    if (!exported.ok) return reportOf(exported.problem);
    isExported = true;
    return { ...reportOf(null), message: describe.export(exported.value) };
  }

  /** The sheet without its empty texts, or null when one of them has to be written first. */
  function finished() {
    const cv = finishCv(adapted());
    return cv.ok ? cv.value : null;
  }

  return {
    ...cvPage.calls,
    ...under("application", {
      ...sessionCalls(application, applicationChange, view),
      open,
      save: async () => {
        await application.readCv();
        await application.save();
        return view();
      },
      measure: async () => {
        const cv = finished();
        return { report: cv && reportOf(await measurer.check(cv)) };
      },
      fit: async () => {
        const { revision } = application.state();
        const cv = finished();
        const fit = cv && (await measurer.fit(cv));
        if (fit === null) return view();
        const { scale: value } = fit;
        const change = { do: "set", field: "scale", value } as const;
        return view(await application.change(change, revision));
      },
      share: async (body) => {
        const { success, data } = shared.safeParse(body);
        if (!success) return null;
        const problem = await cvPage.put((cv) =>
          shareSkill(cv, adapted(), data.skill),
        );
        await application.readCv();
        const shown = view();
        return problem === null
          ? shown
          : { ...shown, cvProblem: describe.problem(problem) };
      },
      export: async () => ({ report: await exportFile() }),
      send: async () => {
        if (!isExported) return view(false);
        const { revision } = application.state();
        const change = { do: "send", on: today() } as const;
        return view(await application.change(change, revision));
      },
    }),
    ...under("letter", {
      ...sessionCalls(letter, z.string(), letterView),
      open: () => Promise.resolve(letterView()),
    }),
  };
}

/** The same calls, in a folder of their own. */
function under(folder: string, calls: Calls): Calls {
  return Object.fromEntries(
    Object.entries(calls).map(([name, call]) => [`${folder}/${name}`, call]),
  );
}
