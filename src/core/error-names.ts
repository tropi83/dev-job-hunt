/** Every error the user can meet, by its stable name. docs/CLI.md documents them all. */
export const errorNames = [
  "unexpected",
  "command-unknown",
  "arguments-invalid",
  "data-dir-relative",
  "data-dir-in-git-repo",
  "data-dir-not-a-folder",
  "data-dir-not-writable",
  "cv-name-invalid",
  "cv-not-found",
  "cv-already-exists",
  "cv-unreadable",
  "cv-invalid",
  "cv-version-newer",
] as const;

export type ErrorName = (typeof errorNames)[number];
