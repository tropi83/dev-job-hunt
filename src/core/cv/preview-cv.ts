import { fail, succeed, type Result } from "../result.ts";
import type { Cv } from "./format.ts";
import { loadCv } from "./load-cv.ts";
import { makeCv, type Studio } from "./make-cv.ts";
import type { MakingProblem } from "./problems.ts";

/** Makes the preview of a CV, always in the same file, and gives its path. */
export async function previewCv(
  { name }: { readonly name: string },
  studio: Studio,
): Promise<Result<string, MakingProblem>> {
  const loaded = await loadCv(name, studio);
  return loaded.ok ? await previewContent(loaded.value, name, studio) : loaded;
}

/** The same for a CV that is already read. `file` is the name of the PDF, without its extension. */
export async function previewContent(
  cv: Cv,
  file: string,
  studio: Studio,
): Promise<Result<string, MakingProblem>> {
  const made = await makeCv(cv, studio);
  if (!made.ok) return made;
  const path = studio.paths.preview(file);
  const prepared = await studio.disk.prepareFile(path, made.value.pdf);
  try {
    const check = await made.value.check(await prepared.read());
    if (check !== null) return fail({ name: "pdf-check-failed", check });
    return (await prepared.place())
      ? succeed(path)
      : fail({ name: "output-locked" });
  } finally {
    await prepared.discard();
  }
}
