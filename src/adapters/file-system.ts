import { randomUUID } from "node:crypto";
import { lstat, open, realpath, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import type { FileSystem } from "../core/data-dir/ports.ts";

export const fileSystem: FileSystem = {
  exists: (path) =>
    orElse(
      ["ENOENT", "ENOTDIR"],
      lstat(path).then(() => true),
      false,
    ),
  realPath: (path) => orElse(["ENOENT", "ENOTDIR"], realpath(path), null),
  isDirectory: async (path) => (await stat(path)).isDirectory(),
  canCreateFileIn: (path) =>
    orElse(["EACCES", "EPERM", "EROFS"], createThenRemove(path), false),
};

async function createThenRemove(folder: string): Promise<true> {
  const path = join(folder, `.dev-job-hunt-${randomUUID()}.tmp`);
  const file = await open(path, "wx"); // Never opens a file that is already there.
  try {
    await file.close();
  } finally {
    await rm(path, { force: true });
  }
  return true;
}

/** The fallback for the system errors expected here. Any other one is unexpected. */
async function orElse<T, F>(
  codes: string[],
  result: Promise<T>,
  fallback: F,
): Promise<T | F> {
  try {
    return await result;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      codes.includes(String(error.code))
    ) {
      return fallback;
    }
    throw error;
  }
}
