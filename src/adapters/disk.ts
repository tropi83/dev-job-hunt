import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import type { Disk, PreparedFile } from "../core/disk.ts";
import { orElse } from "./or-else.ts";

// What Windows answers when another program holds a file.
const heldCodes = ["EPERM", "EACCES", "EBUSY"];

export const disk: Disk = {
  readText: (path) =>
    orElse(["ENOENT", "ENOTDIR"], readFile(path, "utf8"), null),
  readFolder: (path) => orElse(["ENOENT", "ENOTDIR"], readFiles(path), null),
  createFile: (path, content) =>
    orElse(["EEXIST"], writeNew(path, content), false),
  prepareFile,
  replaceFile: async (path, content) => {
    const prepared = await prepareFile(path, content);
    try {
      return await prepared.place();
    } finally {
      await prepared.discard();
    }
  },
};

async function prepareFile(
  path: string,
  content: string | Uint8Array,
): Promise<PreparedFile> {
  const prepared = join(dirname(path), `.prepared-${randomUUID()}`);
  await writeNew(prepared, content);
  return {
    read: () => readFile(prepared),
    place: () =>
      orElse(
        heldCodes,
        rename(prepared, path).then(() => true),
        false,
      ),
    discard: () => rm(prepared, { force: true }),
  };
}

/** Links are left out: a folder only holds what is really in it. */
async function readFiles(folder: string): Promise<Map<string, Uint8Array>> {
  const entries = await readdir(folder, {
    recursive: true,
    withFileTypes: true,
  });
  const paths = entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => relative(folder, path).split(sep).join("/"))
    .sort();
  const contents = await Promise.all(
    paths.map(async (path): Promise<[string, Uint8Array]> => [
      path,
      await readFile(join(folder, path)),
    ]),
  );
  return new Map(contents);
}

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
