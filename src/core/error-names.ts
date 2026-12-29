/** Every error the user can meet, by its stable name. docs/CLI.md documents them all. */
export const errorNames = [
  "unexpected",
  "command-unknown",
  "arguments-invalid",
] as const;

export type ErrorName = (typeof errorNames)[number];
