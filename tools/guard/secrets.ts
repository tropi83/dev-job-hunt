import { runSecretLint } from "secretlint";

interface FileReport {
  readonly messages: readonly {
    readonly loc: { readonly start: { readonly line: number } };
  }[];
}

/** The lines that hold a secret. The rules are given here: no file of the repository can turn them off. */
export async function findSecretLines(
  path: string,
  text: string,
): Promise<number[]> {
  const cwd = process.cwd();
  const { exitStatus, stdout } = await runSecretLint({
    cliOptions: { cwd, stdinContent: text, stdinFileName: path },
    engineOptions: {
      cwd,
      formatter: "json",
      color: false,
      maskSecrets: true,
      configFileJSON: {
        rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }],
      },
    },
  });
  if (exitStatus === 0) return [];
  const reports = JSON.parse(stdout ?? "[]") as FileReport[];
  const lines = reports.flatMap(({ messages }) =>
    messages.map(({ loc }) => loc.start.line),
  );
  if (lines.length === 0)
    throw new Error("secretlint refused a file without saying where");
  return lines;
}
