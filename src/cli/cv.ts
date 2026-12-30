import { createCv, type NewCv } from "../core/cv/create-cv.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import type { CvStore } from "../core/cv/load-cv.ts";
import type { CvProblem } from "../core/cv/problems.ts";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import type { Result } from "../core/result.ts";
import { cvReport, errorMessages, problemReport } from "../messages/en.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

export type CvAction = keyof typeof actions;

const actions = {
  new: (order: NewCv, store: CvStore): Promise<Result<string, CvProblem>> =>
    createCv(order, store),
};

export function isCvAction(text: string | undefined): text is CvAction {
  return text !== undefined && Object.hasOwn(actions, text);
}

/** Runs one command on a CV, once the data folder is known to be ready. */
export async function runCv(
  action: CvAction,
  { json, ...order }: NewCv & { readonly json: boolean },
  ports: Ports,
): Promise<Outcome> {
  const { environment, fileSystem, disk } = ports;
  const { platform } = environment;
  const location = locateDataDir(environment);
  const { problem } = await checkDataDir(location, platform, fileSystem);
  if (problem !== null) {
    return {
      exitCode: exitCodes.problemFound,
      stdout: json ? toJson([problem]) : "",
      stderr: json ? "" : `${errorMessages[problem]}\n`,
    };
  }
  const paths = dataPaths(location.path, platform);
  const result = await actions[action](order, { disk, paths });
  if (!result.ok) return problemOutcome(result.problem, json);
  const path = result.value;
  return {
    exitCode: exitCodes.ok,
    stdout: json ? toJson([], { path }) : `${cvReport[action](path)}\n`,
    stderr: "",
  };
}

function problemOutcome(problem: CvProblem, json: boolean): Outcome {
  const { name, ...details } = problem;
  return {
    exitCode:
      name === "cv-name-invalid" ? exitCodes.usage : exitCodes.problemFound,
    stdout: json ? toJson([name], details) : "",
    stderr: json ? "" : `${problemReport(problem)}\n`,
  };
}
