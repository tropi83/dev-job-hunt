import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { Disk } from "../core/disk.ts";
import { orElse } from "./or-else.ts";

// What Windows answers when another program holds a file.
const heldCodes = ["EPERM", "EACCES", "EBUSY"];

export const disk: Disk = {
  readText: (path) =>
    orElse(["ENOENT", "ENOTDIR"], readFile(path, "utf8"), null),
  createFile: (path, content) =>
    orElse(["EEXIST"], writeNew(path, content), false),
  replaceFile: async (path, content) => {
    const prepared = join(
      dirname(path),
      `.${basename(path)}-${randomUUID()}.tmp`,
    );
    try {
      await writeNew(prepared, content);
      return await orElse(
        heldCodes,
        rename(prepared, path).then(() => true),
        false,
      );
    } finally {
      await rm(prepared, { force: true });
    }
  },
};

/** For their owner only. Windows ignores these rights, and gives those of the parent folder. */
async function writeNew(
  path: string,
  content: string | Uint8Array,
): Promise<true> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const file = await open(path, "wx", 0o600);
  try {
    await file.writeFile(content);
    await file.close();
  } catch (error) {
    await file.close();
    await rm(path, { force: true });
    throw error;
  }
  return true;
}
