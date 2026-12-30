/** What can be wrong with a theme. */
export type ThemeProblem =
  | { readonly name: "theme-not-found" }
  | {
      readonly name: "theme-invalid";
      readonly file: string;
      /** What was refused in this file, or null when it is missing or cannot be read at all. */
      readonly refused: string | null;
    };
