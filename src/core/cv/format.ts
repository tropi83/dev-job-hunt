import { z } from "zod";
import { readAddress } from "./link.ts";
import { currentVersion } from "./migrations.ts";
import { isName } from "./name.ts";

/** Each type has its icon in a theme. */
export const contactTypes = [
  "email",
  "phone",
  "location",
  "url",
  "github",
  "linkedin",
] as const;

export type ContactType = (typeof contactTypes)[number];

/** A line break or a tab in a string is a space: a real break is written { "break": true }. */
function clean(text: string): string {
  return text.replace(/[\t\n\r]+/gu, " ").replace(/\p{Cc}/gu, "");
}

const cleanString = z.string().overwrite(clean);
export const plain = cleanString.regex(/\S/u);
const name = z.string().refine(isName);

const piece = z.union([
  cleanString.min(1),
  z.strictObject({ bold: plain }),
  z.strictObject({ break: z.literal(true) }),
]);

export const text = z.union([
  plain,
  z
    .array(piece)
    .refine((pieces) =>
      pieces.some((it) =>
        typeof it === "string" ? it.trim() !== "" : "bold" in it,
      ),
    ),
]);

/** What a person reads: a string, or strings mixed with bold ones and line breaks. */
export type Text = z.output<typeof text>;

const texts = z.array(text).min(1);

/** Where a link leads, written in the form that the PDF holds. */
const address = z
  .string()
  .refine((it) => readAddress(it) !== null)
  .overwrite((it) => readAddress(it) ?? it);

const month = z.string().regex(/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/u);

const dated = {
  /** What the reader sees. The two others are for the machine. */
  dates: plain.optional(),
  startDate: month.optional(),
  endDate: month.optional(),
};

const skill = { name: text, keywords: texts.optional() };

/** What a section of skills holds. */
export const skillItems = z.array(z.strictObject(skill)).min(1);

export const summary = z.strictObject({ title: plain, text });

function section<T extends string, I extends z.ZodRawShape>(type: T, item: I) {
  return z.strictObject({
    type: z.literal(type),
    title: plain,
    items: z.array(z.strictObject(item)).min(1),
  });
}

const anySection = z.discriminatedUnion("type", [
  section("skills", skill),
  section("work", {
    ...dated,
    position: text,
    name: text.optional(),
    location: text.optional(),
    url: address.optional(),
    highlights: texts.optional(),
  }),
  section("projects", {
    ...dated,
    name: text,
    url: address.optional(),
    description: text.optional(),
    highlights: texts.optional(),
  }),
  section("education", {
    ...dated,
    studyType: text,
    institution: text.optional(),
    url: address.optional(),
    lines: texts.optional(),
    column: z.literal([1, 2]).optional(),
  }),
  section("certificates", {
    ...dated,
    name: text,
    issuer: text.optional(),
    url: address.optional(),
  }),
  section("languages", { language: text, fluency: text.optional() }),
  section("interests", { name: text }),
  z.strictObject({ type: z.literal("other"), title: plain, lines: texts }),
]);

export const basics = z.strictObject({
  firstName: plain,
  lastName: plain,
  label: plain,
  contactsTitle: plain.optional(),
  contacts: z.array(
    z.strictObject({
      type: z.enum(contactTypes),
      text,
      url: address.optional(),
    }),
  ),
  summary: summary.optional(),
});

/** Those of a CV, or those that an application has of its own. */
export const sections = z.array(anySection).superRefine((sections, context) => {
  sections.forEach(({ type }, index) => {
    if (sections.findIndex((it) => it.type === type) < index) {
      context.addIssue({ code: "custom", path: [index, "type"] });
    }
  });
});

export const smallestScale = 0.5;
export const largestScale = 1.5;

/** The size of the text, where 1 is the one that the theme was drawn with. */
export const scale = z.number().min(smallestScale).max(largestScale);

/** Version 1 of the format, with the names of JSON Resume where they mean the same thing. */
export const cvFormat = z.strictObject({
  $schema: z.string().optional(),
  version: z.literal(currentVersion),
  language: z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/u),
  theme: name.default("default"),
  scale: scale.default(1),
  from: name.optional(),
  basics,
  sections,
});

export type Cv = z.output<typeof cvFormat>;
export type Section = Cv["sections"][number];

/** The same format for an editor of text, which then helps to write a CV. */
export function cvSchema(): string {
  const schema = z.toJSONSchema(cvFormat, { io: "input", reused: "ref" });
  return `${JSON.stringify(schema, null, 2)}\n`;
}
