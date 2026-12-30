import type { ThemeProblem } from "../theme/problems.ts";
import type { LengthProblem } from "./length.ts";
import type { PdfCheck } from "./pdf-check.ts";

/** What can be wrong with a CV. A problem names fields, never what they hold. */
export type CvProblem =
  | { readonly name: "cv-name-invalid" }
  | { readonly name: "cv-not-found" }
  | { readonly name: "cv-already-exists" }
  | { readonly name: "cv-unreadable" }
  | { readonly name: "cv-version-newer" }
  | { readonly name: "cv-invalid"; readonly fields: readonly string[] };

/** What can stop a preview or an export. */
export type MakingProblem =
  | CvProblem
  | ThemeProblem
  | LengthProblem
  | {
      readonly name: "cv-character-unsupported";
      readonly fields: readonly string[];
    }
  | { readonly name: "browser-not-found" }
  | { readonly name: "pdf-check-failed"; readonly check: PdfCheck }
  | { readonly name: "output-locked" };
