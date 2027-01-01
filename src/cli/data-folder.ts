import { dataPaths, type DataPaths } from "../core/cv/data-paths.ts";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import { errorMessages } from "../messages/en.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

/** Runs `use` once the data folder is known to be ready. Before, nothing in it is read nor written. */
export async function inDataFolder(
  { environment, fileSystem }: Ports,
  json: boolean,
  use: (paths: DataPaths) => Promise<Outcome>,
): Promise<Outcome> {
  const { platform } = environment;
  const location = locateDataDir(environment);
  const { problem } = await checkDataDir(location, platform, fileSystem);
  if (problem === null) return await use(dataPaths(location.path, platform));
  return {
    exitCode: exitCodes.problemFound,
    stdout: json ? toJson([problem]) : "",
    stderr: json ? "" : `${errorMessages[problem]}\n`,
  };
}
