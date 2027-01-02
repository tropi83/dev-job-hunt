import { z } from "zod";
import { sectionTypes } from "../cv/edit/blanks.ts";
import {
  basics,
  plain,
  scale,
  sections,
  skillItems,
  summary,
  text,
} from "../cv/format.ts";
import { isName } from "../cv/name.ts";
import { fieldsOf, parseJson } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";

/** What can be wrong with an application. A problem names fields, never what they hold. */
export type ApplicationProblem =
  | { readonly name: "application-name-invalid" }
  | { readonly name: "application-not-found" }
  | { readonly name: "application-unreadable" }
  | {
      readonly name: "application-invalid";
      readonly fields: readonly string[];
    };

/**
 * What is not the same as in the CV. Each part is there whole, as the CV writes it, and null when the
 * application leaves it out. What is not there follows the CV.
 */
const changes = z
  .strictObject({
    firstName: basics.shape.firstName.optional(),
    lastName: basics.shape.lastName.optional(),
    label: plain.optional(),
    contactsTitle: plain.nullable().optional(),
    contacts: basics.shape.contacts.optional(),
    summary: summary.nullable().optional(),
    /** The groups alone: their title is the one of the CV. */
    skills: skillItems.optional(),
    sections: sections.optional(),
    /** The parts that are shown. Without it, those of the CV, then the others. */
    order: z
      .array(z.enum(sectionTypes))
      .refine((types) => new Set(types).size === types.length)
      .optional(),
    /** Another profile may need another size to fit on the page. */
    scale: scale.optional(),
    /** The skills that the person added. The CV does not hold them, and no other one is accepted. */
    added: z.array(text).optional(),
  })
  .refine(
    ({ skills, sections = [] }) =>
      skills === undefined || !sections.some(({ type }) => type === "skills"),
    { path: ["skills"] },
  );

/** Where an application may stand, in the order of the ordinary ones. */
export const states = [
  "prepared",
  "sent",
  "interview",
  "accepted",
  "refused",
  "dropped",
] as const;

export type State = (typeof states)[number];

export const step = z.strictObject({
  on: z.iso.date(),
  state: z.enum(states),
});

export type Step = z.output<typeof step>;

/** With its line breaks. An empty one is accepted: a person may have left it in the file. */
const note = z
  .string()
  .overwrite((text) =>
    text.replace(/\r\n?/gu, "\n").replace(/[^\P{Cc}\n\t]/gu, ""),
  );

const applicationFormat = z.strictObject({
  version: z.literal(1),
  /** The CV it starts from. */
  cv: z.string().refine(isName),
  offer: z.strictObject({
    company: plain,
    title: plain,
    url: z.url({ protocol: /^https?$/u }).optional(),
  }),
  /** The last one says where the application stands. */
  steps: z.array(step).min(1),
  /** What the person wants to remember. It is never in what is sent. */
  note: note.optional(),
  changes,
});

export type Application = z.output<typeof applicationFormat>;
export type Changes = Application["changes"];

/** Where the application stands. The format refuses one without a step. */
export function lastStep(steps: Application["steps"]) {
  return steps.reduce((_, step) => step);
}

export function readApplication(
  content: string,
): Result<Application, ApplicationProblem> {
  const json = parseJson(content);
  if (json === undefined) return fail({ name: "application-unreadable" });
  const { success, data, error } = applicationFormat.safeParse(json);
  return success
    ? succeed(data)
    : fail({ name: "application-invalid", fields: fieldsOf(error) });
}

/** The text of a file, as `readApplication` reads it. */
export function writeApplication(application: Application): string {
  return `${JSON.stringify(application, null, 2)}\n`;
}
