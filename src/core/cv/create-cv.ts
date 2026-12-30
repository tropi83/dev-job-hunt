import { fail, succeed, type Result } from "../result.ts";
import { exampleCv } from "./example.ts";
import { cvSchema, type Cv } from "./format.ts";
import { loadCv, type CvStore } from "./load-cv.ts";
import { isName } from "./name.ts";
import type { CvProblem } from "./problems.ts";

export interface NewCv {
  readonly name: string;
  /** The name of the CV to copy. Without it, the new CV holds the example. */
  readonly from?: string | undefined;
}

/** Writes a new CV, and gives its path. */
export async function createCv(
  { name, from }: NewCv,
  store: CvStore,
): Promise<Result<string, CvProblem>> {
  if (!isName(name)) return fail({ name: "cv-name-invalid" });
  const content =
    from === undefined ? succeed(exampleCv) : await copyOf(from, store);
  if (!content.ok) return content;

  const { disk, paths } = store;
  const path = paths.cv(name);
  const json = `${JSON.stringify(content.value, null, 2)}\n`;
  if (!(await disk.createFile(path, json))) {
    return fail({ name: "cv-already-exists" });
  }
  await refreshSchema(store);
  return succeed(path);
}

async function copyOf(
  from: string,
  store: CvStore,
): Promise<Result<Cv, CvProblem>> {
  const origin = await loadCv(from, store);
  if (!origin.ok) return origin;
  const { basics, sections, ...settings } = origin.value;
  const { $schema } = exampleCv;
  return succeed({ ...settings, $schema, from, basics, sections });
}

/** The schema only helps to write: one that another program holds will be written the next time. */
async function refreshSchema({ disk, paths }: CvStore): Promise<void> {
  const schema = cvSchema();
  if ((await disk.readText(paths.schema)) !== schema) {
    await disk.replaceFile(paths.schema, schema);
  }
}
