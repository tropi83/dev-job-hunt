import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import {
  preparedPrefix,
  type Disk,
  type PreparedFile,
  type PreparedFolder,
} from "../core/disk.ts";
import { fileSystem } from "./file-system.ts";
import { orElse } from "./or-else.ts";

// What Windows answers when another program holds a file.
const heldCodes = ["EPERM", "EACCES", "EBUSY"];

export const disk: Disk = {
  readText: (path) =>
    orElse(["ENOENT", "ENOTDIR"], readFile(path, "utf8"), null),
  readBytes: (path) => orElse(["ENOENT", "ENOTDIR"], readFile(path), null),
  readFolder: (path) => orElse(["ENOENT", "ENOTDIR"], readFiles(path), null),
  readNames: async (path) =>
    (await orElse(["ENOENT"], readdir(path), [])).toSorted(),
  createFile: (path, content) =>
    orElse(["EEXIST"], writeNew(path, content), false),
  prepareFile,
  prepareFolder,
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
  const prepared = join(dirname(path), preparedPrefix + randomUUID());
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

async function prepareFolder(
  parent: string,
  files: ReadonlyMap<string, string | Uint8Array>,
): Promise<PreparedFolder> {
  const prepared = join(parent, preparedPrefix + randomUUID());
  const discard = () => rm(prepared, { recursive: true, force: true });
  try {
    for (const [name, content] of files) {
      await writeNew(join(prepared, name), content);
    }
  } catch (error) {
    await discard();
    throw error;
  }
  return {
    read: (file) => readFile(join(prepared, file)),
    place: (path) => placeFolder(prepared, path),
    discard,
  };
}

async function placeFolder(
  prepared: string,
  path: string,
): Promise<"placed" | "taken" | "locked"> {
  // Linux would put the folder in the place of an empty one, without a word.
  if (await fileSystem.exists(path)) return "taken";
  const moved = orElse(
    heldCodes,
    rename(prepared, path).then(() => "placed" as const),
    "locked" as const,
  );
  const result = await orElse(["ENOTEMPTY", "EEXIST"], moved, "taken" as const);
  // Windows gives the same answer for a folder that is held and for a name taken since.
  const isTaken = result === "locked" && (await fileSystem.exists(path));
  return isTaken ? "taken" : result;
}
