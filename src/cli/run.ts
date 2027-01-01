import { parseArgs } from "node:util";
import type { OpenBrowser } from "../core/browser.ts";
import { dataPaths } from "../core/cv/data-paths.ts";
import { findLeftovers } from "../core/cv/leftovers.ts";
import { checkDataDir } from "../core/data-dir/check.ts";
import { locateDataDir } from "../core/data-dir/locate.ts";
import type { Exporter } from "../core/cv/export-cv.ts";
import type { Environment, FileSystem } from "../core/data-dir/ports.ts";
import type { ErrorName } from "../core/error-names.ts";
import { checkGuardWords, guardWordsPath } from "../core/guard-words.ts";
import type { SkillSource } from "../core/skills/install.ts";
import { doctorReport, errorMessages, help, seeHelp } from "../messages/en.ts";
import { runList } from "./applications.ts";
import { findCvAction, runCv } from "./cv.ts";
import { runEditApplication } from "./edit-application.ts";
import { runEdit, type EditorPorts } from "./edit.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";
import { runInstall } from "./skills.ts";

/** What the commands need of the outside world. main.ts gives the real one, a test an invented one. */
export interface Ports extends Omit<Exporter, "paths">, SkillSource {
  readonly environment: Environment;
  readonly fileSystem: FileSystem;
  readonly editor: EditorPorts;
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
  const [actionName, name, ...others] = rest;
  if (command === "application" && actionName === "list") {
    if (name !== undefined || from !== undefined) {
      return usageError("arguments-invalid", json);
    }
    return await runList(json, ports);
  }
  if (command === "skills" && actionName === "install") {
    if (name !== undefined || from !== undefined) {
      return usageError("arguments-invalid", json);
    }
    return await runInstall(json, ports);
  }
  if (
    (command === "cv" || command === "application") &&
    actionName === "edit"
  ) {
    const isTooMuch = json || from !== undefined || others.length > 0;
    if (name === undefined || isTooMuch) {
      return usageError("arguments-invalid", json);
    }
    const edit = command === "cv" ? runEdit : runEditApplication;
    return await edit(name, ports);
  }
  const action = findCvAction(command, actionName);
  if (action === null) return usageError("command-unknown", json);
  const isTooMuch =
    others.length > 0 || (from !== undefined && action.name !== "new");
  if (name === undefined || isTooMuch) {
    return usageError("arguments-invalid", json);
  }
  return await runCv(action, { name, from, json }, ports);
}

async function doctor(
  json: boolean,
  { environment, fileSystem, disk, openBrowser }: Ports,
): Promise<Outcome> {
  const { platform } = environment;
  const location = locateDataDir(environment);
  const report = await checkDataDir(location, platform, fileSystem);
  const { problem, ...dataDir } = report;
  const paths = dataPaths(location.path, platform);
  // Nothing is looked for in a folder that must not be used.
  const leftovers =
    problem === null ? await findLeftovers({ disk, paths }) : [];
  const guardWords =
    problem === null
      ? await checkGuardWords(guardWordsPath(location.path, platform), disk)
      : null;
  const browserVersion = await versionOf(openBrowser);
  const errors: ErrorName[] = [
    ...(problem === null ? [] : [problem]),
    ...(browserVersion === null ? (["browser-not-found"] as const) : []),
  ];
  const browser =
    browserVersion === null
      ? null
      : { name: "chrome", version: browserVersion };
  return {
    exitCode: errors.length === 0 ? exitCodes.ok : exitCodes.problemFound,
    stdout: json
      ? toJson(errors, { dataDir, browser, leftovers, guardWords })
      : `${doctorReport({ dataDir: report, browserVersion, leftovers, guardWords })}\n`,
    stderr: "",
  };
}

/** Opens the browser for real: one that cannot start would not make a PDF either. */
async function versionOf(openBrowser: OpenBrowser): Promise<string | null> {
  const browser = await openBrowser();
  await browser?.close();
  return browser?.version ?? null;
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
