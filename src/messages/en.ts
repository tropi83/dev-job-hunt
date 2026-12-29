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
} satisfies Record<ErrorName, string>;

export const seeHelp = "For help: node src/cli/main.ts --help";

export const help = `Usage: node src/cli/main.ts <command> [options]

Commands:
  doctor    says whether the tool is ready, and where your data lives

Options:
  --json    writes the result as JSON
  --help    shows this help`;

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
