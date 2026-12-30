import { execFile } from "node:child_process";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { ToolDescription } from "../core/cv/export-cv.ts";

/** Says which version of the tool is in this folder. */
export async function describeTool(folder: string): Promise<ToolDescription> {
  const { version } = JSON.parse(
    await readFile(join(folder, "package.json"), "utf8"),
  ) as { version: string };
  const commit = (await isRepository(folder))
    ? await git(folder, "rev-parse", "--verify", "HEAD")
    : null;
  if (commit === null) {
    return { version, commit, hasUncommittedChanges: null };
  }
  const changes = await git(folder, "status", "--porcelain");
  return {
    version,
    commit,
    hasUncommittedChanges: changes === null ? null : changes !== "",
  };
}

/** A copy of the tool inside another repository must not pass for it. */
async function isRepository(folder: string): Promise<boolean> {
  const root = await git(folder, "rev-parse", "--show-toplevel");
  return root !== null && (await realpath(root)) === (await realpath(folder));
}

/** What git answers, or null when it refuses or is not installed. */
async function git(folder: string, ...args: string[]): Promise<string | null> {
  // The variables that git gives to its hooks would lead it to another repository.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
  try {
    const { stdout } = await promisify(execFile)("git", args, {
      cwd: folder,
      env,
      windowsHide: true,
    });
    return stdout.trim();
  } catch {
    return null;
  }
}
