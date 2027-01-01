import { z } from "zod";
import { plain, scale, skillItems, summary } from "../cv/format.ts";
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
  steps: z
    .array(
      z.strictObject({
        on: z.iso.date(),
        state: z.enum([
          "prepared",
          "sent",
          "interview",
          "accepted",
          "refused",
          "dropped",
        ]),
      }),
    )
    .min(1),
  /** All that may differ from the CV: an experience or a date has no place here. */
  changes: z.strictObject({
    label: plain.optional(),
    summary: summary.optional(),
    skills: skillItems.optional(),
    /** Another profile may need another size to fit on the page. */
    scale: scale.optional(),
  }),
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
