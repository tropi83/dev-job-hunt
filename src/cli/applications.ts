import { listApplications } from "../core/jobs/list-applications.ts";
import { applicationLines, brokenApplicationLines } from "../messages/en.ts";
import { inDataFolder } from "./data-folder.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

export async function runList(json: boolean, ports: Ports): Promise<Outcome> {
  return await inDataFolder(ports, json, async (paths) => {
    const list = await listApplications({ disk: ports.disk, paths });
    const errors = [...new Set(list.problems.map(({ error }) => error))];
    const isBroken = errors.length > 0;
    return {
      exitCode: isBroken ? exitCodes.problemFound : exitCodes.ok,
      stdout: json ? toJson(errors, list) : applicationLines(list),
      stderr: json ? "" : brokenApplicationLines(list),
    };
  });
}
