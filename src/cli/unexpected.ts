import { errorMessages } from "../messages/fr.ts";
import { exitCodes, toJson, type Outcome } from "./outcome.ts";

/** Logs are public in CI: the whole error is only shown on somebody's own machine. */
export function showsWholeErrors(env: NodeJS.ProcessEnv): boolean {
  return env["DEV_JOB_HUNT_DEBUG"] === "1" && (env["CI"] ?? "") === "";
}

/** The message of the error stays out of it: it often holds a path, so a name. */
export function describeUnexpected(
  error: unknown,
  options: { json: boolean; wholeError: boolean },
): Outcome {
  return {
    exitCode: exitCodes.unexpected,
    stdout: options.json ? toJson(["unexpected"]) : "",
    stderr: `${options.wholeError ? wholeText(error) : shortText(error)}\n`,
  };
}

function wholeText(error: unknown): string {
  return error instanceof Error
    ? (error.stack ?? error.message)
    : String(error);
}

function shortText(error: unknown): string {
  if (!(error instanceof Error)) return `${errorMessages.unexpected}.`;
  const code =
    "code" in error && typeof error.code === "string" ? `, ${error.code}` : "";
  return `${errorMessages.unexpected} (${error.name}${code}).`;
}
