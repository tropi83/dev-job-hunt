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
  "cv-character-unsupported",
  "cv-too-long",
  "cv-text-too-small",
  "theme-not-found",
  "theme-invalid",
  "browser-not-found",
  "pdf-check-failed",
  "output-locked",
] as const;

export type ErrorName = (typeof errorNames)[number];
