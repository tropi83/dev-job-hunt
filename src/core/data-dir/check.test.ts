import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDataDir } from "./check.ts";
import type { FileSystem } from "./ports.ts";

type Entry = "dir" | "read-only dir" | "file" | { readonly linkTo: string };

/** A file system in memory: only the entries given exist, with the root. */
function memory(
  entries: Record<string, Entry>,
): FileSystem & { readonly tried: string[] } {
  const all: Record<string, Entry> = { "/": "dir", ...entries };
  const tried: string[] = [];
  return {
    tried,
    exists: (path) => Promise.resolve(path in all),
    realPath: (path) => {
      const entry = all[path];
      if (entry === undefined) return Promise.resolve(null);
      if (typeof entry === "string") return Promise.resolve(path);
      return Promise.resolve(entry.linkTo in all ? entry.linkTo : null);
    },
    isDirectory: (path) =>
      Promise.resolve(all[path] === "dir" || all[path] === "read-only dir"),
    canCreateFileIn: (path) => {
      tried.push(path);
      return Promise.resolve(all[path] === "dir");
    },
  };
}

const check = (path: string, fileSystem: FileSystem) =>
  checkDataDir({ path, source: "variable" }, "linux", fileSystem);

test("a folder that exists and can be written is ready", async () => {
  const report = await check("/data", memory({ "/data": "dir" }));
  assert.deepEqual(report, {
    path: "/data",
    source: "variable",
    exists: true,
    problem: null,
  });
});

test("a folder that does not exist yet is no problem, and nothing is written", async () => {
  const fileSystem = memory({});
  const report = await check("/data/me", fileSystem);
  assert.equal(report.exists, false);
  assert.equal(report.problem, null);
  assert.deepEqual(fileSystem.tried, []);
});

test("a relative path is refused", async () => {
  assert.equal((await check("data", memory({}))).problem, "data-dir-relative");
});

test("a folder in a git repository is refused, and nothing is written there", async () => {
  const fileSystem = memory({
    "/repository": "dir",
    "/repository/.git": "dir",
    "/repository/data": "dir",
  });
  assert.equal(
    (await check("/repository/data", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
  assert.deepEqual(fileSystem.tried, []);
});

test("a folder that does not exist yet is refused in a git repository", async () => {
  // In a worktree, .git is a file.
  const fileSystem = memory({
    "/repository": "dir",
    "/repository/.git": "file",
  });
  assert.equal(
    (await check("/repository/a/b", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
});

test("a link into a git repository is refused", async () => {
  const fileSystem = memory({
    "/repository": "dir",
    "/repository/.git": "dir",
    "/link": { linkTo: "/repository" },
  });
  assert.equal(
    (await check("/link", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
  assert.equal(
    (await check("/link/data", fileSystem)).problem,
    "data-dir-in-git-repo",
  );
});

test("a file, or a link that leads nowhere, is not a folder", async () => {
  const fileSystem = memory({
    "/file": "file",
    "/link": { linkTo: "/absent" },
  });
  for (const path of ["/file", "/file/data", "/link", "/link/data"]) {
    assert.equal(
      (await check(path, fileSystem)).problem,
      "data-dir-not-a-folder",
      path,
    );
  }
});

test("a folder that cannot be written is refused", async () => {
  const report = await check("/data", memory({ "/data": "read-only dir" }));
  assert.equal(report.exists, true);
  assert.equal(report.problem, "data-dir-not-writable");
});
