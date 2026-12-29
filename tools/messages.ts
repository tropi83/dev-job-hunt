import type { Kind } from "./guard/personal-data.ts";

/** What the guard says. No sentence ever holds the value it found. */
export const guardMessages = {
  usage: "Usage: main.ts staged | repository | message <file>",
  refused: "Refused: the repository is public.",
  kinds: {
    email: "email address",
    phone: "phone number",
    "machine-path": "path of somebody's machine",
  } satisfies Record<Kind, string>,
  secret: "secret",
  word: "word of your list",
  forbiddenFile: "forbidden file",
  inFileName: (what: string) => `${what} in the file name`,
  hiddenName: "a file whose name is hidden",
  branch: "branch name",
  newCommit: "commit message",
  commit: (hash: string) => `message of commit ${hash}`,
  noList: (file: string) =>
    `Guard: no ${file} in your data folder, only the general patterns are searched.`,
  listNotUtf8: (file: string) =>
    `${file} is not in UTF-8, its words would not be recognized. Save it again in UTF-8.`,
};
