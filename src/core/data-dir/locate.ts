import { posix, win32 } from "node:path";
import type { Environment } from "./ports.ts";

const folderName = "dev-job-hunt";

export interface DataDirLocation {
  readonly path: string;
  readonly source: "variable" | "system";
}

/** Where the user's data lives. Nothing is read nor created here. */
export function locateDataDir(environment: Environment): DataDirLocation {
  const chosen = environment.variables["DEV_JOB_HUNT_DATA_DIR"] ?? "";
  if (chosen !== "") return { path: chosen, source: "variable" };
  return { path: systemDataDir(environment), source: "system" };
}

function systemDataDir({ platform, homeDir, variables }: Environment): string {
  if (platform === "win32") {
    const roaming =
      variables["APPDATA"] ?? win32.join(homeDir, "AppData", "Roaming");
    return win32.join(roaming, folderName);
  }
  if (platform === "darwin") {
    return posix.join(homeDir, "Library", "Application Support", folderName);
  }
  // The XDG specification says to ignore a relative path.
  const xdg = variables["XDG_DATA_HOME"] ?? "";
  const share = posix.isAbsolute(xdg)
    ? xdg
    : posix.join(homeDir, ".local", "share");
  return posix.join(share, folderName);
}
