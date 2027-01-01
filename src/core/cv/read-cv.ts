import type { z } from "zod";
import { fieldsOf, parseJson } from "../json.ts";
import { fail, succeed, type Result } from "../result.ts";
import { cvFormat, type Cv } from "./format.ts";
import { migrate, migrations, type Migration } from "./migrations.ts";
import type { CvProblem } from "./problems.ts";

interface Version<T> {
  readonly format: z.ZodType<T>;
  readonly steps: readonly Migration[];
}

/** Reads the text of a file. An older version is migrated in memory: the file is left as it is. */
export function readCv(content: string): Result<Cv, CvProblem>;
export function readCv<T>(
  content: string,
  version: Version<T>,
): Result<T, CvProblem>;
export function readCv(
  content: string,
  version: Version<unknown> = { format: cvFormat, steps: migrations },
): Result<unknown, CvProblem> {
  const json = parseJson(content);
  if (json === undefined) return fail({ name: "cv-unreadable" });
  const cv = isObject(json) ? migrate(json, version.steps) : json;
  if (cv === null && json !== null) return fail({ name: "cv-version-newer" });
  const { success, data, error } = version.format.safeParse(cv);
  return success
    ? succeed(data)
    : fail({ name: "cv-invalid", fields: fieldsOf(error) });
}

/** The text of a file, as `readCv` reads it. */
export function writeCv(cv: Cv): string {
  return `${JSON.stringify(cv, null, 2)}\n`;
}

function isObject(json: unknown): json is Record<string, unknown> {
  return typeof json === "object" && json !== null && !Array.isArray(json);
}
