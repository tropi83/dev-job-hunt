import { z } from "zod";

const points = z.number().min(0).max(2000);

const titled = [
  "contacts",
  "summary",
  "skills",
  "work",
  "projects",
  "education",
  "certificates",
  "languages",
  "interests",
  "other",
] as const;

/** What bears a title on the page: each section, and the two parts above them. */
export type Titled = (typeof titled)[number];

const area = z
  .strictObject({
    left: points,
    right: points,
    top: points,
    bottom: z
      .array(z.tuple([points, points]))
      .min(1)
      .refine((edge) =>
        edge.every(([x], index) => x >= (edge[index - 1]?.[0] ?? 0)),
      ),
  })
  .refine(({ left, right }) => left < right);

/**
 * Where the text may go, in points of the page, from its top left corner. The bottom edge is a
 * list of points, from left to right, because a drawing is seldom flat.
 */
export type Area = z.output<typeof area>;

/** The content of theme.json. */
export const manifestFormat = z.strictObject({
  version: z.literal(1),
  fonts: z
    .array(
      z.strictObject({
        // It is written in a style sheet.
        family: z.string().regex(/^[\w-]+(?: [\w-]+)*$/u),
        weight: z.int().min(1).max(1000),
        file: z.string(),
      }),
    )
    .min(1),
  drawings: z.array(
    z.discriminatedUnion("place", [
      z.strictObject({ place: z.literal("page"), file: z.string() }),
      z.strictObject({
        place: z.literal("title"),
        /** The titles that receive the drawing. Without it, they all do. */
        of: z.array(z.enum(titled)).min(1).optional(),
        file: z.string(),
      }),
    ]),
  ),
  area,
});

export type Manifest = z.output<typeof manifestFormat>;
