import type { Disk } from "../disk.ts";
import { fail, succeed, type Result } from "../result.ts";
import type { DataPaths } from "./data-paths.ts";
import type { Cv } from "./format.ts";
import { isName } from "./name.ts";
import type { CvProblem } from "./problems.ts";
import { readCv } from "./read-cv.ts";

/** The data folder, once it is known to be ready. */
export interface CvStore {
  readonly disk: Disk;
  readonly paths: DataPaths;
}

export async function loadCv(
  name: string,
  store: CvStore,
): Promise<Result<Cv, CvProblem>> {
  const loaded = await loadCvFile(name, store);
  return loaded.ok ? succeed(loaded.value.cv) : loaded;
}

/** The same, with the text of the file. */
export async function loadCvFile(
  name: string,
  { disk, paths }: CvStore,
): Promise<Result<{ content: string; cv: Cv }, CvProblem>> {
  if (!isName(name)) return fail({ name: "cv-name-invalid" });
  const content = await disk.readText(paths.cv(name));
  if (content === null) return fail({ name: "cv-not-found" });
  const cv = readCv(content);
  return cv.ok ? succeed({ content, cv: cv.value }) : cv;
}
