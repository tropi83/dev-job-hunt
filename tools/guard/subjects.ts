import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { guardMessages } from "../messages.ts";

/** Something that is about to be public: a file, a message, the name of a branch. */
export interface Subject {
  readonly label: string;
  /** The path of a file, or null when the subject is not one. */
  readonly path: string | null;
  readonly content: Buffer;
}

export function stagedSubjects(): Subject[] {
  const paths = list(
    git("diff", "--cached", "--name-only", "--diff-filter=d", "-z"),
  );
  return [
    ...paths.map((path) => file(path, git("show", `:${path}`))),
    ...branchSubjects(),
  ];
}

export function repositorySubjects(): Subject[] {
  const paths = list(git("ls-files", "-z")).filter(
    (path) => lstatSync(path, { throwIfNoEntry: false })?.isFile() === true,
  );
  const commits = git("log", "--format=%h", "origin/main..HEAD")
    .toString()
    .split("\n");
  return [
    ...paths.map((path) => file(path, readFileSync(path))),
    ...commits.filter(Boolean).map((hash) => ({
      label: guardMessages.commit(hash),
      path: null,
      content: git("log", "-1", "--format=%B", hash),
    })),
    ...branchSubjects(),
  ];
}

export function messageSubjects(path: string): Subject[] {
  const text = readFileSync(path, "utf8");
  // git keeps neither the comments nor what follows the scissors, where --verbose puts the diff.
  const [message = ""] = text.split(/^# -+ >8 -+$/mu);
  const content = Buffer.from(message.replace(/^#.*$/gmu, ""));
  return [{ label: guardMessages.newCommit, path: null, content }];
}

function branchSubjects(): Subject[] {
  const name = process.env["GITHUB_HEAD_REF"] ?? "";
  const content =
    name === "" ? git("branch", "--show-current") : Buffer.from(name);
  return [{ label: guardMessages.branch, path: null, content }];
}

function file(path: string, content: Buffer): Subject {
  return { label: path, path, content };
}

function list(output: Buffer): string[] {
  return output.toString().split("\0").filter(Boolean);
}

function git(...args: string[]): Buffer {
  return execFileSync("git", args, { maxBuffer: 256 * 1024 * 1024 });
}
