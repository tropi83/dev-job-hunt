import type { ErrorName } from "../core/error-names.ts";

/** The exit codes, one for each family. docs/CLI.md documents them all. */
export const exitCodes = {
  ok: 0,
  unexpected: 1,
  usage: 2,
  problemFound: 20,
} as const;

export type ExitCode = (typeof exitCodes)[keyof typeof exitCodes];

/** What a command leaves behind: main.ts is the only one to write it. */
export interface Outcome {
  readonly exitCode: ExitCode;
  readonly stdout: string;
  readonly stderr: string;
}

export function toJson(
  errors: readonly ErrorName[],
  details: object = {},
): string {
  return `${JSON.stringify({ schema: 1, ok: errors.length === 0, errors, ...details })}\n`;
}
