import type { Disk } from "../disk.ts";
import { fail, type Result } from "../result.ts";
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
  { disk, paths }: CvStore,
): Promise<Result<Cv, CvProblem>> {
  if (!isName(name)) return fail({ name: "cv-name-invalid" });
  const content = await disk.readText(paths.cv(name));
  return content === null ? fail({ name: "cv-not-found" }) : readCv(content);
}
