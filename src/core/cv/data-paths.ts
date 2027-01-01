import { posix, win32 } from "node:path";
import { currentVersion } from "./migrations.ts";

/** Where each thing lives in the data folder. The names it receives have been checked. */
export interface DataPaths {
  readonly cv: (name: string) => string;
  readonly schema: string;
  readonly theme: (name: string) => string;
  readonly previews: string;
  /** Whatever the folder of the previews holds. */
  readonly previewed: (file: string) => string;
  readonly preview: (name: string) => string;
  readonly exports: string;
  /** An export, or one of its files. */
  readonly exported: (folder: string, file?: string) => string;
  readonly applications: string;
  /** The file that describes an application. */
  readonly application: (name: string) => string;
  readonly letter: (name: string) => string;
  /** What the site said of the job, as Claude copied it. */
  readonly offer: (name: string) => string;
  /** Where Claude Code looks for skills when it is opened in the data folder. */
  readonly skills: string;
  /** A file of a skill, by its path in the folder of the skills. */
  readonly skill: (file: string) => string;
}

export function dataPaths(
  folder: string,
  platform: NodeJS.Platform,
): DataPaths {
  const { join } = platform === "win32" ? win32 : posix;
  return {
    cv: (name) => join(folder, "cvs", `${name}.json`),
    schema: join(folder, "schemas", `cv-${String(currentVersion)}.json`),
    theme: (name) => join(folder, "themes", name),
    previews: join(folder, "previews"),
    previewed: (file) => join(folder, "previews", file),
    preview: (name) => join(folder, "previews", `${name}.pdf`),
    exports: join(folder, "exports"),
    exported: (name, file = "") => join(folder, "exports", name, file),
    applications: join(folder, "applications"),
    application: (name) =>
      join(folder, "applications", name, "application.json"),
    letter: (name) => join(folder, "applications", name, "letter.txt"),
    offer: (name) => join(folder, "applications", name, "offer.md"),
    skills: join(folder, ".claude", "skills"),
    skill: (file) => join(folder, ".claude", "skills", file),
  };
}
