import { posix, win32 } from "node:path";
import type { ErrorName } from "../error-names.ts";
import type { DataDirLocation } from "./locate.ts";
import type { FileSystem } from "./ports.ts";

export interface DataDirReport extends DataDirLocation {
  readonly exists: boolean;
  readonly problem: Extract<ErrorName, `data-dir-${string}`> | null;
}

/** Says whether the user's data can live there. Never creates the folder. */
export async function checkDataDir(
  location: DataDirLocation,
  platform: NodeJS.Platform,
  fileSystem: FileSystem,
): Promise<DataDirReport> {
  const { isAbsolute, dirname, join } = platform === "win32" ? win32 : posix;
  const report = (
    exists: boolean,
    problem: DataDirReport["problem"],
  ): DataDirReport => ({
    ...location,
    exists,
    problem,
  });
  if (!isAbsolute(location.path)) return report(false, "data-dir-relative");

  const exists = await fileSystem.exists(location.path);
  // A folder that is not there yet will be created in its closest parent that is.
  let closest = location.path;
  while (!(await fileSystem.exists(closest)) && dirname(closest) !== closest) {
    closest = dirname(closest);
  }
  const real = await fileSystem.realPath(closest);
  if (real === null || !(await fileSystem.isDirectory(real))) {
    return report(exists, "data-dir-not-a-folder");
  }
  if (await isInGitRepository(real))
    return report(exists, "data-dir-in-git-repo");
  if (exists && !(await fileSystem.canCreateFileIn(real))) {
    return report(exists, "data-dir-not-writable");
  }
  return report(exists, null);

  async function isInGitRepository(path: string): Promise<boolean> {
    if (await fileSystem.exists(join(path, ".git"))) return true;
    const parent = dirname(path);
    return parent !== path && (await isInGitRepository(parent));
  }
}
