import { parseArgs } from "node:util";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import type { Exporter } from "../core/cv/export-cv.ts";
import type { Environment, FileSystem } from "../core/data-dir/ports.ts";
import type { ErrorName } from "../core/error-names.ts";
import { doctorReport, errorMessages, help, seeHelp } from "../messages/en.ts";
import { isCvAction, runCv } from "./cv.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";

/** What the commands need of the outside world. main.ts gives the real one, a test an invented one. */
export interface Ports extends Omit<Exporter, "paths"> {
  readonly environment: Environment;
  readonly fileSystem: FileSystem;
}

export async function run(
  args: readonly string[],
  ports: Ports,
): Promise<Outcome> {
  const json = asksForJson(args);
  const parsed = parse(args);
  if (parsed === null) return usageError("arguments-invalid", json);
  if (parsed.values.help === true) {
    return {
      exitCode: exitCodes.ok,
      stdout: json ? toJson([], { help }) : `${help}\n`,
      stderr: "",
    };
  }
  const [command, ...rest] = parsed.positionals;
  const { from } = parsed.values;
  if (command === "doctor") {
    if (rest.length > 0 || from !== undefined) {
      return usageError("arguments-invalid", json);
    }
    return await doctor(json, ports);
  }
  const [action, name, ...others] = rest;
  if (command !== "cv" || !isCvAction(action)) {
    return usageError("command-unknown", json);
  }
  const isTooMuch =
    others.length > 0 || (from !== undefined && action !== "new");
  if (name === undefined || isTooMuch) {
    return usageError("arguments-invalid", json);
  }
  return await runCv(action, { name, from, json }, ports);
}

async function doctor(
  json: boolean,
  { environment, fileSystem }: Ports,
): Promise<Outcome> {
  const location = locateDataDir(environment);
  const report = await checkDataDir(location, environment.platform, fileSystem);
  const { problem, ...dataDir } = report;
  return {
    exitCode: problem === null ? exitCodes.ok : exitCodes.problemFound,
    stdout: json
      ? toJson(problem === null ? [] : [problem], { dataDir })
      : `${doctorReport(report)}\n`,
    stderr: "",
  };
}

/** Read apart from the other arguments: a wrong option must not turn the JSON off. */
export function asksForJson(args: readonly string[]): boolean {
  return args.includes("--json");
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        json: { type: "boolean" },
        help: { type: "boolean" },
        from: { type: "string" },
      },
    });
  } catch (error) {
    if (isParseArgsError(error)) return null;
    throw error;
  }
}

function isParseArgsError(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code.startsWith("ERR_PARSE_ARGS_")
  );
}

function usageError(name: ErrorName, json: boolean): Outcome {
  return {
    exitCode: exitCodes.usage,
    stdout: json ? toJson([name]) : "",
    stderr: json ? "" : `${errorMessages[name]}\n${seeHelp}\n`,
  };
}
