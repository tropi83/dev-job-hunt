import { createCv, type NewCv } from "../core/cv/create-cv.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { exportCv, type Exporter } from "../core/cv/export-cv.ts";
import { previewCv } from "../core/cv/preview-cv.ts";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import {
  exportApplication,
  previewApplication,
  type ApplyingProblem,
} from "../core/jobs/make-application.ts";
import type { Result } from "../core/result.ts";
import { cvReport, errorMessages, problemReport } from "../messages/en.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import type { Ports } from "./run.ts";

type Name = keyof typeof cvReport;

/** What makes or copies a CV, and gives the path of what it wrote. */
export interface CvAction {
  readonly name: Name;
  readonly act: (
    order: NewCv,
    exporter: Exporter,
  ) => Promise<Result<string, ApplyingProblem>>;
}

const actions: Readonly<
  Record<string, Partial<Record<Name, CvAction["act"]>>>
> = {
  cv: { new: createCv, preview: previewCv, export: exportCv },
  application: { preview: previewApplication, export: exportApplication },
};

/** The action of `cv preview`, or of `application export`. Null when there is none. */
export function findCvAction(
  command: string | undefined,
  name: string | undefined,
): CvAction | null {
  if (command === undefined || !Object.hasOwn(actions, command)) return null;
  if (name === undefined || !isActionName(name)) return null;
  const act = actions[command]?.[name];
  return act === undefined ? null : { name, act };
}

function isActionName(text: string): text is Name {
  return Object.hasOwn(cvReport, text);
}

/** Runs one command on a CV, once the data folder is known to be ready. */
export async function runCv(
  { name, act }: CvAction,
  { json, ...order }: NewCv & { readonly json: boolean },
  ports: Ports,
): Promise<Outcome> {
  const { environment, fileSystem, ...tools } = ports;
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
  const result = await act(order, { ...tools, paths });
  if (!result.ok) return problemOutcome(result.problem, json);
  const path = result.value;
  return {
    exitCode: exitCodes.ok,
    stdout: json ? toJson([], { path }) : `${cvReport[name](path)}\n`,
    stderr: "",
  };
}

function problemOutcome(problem: ApplyingProblem, json: boolean): Outcome {
  const { name, ...details } = problem;
  const isUsage =
    name === "cv-name-invalid" || name === "application-name-invalid";
  return {
    exitCode: isUsage ? exitCodes.usage : exitCodes.problemFound,
    stdout: json ? toJson([name], details) : "",
    stderr: json ? "" : `${problemReport(problem)}\n`,
  };
}
