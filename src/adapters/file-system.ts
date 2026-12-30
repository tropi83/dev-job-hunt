import { randomUUID } from "node:crypto";
import { lstat, open, realpath, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import type { FileSystem } from "../core/data-dir/ports.ts";
import { orElse } from "./or-else.ts";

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
