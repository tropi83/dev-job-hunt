import { z } from "zod";
import { writtenText } from "../../cv/edit/change-cv.ts";
import { cleanText } from "../../cv/edit/clean-text.ts";
import { scale, type Cv } from "../../cv/format.ts";
import { skillsOf } from "../adapt-cv.ts";
import { lastStep, type Application, type Changes } from "../application.ts";
import { changeSkills, skillActions } from "./skills.ts";

/** What of the sheet an application may write, as paths of the CV. */
export const writableFields = [
  "basics.label",
  "basics.summary.title",
  "basics.summary.text",
] as const;

/** What an application may change, in the order of the panel. */
const changing = ["label", "summary", "skills", "scale"] as const;
export type Changing = (typeof changing)[number];

/** All that a page may ask of an application. An experience has no place here. */
export const applicationChange = z.discriminatedUnion("do", [
  z.strictObject({
    do: z.literal("write"),
    field: z.enum(writableFields),
    value: writtenText,
  }),
  /** For a CV that has no profile. */
  z.strictObject({ do: z.literal("addSummary") }),
  z.strictObject({ do: z.literal("resize"), scale }),
  /** Takes the one of the CV again. */
  z.strictObject({ do: z.literal("restore"), what: z.enum(changing) }),
  ...skillActions,
]);

export type ApplicationChange =
  | z.output<typeof applicationChange>
  /** Only the program asks for it, with the date of today. */
  | { readonly do: "send"; readonly on: string };

/** The draft after a change, or null when it is refused. Its title and its profile may be empty. */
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
  const changes = makeChange(draft.changes, change, cv);
  return changes && { ...draft, changes };
}

type Asked<T extends ApplicationChange["do"]> = Extract<
  ApplicationChange,
  { do: T }
>;

function makeChange(
  changes: Changes,
  change: Exclude<ApplicationChange, { do: "send" }>,
  cv: Cv,
): Changes | null {
  switch (change.do) {
    case "write":
      return write(changes, change, cv);
    case "addSummary": {
      const isThere = (changes.summary ?? cv.basics.summary) !== undefined;
      return isThere ? null : { ...changes, summary: { title: "", text: "" } };
    }
    case "resize":
      return { ...changes, scale: change.scale };
    case "restore": {
      const left = { ...changes };
      Reflect.deleteProperty(left, change.what);
      return left;
    }
    default:
      return changeSkills(changes, change, cv);
  }
}

function write(
  changes: Changes,
  { field, value }: Asked<"write">,
  { basics }: Cv,
): Changes | null {
  const text = cleanText(value);
  const isPlain = typeof text === "string";
  if (field === "basics.label") {
    return isPlain ? { ...changes, label: text } : null;
  }
  const summary = changes.summary ?? basics.summary;
  if (summary === undefined) return null;
  if (field === "basics.summary.text") {
    return { ...changes, summary: { ...summary, text } };
  }
  return isPlain ? { ...changes, summary: { ...summary, title: text } } : null;
}

/** What an application has that is not the same in its CV. */
export function differences(changes: Changes, cv: Cv): Changing[] {
  const own = {
    label: cv.basics.label,
    summary: cv.basics.summary,
    skills: skillsOf(cv),
    scale: cv.scale,
  };
  return changing.filter(
    (it) =>
      changes[it] !== undefined &&
      JSON.stringify(changes[it]) !== JSON.stringify(own[it]),
  );
}
