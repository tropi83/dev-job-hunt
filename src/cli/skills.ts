import { installSkills } from "../core/skills/install.ts";
import { problemReport, skillsInstalled } from "../messages/en.ts";
import { inDataFolder } from "./data-folder.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

export async function runInstall(
  json: boolean,
  ports: Ports,
): Promise<Outcome> {
  return await inDataFolder(ports, json, async (paths) => {
    const result = await installSkills(ports, { disk: ports.disk, paths });
    if (!result.ok) {
      const { problem } = result;
      return {
        exitCode: exitCodes.problemFound,
        stdout: json ? toJson([problem.name]) : "",
        stderr: json ? "" : `${problemReport(problem)}\n`,
      };
    }
    const path = result.value;
    return {
      exitCode: exitCodes.ok,
      stdout: json ? toJson([], { path }) : `${skillsInstalled(path)}\n`,
      stderr: "",
    };
  });
}
