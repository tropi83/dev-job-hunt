/** Every error the user can meet, by its stable name. docs/CLI.md documents them all. */
export const errorNames = [
  "unexpected",
  "command-unknown",
  "arguments-invalid",
  "data-dir-relative",
  "data-dir-in-git-repo",
  "data-dir-not-a-folder",
  "data-dir-not-writable",
] as const;

export type ErrorName = (typeof errorNames)[number];
