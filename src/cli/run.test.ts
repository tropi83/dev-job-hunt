import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { errorNames, type ErrorName } from "../core/error-names.ts";
import { exitCodes, type ExitCode } from "./outcome.ts";
import { run, type Ports } from "./run.ts";

/** An invented machine: the paths listed exist, and are folders unless their name says otherwise. */
function machine(dataDir: string, existing: readonly string[] = []): Ports {
  const exists = (path: string) => path === "/" || existing.includes(path);
  return {
    environment: {
      platform: "linux",
      homeDir: "/home/example",
      variables: { DEV_JOB_HUNT_DATA_DIR: dataDir },
    },
    fileSystem: {
      exists: (path) => Promise.resolve(exists(path)),
      realPath: (path) => Promise.resolve(exists(path) ? path : null),
      isDirectory: (path) => Promise.resolve(!path.endsWith("file")),
      canCreateFileIn: (path) => Promise.resolve(!path.endsWith("read-only")),
    },
  };
}

interface Scenario {
  readonly args: readonly string[];
  readonly exitCode: ExitCode;
  readonly ports?: Ports;
}

// One scenario for each error name: tsc refuses a name nobody tests. main.test.ts holds the
// scenario of "unexpected", which only main.ts can meet.
const scenarios: Record<Exclude<ErrorName, "unexpected">, Scenario> = {
  "command-unknown": { args: ["fly"], exitCode: exitCodes.usage },
  "arguments-invalid": {
    args: ["doctor", "--color"],
    exitCode: exitCodes.usage,
  },
  "data-dir-relative": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("data"),
  },
  "data-dir-in-git-repo": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/repository/data", ["/repository", "/repository/.git"]),
  },
  "data-dir-not-a-folder": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/file", ["/file"]),
  },
  "data-dir-not-writable": {
    args: ["doctor"],
    exitCode: exitCodes.problemFound,
    ports: machine("/read-only", ["/read-only"]),
  },
};

for (const [name, { args, exitCode, ports = machine("") }] of Object.entries(
  scenarios,
)) {
  test(`${name}: exit code ${String(exitCode)}, in text and in JSON`, async () => {
    const text = await run(args, ports);
    assert.equal(text.exitCode, exitCode);
    assert.notEqual(text.stdout + text.stderr, "");

    const json = await run([...args, "--json"], ports);
    assert.equal(json.exitCode, exitCode);
    const { schema, ok, errors } = JSON.parse(json.stdout) as Record<
      string,
      unknown
    >;
    assert.deepEqual(
      { schema, ok, errors },
      { schema: 1, ok: false, errors: [name] },
    );
    assert.equal(json.stderr, "");
  });
}

test("a usage error leaves the standard output empty", async () => {
  assert.equal((await run(["fly"], machine(""))).stdout, "");
});

test("a missing command is refused, and so is an argument too many", async () => {
  assert.equal((await run([], machine(""))).exitCode, exitCodes.usage);
  assert.equal(
    (await run(["doctor", "again"], machine(""))).exitCode,
    exitCodes.usage,
  );
});

test("--help --json holds the help in the JSON", async () => {
  const { exitCode, stdout } = await run(["--help", "--json"], machine(""));
  assert.equal(exitCode, exitCodes.ok);
  assert.match((JSON.parse(stdout) as { help: string }).help, /Usage/);
});

test("doctor shows the folder, where it comes from, and that all is ready", async () => {
  const ports = machine("/data", ["/data"]);
  const text = await run(["doctor"], ports);
  assert.equal(text.exitCode, exitCodes.ok);
  assert.match(
    text.stdout,
    /\/data\n.*DEV_JOB_HUNT_DATA_DIR\n.*exists\nEverything is ready\.\n$/,
  );

  assert.deepEqual(
    JSON.parse((await run(["doctor", "--json"], ports)).stdout),
    {
      schema: 1,
      ok: true,
      errors: [],
      dataDir: { path: "/data", source: "variable", exists: true },
    },
  );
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
