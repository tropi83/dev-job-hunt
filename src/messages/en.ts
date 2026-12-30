import type { CvProblem } from "../core/cv/problems.ts";
import type { DataDirReport } from "../core/data-dir/check.ts";
import type { ErrorName } from "../core/error-names.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Unexpected error",
  "command-unknown": "Unknown command.",
  "arguments-invalid": "Unknown option or argument.",
  "data-dir-relative": "The path of the data folder must be absolute.",
  "data-dir-in-git-repo":
    "The data folder is in a git repository, once its links are resolved: it could be published.",
  "data-dir-not-a-folder":
    "The data folder is a file, or a link that leads nowhere.",
  "data-dir-not-writable": "The data folder cannot be written.",
  "cv-name-invalid":
    "The name of a CV holds lowercase letters without accents, digits and single hyphens, 60 characters at most.",
  "cv-not-found": "No CV has this name.",
  "cv-already-exists": "A CV has this name already. It is left untouched.",
  "cv-unreadable": "The file of the CV is not valid JSON.",
  "cv-invalid": "Some fields of the CV are missing, empty or wrong:",
  "cv-version-newer":
    "The CV comes from a newer version of the tool. It is left untouched.",
} satisfies Record<ErrorName, string>;

export const seeHelp = "For help: node src/cli/main.ts --help";

export const help = `Usage: node src/cli/main.ts <command> [options]

Commands:
  doctor           says whether the tool is ready, and where your data lives
  cv new <name>    creates a CV to fill

Options:
  --from <name>    with cv new, copies this CV
  --json           writes the result as JSON
  --help           shows this help`;

/** What each command says of the file it wrote. */
export const cvReport = {
  new: (path: string) => `CV created: ${path}`,
};

export function problemReport(problem: CvProblem): string {
  const fields = "fields" in problem ? problem.fields : [];
  return [
    errorMessages[problem.name],
    ...fields.map((field) => `  ${field}`),
  ].join("\n");
}

export function doctorReport({
  path,
  source,
  exists,
  problem,
}: DataDirReport): string {
  const origin =
    source === "variable"
      ? "the variable DEV_JOB_HUNT_DATA_DIR"
      : "the folder of the system";
  const state = exists ? "exists" : "will be created at the first write";
  return [
    `Data folder: ${path}`,
    `Chosen by: ${origin}`,
    ...(problem === null
      ? [`State: ${state}`, "Everything is ready."]
      : [`Problem: ${errorMessages[problem]}`]),
  ].join("\n");
}
