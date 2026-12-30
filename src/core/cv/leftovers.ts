import { preparedPrefix } from "../disk.ts";
import type { CvStore } from "./load-cv.ts";

/** What an export or a preview that was cut, or that is running, has in the data folder. */
export async function findLeftovers({
  disk,
  paths,
}: CvStore): Promise<string[]> {
  const inExports = await disk.readNames(paths.exports);
  const inPreviews = await disk.readNames(paths.previews);
  const isLeft = (name: string) => name.startsWith(preparedPrefix);
  return [
    ...inExports.filter(isLeft).map((name) => paths.exported(name)),
    ...inPreviews.filter(isLeft).map((name) => paths.previewed(name)),
  ];
}
