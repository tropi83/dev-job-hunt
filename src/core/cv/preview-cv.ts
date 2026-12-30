import { fail, succeed, type Result } from "../result.ts";
import { makeCv, type Studio } from "./make-cv.ts";
import type { MakingProblem } from "./problems.ts";

/** Makes the preview of a CV, always in the same file, and gives its path. */
export async function previewCv(
  { name }: { readonly name: string },
  studio: Studio,
): Promise<Result<string, MakingProblem>> {
  const made = await makeCv(name, studio);
  if (!made.ok) return made;
  const path = studio.paths.preview(name);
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
