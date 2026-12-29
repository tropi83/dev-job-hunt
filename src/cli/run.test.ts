import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { errorNames, type ErrorName } from "../core/error-names.ts";
import { exitCodes, type ExitCode } from "./outcome.ts";
import { run } from "./run.ts";

interface Scenario {
  readonly args: readonly string[];
  readonly exitCode: ExitCode;
}

// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet.
const scenarios = {
  "command-unknown": { args: ["voler"], exitCode: exitCodes.usage },
  "arguments-invalid": { args: ["--couleur"], exitCode: exitCodes.usage },
} satisfies Record<Exclude<ErrorName, "unexpected">, Scenario>;

for (const [name, { args, exitCode }] of Object.entries(scenarios)) {
  test(`${name}: exit code ${String(exitCode)}, in text and in JSON`, () => {
    const text = run(args);
    assert.equal(text.exitCode, exitCode);
    assert.equal(text.stdout, "");
    assert.notEqual(text.stderr, "");

    const json = run([...args, "--json"]);
    assert.equal(json.exitCode, exitCode);
    assert.deepEqual(JSON.parse(json.stdout), {
      schema: 1,
      ok: false,
      errors: [name],
    });
    assert.equal(json.stderr, "");
  });
}

test("a missing command is refused like an unknown one", () => {
  assert.equal(run([]).exitCode, exitCodes.usage);
});

test("--help --json holds the help in the JSON", () => {
  const { exitCode, stdout } = run(["--help", "--json"]);
  assert.equal(exitCode, exitCodes.ok);
  assert.match((JSON.parse(stdout) as { help: string }).help, /Utilisation/);
});

test("docs/CLI.md documents every exit code and every error name, and nothing else", () => {
  const page = readFileSync(
    new URL("../../docs/CLI.md", import.meta.url),
    "utf8",
  );
  const firstCells = [...page.matchAll(/^\| `([^`]+)`/gm)].map(
    ([, cell]) => cell,
  );
  const expected = [...Object.values(exitCodes).map(String), ...errorNames];
  assert.deepEqual(firstCells.toSorted(), expected.toSorted());
});
