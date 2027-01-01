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
import type { EditProblem } from "../../cv/edit/session.ts";
import {
  plainKeys,
  type Report,
  type ShownProblem,
} from "../../cv/edit/view.ts";
import { writeEditedPage } from "../../cv/page.ts";
import type { Result } from "../../result.ts";
import type { Theme } from "../../theme/theme.ts";
import { adaptAnyway } from "../adapt-cv.ts";
import { lastStep } from "../application.ts";
import type { ApplyingProblem } from "../make-application.ts";
import {
  applicationChange,
  differences,
  writableFields,
} from "./change-application.ts";
import type { CvPage } from "./cv-page.ts";
import type { LetterSession } from "./letter.ts";
import type { ApplicationEditProblem } from "./problems.ts";
import type { ApplicationSession } from "./session.ts";
import { showSkills } from "./skills.ts";
import type {
  ApplicationOpening,
  ApplicationView,
  ApplicationWords,
  LetterView,
} from "./view.ts";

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
    return {
      ...{ ...state, accepted, cv: adapted() },
      sheet: writeEditedPage(adapted(), theme).sheet,
      problem: problem && onSheet(showProblem(problem, describe.problem)),
      skills: showSkills(own, changes.skills),
      differs: differences(changes, own),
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
      ...{ ...view(), plainKeys, scales, words, writable: writableFields },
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
      if (!all.ok) return onSheet(refusalOf(all.problem, describe.problem));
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

  /** Whether the title and the profile can be drawn: an empty one has no size. */
  const isReady = () =>
    application.state().problem?.name !== "application-invalid";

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
      measure: async () => ({
        report: isReady() ? reportOf(await measurer.check(adapted())) : null,
      }),
      fit: async () => {
        const { revision } = application.state();
        const fit = isReady() ? await measurer.fit(adapted()) : null;
        if (fit === null) return view();
        const change = { do: "resize", scale: fit.scale } as const;
        return view(await application.change(change, revision));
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

/** With the fields of the file as the sheet names them, which has no others. */
function onSheet<T extends Pick<ShownProblem, "fields">>(shown: T): T {
  const fields = shown.fields.map((it) => it.replace(/^changes\./u, "basics."));
  const isOnSheet = (field: string) =>
    writableFields.some((it) => it === field);
  return { ...shown, fields: fields.filter(isOnSheet) };
}
