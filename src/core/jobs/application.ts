import { z } from "zod";
import { plain, skillItems, summary } from "../cv/format.ts";
import type { CvStore } from "../cv/load-cv.ts";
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

export async function loadApplication(
  name: string,
  { disk, paths }: CvStore,
): Promise<Result<Application, ApplicationProblem>> {
  if (!isName(name)) return fail({ name: "application-name-invalid" });
  const content = await disk.readText(paths.application(name));
  return content === null
    ? fail({ name: "application-not-found" })
    : readApplication(content);
}
