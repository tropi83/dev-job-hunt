import { z } from "zod";
import {
  changeCv,
  changeFormat,
  finishCv,
  insertIn,
  putIn,
} from "../../cv/edit/change-cv.ts";
import type { Cv } from "../../cv/format.ts";
import { isSame } from "../../json.ts";
import { fail, type Result } from "../../result.ts";
import {
  adaptAnyway,
  changesBetween,
  refusedSkills,
  wordsOf,
} from "../adapt-cv.ts";
import {
  lastStep,
  readApplication,
  writeApplication,
  type Application,
  type ApplicationProblem,
  type Changes,
} from "../application.ts";
import { compareSheets, differingParts } from "./compare.ts";
import { changeSkills, skillActions } from "./skills.ts";

/** All that a page may ask of an application: what it may ask of a CV, and what takes the CV again. */
export const applicationChange = z.discriminatedUnion("do", [
  ...changeFormat.options,
  /** A whole part. */
  z.strictObject({ do: z.literal("restore"), what: z.string() }),
  /** One text, by its field on the sheet. */
  z.strictObject({ do: z.literal("restoreText"), field: z.string() }),
  /** What the sheet left out, by its field in the CV. */
  z.strictObject({ do: z.literal("putBack"), field: z.string() }),
  ...skillActions,
  /** The person confirms a skill that is refused. `skill` is its `words`. */
  z.strictObject({ do: z.literal("keep"), skill: z.string() }),
]);

export type ApplicationChange =
  | z.output<typeof applicationChange>
  /** Only the program asks for it, with the date of today. */
  | { readonly do: "send"; readonly on: string };

/** The draft after a change, or null when it is refused. Its texts may be empty, as those of a CV. */
export function changeApplication(
  draft: Application,
  change: ApplicationChange,
  cv: Cv,
): Application | null {
  if (change.do === "send") {
    const { on } = change;
    return lastStep(draft.steps).state === "prepared"
      ? { ...draft, steps: [...draft.steps, { on, state: "sent" }] }
      : null;
  }
  const before = draft.changes;
  const sheet = changeSheet(before, change, cv);
  const kept = change.do === "keep" ? change.skill : null;
  return (
    sheet && { ...draft, changes: keepChanges(cv, sheet, { before, kept }) }
  );
}

/** What goes in the file, without the empty texts. The fields of a problem are those of the sheet. */
export function finishApplication(
  draft: Application,
  cv: Cv,
): Result<Application, ApplicationProblem> {
  const sheet = adaptAnyway(cv, draft.changes);
  const finished = finishCv(sheet);
  if (!finished.ok) {
    const { problem } = finished;
    const fields = "fields" in problem ? problem.fields : [];
    return fail({ name: "application-invalid", fields });
  }
  // A file that has nothing to change is left as it is, even when it could be shorter.
  const changes = isSame(finished.value, sheet)
    ? draft.changes
    : keepChanges(cv, finished.value, { before: draft.changes });
  return readApplication(writeApplication({ ...draft, changes }));
}

/**
 * What an application has to hold for this sheet. A skill that is new on it was added by the person:
 * those that were refused before still are, except the one that the person keeps.
 */
function keepChanges(
  cv: Cv,
  sheet: Cv,
  { before, kept = null }: { before: Changes; kept?: string | null },
): Changes {
  const changes = changesBetween(cv, sheet);
  const seen = new Set(
    refusedSkills(before, cv)
      .map(({ text }) => wordsOf(text))
      .filter((words) => words !== kept),
  );
  const added = refusedSkills(changes, cv).flatMap(({ text }) => {
    const words = wordsOf(text);
    if (seen.has(words)) return [];
    seen.add(words);
    return [text];
  });
  return added.length === 0 ? changes : { ...changes, added };
}

function changeSheet(
  changes: Changes,
  change: Exclude<ApplicationChange, { do: "send" }>,
  cv: Cv,
): Cv | null {
  const sheet = adaptAnyway(cv, changes);
  switch (change.do) {
    case "set":
    case "add":
    case "move":
    case "remove":
      // The words of the page are written in one language, which is the one of the CV.
      return "field" in change && change.field === "language"
        ? null
        : changeCv(sheet, change);
    case "restore":
      return restorePart(sheet, change.what, cv);
    case "restoreText": {
      const { texts } = compareSheets(cv, sheet);
      const text = texts.find(({ field }) => field === change.field);
      return text === undefined || text.isSame || text.before === null
        ? null
        : putIn(sheet, text.field, text.before);
    }
    case "putBack": {
      const { left } = compareSheets(cv, sheet);
      const found = left.find(({ field }) => field === change.field);
      if (found === undefined) return null;
      const { to, at, value } = found;
      return at === null
        ? putIn(sheet, to, value)
        : insertIn(sheet, { list: to, at }, value);
    }
    case "keep": {
      const refused = refusedSkills(changes, cv);
      const isRefused = refused.some(
        ({ text }) => wordsOf(text) === change.skill,
      );
      return isRefused ? sheet : null;
    }
    default:
      return changeSkills(sheet, change, cv);
  }
}

function restorePart(sheet: Cv, asked: string, cv: Cv): Cv | null {
  const what = differingParts(cv, sheet).find((it) => it.what === asked)?.what;
  if (what === undefined) return null;
  if (what === "scale") return { ...sheet, scale: cv.scale };
  if (what === "order") {
    const own = cv.sections.map(({ type }) => type);
    const placeOf = ({ type }: Cv["sections"][number]) =>
      own.includes(type) ? own.indexOf(type) : own.length;
    return {
      ...sheet,
      sections: sheet.sections.toSorted((a, b) => placeOf(a) - placeOf(b)),
    };
  }
  const section = cv.sections.find(({ type }) => type === what);
  if (section === undefined) {
    const value = cv.basics[what as keyof Cv["basics"]];
    return putIn(sheet, `basics.${what}`, value);
  }
  const sections = sheet.sections.map((it) =>
    it.type === what ? section : it,
  );
  return { ...sheet, sections };
}
