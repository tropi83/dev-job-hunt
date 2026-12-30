/** What can be wrong with a CV. A problem names fields, never what they hold. */
export type CvProblem =
  | { readonly name: "cv-name-invalid" }
  | { readonly name: "cv-not-found" }
  | { readonly name: "cv-already-exists" }
  | { readonly name: "cv-unreadable" }
  | { readonly name: "cv-version-newer" }
  | { readonly name: "cv-invalid"; readonly fields: readonly string[] };
