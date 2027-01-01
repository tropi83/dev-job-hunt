import type { CvStore } from "../cv/load-cv.ts";
import { isName } from "../cv/name.ts";
import { fail, succeed, type Result } from "../result.ts";
import {
  readApplication,
  type Application,
  type ApplicationProblem,
} from "./application.ts";

export async function loadApplication(
  name: string,
  store: CvStore,
): Promise<Result<Application, ApplicationProblem>> {
  const loaded = await loadApplicationFile(name, store);
  return loaded.ok ? succeed(loaded.value.application) : loaded;
}

/** The same, with the text of the file. */
export async function loadApplicationFile(
  name: string,
  { disk, paths }: CvStore,
): Promise<
  Result<{ content: string; application: Application }, ApplicationProblem>
> {
  if (!isName(name)) return fail({ name: "application-name-invalid" });
  const content = await disk.readText(paths.application(name));
  if (content === null) return fail({ name: "application-not-found" });
  const read = readApplication(content);
  return read.ok ? succeed({ content, application: read.value }) : read;
}
