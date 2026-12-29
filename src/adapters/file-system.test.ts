import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileSystem } from "./file-system.ts";

function folder(t: TestContext): string {
  const path = realpathSync.native(mkdtempSync(join(tmpdir(), "file-system-")));
  t.after(() => {
    rmSync(path, { recursive: true, force: true, maxRetries: 5 });
  });
  return path;
}

/** Nobody may write in the folder any more. It can still be removed at the end of the test. */
function forbidWriting(path: string): void {
  if (process.platform === "win32") {
    const everyone = "*S-1-1-0"; // Its name changes with the language of Windows.
    execFileSync("icacls", [path, "/deny", `${everyone}:(WD)`]);
  } else {
    chmodSync(path, 0o500);
  }
}

test("a file is created then removed: the folder is left as it was", async (t) => {
  const path = folder(t);
  assert.equal(await fileSystem.canCreateFileIn(path), true);
  assert.deepEqual(readdirSync(path), []);
});

const isRoot = process.getuid?.() === 0; // Windows has no such function.

test(
  "a folder where writing is forbidden is seen",
  { skip: isRoot && "root can write in every folder" },
  async (t) => {
    const path = folder(t);
    forbidWriting(path);
    assert.equal(await fileSystem.canCreateFileIn(path), false);
  },
);

test("a link is resolved, and one that leads nowhere exists without a real path", async (t) => {
  const path = folder(t);
  const target = join(path, "cible");
  const link = join(path, "lien");
  mkdirSync(target);
  symlinkSync(target, link, "junction"); // Windows asks no privilege for a junction.
  assert.equal(await fileSystem.realPath(link), target);
  rmSync(target, { recursive: true });
  assert.equal(await fileSystem.realPath(link), null);
  assert.equal(await fileSystem.exists(link), true);
});

test("files, folders and what is missing are told apart", async (t) => {
  const path = folder(t);
  const file = join(path, "fichier");
  writeFileSync(file, "");
  assert.equal(await fileSystem.isDirectory(path), true);
  assert.equal(await fileSystem.isDirectory(file), false);
  assert.equal(await fileSystem.exists(join(path, "absent")), false);
  assert.equal(await fileSystem.realPath(join(path, "absent")), null);
  assert.equal(await fileSystem.exists(join(file, "dessous")), false);
});
