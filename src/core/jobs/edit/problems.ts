import type { ApplicationProblem } from "../application.ts";

/** Why what the person sees is not in the files of the application. */
export type ApplicationEditProblem =
  | ApplicationProblem
  | { readonly name: "output-locked" }
  | {
      readonly name: "application-changed-elsewhere";
      readonly file: "application.json" | "letter.txt";
      /** What forbids to take the version of the file, or null. */
      readonly refused: ApplicationProblem | null;
    };
